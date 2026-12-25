import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Crown,
  EyeOff,
  MessageSquare,
  PhoneCall,
  UserRound,
} from 'lucide-react';
import {
  apiRequest,
  connectVoxaSocket,
  getStoredToken,
  setStoredToken,
} from './lib/api.ts';
import { VOXA_LOGO_URL } from './lib/constants.ts';
import type {
  ActiveCallSession,
  BootstrapPayload,
  Channel,
  Conversation,
  Message,
  Post,
  Story,
  TabId,
  UserProfile,
  WatchRoomState,
} from './types.ts';
import { SplashScreen } from './components/SplashScreen.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { ChatsTab } from './components/ChatsTab.tsx';
import { FeedTab } from './components/FeedTab.tsx';
import { CallsTab } from './components/CallsTab.tsx';
import { ProfileTab } from './components/ProfileTab.tsx';
import { CallOverlay } from './components/CallOverlay.tsx';
import { VoxaAvatar } from './components/VoxaAvatar.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { usePWAInstall } from './hooks/usePWAInstall.ts';

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'error' | 'success';
}

const TABS: Array<{ id: TabId; label: string; shortLabel: string; icon: typeof MessageSquare }> = [
  { id: 'chats', label: 'Discussions', shortLabel: 'Chats', icon: MessageSquare },
  { id: 'feed', label: 'Actus & Réels', shortLabel: 'Réels', icon: Clapperboard },
  { id: 'calls', label: 'Appels & Salons', shortLabel: 'Appels', icon: PhoneCall },
  { id: 'profile', label: 'Profil & Chaînes', shortLabel: 'Profil', icon: UserRound },
];

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [activeTab, setActiveTab] = useState<TabId>('chats');

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [contacts, setContacts] = useState<UserProfile[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [watchRoom, setWatchRoom] = useState<WatchRoomState | null>(null);

  const [typingByConv, setTypingByConv] = useState<Record<string, string>>({});
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [iosBannerDismissed, setIosBannerDismissed] = useState(false);
  const { isIOSSafari, isInstalled } = usePWAInstall();

  const socketRef = useRef<{
    send: (event: string, payload: unknown) => void;
    close: () => void;
  } | null>(null);
  const toastIdRef = useRef(0);

  const pushToast = useCallback(
    (message: string, tone: 'info' | 'error' | 'success' = 'info') => {
      const id = ++toastIdRef.current;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const loadWorkspace = useCallback(async (authToken: string) => {
    setBootstrapping(true);
    try {
      const data = await apiRequest<BootstrapPayload>('/api/bootstrap', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setCurrentUser(data.user);
      setContacts(data.contacts);
      setConversations(data.conversations);
      setMessages(data.messages);
      setStories(data.stories);
      setPosts(data.posts);
      setChannels(data.channels);
      setWatchRoom(data.watchRoom);
    } catch {
      setStoredToken(null);
      setToken(null);
      setCurrentUser(null);
    } finally {
      setBootstrapping(false);
    }
  }, []);

  // Load workspace when token changes
  useEffect(() => {
    if (!token) return;
    void loadWorkspace(token);
  }, [token, loadWorkspace]);

  // Real-time WebSocket subscription
  useEffect(() => {
    if (!token || !currentUser) return;
    const sock = connectVoxaSocket(token, (event, payload) => {
      if (event === 'message:created') {
        const msg = payload as Message;
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id)
            ? prev.map((m) => (m.id === msg.id ? msg : m))
            : [...prev, msg]
        );
        setConversations((prev) =>
          prev
            .map((c) => {
              if (c.id !== msg.conversationId) return c;
              const preview =
                msg.type === 'image'
                  ? 'Photo HD'
                  : msg.type === 'video'
                  ? 'Vidéo HD'
                  : msg.type === 'voice'
                  ? 'Note vocale'
                  : msg.text;
              return {
                ...c,
                lastMessagePreview: preview,
                lastMessageAt: msg.createdAt,
                unreadCount:
                  msg.senderId === currentUser.id ? c.unreadCount : c.unreadCount + 1,
              };
            })
            .sort(
              (a, b) =>
                new Date(b.lastMessageAt).getTime() -
                new Date(a.lastMessageAt).getTime()
            )
        );
      } else if (event === 'message:updated') {
        const msg = payload as Message;
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
      } else if (event === 'message:deleted') {
        const info = payload as { id: string };
        setMessages((prev) => prev.filter((m) => m.id !== info.id));
      } else if (event === 'story:created') {
        const story = payload as Story;
        setStories((prev) =>
          prev.some((s) => s.id === story.id) ? prev : [story, ...prev]
        );
      } else if (event === 'post:created') {
        const post = payload as Post;
        setPosts((prev) =>
          prev.some((p) => p.id === post.id) ? prev : [post, ...prev]
        );
      } else if (event === 'post:updated') {
        const post = payload as Post;
        setPosts((prev) => prev.map((p) => (p.id === post.id ? post : p)));
      } else if (event === 'channel:updated') {
        const ch = payload as Channel;
        setChannels((prev) =>
          prev.some((c) => c.id === ch.id)
            ? prev.map((c) => (c.id === ch.id ? ch : c))
            : [ch, ...prev]
        );
      } else if (event === 'watch:updated') {
        setWatchRoom(payload as WatchRoomState);
      } else if (event === 'presence:updated') {
        const info = payload as { userId: string; isOnline: boolean };
        setContacts((prev) =>
          prev.map((c) =>
            c.id === info.userId ? { ...c, isOnline: info.isOnline } : c
          )
        );
        setConversations((prev) =>
          prev.map((conv) =>
            !conv.isGroup && conv.participantIds.includes(info.userId)
              ? { ...conv, isOnline: info.isOnline }
              : conv
          )
        );
      } else if (event === 'typing') {
        const info = payload as {
          conversationId: string;
          userName: string;
          isTyping: boolean;
        };
        setTypingByConv((prev) => {
          const next = { ...prev };
          if (info.isTyping) {
            next[info.conversationId] = info.userName;
          } else {
            delete next[info.conversationId];
          }
          return next;
        });
      }
    });
    socketRef.current = sock;
    return () => {
      sock.close();
      socketRef.current = null;
    };
  }, [token, currentUser?.id]);

  const handleSendTyping = useCallback((conversationId: string, isTyping: boolean) => {
    socketRef.current?.send('typing', { conversationId, isTyping });
  }, []);

  const handleAuthenticated = (newToken: string, user: UserProfile) => {
    setToken(newToken);
    setCurrentUser(user);
    setActiveTab('chats');
    pushToast(`Bienvenue sur VOXA, ${user.displayName} !`, 'success');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    socketRef.current?.close();
    setStoredToken(null);
    setToken(null);
    setCurrentUser(null);
    setActiveCall(null);
  };

  const unreadBadgeTotal = conversations
    .filter((c) => !c.isVault)
    .reduce((acc, c) => acc + c.unreadCount, 0);

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (!token || (!currentUser && !bootstrapping)) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  if (!currentUser) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-[#03091A] text-white">
        <img
          src={VOXA_LOGO_URL}
          alt="VOXA"
          className="w-16 h-16 rounded-2xl voxa-glow-logo animate-pulse"
        />
        <p className="text-sm text-sky-300">Chargement de votre espace VOXA...</p>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full flex flex-col bg-[#03091A] text-slate-100 overflow-hidden">
      {/* Unified Top Navigation Bar (Mobile & Desktop) — Logo + VOXA + Installer VOXA */}
      <header className="h-[54px] shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-sky-400/15 bg-[#050E24]/95 backdrop-blur-md z-30 pt-safe">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <img
            src={VOXA_LOGO_URL}
            alt="VOXA"
            className="w-8 h-8 rounded-lg voxa-glow-logo shrink-0"
          />
          <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap leading-none">
            VOXA
          </h1>
          <PWAInstallButton variant="mobile" onToast={pushToast} />
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer shrink-0"
        >
          {currentUser.ghostMode && (
            <EyeOff className="w-4 h-4 text-[#00B8FF]" aria-label="Mode Fantôme actif" />
          )}
          <span className="hidden sm:inline font-medium truncate max-w-[140px]">
            {currentUser.displayName}
          </span>
          <VoxaAvatar
            src={currentUser.avatarUrl}
            name={currentUser.displayName}
            size="xs"
            isOnline={!currentUser.ghostMode}
          />
        </button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex flex-col w-[228px] shrink-0 border-r border-sky-400/12 bg-[#040C20] justify-between p-4">
        <div className="space-y-4">
          <p className="px-2 text-[11px] font-medium text-sky-300/75">
            Connectés. Partout.
          </p>

          {/* 4 Main Tabs */}
          <nav className="space-y-1" aria-label="Navigation principale">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#1D6BFF]/30 to-[#00B8FF]/20 text-white border border-[#00B8FF]/35'
                      : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        active ? 'text-[#00B8FF]' : ''
                      }`}
                    />
                    <span>{tab.label}</span>
                  </span>
                  {tab.id === 'chats' && unreadBadgeTotal > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#00B8FF] text-[#03091A] text-[11px] font-bold flex items-center justify-center tabular-nums">
                      {unreadBadgeTotal}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User summary + creator attribution */}
        <div className="space-y-3 pt-4 border-t border-sky-400/10">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="w-full p-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2.5 text-left cursor-pointer"
          >
            <VoxaAvatar
              src={currentUser.avatarUrl}
              name={currentUser.displayName}
              size="sm"
              isOnline={!currentUser.ghostMode}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">
                {currentUser.displayName}
              </p>
              <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                {currentUser.ghostMode ? (
                  <>
                    <EyeOff className="w-3 h-3 text-[#00B8FF]" />
                    Mode Fantôme
                  </>
                ) : (
                  `@${currentUser.username}`
                )}
              </p>
            </div>
          </button>
          <p className="px-2 text-[11px] text-slate-400 flex items-center gap-1.5 leading-snug">
            <Crown className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
            <span>Fondé par Mamadou Barry</span>
          </p>
        </div>
      </aside>

      {/* Main Content Stage */}
      <main className="flex-1 min-h-0 min-w-0 overflow-hidden relative flex flex-col">
        {isIOSSafari && !isInstalled && !iosBannerDismissed && (
          <div className="shrink-0 px-4 py-2 bg-[#092152] border-b border-[#00B8FF]/30 flex items-center justify-between gap-3 text-xs text-sky-100">
            <span className="leading-snug">
              Installer sur iPhone : Appuyez sur <strong>Partager</strong>, puis{' '}
              <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.
            </span>
            <button
              type="button"
              onClick={() => setIosBannerDismissed(true)}
              className="text-sky-300 hover:text-white font-semibold shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden relative">
        {activeTab === 'chats' && (
          <ChatsTab
            currentUser={currentUser}
            contacts={contacts}
            conversations={conversations}
            messages={messages}
            typingByConv={typingByConv}
            onUserUpdated={setCurrentUser}
            onConversationsChanged={setConversations}
            onMessagesChanged={setMessages}
            onSendTyping={handleSendTyping}
            onStartCall={setActiveCall}
            onToast={pushToast}
          />
        )}

        {activeTab === 'feed' && (
          <FeedTab
            currentUser={currentUser}
            stories={stories}
            posts={posts}
            onStoriesChanged={setStories}
            onPostsChanged={setPosts}
            onToast={pushToast}
          />
        )}

        {activeTab === 'calls' && watchRoom && (
          <CallsTab
            contacts={contacts}
            watchRoom={watchRoom}
            onWatchRoomUpdated={setWatchRoom}
            onStartCall={setActiveCall}
            onToast={pushToast}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            currentUser={currentUser}
            channels={channels}
            onUserUpdated={setCurrentUser}
            onChannelsChanged={setChannels}
            onLogout={() => void handleLogout()}
            onToast={pushToast}
          />
        )}
        </div>
      </main>

      {/* Mobile Fixed 4-Tab Bottom Navigation Bar (62px) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden h-[62px] shrink-0 grid grid-cols-4 items-center border-t border-sky-400/15 bg-[#050E24]/95 backdrop-blur-md pb-safe z-30"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-[#00B8FF]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="relative">
                <Icon className="w-[21px] h-[21px]" />
                {tab.id === 'chats' && unreadBadgeTotal > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#00B8FF] text-[#03091A] text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {unreadBadgeTotal}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-medium whitespace-nowrap">
                {tab.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
      </div>

      {/* Fullscreen HD Call Overlay */}
      {activeCall && (
        <CallOverlay
          session={activeCall}
          onEndCall={() => {
            setActiveCall(null);
            pushToast('Appel terminé.', 'info');
          }}
          onToast={pushToast}
        />
      )}

      {/* Subtle Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-xs pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-2xl text-xs font-medium shadow-2xl border backdrop-blur-md ${
                t.tone === 'error'
                  ? 'bg-rose-950/90 border-rose-400/40 text-rose-100'
                  : t.tone === 'success'
                  ? 'bg-[#07264A]/92 border-[#00B8FF]/45 text-sky-100'
                  : 'bg-[#091839]/92 border-sky-400/25 text-slate-100'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
