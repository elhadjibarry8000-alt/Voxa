import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'voxa-store.json');

const FOUNDER_ID = 'user_mamadou_barry';
const FOUNDER_AVATAR = '/src/assets/images/avatar_founder_exec_1798224384261.jpg';
const VOXA_LOGO = '/assets/aistudio/Ic_ne_VOXA_n_on_avec_couronne_et_globe_214ba4ff.png';
const REEL_PARIS = '/src/assets/images/reel_paris_night_1798224382715.jpg';
const REEL_DAKAR = '/src/assets/images/reel_dakar_coast_1798224382666.jpg';
const FEED_STUDIO = '/src/assets/images/feed_creator_studio_1798224383050.jpg';
const FEED_ARENA = '/src/assets/images/feed_live_arena_1798224383637.jpg';
const FEED_CAFE = '/src/assets/images/feed_night_cafe_1798224384812.jpg';

const LANG_NAMES: Record<string, string> = {
  fr: 'français',
  en: 'anglais (English)',
  es: 'espagnol (Español)',
  ar: 'arabe (العربية)',
  pt: 'portugais (Português)',
  de: 'allemand (Deutsch)',
};

// Shared Gemini client strictly on the server
const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  verified: boolean;
  isFounder: boolean;
  ghostMode: boolean;
  vaultPinHash?: string;
  vaultPinSalt?: string;
  lastSeenAt: string;
  createdAt: string;
}

interface StoredOtp {
  email: string;
  mode: 'login' | 'signup';
  displayName?: string;
  salt: string;
  hash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: number;
}

interface StoredConversation {
  id: string;
  title: string;
  subtitle: string;
  avatarUrl: string;
  participantIds: string[];
  isGroup: boolean;
  isVault: boolean;
  verified: boolean;
  lastReadBy: Record<string, string>;
}

interface StoredMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  type: 'text' | 'image' | 'video' | 'voice';
  text: string;
  mediaUrl?: string;
  mediaName?: string;
  voiceDurationSec?: number;
  reactions: Array<{ emoji: string; userIds: string[] }>;
  translations?: Record<string, string>;
  createdAt: string;
  scheduledFor?: string;
  delivered: boolean;
  ephemeralSeconds?: number;
  expiresAt?: string;
}

interface StoredStory {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorVerified: boolean;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl?: string;
  caption: string;
  gradient?: string;
  createdAt: string;
  expiresAt: string;
  viewedBy: string[];
}

interface StoredPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  authorVerified: boolean;
  type: 'photo' | 'reel';
  caption: string;
  location?: string;
  mediaUrl: string;
  mediaName?: string;
  likes: string[];
  comments: Array<{
    id: string;
    authorId: string;
    authorName: string;
    authorAvatar: string;
    text: string;
    createdAt: string;
  }>;
  sharesCount: number;
  createdAt: string;
}

interface StoredChannel {
  id: string;
  name: string;
  handle: string;
  description: string;
  avatarUrl: string;
  ownerId: string;
  verified: boolean;
  followerIds: string[];
  broadcasts: Array<{ id: string; text: string; createdAt: string }>;
  createdAt: string;
}

interface StoredWatchRoom {
  id: string;
  title: string;
  subtitle: string;
  videoIndex: number;
  customVideoUrl?: string;
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  updatedBy: string;
  messages: Array<{
    id: string;
    senderName: string;
    text: string;
    createdAt: string;
  }>;
}

interface Database {
  users: StoredUser[];
  sessions: StoredSession[];
  conversations: StoredConversation[];
  messages: StoredMessage[];
  stories: StoredStory[];
  posts: StoredPost[];
  channels: StoredChannel[];
  watchRoom: StoredWatchRoom;
}

