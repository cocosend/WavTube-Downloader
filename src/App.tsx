import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Loader2,
  Server,
  X,
} from 'lucide-react';
import { Header } from './components/Header';
import { IOSInstallModal } from './components/IOSInstallModal';
import { OfflineBanner } from './components/OfflineBanner';
import { QualitySelector } from './components/QualitySelector';
import { QueueHistoryList } from './components/QueueHistoryList';
import { SettingsModal } from './components/SettingsModal';
import { TrackPreviewCard } from './components/TrackPreviewCard';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  WAV_QUALITY_PRESETS,
  type DownloadHistoryItem,
  type TrackMetadata,
  type WavQualityPreset,
} from './types/audio';
import { copyTextToClipboard, readClipboardText } from './utils/clipboard';
import {
  buildYtDlpCommand,
  parseContentDispositionFilename,
} from './utils/download';
import {
  loadBackendApiUrl,
  loadDownloadHistory,
  loadQualityPresetId,
  saveBackendApiUrl,
  saveDownloadHistory,
  saveQualityPresetId,
} from './utils/storage';
import {
  getFallbackThumbnailUrl,
  isValidHttpsImageUrl,
  parseAndCleanYouTubeUrl,
} from './utils/youtube';

interface NoEmbedResponse {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
  provider_name?: string;
  error?: string;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  // Delay URL revocation so iOS Safari finishes initiating the file save
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 60_000);
}

