import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  KeyRound,
  Mail,
  ShieldCheck,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { apiRequest, setStoredToken } from '../lib/api.ts';
import { VOXA_CREATOR_TAGLINE, VOXA_LOGO_URL } from '../lib/constants.ts';
import type { UserProfile } from '../types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface AuthScreenProps {
  onAuthenticated: (token: string, user: UserProfile) => void;
}

type AuthMode = 'login' | 'signup';
type Step = 'form' | 'otp';

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('fondateur@voxa.app');
  const [displayName, setDisplayName] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const { isIOSSafari, isInstalled } = usePWAInstall();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => inputRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setServerMessage(null);
    setStep('form');
    setDigits(['', '', '', '', '', '']);
    if (next === 'signup' && email === 'fondateur@voxa.app') {
      setEmail('');
    } else if (next === 'login' && !email) {
      setEmail('fondateur@voxa.app');
    }
  };

  const requestCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setServerMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Veuillez renseigner votre adresse e-mail.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        email: string;
        deliveryMode: 'email' | 'in-app';
        previewCode?: string;
        message: string;
      }>('/api/auth/request-code', {
        method: 'POST',
        body: JSON.stringify({
          email: trimmed,
          mode,
          displayName: mode === 'signup' ? displayName.trim() : undefined,
        }),
      });
      setPreviewCode(res.previewCode || null);
      setServerMessage(res.message);
      setDigits(['', '', '', '', '', '']);
      setStep('otp');
      setResendCooldown(20);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’envoyer le code.');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (codeOverride?: string) => {
    const code = (codeOverride ?? digits.join('')).replace(/\D/g, '');
    if (code.length !== 6) {
      setError('Saisissez les 6 chiffres du code de confirmation.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/verify-code',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), code }),
        }
      );
      setStoredToken(res.token);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code de confirmation invalide.');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6; i++) {
        next[i] = clean[i] || '';
      }
      setDigits(next);
      const joined = next.join('');
      const lastIdx = Math.min(5, clean.length - 1);
      inputRefs.current[lastIdx]?.focus();
      if (joined.length === 6) {
        void verifyCode(joined);
      }
      return;
    }
    const next = [...digits];
    next[index] = clean[0];
    setDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 6) {
      void verifyCode(joined);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const fillPreviewCode = () => {
    if (!previewCode || previewCode.length !== 6) return;
    const arr = previewCode.split('');
    setDigits(arr);
    void verifyCode(previewCode);
  };

  return (
    <div className="min-h-dvh w-full flex flex-col justify-between bg-[#03091A] text-slate-100 relative overflow-hidden">
      {/* Subtle midnight radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 25% 15%, rgba(0, 184, 255, 0.16) 0%, transparent 50%), radial-gradient(ellipse at 80% 80%, rgba(29, 107, 255, 0.14) 0%, transparent 55%)',
        }}
      />

      {/* Top Navigation Bar with Logo, VOXA title, and prominent Installer VOXA button */}
      <header className="sticky top-0 z-30 h-[56px] w-full shrink-0 px-3 sm:px-6 flex items-center justify-between gap-2 border-b border-sky-400/15 bg-[#050E24]/92 backdrop-blur-md pt-safe">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <img
            src={VOXA_LOGO_URL}
            alt="VOXA"
            className="w-8 h-8 rounded-lg voxa-glow-logo shrink-0"
          />
          <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
            VOXA
          </span>
          <PWAInstallButton variant="mobile" />
        </div>
        <span className="hidden sm:inline text-xs text-sky-300/85 font-medium whitespace-nowrap shrink-0">
          Connectés. Partout.
        </span>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left brand showcase on desktop, compact centered hero on mobile */}
        <section className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left">
          <div className="w-24 h-24 sm:w-28 sm:h-28 lg:w-36 lg:h-36 rounded-[1.8rem] overflow-hidden voxa-glow-logo mb-5 bg-[#061538]">
            <img
              src={VOXA_LOGO_URL}
              alt="VOXA - Connectés. Partout."
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
            VOXA
          </h1>
          <p className="mt-1.5 text-base sm:text-lg text-sky-300 font-medium">
            Connectés. Partout.
          </p>
          {isIOSSafari && !isInstalled && (
            <p className="mt-3 max-w-md rounded-xl bg-[#092152] border border-[#00B8FF]/30 px-3.5 py-2 text-xs text-sky-100 leading-relaxed">
              iPhone : Appuyez sur <strong>Partager</strong>, puis{' '}
              <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.
            </p>
          )}
          <p className="hidden lg:block mt-5 max-w-md text-sm sm:text-base text-slate-300 leading-relaxed">
            Discussions chiffrées en temps réel, coffre-fort verrouillé par PIN, traduction
            instantanée en 6 langues, actus et réels HD, appels vidéo avec partage d’écran et
            chaînes publiques — tout au même endroit.
          </p>

          <div className="hidden lg:flex flex-col gap-3 mt-7 text-sm text-slate-300">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-[#00B8FF] shrink-0" />
              <span>Connexion instantanée par code à 6 chiffres dans l’application</span>
            </div>
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#F5B82E] shrink-0" />
              <span>Aucune redirection externe · Interface responsive plein écran</span>
            </div>
          </div>
        </section>

        {/* Right authentication card */}
        <section className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="rounded-3xl bg-[#07122B]/90 border border-sky-400/18 p-6 sm:p-8 shadow-2xl shadow-black/50 backdrop-blur-md">
            {/* Clearly separated mode buttons: Se connecter / Créer un compte */}
            <div
              className="grid grid-cols-2 gap-2.5 mb-6"
              role="group"
              aria-label="Choisir le mode d'authentification"
            >
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white voxa-glow-btn'
                    : 'bg-[#0C1D42] text-slate-300 border border-sky-400/15 hover:text-white hover:border-sky-400/35'
                }`}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Se connecter</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white voxa-glow-btn'
                    : 'bg-[#0C1D42] text-slate-300 border border-sky-400/15 hover:text-white hover:border-sky-400/35'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Créer un compte</span>
              </button>
            </div>

            {step === 'form' ? (
              <form onSubmit={requestCode} className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    {mode === 'login' ? 'Bon retour sur VOXA' : 'Rejoindre VOXA'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {mode === 'login'
                      ? 'Recevez votre code de confirmation à 6 chiffres directement ici.'
                      : 'Créez votre profil personnel en moins de 30 secondes.'}
                  </p>
                </div>

                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="voxa-name"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Nom complet
                    </label>
                    <input
                      id="voxa-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ex. Fatoumata Camara"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#040D24] border border-sky-400/20 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00B8FF] focus:ring-2 focus:ring-[#00B8FF]/25 text-sm"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="voxa-email"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="voxa-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@exemple.com"
                      className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#040D24] border border-sky-400/20 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00B8FF] focus:ring-2 focus:ring-[#00B8FF]/25 text-sm"
                    />
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl bg-rose-500/12 border border-rose-400/30 px-3.5 py-2.5 text-xs text-rose-200">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] hover:brightness-110 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all voxa-glow-btn cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {loading
                      ? 'Envoi du code...'
                      : 'Recevoir le code à 6 chiffres'}
                  </span>
                </button>

                {mode === 'login' && (
                  <p className="text-center text-xs text-slate-400 pt-1">
                    Compte démo fondateur pré-rempli :{' '}
                    <span className="text-sky-300 font-mono">fondateur@voxa.app</span>
                  </p>
                )}
              </form>
            ) : (
              <div className="space-y-5">
                <button
                  type="button"
                  onClick={() => {
                    setStep('form');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Modifier l’adresse e-mail</span>
                </button>

                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Code de confirmation
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {serverMessage ||
                      `Saisissez le code à 6 chiffres envoyé à ${email}.`}
                  </p>
                </div>

                {previewCode && (
                  <div className="rounded-2xl bg-[#0B224D] border border-[#00B8FF]/35 px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-sky-200/80">
                        Boîte mail intégrée VOXA
                      </p>
                      <p className="font-mono text-xl font-bold tracking-[0.28em] text-[#F5B82E] tabular-nums mt-0.5">
                        {previewCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={fillPreviewCode}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#00B8FF]/18 hover:bg-[#00B8FF]/30 border border-[#00B8FF]/40 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                    >
                      Valider ce code
                    </button>
                  </div>
                )}

                {/* 6-digit in-app OTP input boxes */}
                <div
                  className="grid grid-cols-6 gap-2 sm:gap-2.5"
                  aria-label="Saisie du code à 6 chiffres"
                >
                  {digits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        inputRefs.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={d}
                      onChange={(e) => handleDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(i, e)}
                      aria-label={`Chiffre ${i + 1}`}
                      className="h-12 sm:h-14 w-full text-center font-mono text-xl font-bold rounded-xl bg-[#040D24] border border-sky-400/25 text-white focus:outline-none focus:border-[#00B8FF] focus:ring-2 focus:ring-[#00B8FF]/30 tabular-nums"
                    />
                  ))}
                </div>

                {error && (
                  <div className="rounded-xl bg-rose-500/12 border border-rose-400/30 px-3.5 py-2.5 text-xs text-rose-200">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={loading || digits.join('').length !== 6}
                  onClick={() => void verifyCode()}
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] hover:brightness-110 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all voxa-glow-btn cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {loading ? 'Vérification...' : 'Confirmer et entrer'}
                  </span>
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={() => void requestCode()}
                    className="text-xs text-slate-400 hover:text-sky-300 disabled:opacity-50 cursor-pointer"
                  >
                    {resendCooldown > 0
                      ? `Renvoyer un code dans ${resendCooldown} s`
                      : 'Renvoyer un nouveau code'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Permanent official attribution at bottom of login/signup screen */}
      <footer className="relative z-10 py-5 px-4 border-t border-sky-400/10 text-center">
        <div className="inline-flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-300">
          <Crown className="w-4 h-4 text-[#F5B82E] shrink-0" aria-hidden="true" />
          <span className="font-medium">{VOXA_CREATOR_TAGLINE}</span>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
