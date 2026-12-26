import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  MonitorUp,
  Pause,
  Phone,
  Play,
  Send,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  WATCH_TOGETHER_PROGRAMS,
  formatClock,
  formatDuration,
} from '../lib/constants.ts';
import type { ActiveCallSession, UserProfile, WatchRoomState } from '../types.ts';
import { VerifiedSeal, VoxaAvatar } from './VoxaAvatar.tsx';

interface CallsTabProps {
  contacts: UserProfile[];
  watchRoom: WatchRoomState;
  onWatchRoomUpdated: (room: WatchRoomState) => void;
  onStartCall: (session: ActiveCallSession) => void;
  onToast: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function CallsTab({
  contacts,
  watchRoom,
  onWatchRoomUpdated,
  onStartCall,
  onToast,
}: CallsTabProps) {
  const [chatDraft, setChatDraft] = useState('');
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localTime, setLocalTime] = useState(watchRoom.currentTime);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeProgram =
    WATCH_TOGETHER_PROGRAMS[watchRoom.videoIndex] || WATCH_TOGETHER_PROGRAMS[0];

  // Sync visual playback timer for curated studio programs
  useEffect(() => {
    setLocalTime(watchRoom.currentTime);
    if (!watchRoom.isPlaying) return;
    const t = setInterval(() => {
      setLocalTime((prev) =>
        prev + 1 >= activeProgram.durationSec ? 0 : prev + 1
      );
    }, 1000);
    return () => clearInterval(t);
  }, [watchRoom.isPlaying, watchRoom.currentTime, watchRoom.updatedAt, activeProgram.durationSec]);

  // Sync local HTML5 video element if user loaded a real video file
  useEffect(() => {
    if (!localVideoUrl || !videoElRef.current) return;
    const el = videoElRef.current;
    if (Math.abs(el.currentTime - watchRoom.currentTime) > 1.5) {
      el.currentTime = watchRoom.currentTime;
    }
    if (watchRoom.isPlaying) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [localVideoUrl, watchRoom.isPlaying, watchRoom.currentTime]);

  const updateWatchState = async (patch: Partial<WatchRoomState>) => {
    try {
      const res = await apiRequest<{ watchRoom: WatchRoomState }>('/api/watch/state', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      onWatchRoomUpdated(res.watchRoom);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur synchronisation.', 'error');
    }
  };

  const sendWatchChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    try {
      const res = await apiRequest<{ watchRoom: WatchRoomState }>('/api/watch/chat', {
        method: 'POST',
        body: JSON.stringify({ text: chatDraft.trim() }),
      });
      onWatchRoomUpdated(res.watchRoom);
      setChatDraft('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur envoi.', 'error');
    }
  };

  const handleLocalVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLocalVideoUrl(url);
    void updateWatchState({
      title: file.name.replace(/\.[^.]+$/, ''),
      subtitle: 'Vidéo locale partagée dans le salon',
      isPlaying: true,
      currentTime: 0,
    });
    onToast('Vidéo chargée dans le mode Regarder ensemble.', 'success');
  };

  const primaryPeer = contacts[0];

  return (
    <div className="h-full overflow-y-auto bg-[#03091A]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-8 pb-20 lg:pb-10">
        {/* Header & Quick Call Actions */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Appels & Salons
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Audio & Vidéo HD · Partage d’écran en direct · Regarder ensemble
            </p>
          </div>
          {primaryPeer && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onStartCall({
                    id: `call_${Date.now()}`,
                    mode: 'audio',
                    peerName: primaryPeer.displayName,
                    peerAvatar: primaryPeer.avatarUrl,
                    peerVerified: primaryPeer.verified,
                    startedAt: Date.now(),
                  })
                }
                className="min-h-[42px] px-4 rounded-xl bg-[#0B1E45] hover:bg-[#122D66] border border-sky-400/25 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Phone className="w-4 h-4 text-[#00B8FF]" />
                Appel audio HD
              </button>
              <button
                type="button"
                onClick={() =>
                  onStartCall({
                    id: `call_${Date.now()}`,
                    mode: 'video',
                    peerName: primaryPeer.displayName,
                    peerAvatar: primaryPeer.avatarUrl,
                    peerVerified: primaryPeer.verified,
                    startedAt: Date.now(),
                  })
                }
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap voxa-glow-btn"
              >
                <Video className="w-4 h-4" />
                Appel vidéo + Écran
              </button>
            </div>
          )}
        </header>

        {/* Mode Regarder une vidéo ensemble (Synchronized via WebSocket) */}
        <section className="rounded-3xl bg-[#07122B] border border-sky-400/20 overflow-hidden">
          <div className="px-5 py-4 border-b border-sky-400/12 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00B8FF]/15 text-[#00B8FF] flex items-center justify-center">
                <Film className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Regarder une vidéo ensemble
                </h3>
                <p className="text-xs text-slate-400">
                  Lecture synchronisée en temps réel · {watchRoom.participantCount}{' '}
                  connectés · Dernière action par {watchRoom.updatedBy}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="video/*"
                onChange={handleLocalVideoPick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0C214E] hover:bg-[#14306B] border border-sky-400/20 text-xs font-medium text-sky-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Charger une vidéo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Video Stage */}
            <div className="lg:col-span-8 p-4 sm:p-5 space-y-4">
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-sky-400/20">
                {localVideoUrl ? (
                  <video
                    ref={videoElRef}
                    src={localVideoUrl}
                    className="w-full h-full object-contain"
                    onClick={() =>
                      void updateWatchState({
                        isPlaying: !watchRoom.isPlaying,
                        currentTime: videoElRef.current?.currentTime || 0,
                      })
                    }
                  />
                ) : (
                  <>
                    <img
                      src={activeProgram.poster}
                      alt={watchRoom.title}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-transform duration-1000 ${
                        watchRoom.isPlaying ? 'scale-105' : 'scale-100 brightness-75'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/30" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          void updateWatchState({
                            isPlaying: !watchRoom.isPlaying,
                            currentTime: localTime,
                          })
                        }
                        aria-label={watchRoom.isPlaying ? 'Pause' : 'Lire'}
                        className="w-16 h-16 rounded-full bg-[#00B8FF]/90 hover:bg-[#00B8FF] text-[#03091A] flex items-center justify-center shadow-2xl cursor-pointer transition-transform active:scale-95"
                      >
                        {watchRoom.isPlaying ? (
                          <Pause className="w-7 h-7 fill-current" />
                        ) : (
                          <Play className="w-7 h-7 fill-current ml-1" />
                        )}
                      </button>
                    </div>
                  </>
                )}

