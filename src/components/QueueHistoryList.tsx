import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Music2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { DownloadHistoryItem } from '../types/audio';
import { formatFileSize, formatTimestamp } from '../utils/download';
import { isValidHttpsImageUrl } from '../utils/youtube';

interface QueueHistoryListProps {
  items: DownloadHistoryItem[];
  hasBackendConfigured: boolean;
  onClearFinished: () => void;
  onRemoveItem: (id: string) => void;
  onCancelDownload: (id: string) => void;
  onRetryItem: (item: DownloadHistoryItem) => void;
  onSelectUrl: (url: string) => void;
}

function HistoryThumbnail({ item }: { item: DownloadHistoryItem }) {
  const [failed, setFailed] = useState(false);
  const src = !failed && isValidHttpsImageUrl(item.thumbnailUrl) ? item.thumbnailUrl : null;

  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#27272a] bg-[#09090b]">
      {src ? (
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Music2 className="h-4 w-4 text-[#71717a]" aria-hidden="true" />
      )}
    </div>
  );
}

export function QueueHistoryList({
  items,
  hasBackendConfigured,
  onClearFinished,
  onRemoveItem,
  onCancelDownload,
  onRetryItem,
  onSelectUrl,
}: QueueHistoryListProps) {
  const hasClearable = items.some((item) => item.status !== 'downloading');
  const activeCount = items.filter((item) => item.status === 'downloading').length;

  return (
    <section aria-labelledby="history-heading" className="flex flex-col">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 id="history-heading" className="text-[15px] font-semibold tracking-tight text-white">
            Очередь и история
          </h2>
          {items.length > 0 && (
            <span className="font-mono text-xs text-[#71717a] tabular-nums">
              {activeCount > 0 ? `${activeCount} в работе · ` : ''}
              {items.length}
            </span>
          )}
        </div>

        {hasClearable && (
          <button
            type="button"
            onClick={onClearFinished}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium text-[#a1a1aa] transition-colors hover:bg-[#141417] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Очистить</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div
          data-testid="empty-history"
          className="rounded-2xl border border-[#27272a] bg-[#141417] px-5 py-8 text-center"
        >
          <p className="text-sm font-medium text-[#d4d4d8]">История загрузок пуста</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[#71717a]">
            Скачанные WAV-файлы и скопированные команды появятся здесь и сохранятся на устройстве.
          </p>
        </div>
      ) : (
        <ul
          data-testid="history-list"
          className="divide-y divide-[#27272a] overflow-hidden rounded-2xl border border-[#27272a] bg-[#141417]"
        >
          {items.map((item) => {
            const qualityText = `${item.bitDepth}-bit / ${item.sampleRate === 48000 ? '48' : '44.1'} kHz`;
            const sizeText = formatFileSize(item.fileSizeBytes);

            return (
              <li key={item.id} className="p-3.5 transition-colors hover:bg-[#18181c]">
                <div className="flex items-start gap-3">
                  <HistoryThumbnail item={item} />

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectUrl(item.url)}
                      className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
                      title="Подставить ссылку в поле ввода"
                    >
                      <p className="truncate text-sm font-medium text-white hover:underline">
                        {item.title}
                      </p>
                    </button>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#71717a] tabular-nums">
                      {item.authorName && (
                        <>
                          <span className="max-w-[140px] truncate text-[#a1a1aa]">
                            {item.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-mono">{qualityText}</span>
                      {sizeText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{sizeText}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatTimestamp(item.createdAt)}</span>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      {item.status === 'downloading' && (
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#27272a]">
                            <div className="h-full w-1/2 rounded-full bg-white animate-pulse" />
                          </div>
                          <span className="text-xs font-medium text-[#d4d4d8] whitespace-nowrap">
                            Конвертация…
                          </span>
                        </div>
                      )}

                      {item.status === 'completed' && (
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {item.fileName ? `Готово · ${item.fileName}` : 'Скачано'}
                          </span>
                        </span>
                      )}

                      {item.status === 'copied' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d4d4d8]">
                          <Copy className="h-3.5 w-3.5 shrink-0 text-[#a1a1aa]" aria-hidden="true" />
                          <span>Команда yt-dlp скопирована</span>
                        </span>
                      )}

                      {item.status === 'error' && (
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-red-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {item.errorMessage || 'Ошибка загрузки'}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {item.status === 'downloading' ? (
                      <button
                        type="button"
                        onClick={() => onCancelDownload(item.id)}
                        aria-label={`Отменить загрузку «${item.title}»`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#a1a1aa] transition-colors hover:bg-[#27272a] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <>
                        {item.status === 'error' && hasBackendConfigured && (
                          <button
                            type="button"
                            onClick={() => onRetryItem(item)}
                            aria-label={`Повторить загрузку «${item.title}»`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#a1a1aa] transition-colors hover:bg-[#27272a] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Удалить «${item.title}» из истории`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#71717a] transition-colors hover:bg-[#27272a] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
