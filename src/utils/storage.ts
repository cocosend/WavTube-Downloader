import type { DownloadHistoryItem, WavQualityPreset } from '../types/audio';
import { normalizeApiUrl } from './download';

const STORAGE_KEYS = {
  API_URL: 'wavepull_backend_api_url',
  HISTORY: 'wavepull_download_history',
  QUALITY: 'wavepull_quality_preset',
} as const;

const MAX_HISTORY_ITEMS = 50;

export function getDefaultEnvApiUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL;
  return typeof envUrl === 'string' ? normalizeApiUrl(envUrl) : '';
}

export function loadBackendApiUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.API_URL);
    if (saved !== null) {
      return normalizeApiUrl(saved);
    }
  } catch {
    // Ignore storage access errors in restricted modes
  }
  return getDefaultEnvApiUrl();
}

export function saveBackendApiUrl(url: string): string {
  const normalized = normalizeApiUrl(url);
  try {
    window.localStorage.setItem(STORAGE_KEYS.API_URL, normalized);
  } catch {
    // Ignore storage write errors
  }
  return normalized;
}

export function loadQualityPresetId(): WavQualityPreset['id'] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.QUALITY);
    if (saved === '16-44' || saved === '24-48') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return '16-44';
}

export function saveQualityPresetId(id: WavQualityPreset['id']): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.QUALITY, id);
  } catch {
    // Ignore storage write errors
  }
}

export function loadDownloadHistory(): DownloadHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is DownloadHistoryItem => {
        return (
          typeof item === 'object' &&
          item !== null &&
          typeof (item as DownloadHistoryItem).id === 'string' &&
          typeof (item as DownloadHistoryItem).url === 'string' &&
          typeof (item as DownloadHistoryItem).title === 'string'
        );
      })
      .map((item): DownloadHistoryItem =>
        // Any download interrupted by a page reload becomes an error state
        item.status === 'downloading'
          ? { ...item, status: 'error' as const, errorMessage: 'Загрузка прервана' }
          : item
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveDownloadHistory(items: DownloadHistoryItem[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.HISTORY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore storage write errors
  }
}
