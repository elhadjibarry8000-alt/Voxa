import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { formatDuration } from '../lib/constants.ts';
import type { ActiveCallSession } from '../types.ts';
import { VerifiedSeal, VoxaAvatar } from './VoxaAvatar.tsx';

interface CallOverlayProps {
  session: ActiveCallSession;
  onEndCall: () => void;
  onToast: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function CallOverlay({ session, onEndCall, onToast }: CallOverlayProps) {
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(session.mode === 'video');
  const [screenSharing, setScreenSharing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hasCameraStream, setHasCameraStream] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - session.startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [session.startedAt]);

  useEffect(() => {
    let active = true;
    const initMedia = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: session.mode === 'video',
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camStreamRef.current = stream;
        if (session.mode === 'video' && localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          setHasCameraStream(stream.getVideoTracks().length > 0);
        }
      } catch {
        // Gracefully remain in studio audio/avatar call mode if device denies camera/mic
      }
    };
    void initMedia();

    return () => {
      active = false;
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [session.mode]);

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    camStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleCamera = async () => {
    const next = !camEnabled;
    setCamEnabled(next);
    if (next) {
      const existingTracks = camStreamRef.current?.getVideoTracks() || [];
      if (existingTracks.length > 0) {
        existingTracks.forEach((t) => {
          t.enabled = true;
        });
        setHasCameraStream(true);
      } else if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
          camStreamRef.current?.getTracks().forEach((t) => t.stop());
          camStreamRef.current = stream;
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
          setHasCameraStream(true);
        } catch {
          onToast('Caméra inaccessible sur cet appareil.', 'info');
          setCamEnabled(false);
        }
      }
    } else {
      camStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onToast('Partage d’écran non pris en charge par ce navigateur.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = stream;
      setScreenSharing(true);
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenSharing(false);
      });
      onToast('Partage d’écran en direct activé.', 'success');
    } catch {
      onToast('Partage d’écran annulé.', 'info');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#020714] text-white p-5 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Appel en cours VOXA"
    >
      {/* Top call info */}
      <header className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-sky-300">
          <ShieldCheck className="w-4 h-4 text-[#00B8FF]" />
          <span>
            {session.mode === 'video' ? 'Appel vidéo HD' : 'Appel audio HD'} ·{' '}
            <span className="font-mono tabular-nums text-white">
              {formatDuration(elapsedSec)}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-300">
          <Users className="w-4 h-4" />
          <span>2 participants</span>
        </div>
      </header>

      {/* Main visual stage */}
      <main className="relative flex-1 my-5 rounded-3xl overflow-hidden bg-gradient-to-br from-[#071535] via-[#040D22] to-[#020714] border border-sky-400/20 flex items-center justify-center">
        {screenSharing ? (
          <video
            ref={screenVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <div className="flex flex-col items-center text-center px-6">
            <div className="relative p-2 rounded-full ring-2 ring-[#00B8FF]/40 shadow-[0_0_48px_rgba(0,184,255,0.28)]">
              <VoxaAvatar
                src={session.peerAvatar}
                name={session.peerName}
                size="xl"
              />
            </div>
            <h2 className="mt-5 font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2">
              {session.peerName}
              {session.peerVerified && <VerifiedSeal size="md" />}
            </h2>
            <p className="mt-1.5 text-sm text-sky-300">
              {elapsedSec < 2 ? 'Connexion en cours...' : 'Connecté en haute définition'}
            </p>
          </div>
        )}

        {/* Picture-in-picture self camera feed */}
        <div
          className={`absolute bottom-4 right-4 w-28 sm:w-40 aspect-[3/4] rounded-2xl overflow-hidden border border-sky-400/40 bg-[#071430] shadow-2xl ${
            camEnabled && hasCameraStream ? 'block' : 'hidden'
          }`}
        >
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
        </div>
      </main>

      {/* Bottom controls bar */}
      <footer className="relative z-10 flex items-center justify-center gap-3 sm:gap-5">
        <button
          type="button"
          onClick={toggleMic}
          title={micEnabled ? 'Couper le micro' : 'Activer le micro'}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            micEnabled
              ? 'bg-[#0C214D] hover:bg-[#14306B] text-white border border-sky-400/25'
              : 'bg-white text-[#03091A]'
          }`}
        >
          {micEnabled ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={() => void toggleCamera()}
          title={camEnabled ? 'Couper la caméra' : 'Activer la caméra'}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            camEnabled
              ? 'bg-[#0C214D] hover:bg-[#14306B] text-white border border-sky-400/25'
              : 'bg-white text-[#03091A]'
          }`}
        >
          {camEnabled ? (
            <Camera className="w-6 h-6" />
          ) : (
            <CameraOff className="w-6 h-6" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void toggleScreenShare()}
          title={
            screenSharing ? 'Arrêter le partage d’écran' : 'Partager mon écran'
          }
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            screenSharing
              ? 'bg-[#00B8FF] text-[#03091A]'
              : 'bg-[#0C214D] hover:bg-[#14306B] text-white border border-sky-400/25'
          }`}
        >
          <MonitorUp className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={onEndCall}
          title="Raccrocher"
          className="w-16 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer shadow-lg shadow-rose-900/50"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </footer>
    </div>
  );
}
