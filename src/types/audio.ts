export type WavBitDepth = 16 | 24;
export type WavSampleRate = 44100 | 48000;

export interface WavQualityPreset {
  id: '16-44' | '24-48';
  label: string;
  shortLabel: string;
  description: string;
  bitDepth: WavBitDepth;
  sampleRate: WavSampleRate;
}

export const WAV_QUALITY_PRESETS: readonly WavQualityPreset[] = [
  {
    id: '16-44',
    label: '16-bit / 44.1 kHz',
    shortLabel: '16-bit · 44.1 kHz',
    description: 'Стандарт CD',
    bitDepth: 16,
    sampleRate: 44100,
  },
  {
    id: '24-48',
    label: '24-bit / 48 kHz',
    shortLabel: '24-bit · 48 kHz',
    description: 'Студийный PCM',
    bitDepth: 24,
    sampleRate: 48000,
  },
] as const;

export type TrackSource = 'youtube' | 'youtube-music';

export interface ParsedYouTubeUrl {
  videoId: string;
  cleanUrl: string;
  canonicalWatchUrl: string;
  source: TrackSource;
  strippedTracking: boolean;
  removedParams: string[];
}

export interface TrackMetadata {
  title: string;
  authorName: string;
  thumbnailUrl: string;
  providerName: string;
}

export type QueueItemStatus = 'downloading' | 'completed' | 'copied' | 'error';

export interface DownloadHistoryItem {
  id: string;
  videoId: string;
  url: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  source: TrackSource;
  bitDepth: WavBitDepth;
  sampleRate: WavSampleRate;
  status: QueueItemStatus;
  fileName?: string;
  fileSizeBytes?: number;
  errorMessage?: string;
  createdAt: number;
}

export type BackendHealthStatus = 'idle' | 'checking' | 'online' | 'offline';
