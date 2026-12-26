import React, { useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Crown,
  EyeOff,
  Lock,
  LogOut,
  Plus,
  Radio,
  Save,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  VOXA_LOGO_URL,
  VOXA_OFFICIAL_PROOF,
  formatRelativeTime,
} from '../lib/constants.ts';
import { compressImageFile } from '../lib/media.ts';
import type { Channel, UserProfile } from '../types.ts';
import { VerifiedSeal, VoxaAvatar } from './VoxaAvatar.tsx';
import { PinVaultModal } from './PinVaultModal.tsx';

interface ProfileTabProps {
  currentUser: UserProfile;
  channels: Channel[];
  onUserUpdated: (user: UserProfile) => void;
  onChannelsChanged: (updater: (prev: Channel[]) => Channel[]) => void;
  onLogout: () => void;
  onToast: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function ProfileTab({
  currentUser,
  channels,
  onUserUpdated,
  onChannelsChanged,
  onLogout,
  onToast,
}: ProfileTabProps) {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [saving, setSaving] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);

  const [showNewChannel, setShowNewChannel] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelDesc, setChannelDesc] = useState('');
  const [broadcastDrafts, setBroadcastDrafts] = useState<Record<string, string>>({});

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const saveProfile = async (e?: React.FormEvent, overrides?: Partial<UserProfile>) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: overrides?.displayName ?? displayName.trim(),
          bio: overrides?.bio ?? bio.trim(),
          avatarUrl: overrides?.avatarUrl,
          ghostMode: overrides?.ghostMode,
        }),
      });
      onUserUpdated(res.user);
      if (overrides?.ghostMode !== undefined) {
        onToast(
          overrides.ghostMode
            ? 'Mode Fantôme activé : vous apparaissez invisible.'
            : 'Mode Fantôme désactivé : votre présence est visible.',
          'info'
        );
      } else {
        onToast('Profil mis à jour.', 'success');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur de mise à jour.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const dataUrl = await compressImageFile(file, 640, 0.85);
    await saveProfile(undefined, { avatarUrl: dataUrl });
  };

  const toggleFollowChannel = async (channelId: string) => {
    try {
      const res = await apiRequest<{ channel: Channel }>(
        `/api/channels/${channelId}/follow`,
        { method: 'POST' }
      );
      onChannelsChanged((prev) =>
        prev.map((c) => (c.id === channelId ? res.channel : c))
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur.', 'error');
    }
  };

  const createChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelName.trim()) return;
    try {
      const res = await apiRequest<{ channel: Channel }>('/api/channels', {
        method: 'POST',
        body: JSON.stringify({
          name: channelName.trim(),
          description: channelDesc.trim(),
        }),
      });
      onChannelsChanged((prev) =>
        prev.some((c) => c.id === res.channel.id)
          ? prev
          : [res.channel, ...prev]
      );
      setShowNewChannel(false);
      setChannelName('');
      setChannelDesc('');
      onToast('Chaîne publique créée !', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur création.', 'error');
    }
  };

  const publishBroadcast = async (channelId: string) => {
    const text = (broadcastDrafts[channelId] || '').trim();
    if (!text) return;
    try {
      const res = await apiRequest<{ channel: Channel }>(
        `/api/channels/${channelId}/broadcast`,
        {
          method: 'POST',
          body: JSON.stringify({ text }),
        }
      );
      onChannelsChanged((prev) =>
        prev.map((c) => (c.id === channelId ? res.channel : c))
      );
      setBroadcastDrafts((prev) => ({ ...prev, [channelId]: '' }));
      onToast('Annonce diffusée dans la chaîne.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur diffusion.', 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#03091A]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-8 pb-24 lg:pb-12">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Profil & Chaînes
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Identité, confidentialité, Mode Fantôme et chaînes publiques
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-4 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-400/25 text-rose-200 text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Déconnexion
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Profile & Privacy Card */}
          <section className="lg:col-span-5 rounded-3xl bg-[#07122B] border border-sky-400/16 p-6 space-y-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <VoxaAvatar
                  src={currentUser.avatarUrl}
                  name={currentUser.displayName}
                  size="xl"
                  verified={currentUser.verified}
                />
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Changer la photo"
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#00B8FF] text-[#03091A] flex items-center justify-center ring-2 ring-[#07122B] cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {currentUser.displayName}
                  </h3>
                  {currentUser.verified && <VerifiedSeal size="sm" />}
                </div>
                <p className="text-xs text-sky-300 truncate">
                  @{currentUser.username}
                </p>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {currentUser.email}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void saveProfile(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  Nom affiché
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Bio</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  className="w-full p-3 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Enregistrement...' : 'Enregistrer le profil'}
              </button>
            </form>

            <div className="pt-4 border-t border-sky-400/12 space-y-3">
              {/* Ghost Mode Toggle */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0B1B3D]">
                <div className="flex items-center gap-3 min-w-0">
                  <EyeOff
                    className={`w-5 h-5 shrink-0 ${
                      currentUser.ghostMode ? 'text-[#00B8FF]' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      Mode Fantôme
                    </p>
                    <p className="text-xs text-slate-400">
                      {currentUser.ghostMode
                        ? 'Invisible pour tous les contacts'
                        : 'Présence en ligne visible'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={currentUser.ghostMode}
                  onClick={() =>
                    void saveProfile(undefined, {
                      ghostMode: !currentUser.ghostMode,
                    })
                  }
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                    currentUser.ghostMode ? 'bg-[#00B8FF]' : 'bg-slate-600/60'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                      currentUser.ghostMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Secret Vault PIN button */}
              <button
                type="button"
                onClick={() => setShowPinSetup(true)}
                className="w-full p-3.5 rounded-2xl bg-[#0B1B3D] hover:bg-[#112754] flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 text-left">
                  <Lock className="w-5 h-5 text-[#F5B82E] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Code PIN du coffre-fort
                    </p>
                    <p className="text-xs text-slate-400">
                      {currentUser.hasVaultPin
                        ? 'Configuré · Appuyer pour modifier'
                        : 'Non configuré · Protéger vos discussions'}
                    </p>
                  </div>
                </div>
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
              </button>
            </div>
          </section>

          {/* Public Channels */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Radio className="w-5 h-5 text-[#00B8FF]" />
                Chaînes publiques
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChannel(true)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#00B8FF]/15 hover:bg-[#00B8FF]/25 border border-[#00B8FF]/30 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Créer une chaîne
              </button>
            </div>

            <div className="space-y-4">
              {channels.map((ch) => {
                const isFollowing = ch.followerIds.includes(currentUser.id);
                const isOwner = ch.ownerId === currentUser.id;
                return (
                  <article
                    key={ch.id}
                    className="rounded-3xl bg-[#07122B] border border-sky-400/15 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <VoxaAvatar
                          src={ch.avatarUrl}
                          name={ch.name}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-semibold text-sm sm:text-base text-white truncate">
                              {ch.name}
                            </h4>
                            {ch.verified && <VerifiedSeal size="sm" />}
                          </div>
                          <p className="text-xs text-slate-400 truncate">
                            {ch.handle} ·{' '}
                            <span className="tabular-nums">
                              {ch.followerIds.length} abonné(s)
                            </span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleFollowChannel(ch.id)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          isFollowing
                            ? 'bg-[#0D2558] text-sky-200 border border-sky-400/25'
                            : 'bg-[#00B8FF] text-[#03091A]'
                        }`}
                      >
                        {isFollowing ? 'Abonné' : 'Suivre'}
                      </button>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed">
                      {ch.description}
                    </p>

                    {ch.broadcasts.length > 0 && (
                      <div className="pt-3 border-t border-sky-400/10 space-y-2.5">
                        {ch.broadcasts.slice(0, 2).map((b) => (
                          <div key={b.id} className="space-y-0.5">
                            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                              {b.text}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatRelativeTime(b.createdAt)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {isOwner && (
                      <div className="pt-2 flex items-center gap-2">
                        <input
                          type="text"
                          value={broadcastDrafts[ch.id] || ''}
                          onChange={(e) =>
                            setBroadcastDrafts((prev) => ({
                              ...prev,
                              [ch.id]: e.target.value,
                            }))
                          }
                          placeholder="Publier une annonce officielle..."
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#040D24] border border-sky-400/20 text-xs text-white focus:outline-none focus:border-[#00B8FF]"
                        />
                        <button
                          type="button"
                          onClick={() => void publishBroadcast(ch.id)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#00B8FF] text-[#03091A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* OFFICIAL PERMANENT PROOF CARD AT THE VERY BOTTOM OF PROFILE TAB */}
        <section
          aria-label="À propos de VOXA"
          className="rounded-3xl bg-gradient-to-br from-[#0A1F4D] via-[#071430] to-[#040C1F] border border-[#F5B82E]/40 p-6 sm:p-8 shadow-2xl"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden voxa-glow-logo shrink-0 bg-[#061538]">
              <img
                src={VOXA_LOGO_URL}
                alt="VOXA - Logo officiel"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl font-bold text-white">
                  À propos de VOXA
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5B82E]">
                  <BadgeCheck className="w-4 h-4 shrink-0" />
                  Créateur vérifié
                </span>
              </div>
              <p className="text-sm sm:text-base font-medium text-white leading-relaxed flex items-start gap-2">
                <Crown className="w-4 h-4 text-[#F5B82E] shrink-0 mt-1" />
                <span>{VOXA_OFFICIAL_PROOF}</span>
              </p>
              <p className="text-xs text-slate-300">
                VOXA — Connectés. Partout. Tous droits réservés.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Create Channel Modal */}
      {showNewChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={createChannel}
            className="w-full max-w-md rounded-3xl bg-[#07122B] border border-sky-400/25 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Créer une chaîne publique
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChannel(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder="Nom de la chaîne"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />
            <textarea
              value={channelDesc}
              onChange={(e) => setChannelDesc(e.target.value)}
              rows={3}
              placeholder="Description de votre chaîne publique..."
              className="w-full p-3 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-sm font-semibold cursor-pointer"
            >
              Lancer la chaîne
            </button>
          </form>
        </div>
      )}

      {/* Vault PIN Setup/Update Modal */}
      {showPinSetup && (
        <PinVaultModal
          mode="setup"
          onClose={() => setShowPinSetup(false)}
          onSuccess={() => {
            onUserUpdated({ ...currentUser, hasVaultPin: true });
            setShowPinSetup(false);
            onToast('Code PIN du coffre-fort mis à jour.', 'success');
          }}
        />
      )}
    </div>
  );
}