                <div className="absolute bottom-3 left-4 right-4 space-y-2 pointer-events-none">
                  <div className="flex items-center justify-between text-xs text-white/90">
                    <span className="font-semibold truncate pr-2">
                      {watchRoom.title}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatDuration(localTime)} /{' '}
                      {formatDuration(activeProgram.durationSec)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1D6BFF] via-[#00B8FF] to-[#F5B82E]"
                      style={{
                        width: `${Math.min(
                          100,
                          (localTime / Math.max(1, activeProgram.durationSec)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Playback controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateWatchState({
                      isPlaying: !watchRoom.isPlaying,
                      currentTime: localTime,
                    })
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-[#00B8FF] text-[#03091A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {watchRoom.isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" />
                      Mettre en pause
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      Lire pour tous
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void updateWatchState({ currentTime: 0 })}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0C214E] hover:bg-[#14306B] text-xs text-slate-200 cursor-pointer"
                >
                  Revenir au début
                </button>
              </div>

              {/* Program selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {WATCH_TOGETHER_PROGRAMS.map((prog, idx) => {
                  const selected = idx === watchRoom.videoIndex && !localVideoUrl;
                  return (
                    <button
                      key={prog.id}
                      type="button"
                      onClick={() => {
                        setLocalVideoUrl(null);
                        void updateWatchState({
                          videoIndex: idx,
                          title: prog.title,
                          subtitle: prog.subtitle,
                          currentTime: 0,
                          isPlaying: true,
                        });
                      }}
                      className={`text-left rounded-xl overflow-hidden border transition-all cursor-pointer ${
                        selected
                          ? 'border-[#00B8FF] bg-[#0D2558]'
                          : 'border-sky-400/12 bg-[#040D24] hover:border-sky-400/35'
                      }`}
                    >
                      <div className="aspect-video w-full overflow-hidden">
                        <img
                          src={prog.poster}
                          alt={prog.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="p-2 text-[11px] font-medium text-slate-200 truncate">
                        {prog.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live side chat */}
            <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-sky-400/12 flex flex-col max-h-[420px] lg:max-h-none bg-[#050E24]">
              <div className="px-4 py-3 border-b border-sky-400/10 flex items-center justify-between text-xs font-semibold text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#00B8FF]" />
                  Salon en direct
                </span>
                <span className="text-slate-400 tabular-nums">
                  {watchRoom.messages.length} messages
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {watchRoom.messages.map((m) => (
                  <div key={m.id} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-sky-300">
                        {m.senderName}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {formatClock(m.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {m.text}
                    </p>
                  </div>
                ))}
              </div>
              <form
                onSubmit={sendWatchChat}
                className="p-3 border-t border-sky-400/10 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Réagir en direct..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#040D24] border border-sky-400/20 text-xs text-white focus:outline-none focus:border-[#00B8FF]"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim()}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#00B8FF] text-[#03091A] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </aside>
          </div>
        </section>

        {/* Direct Contacts Call Directory */}
        <section className="space-y-3">
          <h3 className="font-display text-lg font-bold text-white">
            Appeler un contact
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {contacts.map((contact) => (
              <div
                key={contact.id}
                className="p-4 rounded-2xl bg-[#07122B] border border-sky-400/14 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <VoxaAvatar
                    src={contact.avatarUrl}
                    name={contact.displayName}
                    size="md"
                    isOnline={contact.isOnline}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-sm text-white truncate">
                        {contact.displayName}
                      </span>
                      {contact.verified && <VerifiedSeal size="sm" />}
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {contact.isOnline ? 'Disponible maintenant' : `@${contact.username}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall({
                        id: `call_${Date.now()}`,
                        mode: 'audio',
                        peerName: contact.displayName,
                        peerAvatar: contact.avatarUrl,
                        peerVerified: contact.verified,
                        startedAt: Date.now(),
                      })
                    }
                    title="Appel audio HD"
                    className="w-10 h-10 rounded-full bg-[#0C214E] hover:bg-[#14306B] text-sky-300 flex items-center justify-center cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall({
                        id: `call_${Date.now()}`,
                        mode: 'video',
                        peerName: contact.displayName,
                        peerAvatar: contact.avatarUrl,
                        peerVerified: contact.verified,
                        startedAt: Date.now(),
                      })
                    }
                    title="Appel vidéo & partage d'écran"
                    className="w-10 h-10 rounded-full bg-[#00B8FF]/18 hover:bg-[#00B8FF]/30 text-[#00B8FF] flex items-center justify-center cursor-pointer"
                  >
                    <MonitorUp className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