function sha256(value: string, salt = ''): string {
  return crypto.createHash('sha256').update(`${salt}:${value}`).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function makeSeedDb(): Database {
  const now = Date.now();
  const isoAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const isoLater = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

  const users: StoredUser[] = [
    {
      id: FOUNDER_ID,
      email: 'fondateur@voxa.app',
      displayName: 'Mamadou Barry',
      username: 'mamadou.barry',
      bio: 'Fondateur & Créateur de VOXA — Connectés. Partout. Vision produit, messagerie temps réel et expériences immersives.',
      avatarUrl: FOUNDER_AVATAR,
      verified: true,
      isFounder: true,
      ghostMode: false,
      lastSeenAt: isoAgo(1),
      createdAt: isoAgo(40000),
    },
    {
      id: 'user_aminata',
      email: 'aminata@voxa.app',
      displayName: 'Aminata Diallo',
      username: 'aminata.studio',
      bio: 'Directrice créative · Paris & Dakar · Photographie nocturne et design audio.',
      avatarUrl: REEL_DAKAR,
      verified: true,
      isFounder: false,
      ghostMode: false,
      lastSeenAt: isoAgo(4),
      createdAt: isoAgo(25000),
    },
    {
      id: 'user_karim',
      email: 'karim@voxa.app',
      displayName: 'Karim Benali',
      username: 'karim.live',
      bio: 'Producteur de concerts & ingénieur son · Sessions en direct sur VOXA.',
      avatarUrl: FEED_STUDIO,
      verified: false,
      isFounder: false,
      ghostMode: false,
      lastSeenAt: isoAgo(12),
      createdAt: isoAgo(18000),
    },
    {
      id: 'user_lucas',
      email: 'lucas@voxa.app',
      displayName: 'Lucas Morel',
      username: 'lucas.morel',
      bio: 'Réalisateur de Réels verticaux · Cinéma urbain et voyages nocturnes.',
      avatarUrl: REEL_PARIS,
      verified: true,
      isFounder: false,
      ghostMode: false,
      lastSeenAt: isoAgo(22),
      createdAt: isoAgo(15000),
    },
  ];

  const conversations: StoredConversation[] = [
    {
      id: 'conv_welcome_founder',
      title: 'Mamadou Barry',
      subtitle: 'Fondateur officiel de VOXA',
      avatarUrl: FOUNDER_AVATAR,
      participantIds: [FOUNDER_ID],
      isGroup: false,
      isVault: false,
      verified: true,
      lastReadBy: {},
    },
    {
      id: 'conv_aminata',
      title: 'Aminata Diallo',
      subtitle: 'Direction créative · Paris & Dakar',
      avatarUrl: REEL_DAKAR,
      participantIds: ['user_aminata'],
      isGroup: false,
      isVault: false,
      verified: true,
      lastReadBy: {},
    },
    {
      id: 'conv_studio_team',
      title: 'Salon Créateurs VOXA',
      subtitle: 'Groupe · 4 membres',
      avatarUrl: FEED_STUDIO,
      participantIds: [FOUNDER_ID, 'user_aminata', 'user_karim', 'user_lucas'],
      isGroup: true,
      isVault: false,
      verified: true,
      lastReadBy: {},
    },
    {
      id: 'conv_karim_vault',
      title: 'Karim Benali · Confidentiel',
      subtitle: 'Coffre-fort protégé par code PIN',
      avatarUrl: FEED_STUDIO,
      participantIds: ['user_karim'],
      isGroup: false,
      isVault: true,
      verified: false,
      lastReadBy: {},
    },
  ];

  const messages: StoredMessage[] = [
    {
      id: 'msg_w1',
      conversationId: 'conv_welcome_founder',
      senderId: FOUNDER_ID,
      senderName: 'Mamadou Barry',
      type: 'text',
      text: 'Bienvenue sur VOXA — Connectés. Partout. J’ai conçu cette application pour réunir discussions instantanées, réels HD, appels en direct et confidentialité absolue au même endroit.',
      reactions: [{ emoji: '🔥', userIds: [FOUNDER_ID] }],
      createdAt: isoAgo(48),
      delivered: true,
    },
    {
      id: 'msg_w2',
      conversationId: 'conv_welcome_founder',
      senderId: FOUNDER_ID,
      senderName: 'Mamadou Barry',
      type: 'voice',
      text: 'Note vocale de bienvenue — testez le sélecteur de vitesse 1x / 1.5x / 2x.',
      voiceDurationSec: 18,
      reactions: [{ emoji: '👏', userIds: ['user_aminata'] }],
      createdAt: isoAgo(42),
      delivered: true,
    },
    {
      id: 'msg_a1',
      conversationId: 'conv_aminata',
      senderId: 'user_aminata',
      senderName: 'Aminata Diallo',
      type: 'text',
      text: 'Hello ! Les nouveaux visuels de la corniche de Dakar au crépuscule sont prêts. Tu peux traduire ce message en 6 langues directement avec le bouton dédié.',
      reactions: [{ emoji: '❤️', userIds: [FOUNDER_ID] }],
      createdAt: isoAgo(26),
      delivered: true,
    },
    {
      id: 'msg_a2',
      conversationId: 'conv_aminata',
      senderId: 'user_aminata',
      senderName: 'Aminata Diallo',
      type: 'image',
      text: 'Aperçu HD de la séance photo à Dakar',
      mediaUrl: REEL_DAKAR,
      mediaName: 'dakar-crepuscule-hd.jpg',
      reactions: [{ emoji: '🔥', userIds: ['user_lucas'] }],
      createdAt: isoAgo(24),
      delivered: true,
    },
    {
      id: 'msg_g1',
      conversationId: 'conv_studio_team',
      senderId: 'user_lucas',
      senderName: 'Lucas Morel',
      type: 'text',
      text: 'On lance la session Regarder une vidéo ensemble ce soir à 21h dans l’onglet Appels & Salons !',
      reactions: [
        { emoji: '👍', userIds: [FOUNDER_ID, 'user_aminata'] },
      ],
      createdAt: isoAgo(18),
      delivered: true,
    },
    {
      id: 'msg_g2',
      conversationId: 'conv_studio_team',
      senderId: 'user_karim',
      senderName: 'Karim Benali',
      type: 'image',
      text: 'La scène et l’éclairage bleu nuit sont prêts pour la diffusion en direct.',
      mediaUrl: FEED_ARENA,
      mediaName: 'voxa-arena-live.jpg',
      reactions: [{ emoji: '🔥', userIds: ['user_aminata', 'user_lucas'] }],
      createdAt: isoAgo(15),
      delivered: true,
    },
    {
      id: 'msg_v1',
      conversationId: 'conv_karim_vault',
      senderId: 'user_karim',
      senderName: 'Karim Benali',
      type: 'text',
      text: 'Ceci est un échange protégé dans votre Coffre-fort secret. Les accès sont chiffrés et verrouillés par votre code PIN personnel.',
      reactions: [],
      createdAt: isoAgo(9),
      delivered: true,
    },
  ];

  const stories: StoredStory[] = [
    {
      id: 'story_1',
      authorId: FOUNDER_ID,
      authorName: 'Mamadou Barry',
      authorAvatar: FOUNDER_AVATAR,
      authorVerified: true,
      mediaType: 'image',
      mediaUrl: FEED_ARENA,
      caption: 'VOXA — Connectés. Partout. Bienvenue dans la nouvelle génération.',
      createdAt: isoAgo(90),
      expiresAt: isoLater(22),
      viewedBy: [],
    },
    {
      id: 'story_2',
      authorId: 'user_aminata',
      authorName: 'Aminata',
      authorAvatar: REEL_DAKAR,
      authorVerified: true,
      mediaType: 'image',
      mediaUrl: REEL_DAKAR,
      caption: 'Heure bleue sur la corniche atlantique de Dakar.',
      createdAt: isoAgo(140),
      expiresAt: isoLater(21),
      viewedBy: [],
    },
    {
      id: 'story_3',
      authorId: 'user_lucas',
      authorName: 'Lucas',
      authorAvatar: REEL_PARIS,
      authorVerified: true,
      mediaType: 'image',
      mediaUrl: REEL_PARIS,
      caption: 'Reflets électriques sur la Seine après la pluie.',
      createdAt: isoAgo(210),
      expiresAt: isoLater(20),
      viewedBy: [],
    },
    {
      id: 'story_4',
      authorId: 'user_karim',
      authorName: 'Karim',
      authorAvatar: FEED_STUDIO,
      authorVerified: false,
      mediaType: 'image',
      mediaUrl: FEED_CAFE,
      caption: 'Pause espresso avant la session nocturne en studio.',
      createdAt: isoAgo(290),
      expiresAt: isoLater(19),
      viewedBy: [],
    },
  ];

  const posts: StoredPost[] = [
    {
      id: 'post_1',
      authorId: FOUNDER_ID,
      authorName: 'Mamadou Barry',
      authorUsername: 'mamadou.barry',
      authorAvatar: FOUNDER_AVATAR,
      authorVerified: true,
      type: 'photo',
      location: 'Paris · Lancement Officiel',
      caption: 'VOXA prend vie. Une interface rapide, sombre et lumineuse conçue pour réunir tout le monde sans compromis.',
      mediaUrl: FEED_ARENA,
      mediaName: 'voxa-lancement-officiel.jpg',
      likes: ['user_aminata', 'user_karim', 'user_lucas'],
      comments: [
        {
          id: 'cmt_1',
          authorId: 'user_aminata',
          authorName: 'Aminata Diallo',
          authorAvatar: REEL_DAKAR,
          text: 'L’identité bleu nuit et or est magnifique. Bravo Mamadou !',
          createdAt: isoAgo(65),
        },
        {
          id: 'cmt_2',
          authorId: 'user_lucas',
          authorName: 'Lucas Morel',
          authorAvatar: REEL_PARIS,
          text: 'Les réels verticaux et la traduction instantanée sont ultra fluides.',
          createdAt: isoAgo(38),
        },
      ],
      sharesCount: 24,
      createdAt: isoAgo(110),
    },
    {
      id: 'post_2',
      authorId: 'user_lucas',
      authorName: 'Lucas Morel',
      authorUsername: 'lucas.morel',
      authorAvatar: REEL_PARIS,
      authorVerified: true,
      type: 'reel',
      location: 'Paris · Pont de Bir-Hakeim',
      caption: 'Minuit sur la Seine — capture verticale haute définition à partager en direct.',
      mediaUrl: REEL_PARIS,
      mediaName: 'reel-paris-minuit.jpg',
      likes: [FOUNDER_ID, 'user_aminata'],
      comments: [
        {
          id: 'cmt_3',
          authorId: 'user_karim',
          authorName: 'Karim Benali',
          authorAvatar: FEED_STUDIO,
          text: 'Les reflets cyan sur l’eau sont incroyables.',
          createdAt: isoAgo(52),
        },
      ],
      sharesCount: 19,
      createdAt: isoAgo(180),
    },
    {
      id: 'post_3',
      authorId: 'user_aminata',
      authorName: 'Aminata Diallo',
      authorUsername: 'aminata.studio',
      authorAvatar: REEL_DAKAR,
      authorVerified: true,
      type: 'reel',
      location: 'Dakar · Corniche Ouest',
      caption: 'Quand l’horizon atlantique rencontre les lumières du soir.',
      mediaUrl: REEL_DAKAR,
      mediaName: 'reel-dakar-horizon.jpg',
      likes: [FOUNDER_ID, 'user_lucas', 'user_karim'],
      comments: [],
      sharesCount: 31,
      createdAt: isoAgo(240),
    },
    {
      id: 'post_4',
      authorId: 'user_karim',
      authorName: 'Karim Benali',
      authorUsername: 'karim.live',
      authorAvatar: FEED_STUDIO,
      authorVerified: false,
      type: 'photo',
      location: 'Studio Nocturne',
      caption: 'Préparation des prochaines notes vocales HD et des salons audio en direct.',
      mediaUrl: FEED_STUDIO,
      mediaName: 'studio-nocturne.jpg',
      likes: [FOUNDER_ID],
      comments: [],
      sharesCount: 9,
      createdAt: isoAgo(320),
    },
  ];

  const channels: StoredChannel[] = [
    {
      id: 'ch_voxa_official',
      name: 'VOXA Officiel',
      handle: '@voxa.officiel',
      description: 'Annonces officielles, nouveautés produit et notes directes de Mamadou Barry.',
      avatarUrl: VOXA_LOGO,
      ownerId: FOUNDER_ID,
      verified: true,
      followerIds: [FOUNDER_ID, 'user_aminata', 'user_karim', 'user_lucas'],
      broadcasts: [
        {
          id: 'br_1',
          text: 'VOXA est désormais ouvert en version web et mobile plein écran. Testez le Coffre-fort secret, les messages programmés et le mode Fantôme.',
          createdAt: isoAgo(95),
        },
        {
          id: 'br_2',
          text: 'Application conçue, fondée et développée par Mamadou Barry — Propriété exclusive.',
          createdAt: isoAgo(300),
        },
      ],
      createdAt: isoAgo(30000),
    },
    {
      id: 'ch_creators_club',
      name: 'Créateurs Nocturnes',
      handle: '@createurs.voxa',
      description: 'Photographie de nuit, Réels verticaux et ateliers créatifs internationaux.',
      avatarUrl: REEL_PARIS,
      ownerId: 'user_aminata',
      verified: true,
      followerIds: [FOUNDER_ID, 'user_aminata'],
      broadcasts: [
        {
          id: 'br_3',
          text: 'Thème de la semaine : reflets bleus et lumières urbaines. Publiez votre Réel dans l’onglet Actus & Réels !',
          createdAt: isoAgo(210),
        },
      ],
      createdAt: isoAgo(14000),
    },
    {
      id: 'ch_live_music',
      name: 'VOXA Live & Scènes',
      handle: '@voxa.live',
      description: 'Sessions audio HD, concerts en direct et soirées Regarder une vidéo ensemble.',
      avatarUrl: FEED_ARENA,
      ownerId: 'user_karim',
      verified: false,
      followerIds: ['user_karim', 'user_lucas'],
      broadcasts: [
        {
          id: 'br_4',
          text: 'Rejoignez le salon cinéma synchronisé dans l’onglet Appels & Salons pour visionner le Keynote VOXA.',
          createdAt: isoAgo(160),
        },
      ],
      createdAt: isoAgo(9000),
    },
  ];

  const watchRoom: StoredWatchRoom = {
    id: 'room_voxa_cinema',
    title: 'Keynote VOXA · Vision Mondiale',
    subtitle: 'Salon synchronisé en direct',
    videoIndex: 0,
    isPlaying: false,
    currentTime: 0,
    updatedAt: now,
    updatedBy: 'Mamadou Barry',
    messages: [
      {
        id: 'wm_1',
        senderName: 'Mamadou Barry',
        text: 'Bienvenue dans le salon Regarder ensemble ! Lancez la lecture ou changez de programme pour synchroniser tout le monde.',
        createdAt: isoAgo(20),
      },
      {
        id: 'wm_2',
        senderName: 'Aminata Diallo',
        text: 'Le son et la synchronisation en temps réel sont parfaits.',
        createdAt: isoAgo(12),
      },
    ],
  };

  return {
    users,
    sessions: [],
    conversations,
    messages,
    stories,
    posts,
    channels,
    watchRoom,
  };
}

function loadDb(): Database {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      const seed = makeSeedDb();
      fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(raw) as Database;
  } catch (err) {
    console.error('Erreur chargement base VOXA, réinitialisation:', err);
    return makeSeedDb();
  }
}

