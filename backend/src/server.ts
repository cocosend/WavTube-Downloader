import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import cors from 'cors';
import express, { type Request, type Response } from 'express';

const PORT = Number.parseInt(process.env.PORT ?? '8080', 10) || 8080;
const PROCESS_TIMEOUT_MS = 5 * 60 * 1000;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

type BitDepth = 16 | 24;
type SampleRate = 44100 | 48000;

interface DownloadRequestBody {
  url?: unknown;
  bitDepth?: unknown;
  sampleRate?: unknown;
}

function validateAndCanonicalizeYouTubeUrl(rawUrl: unknown): {
  videoId: string;
  canonicalUrl: string;
} | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return null;
  }

  let videoId: string | null = null;
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const firstSegment = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    if (VIDEO_ID_REGEX.test(firstSegment)) {
      videoId = firstSegment;
    }
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam && VIDEO_ID_REGEX.test(vParam)) {
      videoId = vParam;
    } else {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2) {
        const prefix = segments[0].toLowerCase();
        if (prefix === 'shorts' || prefix === 'embed' || prefix === 'live' || prefix === 'v') {
          if (VIDEO_ID_REGEX.test(segments[1])) {
            videoId = segments[1];
          }
        }
      }
    }
  }

  if (!videoId) return null;

  return {
    videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

function parseBitDepth(value: unknown): BitDepth | null {
  if (value === undefined || value === null) return 16;
  if (value === 16 || value === '16') return 16;
  if (value === 24 || value === '24') return 24;
  return null;
}

function parseSampleRate(value: unknown): SampleRate | null {
  if (value === undefined || value === null) return 44100;
  if (value === 44100 || value === '44100') return 44100;
  if (value === 48000 || value === '48000') return 48000;
  return null;
}

function sanitizeBaseFileName(rawTitle: string, fallback: string): string {
  const cleaned = rawTitle
    .replace(/[\r\n\t\0]/g, ' ')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);

  return cleaned || fallback;
}

function encodeRFC5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*!]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function buildContentDisposition(rawTitle: string, videoId: string): string {
  const baseUtf8 = sanitizeBaseFileName(rawTitle, `youtube-${videoId}`);
  const utf8FileName = `${baseUtf8}.wav`;

  const asciiBase = baseUtf8
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/["\\;]/g, '')
    .trim();
  const asciiFileName = `${asciiBase || `youtube-${videoId}`}.wav`;

  return `attachment; filename="${asciiFileName}"; filename*=UTF-8''${encodeRFC5987(utf8FileName)}`;
}

async function writeCookiesFileIfConfigured(tempDir: string): Promise<string | null> {
  const rawCookies = process.env.YTDLP_COOKIES?.trim();
  if (!rawCookies) return null;

  const normalized = rawCookies.replace(/\\n/g, '\n');
  const cookiesPath = path.join(tempDir, 'cookies.txt');
  await fsp.writeFile(cookiesPath, `${normalized.trim()}\n`, 'utf8');
  return cookiesPath;
}

function runCommand(
  command: string,
  args: string[],
  options: {
    cwd: string;
    onChild: (child: ChildProcess | null) => void;
    isAborted: () => boolean;
  }
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (options.isAborted()) {
      reject(new Error('Request aborted by client'));
      return;
    }

    const child = spawn(command, args, {
      cwd: options.cwd,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    options.onChild(child);

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        options.onChild(null);
        reject(new Error(`${command} timed out`));
      }
    }, PROCESS_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 16_384) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        options.onChild(null);
        reject(err);
      }
    });

    child.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        options.onChild(null);
        if (code === 0) {
          resolve({ stdout, stderr });
        } else {
          reject(new Error(`${command} exited with code ${code}: ${stderr.trim().slice(0, 600)}`));
        }
      }
    });
  });
}

