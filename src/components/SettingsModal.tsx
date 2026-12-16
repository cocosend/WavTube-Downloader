import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, Share, X, XCircle } from 'lucide-react';
import type { BackendHealthStatus } from '../types/audio';
import { normalizeApiUrl } from '../utils/download';

interface SettingsModalProps {
  isOpen: boolean;
  apiUrl: string;
  onClose: () => void;
  onSaveApiUrl: (url: string) => void;
  isInstalled: boolean;
  canInstallPWA: boolean;
  isIOS: boolean;
  onInstallPWA: () => void;
  onShowIOSGuide: () => void;
}

export function SettingsModal({
  isOpen,
  apiUrl,
  onClose,
  onSaveApiUrl,
  isInstalled,
  canInstallPWA,
  isIOS,
  onInstallPWA,
  onShowIOSGuide,
}: SettingsModalProps) {
  const [draftUrl, setDraftUrl] = useState(apiUrl);
  const [healthStatus, setHealthStatus] = useState<BackendHealthStatus>('idle');
  const [healthDetail, setHealthDetail] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftUrl(apiUrl);
      setHealthStatus('idle');
      setHealthDetail('');
      setValidationError('');
    }
  }, [isOpen, apiUrl]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCheckConnection = async () => {
    const trimmed = draftUrl.trim();
    if (!trimmed) {
      setValidationError('Укажите адрес бэкенда перед проверкой');
      setHealthStatus('idle');
      setHealthDetail('');
      return;
    }

    const normalized = normalizeApiUrl(trimmed);
    if (!normalized) {
      setValidationError('Некорректный URL. Используйте формат https://example.com');
      setHealthStatus('idle');
      setHealthDetail('');
      return;
    }

    setValidationError('');
    setHealthStatus('checking');
    setHealthDetail('');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    const startedAt = performance.now();

    try {
      const response = await fetch(`${normalized}/api/health`, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const elapsedMs = Math.round(performance.now() - startedAt);

      if (!response.ok) {
        setHealthStatus('offline');
        setHealthDetail(`HTTP ${response.status}`);
        return;
      }

      const data = (await response.json().catch(() => null)) as { status?: string } | null;
      if (data && data.status === 'ok') {
        setHealthStatus('online');
        setHealthDetail(`${elapsedMs} мс`);
      } else {
        setHealthStatus('offline');
        setHealthDetail('Неверный ответ /api/health');
      }
    } catch (err) {
      setHealthStatus('offline');
      if (err instanceof DOMException && err.name === 'AbortError') {
        setHealthDetail('Превышено время ожидания');
      } else {
        setHealthDetail('Нет ответа или ошибка CORS');
      }
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draftUrl.trim();

    if (!trimmed) {
      onSaveApiUrl('');
      onClose();
      return;
    }

    const normalized = normalizeApiUrl(trimmed);
    if (!normalized) {
      setValidationError('Некорректный URL. Используйте http:// или https://');
      inputRef.current?.focus();
      return;
    }

    onSaveApiUrl(normalized);
    onClose();
  };

  const handleReset = () => {
    setDraftUrl('');
    setHealthStatus('idle');
    setHealthDetail('');
    setValidationError('');
    onSaveApiUrl('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-md rounded-t-3xl border border-[#27272a] bg-[#141417] px-5 pt-3 pb-safe-modal sm:rounded-2xl sm:p-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#3f3f46] sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <h2 id="settings-modal-title" className="text-[17px] font-semibold text-white">
            Настройки
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#a1a1aa] transition-colors hover:bg-[#27272a] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="backend-api-url"
              className="block text-[13px] font-medium text-[#d4d4d8]"
            >
              Backend API URL
            </label>
            <input
              ref={inputRef}
              id="backend-api-url"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={draftUrl}
              onChange={(event) => {
                setDraftUrl(event.target.value);
                setValidationError('');
                if (healthStatus !== 'idle') {
                  setHealthStatus('idle');
                  setHealthDetail('');
                }
              }}
              placeholder="https://wav-api.example.com"
              className="h-12 w-full rounded-xl border border-[#27272a] bg-[#09090b] px-3.5 font-mono text-sm text-white placeholder-[#52525b] transition-colors focus:border-white focus:outline-none"
            />
            {validationError ? (
              <p className="text-xs text-red-400">{validationError}</p>
            ) : (
              <p className="text-xs leading-relaxed text-[#71717a]">
                Укажите адрес собственного сервера из папки <code className="text-[#a1a1aa]">backend/</code>. Если поле пустое, приложение работает в режиме команды <code className="text-[#a1a1aa]">yt-dlp</code>.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#27272a] bg-[#09090b] p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#71717a]">Статус соединения</p>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                {healthStatus === 'idle' && (
                  <span className="text-[#a1a1aa]">Не проверено</span>
                )}
                {healthStatus === 'checking' && (
                  <span className="text-[#d4d4d8]">Проверка…</span>
                )}
                {healthStatus === 'online' && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Online</span>
                  </span>
                )}
                {healthStatus === 'offline' && (
                  <span className="inline-flex items-center gap-1.5 text-red-400">
                    <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Offline</span>
                  </span>
                )}
              </div>
              {healthDetail && (
                <p className="mt-0.5 truncate text-xs text-[#71717a] tabular-nums">
                  {healthDetail}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleCheckConnection}
              disabled={healthStatus === 'checking'}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#141417] px-3.5 text-xs font-medium text-white transition-colors hover:border-[#3f3f46] hover:bg-[#1c1c21] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${healthStatus === 'checking' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Проверить</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            {apiUrl && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#27272a] bg-[#09090b] px-4 text-sm font-medium text-[#a1a1aa] transition-colors hover:border-[#3f3f46] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
              >
                Сбросить
              </button>
            )}
            <button
              type="submit"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-[#09090b] transition-colors hover:bg-[#e4e4e7] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
            >
              Сохранить
            </button>
          </div>
        </form>

        {!isInstalled && (canInstallPWA || isIOS) && (
          <div className="mt-5 border-t border-[#27272a] pt-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-white">Установка как приложение (PWA)</p>
                <p className="mt-0.5 text-xs text-[#71717a]">
                  Запуск на весь экран без адресной строки
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (canInstallPWA) {
                    onInstallPWA();
                  } else {
                    onShowIOSGuide();
                  }
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 text-xs font-medium text-white transition-colors hover:border-[#3f3f46] whitespace-nowrap shrink-0"
              >
                <Share className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Инструкция</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
