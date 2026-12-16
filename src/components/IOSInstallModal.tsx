import { useEffect } from 'react';
import { PlusSquare, Share, X } from 'lucide-react';

interface IOSInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function IOSInstallModal({ isOpen, onClose }: IOSInstallModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        className="w-full max-w-sm rounded-t-3xl border border-[#27272a] bg-[#141417] px-5 pt-3 pb-safe-modal sm:rounded-2xl sm:p-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#3f3f46] sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <h2 id="ios-install-title" className="text-[17px] font-semibold text-white">
            Установить на iPhone
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть инструкцию"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#a1a1aa] hover:bg-[#27272a] hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-4 space-y-3 text-sm text-[#d4d4d8]">
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#27272a] bg-[#09090b] text-white">
              <Share className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="pt-0.5 leading-snug">
              Нажмите кнопку <strong className="font-semibold text-white">«Поделиться»</strong> в нижней панели Safari.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#27272a] bg-[#09090b] text-white">
              <PlusSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="pt-0.5 leading-snug">
              Выберите пункт <strong className="font-semibold text-white">«На экран «Домой»»</strong> и подтвердите добавление.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-[#09090b] transition-colors hover:bg-[#e4e4e7]"
        >
          Понятно
        </button>
      </div>
    </div>
  );
}