let db: Database = loadDb();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persistDb() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DB_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      fs.renameSync(tmp, DB_PATH);
    } catch (err) {
      console.error('Erreur sauvegarde base VOXA:', err);
    }
  }, 150);
}

// In-memory OTP store (ephemeral, hashed, expiring in 10 min)
const otpStore = new Map<string, StoredOtp>();

// Connected WebSocket clients keyed by socket
interface WsClient {
  ws: WebSocket;
  userId: string;
}
const wsClients = new Set<WsClient>();

function isUserVisiblyOnline(userId: string): boolean {
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.ghostMode) return false;
  if (userId === FOUNDER_ID || userId === 'user_aminata') return true;
  for (const client of wsClients) {
    if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
      return true;
    }
  }
  return false;
}

function broadcastEvent(event: string, payload: unknown, filterFn?: (c: WsClient) => boolean) {
  const data = JSON.stringify({ event, payload });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (filterFn && !filterFn(client)) continue;
    client.ws.send(data);
  }
}

function sanitizeUser(u: StoredUser, viewerId?: string) {
  const isSelf = viewerId === u.id;
  return {
    id: u.id,
    email: isSelf ? u.email : '',
    displayName: u.displayName,
    username: u.username,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    verified: u.verified,
    isFounder: u.isFounder,
    ghostMode: u.ghostMode,
    hasVaultPin: Boolean(u.vaultPinHash),
    isOnline: isSelf ? !u.ghostMode : isUserVisiblyOnline(u.id),
    lastSeenAt: u.lastSeenAt,
  };
}

