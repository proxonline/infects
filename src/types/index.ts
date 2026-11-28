export type NavTab = 'chats' | 'calls' | 'status' | 'channels' | 'contacts' | 'profile' | 'settings';

export type GroupRole = 'owner' | 'admin' | 'moderator' | 'member';

export type PresenceVisibility = 'everyone' | 'contacts' | 'nobody';

export interface PrivacySettings {
  lastSeen: PresenceVisibility;
  onlineStatus: PresenceVisibility;
  profilePhoto: PresenceVisibility;
  statusVisibility: 'everyone' | 'contacts';
  readReceipts: boolean;
  groupInvites: 'everyone' | 'contacts';
}

export type ThemeId =
  | 'amethyst-noir'
  | 'velvet-violet'
  | 'midnight-sapphire'
  | 'emerald-velvet'
  | 'crimson-noir'
  | 'cyber-noir'
  | 'solstice-amber'
  | 'platinum-glass'
  | 'obsidian-gold'
  | 'dark'
  | 'light'
  | 'rose-quartz'
  | 'arctic-pearl'
  | 'system';

export type WallpaperId =
  | 'amethyst-nebula'
  | 'aurora-glass'
  | 'midnight-silk'
  | 'obsidian'
  | 'champagne'
  | 'linen'
  | 'slate';

export interface AppearanceSettings {
  theme: ThemeId;
  fontSize: 'small' | 'medium' | 'large';
  density: 'comfortable' | 'compact';
  wallpaper: WallpaperId;
  bubbleStyle: 'rounded' | 'editorial';
  reducedMotion: boolean;
}

export interface NotificationSettings {
  messages: boolean;
  groups: boolean;
  calls: boolean;
  channels: boolean;
  sound: boolean;
  dnd: boolean;
  browserPush: boolean;
}

export interface UserSettings {
  privacy: PrivacySettings;
  appearance: AppearanceSettings;
  notifications: NotificationSettings;
}

export interface EncryptedKeyBackup {
  salt: string;
  iv: string;
  wrappedKey: string;
}

export interface PublicUser {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  bio: string;
  status: 'online' | 'offline' | 'away';
  lastSeen: number;
  publicKeyJwk?: JsonWebKey | null;
  keyFingerprint?: string;
  privacy?: PrivacySettings;
  createdAt: number;
  updatedAt?: number;
}

export interface PrivateUser {
  uid: string;
  email: string;
  phone?: string;
  displayName: string;
  username: string;
  photoURL: string;
  bio: string;
  settings: UserSettings;
  blockedUids: string[];
  mutedIds: string[];
  starredMessageRefs: { conversationId: string; messageId: string }[];
  encryptedKeyBackup?: EncryptedKeyBackup;
  createdAt: number;
  updatedAt?: number;
}

export interface ContactEntry {
  id: string;
  userId: string;
  contactUserId: string;
  nickname?: string;
  createdAt: number;
}

export interface WrappedGroupKey {
  encryptedKey: string;
  iv: string;
  senderPublicKeyJwk: JsonWebKey;
}

export interface Conversation {
  id: string;
  isGroup: boolean;
  participants: string[];
  participantRoles?: Record<string, GroupRole>;
  groupName?: string;
  groupDescription?: string;
  groupPhotoURL?: string;
  inviteCode?: string;
  whoCanSend?: 'all' | 'admins';
  whoCanEditInfo?: 'admins' | 'all';
  groupKeys?: Record<string, WrappedGroupKey>;
  pinnedMessageId?: string | null;
  pinnedMessageText?: string | null;
  ephemeralSeconds?: number;
  lastMessage?: string;
  lastMessageType?: MessageMediaType;
  lastMessageSenderId?: string;
  lastMessageTime?: number;
  lastMessageEncrypted?: boolean;
  unreadCounts?: Record<string, number>;
  typingUsers?: Record<string, number>;
  createdAt: number;
  updatedAt: number;
}

export type MessageMediaType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'gif'
  | 'sticker'
  | 'poll'
  | 'location'
  | 'contact'
  | 'link'
  | 'system';

export type MessageEffectType = 'celebrate' | 'echo' | 'spotlight' | 'gentle';

export interface PollData {
  question: string;
  options: { id: string; text: string }[];
  allowMultiple: boolean;
}

export interface LinkPreviewData {
  url: string;
  title: string;
  description: string;
  image: string;
  siteName?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  cipherText?: string;
  iv?: string;
  isEncrypted?: boolean;
  senderPublicKeyJwk?: JsonWebKey | null;
  mediaType: MessageMediaType;
  mediaUrl?: string;
  storagePath?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  audioDuration?: number;
  stickerId?: string;
  stickerLabel?: string;
  poll?: PollData;
  pollVotes?: Record<string, string[]>;
  effect?: MessageEffectType;
  isSpoiler?: boolean;
  expiresAt?: number;
  linkPreview?: LinkPreviewData | null;
  location?: { lat: number; lng: number; label?: string };
  sharedContact?: { uid: string; displayName: string; username: string };
  replyTo?: { id: string; senderId: string; senderName: string; previewText: string };
  forwardedFrom?: { senderName: string };
  reactions?: Record<string, string[]>;
  isEdited?: boolean;
  editedAt?: number;
  deletedFor?: string[];
  deletedForEveryone?: boolean;
  isPinned?: boolean;
  deliveredTo?: string[];
  readBy?: string[];
  createdAt: number;
  // Local-only queue flags
  localPending?: boolean;
  localFailed?: boolean;
}

export interface StatusStory {
  id: string;
  userId: string;
  authorName: string;
  authorPhotoURL: string;
  mediaType: 'text' | 'image' | 'video';
  text?: string;
  bgColor?: string;
  mediaUrl?: string;
  storagePath?: string;
  caption?: string;
  audience: 'everyone' | 'contacts';
  viewers: string[];
  reactions?: Record<string, string>;
  expiresAt: number;
  createdAt: number;
}

export interface Channel {
  id: string;
  name: string;
  description: string;
  photoURL: string;
  ownerId: string;
  adminUids: string[];
  isPublic: boolean;
  inviteCode?: string;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  linkedGroupId?: string | null;
  subscriberCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChannelPost {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  text: string;
  mediaType: 'text' | 'image' | 'video' | 'document';
  mediaUrl?: string;
  fileName?: string;
  isPinned?: boolean;
  isEdited?: boolean;
  reactions?: Record<string, string[]>;
  createdAt: number;
  updatedAt?: number;
}

export interface CallSession {
  id: string;
  conversationId?: string;
  callerId: string;
  callerName: string;
  callerPhotoURL: string;
  calleeId?: string;
  calleeName?: string;
  calleePhotoURL?: string;
  participants: string[];
  isGroup: boolean;
  callType: 'audio' | 'video';
  status: 'ringing' | 'connecting' | 'connected' | 'ended' | 'rejected' | 'missed' | 'failed';
  e2eeEnabled?: boolean;
  callerPublicKeyJwk?: JsonWebKey | null;
  callerSupportsFrameE2EE?: boolean;
  calleeSupportsFrameE2EE?: boolean;
  offer?: RTCSessionDescriptionInit | null;
  answer?: RTCSessionDescriptionInit | null;
  startedAt?: number;
  connectedAt?: number;
  endedAt?: number;
  durationSeconds?: number;
  createdAt: number;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'error' | 'warning';
  title: string;
  message?: string;
}

export interface ServerCapabilities {
  ok: boolean;
  geminiConfigured: boolean;
  livekit: {
    configured: boolean;
    url: string | null;
    missing: string[];
  };
}
