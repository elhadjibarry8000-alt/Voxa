export type TabId = 'chats' | 'feed' | 'calls' | 'profile';

export type SupportedLang = 'fr' | 'en' | 'es' | 'ar' | 'pt' | 'de';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  verified: boolean;
  isFounder: boolean;
  ghostMode: boolean;
  hasVaultPin: boolean;
  isOnline: boolean;
  lastSeenAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  subtitle: string;
  avatarUrl: string;
  participantIds: string[];
  isGroup: boolean;
  isVault: boolean;
  verified: boolean;
  unreadCount: number;
  isOnline: boolean;
  lastMessagePreview: string;
  lastMessageAt: string;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  type: 'text' | 'image' | 'video' | 'voice';
  text: string;
  mediaUrl?: string;
  mediaName?: string;
  voiceDurationSec?: number;
  reactions: MessageReaction[];
  translations?: Partial<Record<SupportedLang, string>>;
  createdAt: string;
  scheduledFor?: string;
  delivered: boolean;
  ephemeralSeconds?: number;
  expiresAt?: string;
}

export interface Story {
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
  viewedByMe?: boolean;
}

export interface PostComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
}

export interface Post {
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
  comments: PostComment[];
  sharesCount: number;
  createdAt: string;
}

export interface ChannelBroadcast {
  id: string;
  text: string;
  createdAt: string;
}

export interface Channel {
  id: string;
  name: string;
  handle: string;
  description: string;
  avatarUrl: string;
  ownerId: string;
  verified: boolean;
  followerIds: string[];
  broadcasts: ChannelBroadcast[];
  createdAt: string;
}

export interface WatchChatMessage {
  id: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface WatchRoomState {
  id: string;
  title: string;
  subtitle: string;
  videoIndex: number;
  customVideoUrl?: string;
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  updatedBy: string;
  participantCount: number;
  messages: WatchChatMessage[];
}

export interface BootstrapPayload {
  user: UserProfile;
  contacts: UserProfile[];
  conversations: Conversation[];
  messages: Message[];
  stories: Story[];
  posts: Post[];
  channels: Channel[];
  watchRoom: WatchRoomState;
}

export interface ActiveCallSession {
  id: string;
  mode: 'audio' | 'video';
  peerName: string;
  peerAvatar: string;
  peerVerified: boolean;
  startedAt: number;
}
