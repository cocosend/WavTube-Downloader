import type { ParsedYouTubeUrl, TrackSource } from '../types/audio';

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const TRACKING_PARAMS = new Set([
  'si',
  'drli',
  'feature',
  'pp',
  'ab_channel',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'list',
  'index',
  'start_radio',
  't',
]);

function extractUrlCandidate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Support pasting share text that contains a YouTube link alongside a title
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (match) {
    return match[0].replace(/[),.;!?]+$/, '');
  }

  // Allow scheme-less paste like "youtu.be/dQw4w9WgXcQ" or "music.youtube.com/watch?v=..."
  if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

function extractVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const firstSegment = url.pathname.split('/').filter(Boolean)[0] ?? '';
    return VIDEO_ID_REGEX.test(firstSegment) ? firstSegment : null;
  }

  const vParam = url.searchParams.get('v');
  if (vParam && VIDEO_ID_REGEX.test(vParam)) {
    return vParam;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length >= 2) {
    const prefix = segments[0].toLowerCase();
    if (prefix === 'shorts' || prefix === 'embed' || prefix === 'live' || prefix === 'v') {
      const candidate = segments[1];
      return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
    }
  }

  return null;
}

export function parseAndCleanYouTubeUrl(rawInput: string): ParsedYouTubeUrl | null {
  const candidate = extractUrlCandidate(rawInput);
  if (!candidate) return null;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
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

  const videoId = extractVideoId(parsed);
  if (!videoId) {
    return null;
  }

  const source: TrackSource = host === 'music.youtube.com' ? 'youtube-music' : 'youtube';
  const canonicalWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const cleanUrl =
    source === 'youtube-music'
      ? `https://music.youtube.com/watch?v=${videoId}`
      : canonicalWatchUrl;

  const removedParams: string[] = [];
  for (const key of parsed.searchParams.keys()) {
    if (key !== 'v') {
      removedParams.push(key);
    }
  }

  const hadTracking =
    removedParams.some((param) => TRACKING_PARAMS.has(param.toLowerCase())) ||
    removedParams.length > 0 ||
    parsed.hash.length > 0;

  return {
    videoId,
    cleanUrl,
    canonicalWatchUrl,
    source,
    strippedTracking: hadTracking,
    removedParams,
  };
}

export function isValidHttpsImageUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getFallbackThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