function buildConversationsForUser(userId: string) {
  return db.conversations
    .filter((c) => c.participantIds.includes(userId))
    .map((c) => {
      const msgs = db.messages.filter(
        (m) =>
          m.conversationId === c.id &&
          (m.delivered || m.senderId === userId)
      );
      const last = msgs.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )[0];
      const lastReadIso = c.lastReadBy[userId];
      const unreadCount = msgs.filter(
        (m) =>
          m.senderId !== userId &&
          m.delivered &&
          (!lastReadIso || new Date(m.createdAt) > new Date(lastReadIso))
      ).length;

      const peerId = !c.isGroup
        ? c.participantIds.find((id) => id !== userId)
        : undefined;

      let title = c.title;
      let avatarUrl = c.avatarUrl;
      let verified = c.verified;
      if (!c.isGroup && peerId) {
        const peer = db.users.find((u) => u.id === peerId);
        if (peer) {
          title = peer.displayName;
          avatarUrl = peer.avatarUrl;
          verified = peer.verified;
        }
      }

      let preview = 'Aucun message pour le moment';
      if (last) {
        if (!last.delivered && last.scheduledFor) {
          preview = 'Message programmé';
        } else if (last.type === 'image') {
          preview = 'Photo HD';
        } else if (last.type === 'video') {
          preview = 'Vidéo HD';
        } else if (last.type === 'voice') {
          preview = 'Note vocale';
        } else {
          preview = last.text;
        }
      }

      return {
        id: c.id,
        title,
        subtitle: c.subtitle,
        avatarUrl,
        participantIds: c.participantIds,
        isGroup: c.isGroup,
        isVault: c.isVault,
        verified,
        unreadCount,
        isOnline: peerId ? isUserVisiblyOnline(peerId) : true,
        lastMessagePreview: preview,
        lastMessageAt: last ? last.createdAt : new Date().toISOString(),
      };
    })
    .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
}

function ensureUserJoinedStarterSpaces(userId: string) {
  let changed = false;
  for (const convId of [
    'conv_welcome_founder',
    'conv_aminata',
    'conv_studio_team',
    'conv_karim_vault',
  ]) {
    const conv = db.conversations.find((c) => c.id === convId);
    if (conv && !conv.participantIds.includes(userId)) {
      conv.participantIds.push(userId);
      changed = true;
    }
  }
  const officialCh = db.channels.find((ch) => ch.id === 'ch_voxa_official');
  if (officialCh && !officialCh.followerIds.includes(userId)) {
    officialCh.followerIds.push(userId);
    changed = true;
  }
  if (changed) persistDb();
}

function getAuthUser(req: express.Request): StoredUser | null {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const tokenHash = sha256(match[1]);
  const session = db.sessions.find((s) => timingSafeHexEqual(s.tokenHash, tokenHash));
  if (!session) return null;
  return db.users.find((u) => u.id === session.userId) || null;
}

const app = express();
app.use(express.json({ limit: '20mb' }));

// PWA headers ensuring fresh Service Worker updates & valid manifest MIME type
app.get('/sw.js', (_req, res, next) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  const candidate =
    process.env.NODE_ENV === 'production'
      ? path.join(__dirname, 'dist', 'sw.js')
      : path.join(__dirname, 'public', 'sw.js');
  if (fs.existsSync(candidate)) {
    res.sendFile(candidate);
    return;
  }
  next();
});

app.get('/manifest.json', (_req, res, next) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  const candidate =
    process.env.NODE_ENV === 'production'
      ? path.join(__dirname, 'dist', 'manifest.json')
      : path.join(__dirname, 'public', 'manifest.json');
  if (fs.existsSync(candidate)) {
    res.sendFile(candidate);
    return;
  }
  next();
});

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
    return;
  }
  (req as express.Request & { authUser: StoredUser }).authUser = user;
  next();
}

// ---------- AUTH: 6-digit email OTP ----------
app.post('/api/auth/request-code', (req, res) => {
  const rawEmail = String(req.body?.email || '').trim().toLowerCase();
  const mode = req.body?.mode === 'signup' ? 'signup' : 'login';
  const displayName = String(req.body?.displayName || '').trim().slice(0, 60);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    res.status(400).json({ error: 'Veuillez saisir une adresse e-mail valide.' });
    return;
  }

  const existing = db.users.find((u) => u.email.toLowerCase() === rawEmail);
  if (mode === 'signup') {
    if (!displayName || displayName.length < 2) {
      res.status(400).json({ error: 'Veuillez saisir votre nom complet (au moins 2 caractères).' });
      return;
    }
    if (existing) {
      res.status(409).json({
        error: 'Un compte existe déjà avec cet e-mail. Utilisez le bouton « Se connecter ».',
      });
      return;
    }
  } else if (!existing && rawEmail !== 'fondateur@voxa.app') {
    // Allow seamless onboarding prompt when email not registered yet
    res.status(404).json({
      error: 'Aucun compte trouvé pour cet e-mail. Cliquez sur « Créer un compte » pour vous inscrire.',
    });
    return;
  }

  const prev = otpStore.get(rawEmail);
  if (prev && Date.now() - prev.sentAt < 10_000) {
    res.status(429).json({ error: 'Patientez quelques secondes avant de redemander un code.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  otpStore.set(rawEmail, {
    email: rawEmail,
    mode,
    displayName: displayName || undefined,
    salt,
    hash: sha256(code, salt),
    expiresAt: Date.now() + 10 * 60_000,
    attempts: 0,
    sentAt: Date.now(),
  });

  // In this sandbox without external SMTP credentials, deliver an in-app preview code
  // so users verify directly inside VOXA with zero external web redirection.
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
  res.json({
    ok: true,
    email: rawEmail,
    expiresInSec: 600,
    deliveryMode: hasSmtp ? 'email' : 'in-app',
    previewCode: hasSmtp ? undefined : code,
    message: hasSmtp
      ? `Un code de confirmation à 6 chiffres a été envoyé à ${rawEmail}.`
      : `Code de confirmation à 6 chiffres généré directement pour ${rawEmail}.`,
  });
});