export default function App() {
  const [rawUrl, setRawUrl] = useState('');
  const [cleanedNotice, setCleanedNotice] = useState<string | null>(null);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);

  const [qualityId, setQualityId] = useState<WavQualityPreset['id']>(() =>
    loadQualityPresetId()
  );
  const [apiUrl, setApiUrl] = useState<string>(() => loadBackendApiUrl());
  const [history, setHistory] = useState<DownloadHistoryItem[]>(() =>
    loadDownloadHistory()
  );

  const [metadata, setMetadata] = useState<TrackMetadata | null>(null);
  const [isLoadingMetadata, setIsLoadingMetadata] = useState(false);
  const [metadataError, setMetadataError] = useState<string | null>(null);

  const [copiedCommand, setCopiedCommand] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isIOSGuideOpen, setIsIOSGuideOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const activeControllersRef = useRef<Map<string, AbortController>>(new Map());
  const copyFeedbackTimerRef = useRef<number | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const parsedUrl = useMemo(() => parseAndCleanYouTubeUrl(rawUrl), [rawUrl]);
  const selectedPreset = useMemo(
    () =>
      WAV_QUALITY_PRESETS.find((preset) => preset.id === qualityId) ??
      WAV_QUALITY_PRESETS[0],
    [qualityId]
  );

  const ytDlpCommand = useMemo(
    () => (parsedUrl ? buildYtDlpCommand(parsedUrl.cleanUrl) : ''),
    [parsedUrl]
  );

  const isInvalidNonEmpty = rawUrl.trim().length > 0 && parsedUrl === null;
  const hasBackendConfigured = apiUrl.length > 0;
  const isCurrentlyDownloadingCurrentUrl = Boolean(
    parsedUrl &&
      history.some(
        (item) => item.status === 'downloading' && item.videoId === parsedUrl.videoId
      )
  );

  useEffect(() => {
    saveDownloadHistory(history);
  }, [history]);

  useEffect(() => {
    saveQualityPresetId(qualityId);
  }, [qualityId]);

  useEffect(() => {
    return () => {
      for (const controller of activeControllersRef.current.values()) {
        controller.abort();
      }
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
      }
    };
  }, []);

  // Fetch live metadata from noembed.com whenever a valid video ID is present
  useEffect(() => {
    if (!parsedUrl) {
      setMetadata(null);
      setIsLoadingMetadata(false);
      setMetadataError(null);
      return;
    }

    const controller = new AbortController();
    setIsLoadingMetadata(true);
    setMetadataError(null);

    const timerId = window.setTimeout(async () => {
      try {
        const endpoint = `https://noembed.com/embed?url=${encodeURIComponent(
          parsedUrl.canonicalWatchUrl
        )}`;
        const response = await fetch(endpoint, {
          method: 'GET',
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as NoEmbedResponse;
        if (data.error || !data.title) {
          setMetadata(null);
          setMetadataError('Превью недоступно, ссылку можно использовать напрямую');
          return;
        }

        const safeThumb = isValidHttpsImageUrl(data.thumbnail_url)
          ? data.thumbnail_url
          : getFallbackThumbnailUrl(parsedUrl.videoId);

        setMetadata({
          title: data.title,
          authorName: data.author_name || '',
          thumbnailUrl: safeThumb,
          providerName: data.provider_name || 'YouTube',
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setMetadata(null);
        setMetadataError('Не удалось загрузить превью — скачивание всё равно доступно');
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingMetadata(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [parsedUrl?.videoId, parsedUrl?.canonicalWatchUrl]);

  const applyInputText = useCallback((incoming: string) => {
    setClipboardNotice(null);
    const parsed = parseAndCleanYouTubeUrl(incoming);

    if (parsed && parsed.strippedTracking) {
      setRawUrl(parsed.cleanUrl);
      const shownParams = parsed.removedParams.slice(0, 3).join(', ');
      setCleanedNotice(
        shownParams
          ? `Ссылка очищена (убраны параметры: ${shownParams})`
          : 'Ссылка автоматически очищена'
      );
      return;
    }

    setRawUrl(incoming);
    if (!incoming.trim()) {
      setCleanedNotice(null);
    }
  }, []);

  const handlePasteClick = async () => {
    const result = await readClipboardText();
    if (result.ok) {
      applyInputText(result.text);
      return;
    }

    inputRef.current?.focus();
    inputRef.current?.select();

    if (result.reason === 'empty') {
      setClipboardNotice('Буфер обмена пуст');
    } else {
      setClipboardNotice('Нажмите в поле ввода и выберите «Вставить»');
    }
  };

  const handleSaveApiUrl = (nextUrl: string) => {
    const saved = saveBackendApiUrl(nextUrl);
    setApiUrl(saved);
  };

  const executeDownload = useCallback(
    async (params: {
      url: string;
      videoId: string;
      source: 'youtube' | 'youtube-music';
      title: string;
      authorName: string;
      thumbnailUrl: string;
      preset: WavQualityPreset;
    }) => {
      if (!apiUrl) {
        setIsSettingsOpen(true);
        return;
      }

      const itemId = createId();
      const controller = new AbortController();
      activeControllersRef.current.set(itemId, controller);

      const initialItem: DownloadHistoryItem = {
        id: itemId,
        videoId: params.videoId,
        url: params.url,
        title: params.title,
        authorName: params.authorName,
        thumbnailUrl: params.thumbnailUrl,
        source: params.source,
        bitDepth: params.preset.bitDepth,
        sampleRate: params.preset.sampleRate,
        status: 'downloading',
        createdAt: Date.now(),
      };

      setHistory((prev) => [initialItem, ...prev]);

      try {
        const response = await fetch(`${apiUrl}/api/download`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'audio/wav, application/json',
          },
          body: JSON.stringify({
            url: params.url,
            bitDepth: params.preset.bitDepth,
            sampleRate: params.preset.sampleRate,
          }),
        });

        if (!response.ok) {
          let message = `Ошибка сервера (HTTP ${response.status})`;
          const contentType = response.headers.get('content-type') ?? '';
          if (contentType.includes('application/json')) {
            const errorJson = (await response.json().catch(() => null)) as {
              error?: string;
            } | null;
            if (errorJson?.error) {
              message = errorJson.error;
            }
          }
          throw new Error(message);
        }

        const disposition = response.headers.get('content-disposition');
        const fileName = parseContentDispositionFilename(disposition, params.title);
        const arrayBuffer = await response.arrayBuffer();
        const wavBlob = new Blob([arrayBuffer], { type: 'audio/wav' });

        if (wavBlob.size === 0) {
          throw new Error('Сервер вернул пустой файл');
        }

        triggerBlobDownload(wavBlob, fileName);

        setHistory((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: 'completed',
                  fileName,
                  fileSizeBytes: wavBlob.size,
                }
              : item
          )
        );
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const errorMessage = isAbort
          ? 'Загрузка отменена'
          : err instanceof Error && err.message
            ? err.message
            : 'Не удалось соединиться с сервером';

        setHistory((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: 'error',
                  errorMessage,
                }
              : item
          )
        );
      } finally {
        activeControllersRef.current.delete(itemId);
      }
    },
    [apiUrl]
  );

  const handleDownloadClick = () => {
    if (!parsedUrl) return;
    void executeDownload({
      url: parsedUrl.cleanUrl,
      videoId: parsedUrl.videoId,
      source: parsedUrl.source,
      title: metadata?.title || `YouTube Audio (${parsedUrl.videoId})`,
      authorName: metadata?.authorName || '',
      thumbnailUrl:
        metadata?.thumbnailUrl || getFallbackThumbnailUrl(parsedUrl.videoId),
      preset: selectedPreset,
    });
  };

  const handleCopyCommandClick = async () => {
    if (!parsedUrl || !ytDlpCommand) return;
    const copied = await copyTextToClipboard(ytDlpCommand);
    if (!copied) {
      setClipboardNotice('Не удалось скопировать автоматически — выделите команду ниже');
      return;
    }

    setCopiedCommand(true);
    if (copyFeedbackTimerRef.current !== null) {
      window.clearTimeout(copyFeedbackTimerRef.current);
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopiedCommand(false);
    }, 2200);

    const newItem: DownloadHistoryItem = {
      id: createId(),
      videoId: parsedUrl.videoId,
      url: parsedUrl.cleanUrl,
      title: metadata?.title || `YouTube Audio (${parsedUrl.videoId})`,
      authorName: metadata?.authorName || '',
      thumbnailUrl:
        metadata?.thumbnailUrl || getFallbackThumbnailUrl(parsedUrl.videoId),
      source: parsedUrl.source,
      bitDepth: selectedPreset.bitDepth,
      sampleRate: selectedPreset.sampleRate,
      status: 'copied',
      createdAt: Date.now(),
    };

    setHistory((prev) => [newItem, ...prev]);
  };

  const handleCancelDownload = (id: string) => {
    const controller = activeControllersRef.current.get(id);
    if (controller) {
      controller.abort();
    }
  };

  const handleRetryItem = (item: DownloadHistoryItem) => {
    const preset =
      WAV_QUALITY_PRESETS.find(
        (p) => p.bitDepth === item.bitDepth && p.sampleRate === item.sampleRate
      ) ?? selectedPreset;

    void executeDownload({
      url: item.url,
      videoId: item.videoId,
      source: item.source,
      title: item.title,
      authorName: item.authorName,
      thumbnailUrl: item.thumbnailUrl,
      preset,
    });
  };

  const handleRemoveItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearFinished = () => {
    setHistory((prev) => prev.filter((item) => item.status === 'downloading'));
  };

  const handleSelectHistoryUrl = (url: string) => {
    applyInputText(url);
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#09090b] text-white">
      <Header
        onOpenSettings={() => setIsSettingsOpen(true)}
        hasBackendConfigured={hasBackendConfigured}
        canInstallPWA={isInstallable}
        isIOS={isIOS}
        isInstalled={isInstalled}
        onInstallPWA={() => void install()}
        onShowIOSGuide={() => setIsIOSGuideOpen(true)}
      />

      <OfflineBanner />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-5 pb-8 safe-bottom sm:px-6 sm:pt-8">
        <div className="grid flex-1 grid-cols-1 gap-7 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* Primary Downloader Column */}
          <section
            aria-label="Загрузка WAV"
            className="space-y-5 lg:col-span-7"
          >
            <div className="space-y-1">
              <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-white sm:text-2xl">
                Аудио с YouTube в WAV
              </h1>
              <p className="text-sm text-[#a1a1aa]">
                YouTube и YouTube Music — без сжатия и лишних параметров.
              </p>
            </div>

            {/* URL Input Card */}
            <div className="rounded-2xl border border-[#27272a] bg-[#141417] p-4 sm:p-5 space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="youtube-url-input"
                  className="block text-[13px] font-medium text-[#a1a1aa]"
                >
                  Ссылка на видео или трек
                </label>

                <div className="flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      ref={inputRef}
                      id="youtube-url-input"
                      type="url"
                      inputMode="url"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={rawUrl}
                      onChange={(event) => applyInputText(event.target.value)}
                      placeholder="https://music.youtube.com/watch?v=..."
                      aria-invalid={isInvalidNonEmpty}
                      className={`h-12 w-full rounded-xl border bg-[#09090b] pl-3.5 pr-11 text-[15px] text-white placeholder-[#52525b] transition-colors focus:outline-none ${
                        isInvalidNonEmpty
                          ? 'border-red-500/80 focus:border-red-400'
                          : 'border-[#27272a] focus:border-white'
                      }`}
                    />
                    {rawUrl.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setRawUrl('');
                          setCleanedNotice(null);
                          setClipboardNotice(null);
                          inputRef.current?.focus();
                        }}
                        aria-label="Очистить поле ссылки"
                        className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#71717a] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handlePasteClick()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#27272a] bg-[#09090b] px-4 text-sm font-medium text-white transition-colors hover:border-[#3f3f46] hover:bg-[#1c1c21] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
                  >
                    <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                    <span>Вставить</span>
                  </button>
                </div>

                {isInvalidNonEmpty && (
                  <p role="alert" className="text-xs text-red-400">
                    Поддерживаются только ссылки youtube.com, youtu.be и music.youtube.com
                  </p>
                )}

                {!isInvalidNonEmpty && cleanedNotice && (
                  <p className="text-xs text-[#a1a1aa]">{cleanedNotice}</p>
                )}

                {clipboardNotice && (
                  <p role="status" className="text-xs text-[#a1a1aa]">
                    {clipboardNotice}
                  </p>
                )}
              </div>

              {/* Live Track Preview */}
              {parsedUrl && (
                <TrackPreviewCard
                  parsedUrl={parsedUrl}
                  metadata={metadata}
                  isLoading={isLoadingMetadata}
                  error={metadataError}
                />
              )}

              {/* WAV Quality Selector */}
              <QualitySelector
                selectedId={qualityId}
                onChange={setQualityId}
              />

              {/* Primary Action Zone */}
              {hasBackendConfigured ? (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!parsedUrl || isCurrentlyDownloadingCurrentUrl}
                    onClick={handleDownloadClick}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-[15px] font-semibold text-[#09090b] transition-colors hover:bg-[#e4e4e7] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#27272a] disabled:text-[#71717a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {isCurrentlyDownloadingCurrentUrl ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Скачивание и конвертация…</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Скачать WAV</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 text-xs text-[#71717a]">
                    <span className="truncate font-mono">Сервер: {apiUrl}</span>
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(true)}
                      className="shrink-0 text-[#a1a1aa] underline-offset-4 hover:text-white hover:underline"
                    >
                      Изменить
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    disabled={!parsedUrl}
                    onClick={() => void handleCopyCommandClick()}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-[15px] font-semibold text-[#09090b] transition-colors hover:bg-[#e4e4e7] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#27272a] disabled:text-[#71717a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {copiedCommand ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Команда скопирована</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>Скопировать команду yt-dlp</span>
                      </>
                    )}
                  </button>

                  {ytDlpCommand && (
                    <pre className="rounded-xl border border-[#27272a] bg-[#09090b] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[#d4d4d8] whitespace-pre-wrap break-all select-all">
                      <code>{ytDlpCommand}</code>
                    </pre>
                  )}

                  <div className="flex items-center justify-between gap-3 border-t border-[#27272a] pt-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Server className="h-4 w-4 shrink-0 text-[#71717a]" aria-hidden="true" />
                      <p className="text-xs leading-snug text-[#a1a1aa]">
                        Для прямого скачивания .wav укажите Backend API URL в настройках.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(true)}
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-[#27272a] bg-[#09090b] px-3.5 text-xs font-medium text-white transition-colors hover:border-[#3f3f46] hover:bg-[#1c1c21] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Настроить
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Queue & History Column */}
          <aside className="lg:col-span-5">
            <QueueHistoryList
              items={history}
              hasBackendConfigured={hasBackendConfigured}
              onClearFinished={handleClearFinished}
              onRemoveItem={handleRemoveItem}
              onCancelDownload={handleCancelDownload}
              onRetryItem={handleRetryItem}
              onSelectUrl={handleSelectHistoryUrl}
            />
          </aside>
        </div>
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        apiUrl={apiUrl}
        onClose={() => setIsSettingsOpen(false)}
        onSaveApiUrl={handleSaveApiUrl}
        isInstalled={isInstalled}
        canInstallPWA={isInstallable}
        isIOS={isIOS}
        onInstallPWA={() => void install()}
        onShowIOSGuide={() => setIsIOSGuideOpen(true)}
      />

      <IOSInstallModal
        isOpen={isIOSGuideOpen}
        onClose={() => setIsIOSGuideOpen(false)}
      />
    </div>
  );
}
