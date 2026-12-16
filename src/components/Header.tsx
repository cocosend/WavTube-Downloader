import { Download, Settings, Share } from 'lucide-react';

interface HeaderProps {
  onOpenSettings: () => void;
  hasBackendConfigured: boolean;
  canInstallPWA: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  onInstallPWA: () => void;
  onShowIOSGuide: () => void;
}

export function Header({
  onOpenSettings,
  hasBackendConfigured,
  canInstallPWA,
  isIOS,
  isInstalled,
  onInstallPWA,
  onShowIOSGuide,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#27272a] bg-[#09090b]/95 backdrop-blur-md safe-top">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 shrink-0 text-white"
          >
            <rect x="2" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" />
            <rect x="6.5" y="5" width="2.5" height="14" rx="1.25" fill="currentColor" />
            <rect x="11" y="2.5" width="2.5" height="19" rx="1.25" fill="currentColor" />
            <rect x="15.5" y="6" width="2.5" height="12" rx="1.25" fill="currentColor" />
            <rect x="20" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" />
          </svg>
          <span className="text-[17px] font-semibold tracking-[-0.02em] text-white whitespace-nowrap shrink-0">
            WavePull
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isInstalled && canInstallPWA && (
            <button
              type="button"
              onClick={onInstallPWA}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#27272a] bg-[#141417] px-3.5 text-sm font-medium text-white transition-colors hover:border-[#3f3f46] hover:bg-[#1c1c21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Установить</span>
            </button>
          )}

          {!isInstalled && !canInstallPWA && isIOS && (
            <button
              type="button"
              onClick={onShowIOSGuide}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#27272a] bg-[#141417] px-3.5 text-sm font-medium text-white transition-colors hover:border-[#3f3f46] hover:bg-[#1c1c21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <Share className="h-4 w-4" aria-hidden="true" />
              <span>На экран</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Настройки сервера"
            className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#27272a] bg-[#141417] text-[#e4e4e7] transition-colors hover:border-[#3f3f46] hover:text-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
            {hasBackendConfigured && (
              <span
                className="sr-only"
              >
                Сервер настроен
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
