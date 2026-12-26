import { useState } from 'react';
import { Delete, Lock, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';

interface PinVaultModalProps {
  mode: 'unlock' | 'setup';
  onClose: () => void;
  onSuccess: () => void;
}

export function PinVaultModal({ mode, onClose, onSuccess }: PinVaultModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submitPin = async (candidate: string) => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'setup') {
        await apiRequest('/api/vault/set-pin', {
          method: 'POST',
          body: JSON.stringify({ pin: candidate }),
        });
      } else {
        await apiRequest('/api/vault/verify-pin', {
          method: 'POST',
          body: JSON.stringify({ pin: candidate }),
        });
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code PIN invalide.');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const pressDigit = (d: string) => {
    if (loading || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const backspace = () => {
    setPin((p) => p.slice(0, -1));
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Coffre-fort secret VOXA"
    >
      <div className="w-full max-w-sm rounded-3xl bg-[#07122B] border border-sky-400/25 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#00B8FF]/15 border border-[#00B8FF]/30 flex items-center justify-center text-[#00B8FF]">
              {mode === 'setup' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                {mode === 'setup' ? 'Créer un code PIN' : 'Coffre-fort secret'}
              </h3>
              <p className="text-xs text-slate-400">
                {mode === 'setup'
                  ? 'Choisissez 4 chiffres pour verrouiller vos échanges privés.'
                  : 'Saisissez votre code PIN à 4 chiffres.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 PIN indicators */}
        <div className="flex items-center justify-center gap-4 py-4">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full transition-all ${
                  filled
                    ? 'bg-[#00B8FF] scale-110 shadow-[0_0_12px_rgba(0,184,255,0.8)]'
                    : 'bg-white/15 border border-sky-400/30'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="text-center text-xs text-rose-300 mb-3">{error}</p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5 mt-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressDigit(d)}
              className="h-14 rounded-2xl bg-[#0B1B3D] hover:bg-[#122959] border border-sky-400/12 font-mono text-xl font-semibold text-white active:scale-95 transition-all cursor-pointer tabular-nums"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError(null);
            }}
            className="h-14 rounded-2xl bg-[#0B1B3D]/60 hover:bg-[#122959] text-xs font-medium text-slate-300 cursor-pointer"
          >
            Effacer
          </button>
          <button
            type="button"
            onClick={() => pressDigit('0')}
            className="h-14 rounded-2xl bg-[#0B1B3D] hover:bg-[#122959] border border-sky-400/12 font-mono text-xl font-semibold text-white active:scale-95 transition-all cursor-pointer tabular-nums"
          >
            0
          </button>
          <button
            type="button"
            onClick={backspace}
            aria-label="Supprimer le dernier chiffre"
            className="h-14 rounded-2xl bg-[#0B1B3D]/60 hover:bg-[#122959] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
