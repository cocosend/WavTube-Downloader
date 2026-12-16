import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#27272a] bg-[#141417] px-4 py-2 text-center text-xs text-amber-300"
    >
      <div className="mx-auto flex max-w-5xl items-center justify-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Нет подключения к сети — доступна локальная история и копирование команд</span>
      </div>
    </div>
  );
}
