import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-[65] px-4 py-2 rounded-full bg-amber-500/95 text-[#03091A] text-xs font-semibold shadow-2xl flex items-center gap-2 whitespace-nowrap"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode hors ligne — Ressources essentielles actives</span>
    </div>
  );
}
