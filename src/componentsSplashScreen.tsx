import { useEffect } from 'react';
import { Crown } from 'lucide-react';
import { VOXA_CREATOR_TAGLINE, VOXA_LOGO_URL } from '../lib/constants.ts';

interface SplashScreenProps {
  onFinish: () => void;
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  useEffect(() => {
    const timer = setTimeout(onFinish, 2100);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 overflow-hidden bg-[#03091A]"
      role="status"
      aria-label="Démarrage de VOXA"
    >
      {/* Subtle deep-blue radial ambient illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(0, 148, 255, 0.24) 0%, rgba(12, 34, 96, 0.14) 36%, rgba(3, 9, 26, 0) 70%)',
        }}
      />

      {/* Top spacer */}
      <div className="h-6" aria-hidden="true" />

      {/* Center animated logo & brand title */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center mb-7">
          {/* Orbital ring */}
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-full border border-sky-400/20 animate-voxa-orbit"
          >
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#00B8FF]" />
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#F5B82E]" />
          </div>
          <div
            aria-hidden="true"
            className="absolute -inset-12 rounded-full border border-blue-500/10"
          />

          <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-[2rem] overflow-hidden voxa-glow-logo animate-voxa-float bg-[#061538]">
            <img
              src={VOXA_LOGO_URL}
              alt="VOXA - Connectés. Partout."
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white animate-voxa-fade-up">
          VOXA
        </h1>
        <p className="mt-2 text-base sm:text-lg font-medium tracking-wide text-sky-300/90 animate-voxa-fade-up">
          Connectés. Partout.
        </p>

        {/* Smooth neon progress bar */}
        <div className="mt-8 w-44 h-[3px] rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-[#1D6BFF] via-[#00B8FF] to-[#F5B82E] animate-voxa-progress" />
        </div>
      </div>

      {/* Permanent official creator attribution at bottom of splash screen */}
      <footer className="relative z-10 flex items-center gap-2 text-center text-xs sm:text-sm text-slate-300/90 tracking-wide">
        <Crown className="w-4 h-4 text-[#F5B82E] shrink-0" aria-hidden="true" />
        <span className="font-medium">{VOXA_CREATOR_TAGLINE}</span>
      </footer>
    </div>
  );
}
