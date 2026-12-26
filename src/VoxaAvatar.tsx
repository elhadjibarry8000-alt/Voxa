import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';

interface VoxaAvatarProps {
  src: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  verified?: boolean;
  isOnline?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<VoxaAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function VoxaAvatar({
  src,
  name,
  size = 'md',
  verified,
  isOnline,
  className = '',
}: VoxaAvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'V';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden ring-1 ring-sky-400/25 bg-gradient-to-br from-[#0F2A61] to-[#06132E] flex items-center justify-center font-semibold text-sky-100 select-none`}
      >
        {!failed && src ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>
      {isOnline && (
        <span
          aria-label="En ligne"
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-cyan-400 ring-2 ring-[#03091A]"
        />
      )}
      {verified && !isOnline && size !== 'xs' && (
        <span
          title="Compte vérifié"
          className="absolute -bottom-0.5 -right-0.5 rounded-full bg-[#03091A] p-[1px]"
        >
          <BadgeCheck className="w-3.5 h-3.5 text-[#F5B82E]" />
        </span>
      )}
    </div>
  );
}

export function VerifiedSeal({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <BadgeCheck
      className={
        size === 'md'
          ? 'w-5 h-5 text-[#F5B82E] shrink-0'
          : 'w-4 h-4 text-[#00B8FF] shrink-0'
      }
      aria-label="Vérifié"
    />
  );
}
