import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { VOXA_LOGO_URL } from '../lib/constants.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'mobile' | 'desktop' | 'auth';
  onToast?: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function PWAInstallButton({
  variant = 'mobile',
  onToast,
}: PWAInstallButtonProps) {
  const { canPromptNatively, isInstalled, isIOS, isIOSSafari, promptInstall } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState<'ios' | 'manual' | null>(
    null
  );

  // Masquer le bouton dès que VOXA est déjà installée en mode standalone
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptNatively) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onToast?.('VOXA est installée sur votre appareil !', 'success');
      }
      return;
    }
    if (isIOS || isIOSSafari) {
      setShowGuideModal('ios');
      return;
    }
    setShowGuideModal('manual');
  };

  const buttonClasses =
    variant === 'mobile'
      ? 'h-[34px] px-2.5 sm:px-3.5 rounded-lg bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,184,255,0.45)] ring-1 ring-white/20 hover:brightness-110 active:scale-95 transition whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'auth'
      ? 'min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-xs font-semibold flex items-center gap-1.5 voxa-glow-btn ring-1 ring-white/20 hover:brightness-110 active:scale-95 transition whitespace-nowrap shrink-0 cursor-pointer'
      : 'h-[34px] px-3.5 rounded-lg bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(0,184,255,0.45)] ring-1 ring-white/20 hover:brightness-110 active:scale-95 transition whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Installer VOXA"
        className={buttonClasses}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Installer VOXA</span>
      </button>

      {/* Guide compact pour iPhone Safari (automatique au clic) */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Installer VOXA sur votre appareil"
          onClick={() => setShowGuideModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#07122B] border border-[#00B8FF]/35 p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={VOXA_LOGO_URL}
                  alt="VOXA"
                  className="w-12 h-12 rounded-2xl voxa-glow-logo shrink-0"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-white leading-tight">
                    Installer VOXA
                  </h3>
                  <p className="text-xs text-sky-300">
                    {showGuideModal === 'ios'
                      ? 'Guide rapide pour iPhone / iPad'
                      : 'Installation en plein écran'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(null)}
                aria-label="Fermer"
                className="min-h-[38px] min-w-[38px] rounded-full hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {showGuideModal === 'ios' ? (
              <div className="space-y-3">
                <p className="rounded-2xl bg-[#0C214D] border border-sky-400/20 px-4 py-3 text-sm font-medium text-white leading-relaxed">
                  Appuyez sur Partager, puis Sur l’écran d’accueil, puis Ajouter.
                </p>
                <ol className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-[#00B8FF]/15 text-[#00B8FF] flex items-center justify-center shrink-0">
                      <Share className="w-4 h-4" />
                    </span>
                    <span>
                      1. Appuyez sur l’icône <strong className="text-white">Partager</strong> dans la barre Safari.
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-[#00B8FF]/15 text-[#00B8FF] flex items-center justify-center shrink-0">
                      <PlusSquare className="w-4 h-4" />
                    </span>
                    <span>
                      2. Faites défiler et choisissez <strong className="text-white">Sur l’écran d’accueil</strong>.
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-[#F5B82E]/15 text-[#F5B82E] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <span>
                      3. Appuyez sur <strong className="text-white">Ajouter</strong> pour ouvrir VOXA en plein écran.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="rounded-2xl bg-[#0C214D] border border-sky-400/20 px-4 py-3 text-xs text-slate-200 leading-relaxed flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#00B8FF] shrink-0 mt-0.5" />
                  <span>
                    Ouvrez le menu de votre navigateur (⋮) puis sélectionnez{' '}
                    <strong className="text-white">Installer l’application</strong>{' '}
                    ou{' '}
                    <strong className="text-white">Ajouter à l’écran d’accueil</strong>.
                  </span>
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Sur Android (Chrome, Edge, Samsung Internet), la fenêtre native d’installation apparaît directement dès que le navigateur détecte le site principal en HTTPS.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(null)}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-sm font-semibold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