app.post('/api/auth/verify-code', (req, res) => {
  const rawEmail = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').replace(/\D/g, '');
  if (code.length !== 6) {
    res.status(400).json({ error: 'Saisissez les 6 chiffres du code de confirmation.' });
    return;
  }

  const record = otpStore.get(rawEmail);
  if (!record || Date.now() > record.expiresAt) {
    otpStore.delete(rawEmail);
    res.status(400).json({ error: 'Code expiré ou introuvable. Demandez un nouveau code.' });
    return;
  }

  if (record.attempts >= 5) {
    otpStore.delete(rawEmail);
    res.status(429).json({ error: 'Trop de tentatives. Veuillez demander un nouveau code.' });
    return;
  }

  record.attempts += 1;
  const candidateHash = sha256(code, record.salt);
  if (!timingSafeHexEqual(candidateHash, record.hash)) {
    res.status(400).json({
      error: `Code incorrect. Il vous reste ${Math.max(0, 5 - record.attempts)} tentative(s).`,
    });
    return;
  }

  otpStore.delete(rawEmail);

  let user = db.users.find((u) => u.email.toLowerCase() === rawEmail);
  if (!user) {
    const cleanName = record.displayName || rawEmail.split('@')[0];
    const baseHandle = cleanName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 22) || 'membre';
    user = {
      id: `user_${crypto.randomBytes(6).toString('hex')}`,
      email: rawEmail,
      displayName: cleanName,
      username: `${baseHandle}.${crypto.randomInt(10, 99)}`,
      bio: 'Connecté sur VOXA — Connectés. Partout.',
      avatarUrl: VOXA_LOGO,
      verified: false,
      isFounder: false,
      ghostMode: false,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
  } else {
    user.lastSeenAt = new Date().toISOString();
  }

  ensureUserJoinedStarterSpaces(user.id);

  const rawToken = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    tokenHash: sha256(rawToken),
    userId: user.id,
    createdAt: Date.now(),
  });
  // Keep latest 100 sessions
  if (db.sessions.length > 100) {
    db.sessions = db.sessions.slice(-100);
  }
  persistDb();

  res.json({
    token: rawToken,
    user: sanitizeUser(user, user.id),
  });
});

app.post('/api/auth/logout', (req, res) => {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (match) {
    const tokenHash = sha256(match[1]);
    db.sessions = db.sessions.filter((s) => !timingSafeHexEqual(s.tokenHash, tokenHash));
    persistDb();
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  res.json({ user: sanitizeUser(user, user.id) });
});

// ---------- BOOTSTRAP ----------
app.get('/api/bootstrap', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  ensureUserJoinedStarterSpaces(user.id);

  const nowMs = Date.now();
  const conversations = buildConversationsForUser(user.id);
  const convIds = new Set(conversations.map((c) => c.id));
  const messages = db.messages
    .filter(
      (m) =>
        convIds.has(m.conversationId) &&
        (m.delivered || m.senderId === user.id) &&
        (!m.expiresAt || new Date(m.expiresAt).getTime() > nowMs)
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const stories = db.stories
    .filter((s) => new Date(s.expiresAt).getTime() > nowMs)
    .map((s) => ({
      id: s.id,
      authorId: s.authorId,
      authorName: s.authorName,
      authorAvatar: s.authorAvatar,
      authorVerified: s.authorVerified,
      mediaType: s.mediaType,
      mediaUrl: s.mediaUrl,
      caption: s.caption,
      gradient: s.gradient,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      viewedByMe: s.viewedBy.includes(user.id),
    }))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const posts = [...db.posts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const activeWatchCount = Math.max(2, wsClients.size + 1);

  res.json({
    user: sanitizeUser(user, user.id),
    contacts: db.users.filter((u) => u.id !== user.id).map((u) => sanitizeUser(u, user.id)),
    conversations,
    messages,
    stories,
    posts,
    channels: db.channels,
    watchRoom: {
      ...db.watchRoom,
      participantCount: activeWatchCount,
    },
  });
});

// ---------- PROFILE & GHOST MODE ----------
app.patch('/api/profile', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  if (typeof req.body?.displayName === 'string') {
    const val = req.body.displayName.trim().slice(0, 50);
    if (val.length >= 2) user.displayName = val;
  }
  if (typeof req.body?.bio === 'string') {
    user.bio = req.body.bio.trim().slice(0, 220);
  }
  if (typeof req.body?.avatarUrl === 'string' && req.body.avatarUrl.length < 4_000_000) {
    if (
      req.body.avatarUrl.startsWith('data:image/') ||
      req.body.avatarUrl.startsWith('/') ||
      req.body.avatarUrl.startsWith('https://')
    ) {
      user.avatarUrl = req.body.avatarUrl;
    }
  }
  if (typeof req.body?.ghostMode === 'boolean') {
    user.ghostMode = req.body.ghostMode;
    broadcastEvent('presence:updated', {
      userId: user.id,
      isOnline: isUserVisiblyOnline(user.id),
    });
  }
  user.lastSeenAt = new Date().toISOString();
  persistDb();
  res.json({ user: sanitizeUser(user, user.id) });
});

// ---------- SECRET VAULT PIN ----------
app.post('/api/vault/set-pin', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const pin = String(req.body?.pin || '').replace(/\D/g, '');
  if (pin.length !== 4) {
    res.status(400).json({ error: 'Le code PIN du coffre-fort doit contenir exactement 4 chiffres.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  user.vaultPinSalt = salt;
  user.vaultPinHash = sha256(pin, salt);
  persistDb();
  res.json({ ok: true, user: sanitizeUser(user, user.id) });
});

app.post('/api/vault/verify-pin', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const pin = String(req.body?.pin || '').replace(/\D/g, '');
  if (!user.vaultPinHash || !user.vaultPinSalt) {
    res.status(400).json({ error: 'Aucun code PIN configuré. Créez-en un d’abord.' });
    return;
  }
  const ok = timingSafeHexEqual(sha256(pin, user.vaultPinSalt), user.vaultPinHash);
  if (!ok) {
    res.status(403).json({ error: 'Code PIN incorrect.' });
    return;
  }
  res.json({ ok: true });
});

// ---------- CONVERSATIONS ----------
app.post('/api/conversations', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId : '';
  const isVault = Boolean(req.body?.isVault);
  const title = String(req.body?.title || '').trim().slice(0, 60);

  if (peerId) {
    const peer = db.users.find((u) => u.id === peerId);
    if (!peer) {
      res.status(404).json({ error: 'Contact introuvable.' });
      return;
    }
    const existing = db.conversations.find(
      (c) =>
        !c.isGroup &&
        c.participantIds.length === 2 &&
        c.participantIds.includes(user.id) &&
        c.participantIds.includes(peerId)
    );
    if (existing) {
      if (isVault) existing.isVault = true;
      persistDb();
      res.json({
        conversation: buildConversationsForUser(user.id).find((c) => c.id === existing.id),
      });
      return;
    }
    const conv: StoredConversation = {
      id: `conv_${crypto.randomBytes(6).toString('hex')}`,
      title: peer.displayName,
      subtitle: peer.bio.slice(0, 48) || `@${peer.username}`,
      avatarUrl: peer.avatarUrl,
      participantIds: [user.id, peer.id],
      isGroup: false,
      isVault,
      verified: peer.verified,
      lastReadBy: {},
    };
    db.conversations.unshift(conv);
    persistDb();
    res.json({
      conversation: buildConversationsForUser(user.id).find((c) => c.id === conv.id),
    });
    return;
  }

  if (!title) {
    res.status(400).json({ error: 'Choisissez un contact ou un nom de salon.' });
    return;
  }
  const conv: StoredConversation = {
    id: `conv_${crypto.randomBytes(6).toString('hex')}`,
    title,
    subtitle: isVault ? 'Coffre-fort privé verrouillé' : 'Nouvelle discussion',
    avatarUrl: VOXA_LOGO,
    participantIds: [user.id, FOUNDER_ID],
    isGroup: true,
    isVault,
    verified: false,
    lastReadBy: {},
  };
  db.conversations.unshift(conv);
  persistDb();
  res.json({
    conversation: buildConversationsForUser(user.id).find((c) => c.id === conv.id),
  });
});

app.patch('/api/conversations/:id/vault', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const conv = db.conversations.find(
    (c) => c.id === req.params.id && c.participantIds.includes(user.id)
  );
  if (!conv) {
    res.status(404).json({ error: 'Discussion introuvable.' });
    return;
  }
  conv.isVault = Boolean(req.body?.isVault);
  persistDb();
  res.json({ ok: true, isVault: conv.isVault });
});

