import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Download,
  Flame,
  Image as ImageIcon,
  Languages,
  Lock,
  Mic,
  Phone,
  Plus,
  Search,
  Send,
  SmilePlus,
  Square,
  Trash2,
  Unlock,
  Video,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  EPHEMERAL_OPTIONS,
  REACTION_EMOJIS,
  TRANSLATION_LANGUAGES,
  formatClock,
  formatDuration,
  formatRelativeTime,
} from '../lib/constants.ts';
import { compressImageFile, readFileAsDataUrl, triggerDirectDownload } from '../lib/media.ts';
import type {
  ActiveCallSession,
  Conversation,
  Message,
  SupportedLang,
  UserProfile,
} from '../types.ts';
import { VerifiedSeal, VoxaAvatar } from './VoxaAvatar.tsx';
import { VoiceNotePlayer } from './VoiceNotePlayer.tsx';
import { PinVaultModal } from './PinVaultModal.tsx';

interface ChatsTabProps {
  currentUser: UserProfile;
  contacts: UserProfile[];
  conversations: Conversation[];
  messages: Message[];
  typingByConv: Record<string, string>;
  onUserUpdated: (user: UserProfile) => void;
  onConversationsChanged: (updater: (prev: Conversation[]) => Conversation[]) => void;
  onMessagesChanged: (updater: (prev: Message[]) => Message[]) => void;
  onSendTyping: (conversationId: string, isTyping: boolean) => void;
  onStartCall: (session: ActiveCallSession) => void;
  onToast: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

type FilterMode = 'all' | 'unread' | 'vault';

export function ChatsTab({
  currentUser,
  contacts,
  conversations,
  messages,
  typingByConv,
  onUserUpdated,
  onConversationsChanged,
  onMessagesChanged,
  onSendTyping,
  onStartCall,
  onToast,
}: ChatsTabProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [showPinModal, setShowPinModal] = useState<'unlock' | 'setup' | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(() =>
    conversations.find((c) => !c.isVault)?.id || null
  );
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [ephemeralSec, setEphemeralSec] = useState(0);
  const [showEphemeralMenu, setShowEphemeralMenu] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleValue, setScheduleValue] = useState('');