function selfUpdateYtDlpInBackground(): void {
  const child = spawn('yt-dlp', ['-U'], {
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let out = '';
  child.stdout.on('data', (chunk: Buffer) => {
    if (out.length < 4096) out += chunk.toString('utf8');
  });
  child.stderr.on('data', (chunk: Buffer) => {
    if (out.length < 4096) out += chunk.toString('utf8');
  });
  child.on('error', () => {});
  child.on('close', (code) => {
    if (code === 0 && out.trim()) {
      console.log('[yt-dlp -U]:', out.trim().split('\n').slice(-2).join(' | '));
    }
  });
}

const app = express();

const corsOrigin = process.env.CORS_ORIGIN?.trim() || '*';
app.use(
  cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept'],
    exposedHeaders: ['Content-Disposition', 'Content-Length', 'X-Track-Title'],
  })
);

app.use(express.json({ limit: '16kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/api/debug-env', (_req: Request, res: Response) => {
  const raw = process.env.YTDLP_COOKIES ?? '';
  res.status(200).json({
    hasCookies: raw.trim().length > 0,
    cookiesLength: raw.trim().length,
    startsWithNetscapeHeader: raw.trim().startsWith('# Netscape HTTP Cookie File'),
    hasProxy: Boolean(process.env.YTDLP_PROXY?.trim()),
  });
});

app.post('/api/download', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as DownloadRequestBody;

  const validatedUrl = validateAndCanonicalizeYouTubeUrl(body.url);
  if (!validatedUrl) {
    res.status(400).json({ error: 'Некорректная ссылка YouTube или YouTube Music' });
    return;
  }

  const bitDepth = parseBitDepth(body.bitDepth);
  if (bitDepth === null) {
    res.status(400).json({ error: 'Поддерживается только bitDepth 16 или 24' });
    return;
  }

  const sampleRate = parseSampleRate(body.sampleRate);
  if (sampleRate === null) {
    res.status(400).json({ error: 'Поддерживается только sampleRate 44100 или 48000' });
    return;
  }

  let tempDir: string | null = null;
  let activeChild: ChildProcess | null = null;
  let aborted = false;
  let cleanedUp = false;

  const cleanup = async () => {
    if (cleanedUp || !tempDir) return;
    cleanedUp = true;
    const dirToDelete = tempDir;
    tempDir = null;
    try {
      await fsp.rm(dirToDelete, { recursive: true, force: true });
    } catch {}
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      if (activeChild && !activeChild.killed) {
        activeChild.kill('SIGTERM');
      }
      void cleanup();
    }
  });

  try {
    tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'wavepull-'));
    const resolvedTempDir = path.resolve(tempDir);
    const sourceTemplate = path.join(resolvedTempDir, 'source.%(ext)s');
    const outputWavPath = path.join(resolvedTempDir, 'output.wav');
    const cookiesPath = await writeCookiesFileIfConfigured(resolvedTempDir);
    const proxyUrl = process.env.YTDLP_PROXY?.trim() || '';

    const proxyArgs = proxyUrl ? ['--proxy', proxyUrl] : [];
    const cookieArgs = cookiesPath ? ['--cookies', cookiesPath] : [];
    const commonTailArgs = [
      '--no-playlist',
      '--no-warnings',
      '--no-progress',
      '--remote-components',
      'ejs:github',
      '-f',
      'bestaudio/best*',
      '-o',
      sourceTemplate,
      '--print',
      'after_move:filepath',
      '--print',
      'title',
      '--',
      validatedUrl.canonicalUrl,
    ];

    const attempts: Array<{ label: string; args: string[] }> = [
      {
        label: 'no-cookies+android,ios,mweb',
        args: [
          ...proxyArgs,
          '--extractor-args',
          'youtube:player_client=android,ios,mweb',
          ...commonTailArgs,
        ],
      },
      {
        label: 'no-cookies+tv_embedded',
        args: [
          ...proxyArgs,
          '--extractor-args',
          'youtube:player_client=tv_embedded',
          ...commonTailArgs,
        ],
      },
      ...(cookiesPath
        ? [
            {
              label: 'cookies+web_embedded',
              args: [
                ...proxyArgs,
                ...cookieArgs,
                '--extractor-args',
                'youtube:player_client=web_embedded',
                ...commonTailArgs,
              ],
            },
            {
              label: 'cookies+default',
              args: [...proxyArgs, ...cookieArgs, ...commonTailArgs],
            },
          ]
        : []),
    ];

    let ytDlpResult: { stdout: string; stderr: string } | null = null;
    let lastAttemptError: unknown = null;

    for (const attempt of attempts) {
      try {
        ytDlpResult = await runCommand('yt-dlp', attempt.args, {
          cwd: resolvedTempDir,
          onChild: (child) => {
            activeChild = child;
          },
          isAborted: () => aborted,
        });
        break;
      } catch (attemptErr) {
        lastAttemptError = attemptErr;
        const errMsg = attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
        console.warn(`[yt-dlp attempt "${attempt.label}" failed]:`, errMsg);
      }
    }

    if (!ytDlpResult) {
      throw lastAttemptError instanceof Error
        ? lastAttemptError
        : new Error('Все попытки yt-dlp завершились ошибкой');
    }

    const outputLines = ytDlpResult.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const printedPath = outputLines[0];
    const trackTitle = outputLines[1] ?? `youtube-${validatedUrl.videoId}`;

    let sourceFilePath: string | null = null;
    if (printedPath) {
      const candidate = path.resolve(resolvedTempDir, printedPath);
      if (candidate.startsWith(resolvedTempDir + path.sep)) {
        sourceFilePath = candidate;
      }
    }

    if (!sourceFilePath) {
      const files = await fsp.readdir(resolvedTempDir);
      const found = files.find((name) => name.startsWith('source.'));
      if (found) {
        const candidate = path.resolve(resolvedTempDir, found);
        if (candidate.startsWith(resolvedTempDir + path.sep)) {
          sourceFilePath = candidate;
        }
      }
    }

    if (!sourceFilePath) {
      throw new Error('Не удалось найти загруженный аудиофайл');
    }

    const pcmCodec = bitDepth === 24 ? 'pcm_s24le' : 'pcm_s16le';
    await runCommand(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        sourceFilePath,
        '-vn',
        '-c:a',
        pcmCodec,
        '-ar',
        String(sampleRate),
        '-f',
        'wav',
        outputWavPath,
      ],
      {
        cwd: resolvedTempDir,
        onChild: (child) => {
          activeChild = child;
        },
        isAborted: () => aborted,
      }
    );

    if (aborted) {
      await cleanup();
      return;
    }

    const stat = await fsp.stat(outputWavPath);
    if (!stat.isFile() || stat.size === 0) {
      throw new Error('Сконвертированный WAV-файл пуст');
    }

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', buildContentDisposition(trackTitle, validatedUrl.videoId));
    res.setHeader('X-Track-Title', encodeURIComponent(trackTitle));
    res.setHeader('Cache-Control', 'no-store');

    const readStream = fs.createReadStream(outputWavPath);

    readStream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Ошибка чтения WAV-файла' });
      } else {
        res.end();
      }
      void cleanup();
    });

    res.on('finish', () => {
      void cleanup();
    });

    readStream.pipe(res);
  } catch (err) {
    await cleanup();

    if (aborted || res.headersSent) {
      return;
    }

    const message =
      err instanceof Error ? err.message : 'Внутренняя ошибка при обработке аудио';
    console.error('[POST /api/download] failed:', message);

    const isBotBlock = /confirm you’re not a bot|confirm you're not a bot/i.test(message);
    const isPlayerErr = /No player URL available|Failed to extract any player response/i.test(message);

    res.status(500).json({
      error: isBotBlock
        ? 'YouTube заблокировал IP сервера (требуется прокси или другой сервер)'
        : isPlayerErr
          ? 'YouTube изменил плеер — дождитесь обновления yt-dlp или смените сервер'
          : 'Не удалось скачать или сконвертировать трек в WAV',
      detail: message.slice(0, 280),
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`WavePull backend listening on http://0.0.0.0:${PORT}`);
  selfUpdateYtDlpInBackground();
});