app.post('/api/conversations/:id/read', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const conv = db.conversations.find(
    (c) => c.id === req.params.id && c.participantIds.includes(user.id)
  );
  if (conv) {
    conv.lastReadBy[user.id] = new Date().toISOString();
    persistDb();
  }
  res.json({ ok: true });
});

// ---------- MESSAGES (Real-time, Scheduled, Ephemeral, Media, Voice) ----------
app.post('/api/messages', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const conversationId = String(req.body?.conversationId || '');
  const conv = db.conversations.find(
    (c) => c.id === conversationId && c.participantIds.includes(user.id)
  );
  if (!conv) {
    res.status(404).json({ error: 'Discussion introuvable.' });
    return;
  }

  const type = ['text', 'image', 'video', 'voice'].includes(req.body?.type)
    ? (req.body.type as StoredMessage['type'])
    : 'text';
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  const mediaUrl =
    typeof req.body?.mediaUrl === 'string' && req.body.mediaUrl.length < 15_000_000
      ? req.body.mediaUrl
      : undefined;
  const mediaName =
    typeof req.body?.mediaName === 'string'
      ? req.body.mediaName.slice(0, 120)
      : undefined;
  const voiceDurationSec =
    typeof req.body?.voiceDurationSec === 'number'
      ? Math.max(1, Math.min(600, Math.round(req.body.voiceDurationSec)))
      : undefined;

  if (type === 'text' && !text) {
    res.status(400).json({ error: 'Le message ne peut pas être vide.' });
    return;
  }
  if ((type === 'image' || type === 'video') && !mediaUrl) {
    res.status(400).json({ error: 'Aucun média fourni.' });
    return;
  }

  const scheduledForRaw =
    typeof req.body?.scheduledFor === 'string' && req.body.scheduledFor
      ? new Date(req.body.scheduledFor).getTime()
      : NaN;
  const isScheduled = Number.isFinite(scheduledForRaw) && scheduledForRaw > Date.now() + 2000;

  const ephemeralSeconds =
    typeof req.body?.ephemeralSeconds === 'number' && req.body.ephemeralSeconds > 0
      ? Math.min(86400 * 7, req.body.ephemeralSeconds)
      : undefined;

  const nowIso = new Date().toISOString();
  const msg: StoredMessage = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    conversationId,
    senderId: user.id,
    senderName: user.displayName,
    type,
    text,
    mediaUrl,
    mediaName,
    voiceDurationSec,
    reactions: [],
    createdAt: isScheduled ? new Date(scheduledForRaw).toISOString() : nowIso,
    scheduledFor: isScheduled ? new Date(scheduledForRaw).toISOString() : undefined,
    delivered: !isScheduled,
    ephemeralSeconds,
    expiresAt:
      !isScheduled && ephemeralSeconds
        ? new Date(Date.now() + ephemeralSeconds * 1000).toISOString()
        : undefined,
  };

  db.messages.push(msg);
  conv.lastReadBy[user.id] = nowIso;
  persistDb();

  if (!isScheduled) {
    broadcastEvent('message:created', msg, (c) =>
      conv.participantIds.includes(c.userId)
    );
  }
  res.json({ message: msg });
});

app.post('/api/messages/:id/react', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const emoji = String(req.body?.emoji || '').trim().slice(0, 8);
  if (!emoji) {
    res.status(400).json({ error: 'Émoji manquant.' });
    return;
  }
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'Message introuvable.' });
    return;
  }
  const conv = db.conversations.find((c) => c.id === msg.conversationId);
  if (!conv || !conv.participantIds.includes(user.id)) {
    res.status(403).json({ error: 'Accès refusé.' });
    return;
  }

  let bucket = msg.reactions.find((r) => r.emoji === emoji);
  if (!bucket) {
    bucket = { emoji, userIds: [user.id] };
    msg.reactions.push(bucket);
  } else if (bucket.userIds.includes(user.id)) {
    bucket.userIds = bucket.userIds.filter((id) => id !== user.id);
    if (bucket.userIds.length === 0) {
      msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
    }
  } else {
    bucket.userIds.push(user.id);
  }
  persistDb();
  broadcastEvent('message:updated', msg, (c) =>
    conv.participantIds.includes(c.userId)
  );
  res.json({ message: msg });
});

app.delete('/api/messages/:id', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.json({ ok: true });
    return;
  }
  const conv = db.conversations.find((c) => c.id === msg.conversationId);
  if (!conv || !conv.participantIds.includes(user.id)) {
    res.status(403).json({ error: 'Accès refusé.' });
    return;
  }
  db.messages = db.messages.filter((m) => m.id !== msg.id);
  persistDb();
  broadcastEvent(
    'message:deleted',
    { id: msg.id, conversationId: msg.conversationId },
    (c) => conv.participantIds.includes(c.userId)
  );
  res.json({ ok: true });
});

