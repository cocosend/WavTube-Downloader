import { useEffect, useState } from 'react';
import { Music2 } from 'lucide-react';
import type { ParsedYouTubeUrl, TrackMetadata } from '../types/audio';
import { getFallbackThumbnailUrl, isValidHttpsImageUrl } from '../utils/youtube';

interface TrackPreviewCardProps {
  parsedUrl: ParsedYouTubeUrl;
  metadata: TrackMetadata | null;
  isLoading: boolean;
  error: string | null;
}

export function TrackPreviewCard({
  parsedUrl,
  metadata,
  isLoading,
  error,
}: TrackPreviewCardProps) {
  const [imageStage, setImageStage] = useState<'primary' | 'fallback' | 'broken'>('primary');

  const primaryThumb = isValidHttpsImageUrl(metadata?.thumbnailUrl)
    ? metadata.thumbnailUrl
    : getFallbackThumbnailUrl(parsedUrl.videoId);

  useEffect(() => {
    setImageStage('primary');
  }, [parsedUrl.videoId, primaryThumb]);

  const activeImageSrc =
    imageStage === 'primary'
      ? primaryThumb
      : imageStage === 'fallback'
        ? getFallbackThumbnailUrl(parsedUrl.videoId)
        : null;

  const sourceLabel = parsedUrl.source === 'youtube-music' ? 'YouTube Music' : 'YouTube';

  if (isLoading) {
    return (
      <div
        aria-live="polite"
        aria-busy="true"
        className="flex items-center gap-3 rounded-xl border border-[#27272a] bg-[#09090b] p-3"
      >
        <div className="h-14 w-24 shrink-0 rounded-lg bg-[#27272a]/70" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-4 w-3/4 rounded bg-[#27272a]/80" />
          <div className="h-3.5 w-1/2 rounded bg-[#27272a]/60" />
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="track-preview-card"
      className="flex items-center gap-3 rounded-xl border border-[#27272a] bg-[#09090b] p-3"
    >
      <div className="relative flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#27272a] bg-[#141417] sm:h-16 sm:w-28">
        {activeImageSrc ? (
          <img
            src={activeImageSrc}
            alt={metadata ? `Обложка: ${metadata.title}` : `Обложка видео ${parsedUrl.videoId}`}
            referrerPolicy="no-referrer"
            onError={() => {
              if (imageStage === 'primary' && primaryThumb !== getFallbackThumbnailUrl(parsedUrl.videoId)) {
                setImageStage('fallback');
              } else {
                setImageStage('broken');
              }
            }}
            className="h-full w-full object-cover"
          />
        ) : (
          <Music2 className="h-6 w-6 text-[#71717a]" aria-hidden="true" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[15px] font-medium leading-snug text-white">
          {metadata?.title || 'Трек готов к загрузке'}
        </p>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#a1a1aa]">
          {metadata?.authorName ? (
            <span className="truncate">{metadata.authorName}</span>
          ) : (
            <span className="font-mono text-xs text-[#71717a]">{parsedUrl.videoId}</span>
          )}
          <span aria-hidden="true" className="text-[#52525b]">
            ·
          </span>
          <span className="shrink-0 text-[#71717a]">{sourceLabel}</span>
        </div>

        {error && (
          <p className="mt-1 text-xs text-[#71717a]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