  const [reactionMenuMsgId, setReactionMenuMsgId] = useState<string | null>(null);
  const [translateMenuMsgId, setTranslateMenuMsgId] = useState<string | null>(null);
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; name: string; type: 'image' | 'video' } | null>(null);

  const [showNewChat, setShowNewChat] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newChatVault, setNewChatVault] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartRef = useRef<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-render timer tick solely for active ephemeral countdown display
  const [nowTick, setNowTick] = useState(() => Date.now());
  const hasEphemeral = useMemo(
    () => messages.some((m) => Boolean(m.expiresAt)),
    [messages]
  );
  useEffect(() => {
    if (!hasEphemeral) return;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasEphemeral]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === 'vault') {
        if (!c.isVault) return false;
      } else {
        if (c.isVault) return false;
        if (filter === 'unread' && c.unreadCount === 0) return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, search]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const activeMessages = useMemo(() => {
    if (!activeConvId) return [];
    return messages
      .filter((m) => m.conversationId === activeConvId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [messages, activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeConvId]);

  const vaultCount = conversations.filter((c) => c.isVault).length;
  const unreadTotal = conversations.filter((c) => !c.isVault && c.unreadCount > 0).length;

  const openFilter = (next: FilterMode) => {
    if (next === 'vault' && !vaultUnlocked) {
      setShowPinModal(currentUser.hasVaultPin ? 'unlock' : 'setup');
      return;
    }
    setFilter(next);
  };

  const selectConversation = (conv: Conversation) => {
    if (conv.isVault && !vaultUnlocked) {
      setShowPinModal(currentUser.hasVaultPin ? 'unlock' : 'setup');
      return;
    }
    setActiveConvId(conv.id);
    setMobileShowThread(true);
    setReactionMenuMsgId(null);
    setTranslateMenuMsgId(null);
    if (conv.unreadCount > 0) {
      void apiRequest(`/api/conversations/${conv.id}/read`, { method: 'POST' });
      onConversationsChanged((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, unreadCount: 0 } : c))
      );
    }
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeConvId) return;
    onSendTyping(activeConvId, val.length > 0);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onSendTyping(activeConvId, false);
    }, 1800);
  };

  const sendMessage = async (opts?: {
    type?: 'text' | 'image' | 'video' | 'voice';
    text?: string;
    mediaUrl?: string;
    mediaName?: string;
    voiceDurationSec?: number;
    scheduledFor?: string;
  }) => {
    if (!activeConvId || sending) return;
    const type = opts?.type || 'text';
    const text = (opts?.text ?? draft).trim();
    if (type === 'text' && !text) return;

    setSending(true);
    try {
      const res = await apiRequest<{ message: Message }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConvId,
          type,
          text,
          mediaUrl: opts?.mediaUrl,
          mediaName: opts?.mediaName,
          voiceDurationSec: opts?.voiceDurationSec,
          ephemeralSeconds: ephemeralSec || undefined,
          scheduledFor: opts?.scheduledFor,
        }),
      });
      if (!opts?.text && type === 'text') setDraft('');
      onSendTyping(activeConvId, false);
      onMessagesChanged((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      if (opts?.scheduledFor) {
        onToast(
          `Message programmé pour ${new Date(opts.scheduledFor).toLocaleString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
            day: 'numeric',
            month: 'short',
          })}`,
          'success'
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur d’envoi du message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleScheduleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) {
      onToast('Écrivez d’abord votre message avant de le programmer.', 'error');
      return;
    }
    if (!scheduleValue) {
      onToast('Choisissez une date et une heure.', 'error');
      return;
    }
    const iso = new Date(scheduleValue).toISOString();
    if (new Date(iso).getTime() <= Date.now() + 3000) {
      onToast('Choisissez un horaire dans le futur.', 'error');
      return;
    }
    setShowScheduleModal(false);
    await sendMessage({ type: 'text', text: draft.trim(), scheduledFor: iso });
    setDraft('');
    setScheduleValue('');
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConvId) return;
    if (file.size > 14_000_000) {
      onToast('Fichier trop volumineux (maximum 14 Mo).', 'error');
      return;
    }
    try {
      if (file.type.startsWith('image/')) {
        const mediaUrl = await compressImageFile(file);
        await sendMessage({
          type: 'image',
          text: draft.trim() || 'Photo HD partagée',
          mediaUrl,
          mediaName: file.name,
        });
        setDraft('');
      } else if (file.type.startsWith('video/')) {
        const mediaUrl = await readFileAsDataUrl(file);
        await sendMessage({
          type: 'video',
          text: draft.trim() || 'Vidéo HD partagée',
          mediaUrl,
          mediaName: file.name,
        });
        setDraft('');
      } else {
        onToast('Sélectionnez une image ou une vidéo.', 'error');
      }
    } catch {
      onToast('Impossible de préparer ce fichier.', 'error');
    }
  };

  const startVoiceRecording = async () => {
    if (!activeConvId) return;
    setRecordSec(0);
    recordStartRef.current = Date.now();
    setIsRecording(true);
    recordTimerRef.current = setInterval(() => {
      setRecordSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
    }, 500);

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        recordChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      }
    } catch {
      // Fallback gracefully so users without mic permission can still test voice notes
      mediaRecorderRef.current = null;
    }
  };

  const stopVoiceRecording = async (cancel = false) => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const elapsed = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSec(0);

    if (recorder) {
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' }));
        };
        recorder.stop();
        recorder.stream.getTracks().forEach((t) => t.stop());
      });
      if (!cancel && blob.size > 0) {
        const reader = new FileReader();
        reader.onload = () => {
          void sendMessage({
            type: 'voice',
            text: `Note vocale (${formatDuration(elapsed)})`,
            mediaUrl: String(reader.result),
            voiceDurationSec: elapsed,
          });
        };
        reader.readAsDataURL(blob);
      }
    } else if (!cancel) {
      await sendMessage({
        type: 'voice',
        text: `Note vocale (${formatDuration(elapsed)})`,
        voiceDurationSec: elapsed,
      });
    }
  };

  const toggleReaction = async (msgId: string, emoji: string) => {
    setReactionMenuMsgId(null);
    try {
      const res = await apiRequest<{ message: Message }>(`/api/messages/${msgId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      onMessagesChanged((prev) =>
        prev.map((m) => (m.id === msgId ? res.message : m))
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action impossible.', 'error');
    }
  };

  const translateMessage = async (msg: Message, lang: SupportedLang) => {
    setTranslateMenuMsgId(null);
    const key = `${msg.id}:${lang}`;
    setTranslatingKey(key);
    try {
      const res = await apiRequest<{ translatedText: string }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          messageId: msg.id,
          text: msg.text,
          targetLang: lang,
        }),
      });
      onMessagesChanged((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                translations: { ...(m.translations || {}), [lang]: res.translatedText },
              }
            : m
        )
      );
      onToast(`Traduit en ${TRANSLATION_LANGUAGES.find((l) => l.code === lang)?.label}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Traduction indisponible.', 'error');
    } finally {
      setTranslatingKey(null);
    }
  };

  const deleteMessage = async (msgId: string) => {
    try {
      await apiRequest(`/api/messages/${msgId}`, { method: 'DELETE' });
      onMessagesChanged((prev) => prev.filter((m) => m.id !== msgId));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  };

  const toggleConversationVault = async () => {
    if (!activeConv) return;
    if (!currentUser.hasVaultPin && !activeConv.isVault) {
      setShowPinModal('setup');
      return;
    }
    const nextVault = !activeConv.isVault;
    try {
      await apiRequest(`/api/conversations/${activeConv.id}/vault`, {
        method: 'PATCH',
        body: JSON.stringify({ isVault: nextVault }),
      });
      onConversationsChanged((prev) =>
        prev.map((c) => (c.id === activeConv.id ? { ...c, isVault: nextVault } : c))
      );
      if (nextVault) {
        setVaultUnlocked(true);
        setFilter('vault');
        onToast('Discussion déplacée dans le Coffre-fort secret.', 'success');
      } else {
        setFilter('all');
        onToast('Discussion retirée du Coffre-fort.', 'info');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur.', 'error');
    }
  };

  const startConversationWithContact = async (peerId?: string) => {
    try {
      const res = await apiRequest<{ conversation: Conversation }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          peerId,
          title: !peerId ? newGroupName.trim() : undefined,
          isVault: newChatVault,
        }),
      });
      onConversationsChanged((prev) =>
        prev.some((c) => c.id === res.conversation.id)
          ? prev.map((c) => (c.id === res.conversation.id ? res.conversation : c))
          : [res.conversation, ...prev]
      );
      setShowNewChat(false);
      setNewGroupName('');
      setNewChatVault(false);
      if (res.conversation.isVault) {
        setVaultUnlocked(true);
        setFilter('vault');
      } else {
        setFilter('all');
      }
      setActiveConvId(res.conversation.id);
      setMobileShowThread(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Impossible de créer la discussion.', 'error');
    }
  };

  return (
    <div className="h-full w-full flex overflow-hidden bg-[#03091A]">
      {/* Left Conversation List */}
      <aside
        className={`${
          mobileShowThread ? 'hidden lg:flex' : 'flex'
        } flex-col w-full lg:w-[340px] xl:w-[380px] shrink-0 border-r border-sky-400/12 bg-[#050E24]`}
      >
        <div className="p-4 border-b border-sky-400/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-white">Discussions</h2>
            <button
              type="button"
              onClick={() => setShowNewChat(true)}
              aria-label="Nouvelle discussion"
              className="min-h-[40px] px-3 rounded-xl bg-[#00B8FF]/15 hover:bg-[#00B8FF]/25 border border-[#00B8FF]/30 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nouveau</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher une discussion..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#091839] border border-sky-400/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00B8FF]"
            />
          </div>

          {/* Interactive filter segmented control */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#091839]">
            <button
              type="button"
              onClick={() => openFilter('all')}
              className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#122D66] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Toutes
            </button>
            <button
              type="button"
              onClick={() => openFilter('unread')}
              className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'unread'
                  ? 'bg-[#122D66] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Non lues{unreadTotal > 0 ? ` (${unreadTotal})` : ''}
            </button>
            <button
              type="button"
              onClick={() => openFilter('vault')}
              className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                filter === 'vault'
                  ? 'bg-[#F5B82E]/20 text-[#F5B82E]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {vaultUnlocked ? (
                <Unlock className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>Coffre ({vaultCount})</span>
            </button>
          </div>
        </div>

        {/* Conversation rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-sky-400/8">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {filter === 'vault'
                ? 'Aucune discussion dans le coffre-fort secret.'
                : 'Aucune discussion trouvée.'}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const selected = conv.id === activeConvId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => selectConversation(conv)}
                  className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer min-h-[68px] ${
                    selected
                      ? 'bg-[#0C2150]'
                      : 'hover:bg-[#081736]'
                  }`}
                >
                  <VoxaAvatar
                    src={conv.avatarUrl}
                    name={conv.title}
                    size="md"
                    isOnline={!conv.isGroup && conv.isOnline}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-sm text-white truncate">
                          {conv.title}
                        </span>
                        {conv.verified && <VerifiedSeal size="sm" />}
                        {conv.isVault && (
                          <Lock className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatRelativeTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-slate-400 truncate">
                        {typingByConv[conv.id]
                          ? `${typingByConv[conv.id]} écrit...`
                          : conv.lastMessagePreview}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#00B8FF] text-[#03091A] text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Active Thread */}
      <section
        className={`${
          mobileShowThread ? 'flex' : 'hidden lg:flex'
        } flex-1 flex-col min-w-0 bg-[#03091A] relative`}
      >
        {activeConv ? (
          <>
            {/* Thread Header */}
            <header className="min-h-[64px] px-3 sm:px-5 py-2.5 flex items-center justify-between gap-3 border-b border-sky-400/12 bg-[#061129]/90 backdrop-blur-md">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Retour aux discussions"
                  className="lg:hidden min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <VoxaAvatar
                  src={activeConv.avatarUrl}
                  name={activeConv.title}
                  size="sm"
                  isOnline={!activeConv.isGroup && activeConv.isOnline}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-semibold text-sm sm:text-base text-white truncate">
                      {activeConv.title}
                    </h3>
                    {activeConv.verified && <VerifiedSeal size="sm" />}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {typingByConv[activeConv.id]
                      ? 'En train d’écrire...'
                      : activeConv.isVault
                      ? 'Coffre-fort protégé par code PIN'
                      : activeConv.isOnline
                      ? 'En ligne'
                      : activeConv.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={toggleConversationVault}
                  title={
                    activeConv.isVault
                      ? 'Retirer du coffre-fort'
                      : 'Verrouiller dans le coffre-fort'
                  }
                  className={`min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    activeConv.isVault
                      ? 'text-[#F5B82E] bg-[#F5B82E]/12'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {activeConv.isVault ? (
                    <Lock className="w-4 h-4" />
                  ) : (
                    <Unlock className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall({
                      id: `call_${Date.now()}`,
                      mode: 'audio',
                      peerName: activeConv.title,
                      peerAvatar: activeConv.avatarUrl,
                      peerVerified: activeConv.verified,
                      startedAt: Date.now(),
                    })
                  }
                  title="Appel audio HD"
                  className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/8 flex items-center justify-center text-sky-300 hover:text-white cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall({
                      id: `call_${Date.now()}`,
                      mode: 'video',
                      peerName: activeConv.title,
                      peerAvatar: activeConv.avatarUrl,
                      peerVerified: activeConv.verified,
                      startedAt: Date.now(),
                    })
                  }
                  title="Appel vidéo HD"
                  className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/8 flex items-center justify-center text-[#00B8FF] hover:text-white cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4">
              {activeMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6">
                  <p className="text-sm text-slate-400">
                    Démarrez la conversation avec {activeConv.title}.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Messages éphémères, programmés, notes vocales 2x et traduction en 6 langues inclus.
                  </p>
                </div>
              ) : (
                activeMessages.map((msg) => {
                  const isMine = msg.senderId === currentUser.id;
                  const remainingSec = msg.expiresAt
                    ? Math.max(
                        0,
                        Math.ceil((new Date(msg.expiresAt).getTime() - nowTick) / 1000)
                      )
                    : null;
                  const translations = msg.translations
                    ? Object.entries(msg.translations)
                    : [];

                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      {!isMine && activeConv.isGroup && (
                        <span className="text-[11px] font-medium text-sky-300/90 mb-1 px-1">
                          {msg.senderName}
                        </span>
                      )}

                      <div className="relative max-w-[86%] sm:max-w-[70%]">
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            !msg.delivered
                              ? 'bg-[#1D2B4F] border border-dashed border-[#F5B82E]/50 text-slate-100'
                              : isMine
                              ? 'bg-gradient-to-br from-[#1455E0] to-[#0094FF] text-white'
                              : 'bg-[#0C1D42] border border-sky-400/15 text-slate-100'
                          }`}
                        >
                          {msg.type === 'image' && msg.mediaUrl && (
                            <div className="mb-2 -mx-1 -mt-0.5 rounded-xl overflow-hidden bg-[#040D24]">
                              <img
                                src={msg.mediaUrl}
                                alt={msg.text || 'Photo HD'}
                                referrerPolicy="no-referrer"
                                onClick={() =>
                                  setLightboxMedia({
                                    url: msg.mediaUrl!,
                                    name: msg.mediaName || 'voxa-photo.jpg',
                                    type: 'image',
                                  })
                                }
                                className="max-h-72 w-full object-cover cursor-pointer hover:brightness-110 transition"
                              />
                            </div>
                          )}

                          {msg.type === 'video' && msg.mediaUrl && (
                            <div className="mb-2 -mx-1 -mt-0.5 rounded-xl overflow-hidden bg-black">
                              <video
                                src={msg.mediaUrl}
                                controls
                                className="max-h-72 w-full"
                              />
                            </div>
                          )}

                          {msg.type === 'voice' ? (
                            <VoiceNotePlayer
                              mediaUrl={msg.mediaUrl}
                              durationSec={msg.voiceDurationSec || 18}
                              isMine={isMine}
                            />
                          ) : (
                            msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          )}

                          {/* Inline translations */}
                          {translations.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-white/15 space-y-1.5">
                              {translations.map(([code, translated]) => (
                                <div key={code} className="text-xs opacity-95">
                                  <span className="font-mono uppercase text-[10px] text-[#F5B82E] mr-1.5">
                                    {code}
                                  </span>
                                  <span>{translated}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {translatingKey?.startsWith(`${msg.id}:`) && (
                            <p className="mt-2 text-xs opacity-75">Traduction en cours...</p>
                          )}

                          {/* Quiet unboxed metadata line */}
                          <div
                            className={`mt-1.5 flex items-center justify-end gap-2 text-[11px] tabular-nums ${
                              isMine ? 'text-sky-100/80' : 'text-slate-400'
                            }`}
                          >
                            {!msg.delivered && msg.scheduledFor && (
                              <span className="inline-flex items-center gap-1 text-[#F5B82E]">
                                <CalendarClock className="w-3 h-3" />
                                Programmé {formatClock(msg.scheduledFor)}
                              </span>
                            )}
                            {remainingSec !== null && (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <Flame className="w-3 h-3" />
                                {formatDuration(remainingSec)}
                              </span>
                            )}
                            <span>{formatClock(msg.createdAt)}</span>
                            {isMine && msg.delivered && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </div>

                        {/* Message reactions */}
                        {msg.reactions.length > 0 && (
                          <div
                            className={`flex flex-wrap gap-1 mt-1 ${
                              isMine ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {msg.reactions.map((r) => {
                              const reacted = r.userIds.includes(currentUser.id);
                              return (
                                <button
                                  key={r.emoji}
                                  type="button"
                                  onClick={() => void toggleReaction(msg.id, r.emoji)}
                                  className={`px-2 py-0.5 rounded-full text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                                    reacted
                                      ? 'bg-[#00B8FF]/25 border border-[#00B8FF]/50 text-white'
                                      : 'bg-[#0C1D42] border border-sky-400/15 text-slate-300 hover:bg-[#132B5E]'
                                  }`}
                                >
                                  <span>{r.emoji}</span>
                                  <span className="tabular-nums text-[11px]">
                                    {r.userIds.length}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Quick hover/tap action strip */}
                        <div
                          className={`flex items-center gap-0.5 mt-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setReactionMenuMsgId((id) => (id === msg.id ? null : msg.id))
                            }
                            title="Réagir"
                            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                          >
                            <SmilePlus className="w-3.5 h-3.5" />
                          </button>
                          {msg.type === 'text' && msg.text && (
                            <button
                              type="button"
                              onClick={() =>
                                setTranslateMenuMsgId((id) => (id === msg.id ? null : msg.id))
                              }
                              title="Traduire en 6 langues"
                              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-[#00B8FF] cursor-pointer"
                            >
                              <Languages className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {msg.mediaUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                triggerDirectDownload(
                                  msg.mediaUrl!,
                                  msg.mediaName || 'voxa-media'
                                )
                              }
                              title="Télécharger"
                              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => void deleteMessage(msg.id)}
                              title="Supprimer"
                              className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Emoji picker popover */}
                        {reactionMenuMsgId === msg.id && (
                          <div
                            className={`mt-1 inline-flex items-center gap-1 p-1.5 rounded-2xl bg-[#0B1E45] border border-sky-400/30 shadow-xl ${
                              isMine ? 'float-right' : ''
                            }`}
                          >
                            {REACTION_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => void toggleReaction(msg.id, em)}
                                className="w-8 h-8 rounded-xl hover:bg-white/10 flex items-center justify-center text-base cursor-pointer"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* 6-language translation picker */}
                        {translateMenuMsgId === msg.id && (
                          <div className="mt-1 p-2 rounded-2xl bg-[#0B1E45] border border-[#00B8FF]/35 shadow-xl grid grid-cols-3 gap-1.5 min-w-[220px]">
                            {TRANSLATION_LANGUAGES.map((lang) => (
                              <button
                                key={lang.code}
                                type="button"
                                onClick={() => void translateMessage(msg, lang.code)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#061330] hover:bg-[#00B8FF]/20 text-xs text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {lang.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Active ephemeral indicator bar */}
            {ephemeralSec > 0 && (
              <div className="px-4 py-1.5 bg-amber-500/12 border-t border-amber-400/20 flex items-center justify-between text-xs text-amber-200">
                <span className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" />
                  Mode éphémère actif :{' '}
                  {EPHEMERAL_OPTIONS.find((o) => o.seconds === ephemeralSec)?.label}
                </span>
                <button
                  type="button"
                  onClick={() => setEphemeralSec(0)}
                  className="text-amber-200 hover:text-white underline cursor-pointer"
                >
                  Désactiver
                </button>
              </div>
            )}

            {/* Composer */}
            <footer className="px-3 sm:px-4 py-2.5 border-t border-sky-400/12 bg-[#061129]">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFilePick}
                className="hidden"
              />

              {isRecording ? (
                <div className="flex items-center gap-3 min-h-[48px] px-3 rounded-2xl bg-[#0B1F48] border border-[#00B8FF]/40">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-sm font-medium text-white tabular-nums">
                    Enregistrement · {formatDuration(recordSec)}
                  </span>
                  <div className="flex-1" />
                  <button
                    type="button"
                    onClick={() => void stopVoiceRecording(true)}
                    className="min-h-[38px] px-3 rounded-xl text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => void stopVoiceRecording(false)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#00B8FF] text-[#03091A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Envoyer
                  </button>
                </div>
              ) : (
                <div className="flex items-end gap-1.5 sm:gap-2">
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Envoyer photo ou vidéo HD"
                      className="min-h-[44px] min-w-[40px] rounded-xl hover:bg-white/8 flex items-center justify-center text-sky-300 hover:text-white cursor-pointer"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowEphemeralMenu((s) => !s)}
                        title="Message éphémère"
                        className={`min-h-[44px] min-w-[40px] rounded-xl hover:bg-white/8 flex items-center justify-center cursor-pointer ${
                          ephemeralSec > 0 ? 'text-amber-400' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Flame className="w-5 h-5" />
                      </button>
                      {showEphemeralMenu && (
                        <div className="absolute bottom-12 left-0 w-40 rounded-2xl bg-[#0B1E45] border border-sky-400/25 p-1.5 shadow-2xl z-20">
                          <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">
                            Message éphémère
                          </p>
                          {EPHEMERAL_OPTIONS.map((opt) => (
                            <button
                              key={opt.seconds}
                              type="button"
                              onClick={() => {
                                setEphemeralSec(opt.seconds);
                                setShowEphemeralMenu(false);
                              }}
                              className={`w-full text-left px-2.5 py-2 rounded-xl text-xs cursor-pointer ${
                                ephemeralSec === opt.seconds
                                  ? 'bg-[#00B8FF]/20 text-white font-semibold'
                                  : 'text-slate-300 hover:bg-white/8'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowScheduleModal(true)}
                      title="Programmer ce message"
                      className="min-h-[44px] min-w-[40px] rounded-xl hover:bg-white/8 flex items-center justify-center text-slate-300 hover:text-[#F5B82E] cursor-pointer"
                    >
                      <CalendarClock className="w-5 h-5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage();
                      }
                    }}
                    placeholder="Écrire un message..."
                    className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#0B1B3D] border border-sky-400/18 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00B8FF]"
                  />

                  {draft.trim() ? (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage()}
                      aria-label="Envoyer"
                      className="min-h-[44px] min-w-[44px] rounded-2xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer voxa-glow-btn"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startVoiceRecording()}
                      aria-label="Enregistrer une note vocale"
                      className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#0B1F48] border border-sky-400/25 text-[#00B8FF] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                  )}
                </div>
              )}
            </footer>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-base font-medium text-slate-200">
              Sélectionnez une discussion
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Ou ouvrez votre Coffre-fort secret pour vos échanges privés.
            </p>
          </div>
        )}
      </section>

      {/* PIN Vault Modal */}
      {showPinModal && (
        <PinVaultModal
          mode={showPinModal}
          onClose={() => setShowPinModal(null)}
          onSuccess={() => {
            if (showPinModal === 'setup') {
              onUserUpdated({ ...currentUser, hasVaultPin: true });
              onToast('Code PIN du coffre-fort enregistré.', 'success');
            }
            setShowPinModal(null);
            setVaultUnlocked(true);
            setFilter('vault');
          }}
        />
      )}

      {/* Schedule message modal */}
      {showScheduleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleScheduleSend}
            className="w-full max-w-sm rounded-3xl bg-[#07122B] border border-sky-400/25 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-[#F5B82E]" />
                Programmer un message
              </h3>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Le serveur VOXA enverra automatiquement votre message à l’heure choisie.
            </p>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Contenu du message..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />
            <input
              type="datetime-local"
              value={scheduleValue}
              onChange={(e) => setScheduleValue(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-sm font-semibold cursor-pointer"
            >
              Programmer l’envoi
            </button>
          </form>
        </div>
      )}

      {/* New conversation modal */}
      {showNewChat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#07122B] border border-sky-400/25 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Nouvelle discussion
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChat(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-[#0C1D42] cursor-pointer">
              <span className="flex items-center gap-2 text-sm text-slate-200">
                <Lock className="w-4 h-4 text-[#F5B82E]" />
                Verrouiller dans le coffre-fort
              </span>
              <input
                type="checkbox"
                checked={newChatVault}
                onChange={(e) => setNewChatVault(e.target.checked)}
                className="w-4 h-4 accent-[#00B8FF]"
              />
            </label>

            <div className="flex gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Créer un groupe (nom)..."
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
              />
              <button
                type="button"
                disabled={!newGroupName.trim()}
                onClick={() => void startConversationWithContact()}
                className="min-h-[44px] px-4 rounded-xl bg-[#00B8FF] text-[#03091A] text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Créer
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              <p className="text-xs font-medium text-slate-400">Contacts VOXA</p>
              {contacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void startConversationWithContact(c.id)}
                  className="w-full p-2.5 rounded-xl hover:bg-[#0D214C] flex items-center gap-3 text-left cursor-pointer"
                >
                  <VoxaAvatar src={c.avatarUrl} name={c.displayName} size="sm" isOnline={c.isOnline} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-semibold text-white truncate">
                        {c.displayName}
                      </span>
                      {c.verified && <VerifiedSeal size="sm" />}
                    </div>
                    <p className="text-xs text-slate-400 truncate">@{c.username}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* HD Lightbox */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <div className="w-full max-w-4xl flex items-center justify-between mb-3">
            <span className="text-sm text-slate-200 truncate">{lightboxMedia.name}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerDirectDownload(lightboxMedia.url, lightboxMedia.name);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#00B8FF] text-[#03091A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Télécharger HD
              </button>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="p-2 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <img
            src={lightboxMedia.url}
            alt={lightboxMedia.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] w-auto rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