// ---------- INSTANT TRANSLATION (6 Languages via Gemini API server-side) ----------
app.post('/api/translate', requireAuth, async (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const targetLang = String(req.body?.targetLang || 'en');
  const text = String(req.body?.text || '').trim().slice(0, 3000);
  const messageId = typeof req.body?.messageId === 'string' ? req.body.messageId : '';

  if (!LANG_NAMES[targetLang]) {
    res.status(400).json({ error: 'Langue de traduction non prise en charge.' });
    return;
  }
  if (!text) {
    res.status(400).json({ error: 'Aucun texte à traduire.' });
    return;
  }

  // Return cached translation if already saved on the message
  if (messageId) {
    const msg = db.messages.find((m) => m.id === messageId);
    if (msg?.translations?.[targetLang]) {
      res.json({ translatedText: msg.translations[targetLang], targetLang, cached: true });
      return;
    }
  }

  if (!ai) {
    res.status(503).json({
      error:
        'Le service de traduction instantanée nécessite la clé API Gemini configurée côté serveur dans Settings > Secrets.',
    });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: text,
      system_instruction: `Tu es un traducteur de messagerie instantanée fidèle et naturel. Traduis exactement le message de l'utilisateur en ${LANG_NAMES[targetLang]}. Conserve les émojis, le ton et la ponctuation. Réponds UNIQUEMENT par la traduction finale sans guillemets ni explication.`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const translatedText = interaction.output_text?.trim();
    if (!translatedText) {
      res.status(502).json({ error: 'La traduction est revenue vide. Réessayez.' });
      return;
    }
    if (messageId) {
      const msg = db.messages.find((m) => m.id === messageId);
      const conv = msg && db.conversations.find((c) => c.id === msg.conversationId);
      if (msg && conv && conv.participantIds.includes(user.id)) {
        msg.translations = { ...(msg.translations || {}), [targetLang]: translatedText };
        persistDb();
        broadcastEvent('message:updated', msg, (c) =>
          conv.participantIds.includes(c.userId)
        );
      }
    }
    res.json({ translatedText, targetLang });
  } catch (err) {
    console.error('Erreur traduction Gemini:', err);
    res.status(502).json({
      error: 'Traduction temporairement indisponible. Vérifiez la connexion ou la clé API dans Settings > Secrets.',
    });
  }
});

// ---------- STORIES 24H ----------
app.post('/api/stories', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const caption = String(req.body?.caption || '').trim().slice(0, 220);
  const mediaType = ['image', 'video', 'text'].includes(req.body?.mediaType)
    ? (req.body.mediaType as StoredStory['mediaType'])
    : 'text';
  const mediaUrl =
    typeof req.body?.mediaUrl === 'string' && req.body.mediaUrl.length < 15_000_000
      ? req.body.mediaUrl
      : undefined;
  const gradient =
    typeof req.body?.gradient === 'string'
      ? req.body.gradient.slice(0, 120)
      : 'from-[#00B8FF] via-[#1D6BFF] to-[#03091A]';

  if (mediaType !== 'text' && !mediaUrl) {
    res.status(400).json({ error: 'Ajoutez une photo ou vidéo pour votre statut.' });
    return;
  }
  if (mediaType === 'text' && !caption) {
    res.status(400).json({ error: 'Écrivez un message pour votre statut.' });
    return;
  }

  const now = new Date();
  const story: StoredStory = {
    id: `story_${crypto.randomBytes(6).toString('hex')}`,
    authorId: user.id,
    authorName: user.displayName.split(' ')[0],
    authorAvatar: user.avatarUrl,
    authorVerified: user.verified,
    mediaType,
    mediaUrl,
    caption,
    gradient,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 24 * 3_600_000).toISOString(),
    viewedBy: [user.id],
  };
  db.stories.unshift(story);
  persistDb();

  broadcastEvent('story:created', {
    id: story.id,
    authorId: story.authorId,
    authorName: story.authorName,
    authorAvatar: story.authorAvatar,
    authorVerified: story.authorVerified,
    mediaType: story.mediaType,
    mediaUrl: story.mediaUrl,
    caption: story.caption,
    gradient: story.gradient,
    createdAt: story.createdAt,
    expiresAt: story.expiresAt,
    viewedByMe: false,
  });
  res.json({ story });
});

app.post('/api/stories/:id/view', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const story = db.stories.find((s) => s.id === req.params.id);
  if (story && !story.viewedBy.includes(user.id)) {
    story.viewedBy.push(user.id);
    persistDb();
  }
  res.json({ ok: true });
});

// ---------- FEED POSTS & REELS ----------
app.post('/api/posts', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const type = req.body?.type === 'reel' ? 'reel' : 'photo';
  const caption = String(req.body?.caption || '').trim().slice(0, 600);
  const location = String(req.body?.location || '').trim().slice(0, 80);
  const mediaUrl =
    typeof req.body?.mediaUrl === 'string' && req.body.mediaUrl.length < 18_000_000
      ? req.body.mediaUrl
      : '';
  const mediaName = String(req.body?.mediaName || `voxa-${type}`).slice(0, 120);

  if (!mediaUrl) {
    res.status(400).json({ error: 'Sélectionnez une photo HD ou une vidéo courte à publier.' });
    return;
  }

  const post: StoredPost = {
    id: `post_${crypto.randomBytes(6).toString('hex')}`,
    authorId: user.id,
    authorName: user.displayName,
    authorUsername: user.username,
    authorAvatar: user.avatarUrl,
    authorVerified: user.verified,
    type,
    caption,
    location: location || undefined,
    mediaUrl,
    mediaName,
    likes: [],
    comments: [],
    sharesCount: 0,
    createdAt: new Date().toISOString(),
  };
  db.posts.unshift(post);
  persistDb();
  broadcastEvent('post:created', post);
  res.json({ post });
});

app.post('/api/posts/:id/like', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Publication introuvable.' });
    return;
  }
  if (post.likes.includes(user.id)) {
    post.likes = post.likes.filter((id) => id !== user.id);
  } else {
    post.likes.push(user.id);
  }
  persistDb();
  broadcastEvent('post:updated', post);
  res.json({ post });
});

app.post('/api/posts/:id/comment', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const text = String(req.body?.text || '').trim().slice(0, 400);
  if (!text) {
    res.status(400).json({ error: 'Écrivez un commentaire.' });
    return;
  }
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Publication introuvable.' });
    return;
  }
  post.comments.push({
    id: `cmt_${crypto.randomBytes(5).toString('hex')}`,
    authorId: user.id,
    authorName: user.displayName,
    authorAvatar: user.avatarUrl,
    text,
    createdAt: new Date().toISOString(),
  });
  persistDb();
  broadcastEvent('post:updated', post);
  res.json({ post });
});

app.post('/api/posts/:id/share', requireAuth, (req, res) => {
  const post = db.posts.find((p) => p.id === req.params.id);
  if (post) {
    post.sharesCount += 1;
    persistDb();
    broadcastEvent('post:updated', post);
  }
  res.json({ post });
});

// ---------- CHANNELS ----------
app.post('/api/channels', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const description = String(req.body?.description || '').trim().slice(0, 200);
  if (name.length < 2) {
    res.status(400).json({ error: 'Donnez un nom à votre chaîne.' });
    return;
  }
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 24);
  const channel: StoredChannel = {
    id: `ch_${crypto.randomBytes(6).toString('hex')}`,
    name,
    handle: `@${slug || 'chaine'}.${crypto.randomInt(10, 99)}`,
    description: description || 'Chaîne publique officielle sur VOXA.',
    avatarUrl: user.avatarUrl || VOXA_LOGO,
    ownerId: user.id,
    verified: user.isFounder,
    followerIds: [user.id],
    broadcasts: [
      {
        id: `br_${crypto.randomBytes(5).toString('hex')}`,
        text: `Bienvenue sur ${name} ! Merci de suivre notre chaîne sur VOXA.`,
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
  };
  db.channels.unshift(channel);
  persistDb();
  broadcastEvent('channel:updated', channel);
  res.json({ channel });
});

app.post('/api/channels/:id/follow', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const channel = db.channels.find((ch) => ch.id === req.params.id);
  if (!channel) {
    res.status(404).json({ error: 'Chaîne introuvable.' });
    return;
  }
  if (channel.followerIds.includes(user.id)) {
    channel.followerIds = channel.followerIds.filter((id) => id !== user.id);
  } else {
    channel.followerIds.push(user.id);
  }
  persistDb();
  broadcastEvent('channel:updated', channel);
  res.json({ channel });
});

app.post('/api/channels/:id/broadcast', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const text = String(req.body?.text || '').trim().slice(0, 500);
  if (!text) {
    res.status(400).json({ error: 'Écrivez une annonce.' });
    return;
  }
  const channel = db.channels.find((ch) => ch.id === req.params.id);
  if (!channel) {
    res.status(404).json({ error: 'Chaîne introuvable.' });
    return;
  }
  if (channel.ownerId !== user.id) {
    res.status(403).json({ error: 'Seul le propriétaire peut publier dans cette chaîne.' });
    return;
  }
  channel.broadcasts.unshift({
    id: `br_${crypto.randomBytes(5).toString('hex')}`,
    text,
    createdAt: new Date().toISOString(),
  });
  persistDb();
  broadcastEvent('channel:updated', channel);
  res.json({ channel });
});

// ---------- WATCH TOGETHER ROOM ----------
app.post('/api/watch/state', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  if (typeof req.body?.videoIndex === 'number') {
    db.watchRoom.videoIndex = Math.max(0, Math.min(3, req.body.videoIndex));
  }
  if (typeof req.body?.title === 'string') {
    db.watchRoom.title = req.body.title.slice(0, 80);
  }
  if (typeof req.body?.subtitle === 'string') {
    db.watchRoom.subtitle = req.body.subtitle.slice(0, 120);
  }
  if (typeof req.body?.customVideoUrl === 'string') {
    db.watchRoom.customVideoUrl = req.body.customVideoUrl.slice(0, 500) || undefined;
  }
  if (typeof req.body?.isPlaying === 'boolean') {
    db.watchRoom.isPlaying = req.body.isPlaying;
  }
  if (typeof req.body?.currentTime === 'number' && Number.isFinite(req.body.currentTime)) {
    db.watchRoom.currentTime = Math.max(0, req.body.currentTime);
  }
  db.watchRoom.updatedAt = Date.now();
  db.watchRoom.updatedBy = user.displayName;
  persistDb();
  const payload = {
    ...db.watchRoom,
    participantCount: Math.max(2, wsClients.size + 1),
  };
  broadcastEvent('watch:updated', payload);
  res.json({ watchRoom: payload });
});

app.post('/api/watch/chat', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser: StoredUser }).authUser;
  const text = String(req.body?.text || '').trim().slice(0, 300);
  if (!text) {
    res.status(400).json({ error: 'Message vide.' });
    return;
  }
  db.watchRoom.messages.push({
    id: `wm_${crypto.randomBytes(5).toString('hex')}`,
    senderName: user.displayName,
    text,
    createdAt: new Date().toISOString(),
  });
  if (db.watchRoom.messages.length > 50) {
    db.watchRoom.messages = db.watchRoom.messages.slice(-50);
  }
  persistDb();
  const payload = {
    ...db.watchRoom,
    participantCount: Math.max(2, wsClients.size + 1),
  };
  broadcastEvent('watch:updated', payload);
  res.json({ watchRoom: payload });
});

// ---------- HTTP + WEBSOCKET SERVER ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const token = reqUrl.searchParams.get('token') || '';
  if (!token) {
    ws.close(4001, 'Unauthorized');
    return;
  }
  const tokenHash = sha256(token);
  const session = db.sessions.find((s) => timingSafeHexEqual(s.tokenHash, tokenHash));
  if (!session) {
    ws.close(4001, 'Unauthorized');
    return;
  }
  const client: WsClient = { ws, userId: session.userId };
  wsClients.add(client);

  broadcastEvent('presence:updated', {
    userId: session.userId,
    isOnline: isUserVisiblyOnline(session.userId),
  });

  ws.on('message', (raw) => {
    try {
      const data = JSON.parse(raw.toString()) as { event?: string; payload?: Record<string, unknown> };
      if (data.event === 'typing' && typeof data.payload?.conversationId === 'string') {
        const conv = db.conversations.find((c) => c.id === data.payload?.conversationId);
        const sender = db.users.find((u) => u.id === session.userId);
        if (conv && sender && !sender.ghostMode) {
          broadcastEvent(
            'typing',
            {
              conversationId: conv.id,
              userId: sender.id,
              userName: sender.displayName,
              isTyping: Boolean(data.payload.isTyping),
            },
            (c) => c.userId !== sender.id && conv.participantIds.includes(c.userId)
          );
        }
      }
    } catch {
      // Ignore malformed frames
    }
  });

  ws.on('close', () => {
    wsClients.delete(client);
    const user = db.users.find((u) => u.id === session.userId);
    if (user) {
      user.lastSeenAt = new Date().toISOString();
    }
    broadcastEvent('presence:updated', {
      userId: session.userId,
      isOnline: isUserVisiblyOnline(session.userId),
    });
  });
});

// Server ticker: deliver scheduled messages & expire ephemeral messages every 1s
setInterval(() => {
  const now = Date.now();
  let changed = false;

  for (const msg of db.messages) {
    if (!msg.delivered && msg.scheduledFor && new Date(msg.scheduledFor).getTime() <= now) {
      msg.delivered = true;
      msg.createdAt = new Date(now).toISOString();
      if (msg.ephemeralSeconds) {
        msg.expiresAt = new Date(now + msg.ephemeralSeconds * 1000).toISOString();
      }
      changed = true;
      const conv = db.conversations.find((c) => c.id === msg.conversationId);
      if (conv) {
        broadcastEvent('message:created', msg, (c) =>
          conv.participantIds.includes(c.userId)
        );
      }
    }
  }

  const expiredIds: Array<{ id: string; conversationId: string }> = [];
  db.messages = db.messages.filter((msg) => {
    if (msg.expiresAt && new Date(msg.expiresAt).getTime() <= now) {
      expiredIds.push({ id: msg.id, conversationId: msg.conversationId });
      changed = true;
      return false;
    }
    return true;
  });

  for (const exp of expiredIds) {
    const conv = db.conversations.find((c) => c.id === exp.conversationId);
    if (conv) {
      broadcastEvent('message:deleted', exp, (c) =>
        conv.participantIds.includes(c.userId)
      );
    }
  }

  if (changed) persistDb();
}, 1000);

// Mount Vite in dev or static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VOXA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VOXA server:', err);
  process.exit(1);
});
