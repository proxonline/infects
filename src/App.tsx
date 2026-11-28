import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Search,
  Plus,
  Users,
  KeyRound,
  Phone,
  Video,
  Info,
  ArrowLeft,
  Lock,
  Pin,
  X,
  ChevronUp,
  MessageSquare,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  auth,
  db,
  testConnection,
  onAuthStateChanged,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  arrayUnion,
  arrayRemove,
  updateProfile,
  getDoc,
} from './firebase';
import {
  bootstrapAuthenticatedUser,
  DEFAULT_USER_SETTINGS,
} from './services/authService';
import {
  createGroupConversation,
  decryptChatMessage,
  deleteMessageForEveryone,
  deleteMessageForMe,
  editChatMessage,
  getOrCreateDirectConversation,
  joinGroupByInviteCode,
  leaveGroupConversation,
  loadOlderMessages,
  markConversationRead,
  resolveConversationAesKey,
  sendChatMessage,
  setTypingStatus,
  toggleMessageReaction,
  togglePinMessage,
  voteInPoll,
} from './services/chatService';
import {
  acceptIncomingCall,
  ActiveGroupCallSession,
  ActiveWebRtcSession,
  connectLiveKitGroupCall,
  endOrRejectCall,
  GroupCallParticipant,
  joinMeshGroupCall,
  startOutgoingCall,
  switchCallCamera,
} from './services/webrtcService';
import {
  CallSession,
  Channel,
  ChatMessage,
  ContactEntry,
  Conversation,
  GroupRole,
  MessageEffectType,
  MessageMediaType,
  NavTab,
  PollData,
  PrivateUser,
  PublicUser,
  ServerCapabilities,
  StatusStory,
  ToastItem,
  UserSettings,
} from './types';
import {
  derivePairwiseSharedKey,
  UserIdentityKeys,
  wrapGroupKeyForMember,
  unwrapGroupKey,
} from './utils/crypto';
import { compressImageFile, ensureMediaBackedUpToFirestore, uploadMediaToStorage } from './utils/media';
import { StickerItem } from './utils/gifStudio';
import { formatDateSeparator, formatLastSeen, formatTimeShort } from './utils/format';
import { playCallRingTone, playMessageChime } from './utils/sound';
import { fetchApiJson } from './utils/http';

import { StartupScreen } from './components/loading/StartupScreen';
import { AuthPage } from './pages/Authentication/AuthPage';
import { DesktopNavRail } from './components/navigation/DesktopNavRail';
import { MobileBottomNav } from './components/navigation/MobileBottomNav';
import { ToastContainer } from './components/shared/ToastContainer';
import { Avatar } from './components/shared/Avatar';
import { MessageBubble } from './components/messages/MessageBubble';
import { MessageComposer } from './components/composer/MessageComposer';
import { GroupInfoPanel } from './components/groups/GroupInfoPanel';
import { CallOverlay } from './components/calls/CallOverlay';
import { GlobalSearchModal } from './components/shared/GlobalSearchModal';
import { AiAssistantModal } from './components/shared/AiAssistantModal';
import { MediaLightbox } from './components/shared/MediaLightbox';
import { ForwardModal } from './components/chat/ForwardModal';
import { AmbientBackdrop } from './components/shared/AmbientBackdrop';
import { applyThemeToDocument, getStoredThemeId } from './utils/themes';

import { CallsPage } from './pages/Calls/CallsPage';
import { StatusPage } from './pages/Status/StatusPage';
import { ChannelsPage } from './pages/Channels/ChannelsPage';
import { ContactsPage } from './pages/Contacts/ContactsPage';
import { ProfilePage } from './pages/Profile/ProfilePage';
import { SettingsPage } from './pages/Settings/SettingsPage';

export default function App() {
  // Real Initialization States
  const [initReady, setInitReady] = useState(false);
  const [initStage, setInitStage] = useState('Connecting to database...');
  const [initError, setInitError] = useState<string | null>(null);
  const [initAttempt, setInitAttempt] = useState(0);

  // Auth & Identity State
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [publicUser, setPublicUser] = useState<PublicUser | null>(null);
  const [privateUser, setPrivateUser] = useState<PrivateUser | null>(null);
  const [myKeys, setMyKeys] = useState<UserIdentityKeys | null>(null);
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);

  // Real-time Collections
  const [allUsers, setAllUsers] = useState<PublicUser[]>([]);
  const [contactEntries, setContactEntries] = useState<ContactEntry[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [failedQueueByConv, setFailedQueueByConv] = useState<Record<string, ChatMessage[]>>({});
  const [statuses, setStatuses] = useState<StatusStory[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);

  // Navigation & Active Workspace
  const [activeTab, setActiveTab] = useState<NavTab>('chats');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [convSearch, setConvSearch] = useState('');
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Chat Workspace Interactions
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    type: 'image' | 'video';
    caption?: string;
  } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderMessagesByConv, setOlderMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [unreadSnapshotCount, setUnreadSnapshotCount] = useState<number>(0);

  // In-Chat Search & Advanced Filters
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [chatQuery, setChatQuery] = useState('');
  const [chatTypeFilter, setChatTypeFilter] = useState<'all' | MessageMediaType>('all');
  const [chatSenderFilter, setChatSenderFilter] = useState('all');
  const [chatDateFrom, setChatDateFrom] = useState('');
  const [chatDateTo, setChatDateTo] = useState('');

  // Modals
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [showNewGroupModal, setShowNewGroupModal] = useState(false);
  const [showJoinGroupModal, setShowJoinGroupModal] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);

  // New Group / Join Group Form States
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupMemberUids, setNewGroupMemberUids] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joiningGroup, setJoiningGroup] = useState(false);

  // WebRTC & Mesh Group Call State
  const [activeCallState, setActiveCallState] = useState<{
    session: CallSession;
    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    e2eeActive: boolean;
    groupParticipants?: GroupCallParticipant[];
  } | null>(null);
  const [dismissedCallIds, setDismissedCallIds] = useState<string[]>([]);
  const webrtcSessionRef = useRef<ActiveWebRtcSession | null>(null);
  const groupCallSessionRef = useRef<ActiveGroupCallSession | null>(null);
  const activeGroupInviteCallIdRef = useRef<string | null>(null);
  const ringtoneStopRef = useRef<(() => void) | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevLastMsgTimestampRef = useRef<Record<string, number>>({});
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const addToast = useCallback(
    (type: ToastItem['type'], title: string, message?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  // Derived maps
  const usersMap = useMemo(() => {
    const map: Record<string, PublicUser> = {};
    for (const u of allUsers) map[u.uid] = u;
    if (publicUser) map[publicUser.uid] = publicUser;
    return map;
  }, [allUsers, publicUser]);

  const contactUidSet = useMemo(
    () => new Set(contactEntries.map((c) => c.contactUserId)),
    [contactEntries]
  );

  const contactsList = useMemo(
    () => allUsers.filter((u) => u.uid !== authUid && contactUidSet.has(u.uid)),
    [allUsers, authUid, contactUidSet]
  );

  const blockedUids = privateUser?.blockedUids || [];
  const mutedIds = privateUser?.mutedIds || [];
  const settings: UserSettings = useMemo(
    () => ({
      privacy: { ...DEFAULT_USER_SETTINGS.privacy, ...(privateUser?.settings?.privacy || {}) },
      appearance: { ...DEFAULT_USER_SETTINGS.appearance, ...(privateUser?.settings?.appearance || {}) },
      notifications: { ...DEFAULT_USER_SETTINGS.notifications, ...(privateUser?.settings?.notifications || {}) },
    }),
    [privateUser?.settings]
  );

  // Apply Theme & Visual Preferences to document root (before & after auth)
  const effectiveThemeId = privateUser ? settings.appearance.theme : getStoredThemeId();
  const effectiveReducedMotion = privateUser ? Boolean(settings.appearance.reducedMotion) : false;

  useEffect(() => {
    const syncTheme = () => {
      applyThemeToDocument(effectiveThemeId, effectiveReducedMotion);
    };
    syncTheme();

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => syncTheme();
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, [effectiveThemeId, effectiveReducedMotion]);

  // Real Startup Sequence: Database Probe -> Capabilities -> Auth Listener -> Profile Bootstrap
  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | null = null;

    const boot = async () => {
      setInitError(null);
      setInitReady(false);
      setInitStage('Connecting to database...');

      try {
        await Promise.race([
          testConnection(),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 6000)),
        ]);
        if (!active) return;

        fetchApiJson<ServerCapabilities>('/api/health')
          .then(({ resp: capRes, data: capData }) => {
            if (capRes.ok && active) {
              setCapabilities(capData);
            }
          })
          .catch(() => {
            // Non-fatal if /api/health is temporarily unavailable
          });

        setInitStage('Restoring session...');

        unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
          if (!active) return;
          if (!fbUser) {
            setAuthUid(null);
            setEmailVerified(false);
            setPublicUser(null);
            setPrivateUser(null);
            setMyKeys(null);
            setConversations([]);
            setMessagesByConv({});
            setActiveConvId(null);
            setInitReady(true);
            return;
          }

          try {
            setInitStage('Loading profile and encryption keys...');
            const { publicUser: pub, privateUser: priv, keys } = await bootstrapAuthenticatedUser(
              fbUser.uid
            );
            if (!active) return;
            setAuthUid(fbUser.uid);
            setEmailVerified(fbUser.emailVerified);
            setPublicUser(pub);
            setPrivateUser(priv);
            setMyKeys(keys);
            setInitReady(true);
          } catch (err: any) {
            if (!active) return;
            setInitError(err?.message || 'Failed to load user profile.');
          }
        });
      } catch (err: any) {
        if (!active) return;
        setInitError(err?.message || 'Unable to connect to Simple Chat servers.');
      }
    };

    boot();

    return () => {
      active = false;
      if (unsubAuth) unsubAuth();
    };
  }, [initAttempt]);

  // Presence lifecycle (online / away / offline)
  useEffect(() => {
    if (!authUid) return;
    const pubRef = doc(db, 'publicUsers', authUid);

    const setPresence = (status: 'online' | 'away' | 'offline') => {
      updateDoc(pubRef, { status, lastSeen: Date.now() }).catch(() => {});
    };

    setPresence('online');
    const onVis = () => {
      setPresence(document.visibilityState === 'visible' ? 'online' : 'away');
    };
    const onUnload = () => {
      setPresence('offline');
    };

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible') setPresence('online');
    }, 60_000);

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
      clearInterval(heartbeat);
    };
  }, [authUid]);

  // Real-time Firestore Listeners when authenticated
  useEffect(() => {
    if (!authUid) return;

    const onErr = (label: string) => (err: Error) => {
      console.error(`Firestore listener error (${label}):`, err);
    };

    const unsubUsers = onSnapshot(
      collection(db, 'publicUsers'),
      (snap) => {
        setAllUsers(snap.docs.map((d) => d.data() as PublicUser));
      },
      onErr('publicUsers')
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', authUid),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as PrivateUser;
          setPrivateUser({
            ...raw,
            settings: {
              privacy: { ...DEFAULT_USER_SETTINGS.privacy, ...(raw.settings?.privacy || {}) },
              appearance: { ...DEFAULT_USER_SETTINGS.appearance, ...(raw.settings?.appearance || {}) },
              notifications: { ...DEFAULT_USER_SETTINGS.notifications, ...(raw.settings?.notifications || {}) },
            },
            blockedUids: raw.blockedUids || [],
            mutedIds: raw.mutedIds || [],
            starredMessageRefs: raw.starredMessageRefs || [],
          });
        }
      },
      onErr('users')
    );

    const unsubContacts = onSnapshot(
      collection(db, 'users', authUid, 'contacts'),
      (snap) => {
        setContactEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ContactEntry)));
      },
      onErr('contacts')
    );

    const convQuery = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', authUid)
    );
    const unsubConvs = onSnapshot(
      convQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Conversation))
          .sort((a, b) => (b.lastMessageTime || b.updatedAt) - (a.lastMessageTime || a.updatedAt));
        setConversations(list);
      },
      onErr('conversations')
    );

    const unsubStatuses = onSnapshot(
      collection(db, 'statuses'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as StatusStory));
        setStatuses(list);
        for (const s of list) {
          if (s.userId === authUid && s.mediaUrl) {
            ensureMediaBackedUpToFirestore(s.mediaUrl, s.storagePath);
          }
        }
      },
      onErr('statuses')
    );

    let publicChannels: Channel[] = [];
    let ownedChannels: Channel[] = [];
    let adminChannels: Channel[] = [];
    const mergeChannels = () => {
      const byId = new Map<string, Channel>();
      for (const ch of [...publicChannels, ...ownedChannels, ...adminChannels]) {
        byId.set(ch.id, ch);
      }
      setChannels(Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt));
    };

    const unsubPubChannels = onSnapshot(
      query(collection(db, 'channels'), where('isPublic', '==', true)),
      (snap) => {
        publicChannels = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Channel));
        mergeChannels();
      },
      onErr('channels:public')
    );

    const unsubOwnedChannels = onSnapshot(
      query(collection(db, 'channels'), where('ownerId', '==', authUid)),
      (snap) => {
        ownedChannels = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Channel));
        mergeChannels();
      },
      onErr('channels:owned')
    );

    const unsubAdminChannels = onSnapshot(
      query(collection(db, 'channels'), where('adminUids', 'array-contains', authUid)),
      (snap) => {
        adminChannels = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Channel));
        mergeChannels();
      },
      onErr('channels:admin')
    );

    const callsQuery = query(
      collection(db, 'calls'),
      where('participants', 'array-contains', authUid)
    );
    const unsubCalls = onSnapshot(
      callsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as CallSession))
          .sort((a, b) => b.createdAt - a.createdAt);
        setCalls(list);
      },
      onErr('calls')
    );

    return () => {
      unsubUsers();
      unsubPrivate();
      unsubContacts();
      unsubConvs();
      unsubStatuses();
      unsubPubChannels();
      unsubOwnedChannels();
      unsubAdminChannels();
      unsubCalls();
    };
  }, [authUid]);

  // Listen to Messages for Active Conversation & Decrypt with E2EE key
  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const [activeConvE2EE, setActiveConvE2EE] = useState<{ aesKey: CryptoKey | null; isE2EE: boolean }>({
    aesKey: null,
    isE2EE: false,
  });

  useEffect(() => {
    let cancelled = false;
    if (!activeConversation || !authUid) {
      setActiveConvE2EE({ aesKey: null, isE2EE: false });
      return;
    }
    resolveConversationAesKey(activeConversation, authUid, myKeys, usersMap).then((res) => {
      if (!cancelled) setActiveConvE2EE(res);
    });
    return () => {
      cancelled = true;
    };
  }, [activeConversation, authUid, myKeys, usersMap]);

  useEffect(() => {
    if (!activeConvId || !authUid || !activeConversation) return;

    const msgQuery = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsub = onSnapshot(
      msgQuery,
      async (snap) => {
        const raw = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage)).reverse();
        const decrypted = await Promise.all(
          raw.map((m) => decryptChatMessage(m, activeConvE2EE.aesKey, myKeys))
        );
        setMessagesByConv((prev) => ({ ...prev, [activeConvId]: decrypted }));
        await markConversationRead(
          activeConversation,
          decrypted,
          authUid,
          settings.privacy.readReceipts
        );
      },
      (err) => {
        console.error('Firestore message listener error:', err);
      }
    );

    return () => unsub();
  }, [activeConvId, authUid, activeConvE2EE.aesKey, myKeys, settings.privacy.readReceipts]);

  // Background message notifications (when another conversation updates)
  useEffect(() => {
    if (!authUid) return;
    for (const c of conversations) {
      const prevTs = prevLastMsgTimestampRef.current[c.id];
      const currTs = c.lastMessageTime || 0;
      prevLastMsgTimestampRef.current[c.id] = currTs;

      if (
        prevTs &&
        currTs > prevTs &&
        c.id !== activeConvId &&
        c.lastMessageSenderId &&
        c.lastMessageSenderId !== authUid &&
        !mutedIds.includes(c.id) &&
        !settings.notifications.dnd
      ) {
        const allowType = c.isGroup
          ? settings.notifications.groups
          : settings.notifications.messages;
        if (!allowType) continue;

        if (settings.notifications.sound) playMessageChime();
        const senderName = usersMap[c.lastMessageSenderId]?.displayName || 'New message';
        const title = c.isGroup ? `${c.groupName || 'Group'} · ${senderName}` : senderName;
        addToast('info', title, c.lastMessage || 'Sent an update');

        if (
          settings.notifications.browserPush &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          document.visibilityState !== 'visible'
        ) {
          new Notification(title, { body: c.lastMessage || 'New message on Simple Chat' });
        }
      }
    }
  }, [
    conversations,
    activeConvId,
    authUid,
    mutedIds,
    settings.notifications,
    usersMap,
    addToast,
  ]);

  // Handle Draft Persistence per Conversation
  const selectConversation = (convId: string, highlightMessageId?: string) => {
    const target = conversations.find((c) => c.id === convId);
    setUnreadSnapshotCount((authUid && target?.unreadCounts?.[authUid]) || 0);
    setActiveConvId(convId);
    setActiveTab('chats');
    setReplyTo(null);
    setEditingMsg(null);
    setShowChatSearch(false);
    const saved = localStorage.getItem(`sc_draft_${convId}`) || '';
    setDraft(saved);

    if (highlightMessageId) {
      setTimeout(() => {
        const el = document.getElementById(`msg-${highlightMessageId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 350);
    }
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (activeConvId) {
      if (val) localStorage.setItem(`sc_draft_${activeConvId}`, val);
      else localStorage.removeItem(`sc_draft_${activeConvId}`);
    }
    if (activeConvId && authUid) {
      setTypingStatus(activeConvId, authUid, val.trim().length > 0);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        if (activeConvId && authUid) setTypingStatus(activeConvId, authUid, false);
      }, 2800);
    }
  };

  // Combined + filtered messages for active chat
  const activeMessages = useMemo(() => {
    if (!activeConvId) return [];
    const older = olderMessagesByConv[activeConvId] || [];
    const recent = messagesByConv[activeConvId] || [];
    const failed = failedQueueByConv[activeConvId] || [];
    const seen = new Set<string>();
    const combined: ChatMessage[] = [];
    const now = Date.now();
    for (const m of [...older, ...recent, ...failed]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      if (m.deletedFor?.includes(authUid || '')) continue;
      if (m.expiresAt && m.expiresAt <= now) continue;
      combined.push(m);
    }
    return combined.sort((a, b) => a.createdAt - b.createdAt);
  }, [activeConvId, olderMessagesByConv, messagesByConv, failedQueueByConv, authUid]);

  const filteredActiveMessages = useMemo(() => {
    if (!showChatSearch) return activeMessages;
    const q = chatQuery.trim().toLowerCase();
    const fromTs = chatDateFrom ? new Date(`${chatDateFrom}T00:00:00`).getTime() : null;
    const toTs = chatDateTo ? new Date(`${chatDateTo}T23:59:59`).getTime() : null;

    return activeMessages.filter((m) => {
      if (chatTypeFilter !== 'all' && m.mediaType !== chatTypeFilter) return false;
      if (chatSenderFilter !== 'all' && m.senderId !== chatSenderFilter) return false;
      if (fromTs && m.createdAt < fromTs) return false;
      if (toTs && m.createdAt > toTs) return false;
      if (
        q &&
        !(m.text || '').toLowerCase().includes(q) &&
        !(m.fileName || '').toLowerCase().includes(q) &&
        !(m.linkPreview?.title || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    activeMessages,
    showChatSearch,
    chatQuery,
    chatTypeFilter,
    chatSenderFilter,
    chatDateFrom,
    chatDateTo,
  ]);

  useEffect(() => {
    if (!showChatSearch) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMessages.length, activeConvId, showChatSearch]);

  // Send Text / Edit / Attachments / Voice / GIF / Sticker / Poll / Location / Contact
  const handleSendText = async (effect?: MessageEffectType, isSpoiler?: boolean) => {
    if (!activeConversation || !publicUser || !draft.trim()) return;
    const raw = draft.trim();

    if (editingMsg) {
      try {
        await editChatMessage(activeConversation.id, editingMsg.id, raw, activeConvE2EE.aesKey);
        setEditingMsg(null);
        handleDraftChange('');
        addToast('success', 'Message edited');
      } catch (err: any) {
        addToast('error', 'Failed to edit message', err?.message);
      }
      return;
    }

    handleDraftChange('');
    const currentReply = replyTo;
    setReplyTo(null);

    try {
      await sendChatMessage({
        conversation: activeConversation,
        sender: publicUser,
        rawText: raw,
        aesKey: activeConvE2EE.aesKey,
        myKeys,
        effect,
        isSpoiler,
        replyTo: currentReply
          ? {
              id: currentReply.id,
              senderId: currentReply.senderId,
              senderName: currentReply.senderName,
              previewText: currentReply.text || currentReply.mediaType,
            }
          : undefined,
      });
    } catch {
      const localFail: ChatMessage = {
        id: `local_${Date.now()}`,
        conversationId: activeConversation.id,
        senderId: publicUser.uid,
        senderName: publicUser.displayName,
        text: raw,
        mediaType: 'text',
        createdAt: Date.now(),
        localFailed: true,
      };
      setFailedQueueByConv((prev) => ({
        ...prev,
        [activeConversation.id]: [...(prev[activeConversation.id] || []), localFail],
      }));
      addToast('error', 'Offline — message queued', 'Tap Retry on the message bubble when reconnected.');
    }
  };

  const handleRetryFailed = async (msg: ChatMessage) => {
    if (!activeConversation || !publicUser) return;
    setFailedQueueByConv((prev) => ({
      ...prev,
      [msg.conversationId]: (prev[msg.conversationId] || []).filter((m) => m.id !== msg.id),
    }));
    try {
      await sendChatMessage({
        conversation: activeConversation,
        sender: publicUser,
        rawText: msg.text,
        aesKey: activeConvE2EE.aesKey,
        myKeys,
      });
      addToast('success', 'Message delivered');
    } catch {
      setFailedQueueByConv((prev) => ({
        ...prev,
        [msg.conversationId]: [...(prev[msg.conversationId] || []), msg],
      }));
      addToast('error', 'Retry failed', 'Still unable to reach server.');
    }
  };

  const handleSendAttachment = async (
    file: File,
    category: 'image' | 'video' | 'audio' | 'document',
    caption: string,
    onProgress: (pct: number) => void,
    isSpoiler?: boolean
  ) => {
    if (!activeConversation || !publicUser) return;
    const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
    const blob = category === 'image' && !isGif ? await compressImageFile(file) : file;
    const storagePath = `conversations/${activeConversation.id}/${Date.now()}_${file.name}`;
    const { downloadUrl } = await uploadMediaToStorage(
      storagePath,
      blob,
      file.type || 'application/octet-stream',
      onProgress
    );
    await sendChatMessage({
      conversation: activeConversation,
      sender: publicUser,
      rawText: caption,
      aesKey: activeConvE2EE.aesKey,
      myKeys,
      mediaType: isGif ? 'gif' : category,
      mediaUrl: downloadUrl,
      storagePath,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || undefined,
      isSpoiler,
    });
  };

  const handleSendVoiceNote = async (blob: Blob, durationSec: number, mimeType: string) => {
    if (!activeConversation || !publicUser) return;
    const storagePath = `conversations/${activeConversation.id}/voice_${Date.now()}.webm`;
    const { downloadUrl } = await uploadMediaToStorage(storagePath, blob, mimeType);
    await sendChatMessage({
      conversation: activeConversation,
      sender: publicUser,
      rawText: '',
      aesKey: activeConvE2EE.aesKey,
      myKeys,
      mediaType: 'audio',
      mediaUrl: downloadUrl,
      storagePath,
      audioDuration: durationSec,
      mimeType,
      fileSize: blob.size,
    });
  };

  const handleSendGifBlob = async (blob: Blob, label: string) => {
    if (!activeConversation || !publicUser) return;
    const safeName = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'animated'}.gif`;
    const storagePath = `conversations/${activeConversation.id}/gif_${Date.now()}_${safeName}`;
    const { downloadUrl } = await uploadMediaToStorage(storagePath, blob, 'image/gif');
    await sendChatMessage({
      conversation: activeConversation,
      sender: publicUser,
      rawText: '',
      aesKey: activeConvE2EE.aesKey,
      myKeys,
      mediaType: 'gif',
      mediaUrl: downloadUrl,
      storagePath,
      fileName: safeName,
      fileSize: blob.size,
      mimeType: 'image/gif',
    });
  };

  const handleSendSticker = async (sticker: StickerItem) => {
    if (!activeConversation || !publicUser) return;
    await sendChatMessage({
      conversation: activeConversation,
      sender: publicUser,
      rawText: sticker.label,
      aesKey: activeConvE2EE.aesKey,
      myKeys,
      mediaType: 'sticker',
      stickerId: sticker.id,
      stickerLabel: sticker.label,
    });
  };

  const handleSendPoll = async (poll: PollData) => {
    if (!activeConversation || !publicUser) return;
    await sendChatMessage({
      conversation: activeConversation,
      sender: publicUser,
      rawText: poll.question,
      aesKey: activeConvE2EE.aesKey,
      myKeys,
      mediaType: 'poll',
      poll,
    });
  };

  const handleVotePoll = async (msg: ChatMessage, optionId: string) => {
    if (!authUid || !msg.poll) return;
    try {
      await voteInPoll(
        msg.conversationId,
        msg.id,
        optionId,
        authUid,
        msg.poll.allowMultiple,
        msg.pollVotes || {}
      );
    } catch (err: any) {
      addToast('error', 'Failed to record vote', err?.message);
    }
  };

  const handleShareLocation = async () => {
    if (!activeConversation || !publicUser) return;
    if (!navigator.geolocation) {
      addToast('error', 'Location unsupported', 'Geolocation is not available in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await sendChatMessage({
          conversation: activeConversation,
          sender: publicUser,
          rawText: 'Shared current location',
          aesKey: activeConvE2EE.aesKey,
          myKeys,
          mediaType: 'location',
          location: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: 'Current Location',
          },
        });
      },
      (err) => addToast('error', 'Location access denied', err.message),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleShareContact = async (contact: PublicUser) => {
    if (!activeConversation || !publicUser) return;
    await sendChatMessage({
      conversation: activeConversation,
      sender: publicUser,
      rawText: `Contact: ${contact.displayName} (@${contact.username})`,
      aesKey: activeConvE2EE.aesKey,
      myKeys,
      mediaType: 'contact',
      sharedContact: {
        uid: contact.uid,
        displayName: contact.displayName,
        username: contact.username,
      },
    });
  };

  const handleForwardTo = async (targetConvIds: string[]) => {
    if (!forwardMsg || !publicUser) return;
    for (const cid of targetConvIds) {
      const targetConv = conversations.find((c) => c.id === cid);
      if (!targetConv) continue;
      const { aesKey } = await resolveConversationAesKey(targetConv, publicUser.uid, myKeys, usersMap);
      await sendChatMessage({
        conversation: targetConv,
        sender: publicUser,
        rawText: forwardMsg.text || '',
        aesKey,
        myKeys,
        mediaType: forwardMsg.mediaType === 'link' ? 'text' : forwardMsg.mediaType,
        mediaUrl: forwardMsg.mediaUrl,
        fileName: forwardMsg.fileName,
        fileSize: forwardMsg.fileSize,
        mimeType: forwardMsg.mimeType,
        audioDuration: forwardMsg.audioDuration,
        location: forwardMsg.location,
        sharedContact: forwardMsg.sharedContact,
        forwardedFrom: { senderName: forwardMsg.senderName },
      });
    }
    addToast('success', 'Message forwarded');
  };

  const handleLoadOlder = async () => {
    if (!activeConvId || activeMessages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const earliest = activeMessages[0].createdAt;
      const older = await loadOlderMessages(activeConvId, earliest, activeConvE2EE.aesKey, myKeys, 30);
      if (older.length === 0) {
        addToast('info', 'Beginning of conversation', 'No older messages to load.');
      } else {
        setOlderMessagesByConv((prev) => ({
          ...prev,
          [activeConvId]: [...older, ...(prev[activeConvId] || [])],
        }));
      }
    } catch (err: any) {
      addToast('error', 'Failed to load history', err?.message);
    } finally {
      setLoadingOlder(false);
    }
  };

  // Start / Accept / End WebRTC Calls (1-to-1 & Group)
  const incomingCall = useMemo(() => {
    if (!authUid || activeCallState) return null;
    const now = Date.now();
    return (
      calls.find(
        (c) =>
          c.status === 'ringing' &&
          c.callerId !== authUid &&
          !dismissedCallIds.includes(c.id) &&
          now - c.createdAt < 120_000
      ) || null
    );
  }, [calls, authUid, activeCallState, dismissedCallIds]);

  useEffect(() => {
    if (incomingCall && settings.notifications.calls && settings.notifications.sound && !settings.notifications.dnd) {
      ringtoneStopRef.current = playCallRingTone();
    } else {
      ringtoneStopRef.current?.();
      ringtoneStopRef.current = null;
    }
    return () => {
      ringtoneStopRef.current?.();
      ringtoneStopRef.current = null;
    };
  }, [incomingCall?.id, settings.notifications]);

  const handleStartDirectCall = async (peer: PublicUser, callType: 'audio' | 'video') => {
    if (!publicUser || !authUid) return;
    if (blockedUids.includes(peer.uid)) {
      addToast('error', 'User blocked', 'Unblock this user before placing a call.');
      return;
    }
    try {
      const sharedKey =
        myKeys && peer.publicKeyJwk
          ? await derivePairwiseSharedKey(myKeys.privateKey, peer.publicKeyJwk).catch(() => null)
          : null;

      const session = await startOutgoingCall({
        caller: publicUser,
        callee: peer,
        conversationId: activeConvId || undefined,
        callType,
        sharedKey,
        onRemoteStream: (remoteStream) => {
          setActiveCallState((prev) => (prev ? { ...prev, remoteStream } : null));
        },
        onConnectionStateChange: (status) => {
          setActiveCallState((prev) => (prev ? { ...prev, session: { ...prev.session, status } } : null));
          if (status === 'ended' || status === 'rejected' || status === 'missed') {
            setTimeout(() => {
              webrtcSessionRef.current?.cleanup();
              webrtcSessionRef.current = null;
              setActiveCallState(null);
            }, 900);
          }
        },
      });

      webrtcSessionRef.current = session;
      setActiveCallState({
        session: {
          id: session.callId,
          callerId: publicUser.uid,
          callerName: publicUser.displayName,
          callerPhotoURL: publicUser.photoURL,
          calleeId: peer.uid,
          calleeName: peer.displayName,
          calleePhotoURL: peer.photoURL,
          participants: [publicUser.uid, peer.uid],
          isGroup: false,
          callType,
          status: 'ringing',
          e2eeEnabled: session.e2eeActive,
          createdAt: Date.now(),
        },
        localStream: session.localStream,
        remoteStream: session.remoteStream,
        e2eeActive: session.e2eeActive,
      });
    } catch (err: any) {
      addToast('error', 'Unable to start call', err?.message || 'Check microphone/camera permissions.');
    }
  };

  const handleAcceptIncoming = async (call: CallSession) => {
    if (!authUid) return;
    ringtoneStopRef.current?.();
    ringtoneStopRef.current = null;

    if (call.isGroup) {
      setDismissedCallIds((prev) => [...prev, call.id]);
      const targetConv = conversations.find((c) => c.id === call.conversationId);
      await handleStartGroupCall(
        call.conversationId || call.id,
        call.callType,
        targetConv,
        true
      );
      return;
    }

    try {
      const caller = usersMap[call.callerId];
      const peerPubKey = caller?.publicKeyJwk || call.callerPublicKeyJwk;
      const sharedKey =
        myKeys && peerPubKey
          ? await derivePairwiseSharedKey(myKeys.privateKey, peerPubKey).catch(() => null)
          : null;

      const session = await acceptIncomingCall({
        call,
        currentUid: authUid,
        sharedKey,
        onRemoteStream: (remoteStream) => {
          setActiveCallState((prev) => (prev ? { ...prev, remoteStream } : null));
        },
        onConnectionStateChange: (status) => {
          setActiveCallState((prev) => (prev ? { ...prev, session: { ...prev.session, status } } : null));
          if (status === 'ended' || status === 'rejected') {
            setTimeout(() => {
              webrtcSessionRef.current?.cleanup();
              webrtcSessionRef.current = null;
              setActiveCallState(null);
            }, 900);
          }
        },
      });

      webrtcSessionRef.current = session;
      setActiveCallState({
        session: { ...call, status: 'connecting' },
        localStream: session.localStream,
        remoteStream: session.remoteStream,
        e2eeActive: session.e2eeActive,
      });
    } catch (err: any) {
      addToast('error', 'Failed to answer call', err?.message);
      await endOrRejectCall(call.id, 'rejected');
    }
  };

  const handleRejectIncoming = async (call: CallSession) => {
    ringtoneStopRef.current?.();
    ringtoneStopRef.current = null;
    if (call.isGroup) {
      setDismissedCallIds((prev) => [...prev, call.id]);
      return;
    }
    await endOrRejectCall(call.id, 'rejected');
  };

  const handleStartGroupCall = async (
    roomName: string,
    callType: 'audio' | 'video',
    groupConv?: Conversation,
    skipInvite?: boolean
  ) => {
    if (!publicUser) return;
    try {
      const sanitizedRoom = roomName.replace(/[^a-zA-Z0-9_-]/g, '_');
      const roomLabel = groupConv?.groupName || sanitizedRoom;
      const onParticipantsChanged = (groupParticipants: GroupCallParticipant[]) => {
        setActiveCallState((prev) => (prev ? { ...prev, groupParticipants } : null));
      };
      const onDisconnected = () => {
        groupCallSessionRef.current = null;
        setActiveCallState(null);
      };

      const groupSession = capabilities?.livekit?.configured
        ? await connectLiveKitGroupCall({
            roomName: sanitizedRoom,
            participantName: publicUser.displayName,
            callType,
            onParticipantsChanged,
            onDisconnected,
          })
        : await joinMeshGroupCall({
            roomName: sanitizedRoom,
            currentUser: publicUser,
            callType,
            onParticipantsChanged,
            onDisconnected,
          });

      groupCallSessionRef.current = groupSession;

      // Notify group conversation members with an incoming call invite
      if (groupConv && !skipInvite) {
        const inviteRef = doc(collection(db, 'calls'));
        const now = Date.now();
        activeGroupInviteCallIdRef.current = inviteRef.id;
        setDoc(inviteRef, {
          id: inviteRef.id,
          conversationId: groupConv.id,
          callerId: publicUser.uid,
          callerName: publicUser.displayName || 'Member',
          callerPhotoURL: publicUser.photoURL || '',
          calleeName: groupConv.groupName || 'Group Call',
          calleePhotoURL: groupConv.groupPhotoURL || '',
          participants: groupConv.participants,
          isGroup: true,
          callType,
          status: 'ringing',
          startedAt: now,
          createdAt: now,
        } as CallSession).catch(() => {});
      }

      setActiveCallState({
        session: {
          id: sanitizedRoom,
          conversationId: groupConv?.id,
          callerId: publicUser.uid,
          callerName: publicUser.displayName,
          callerPhotoURL: publicUser.photoURL,
          calleeName: roomLabel,
          participants: groupConv?.participants || [publicUser.uid],
          isGroup: true,
          callType,
          status: 'connected',
          createdAt: Date.now(),
        },
        localStream: groupSession.localStream,
        remoteStream: null,
        e2eeActive: false,
        groupParticipants: [
          {
            identity: publicUser.uid,
            name: `${publicUser.displayName} (You)`,
            photoURL: publicUser.photoURL,
            isSpeaking: false,
            audioMuted: false,
            videoOff: callType !== 'video',
            isLocal: true,
            stream: groupSession.localStream,
          },
        ],
      });
    } catch (err: any) {
      addToast('error', 'Unable to join group call', err?.message || 'Check microphone/camera permissions.');
    }
  };

  const handleEndCall = async (durationSec: number) => {
    if (groupCallSessionRef.current) {
      const session = groupCallSessionRef.current;
      groupCallSessionRef.current = null;
      await session.disconnect().catch(() => {});
      if (activeGroupInviteCallIdRef.current) {
        const inviteId = activeGroupInviteCallIdRef.current;
        activeGroupInviteCallIdRef.current = null;
        await endOrRejectCall(inviteId, 'ended', durationSec);
      }
      setActiveCallState(null);
      return;
    }

    if (activeCallState) {
      const callId = activeCallState.session.id;
      const finalStatus = activeCallState.session.status === 'ringing' ? 'missed' : 'ended';
      await endOrRejectCall(callId, finalStatus, durationSec);
    }
    webrtcSessionRef.current?.cleanup();
    webrtcSessionRef.current = null;
    setActiveCallState(null);
  };

  const handleToggleMic = (muted: boolean) => {
    if (groupCallSessionRef.current) {
      groupCallSessionRef.current.setMicMuted(muted);
      return;
    }
    webrtcSessionRef.current?.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  };

  const handleToggleCamera = (off: boolean) => {
    if (groupCallSessionRef.current) {
      groupCallSessionRef.current.setCameraOff(off);
      return;
    }
    webrtcSessionRef.current?.localStream.getVideoTracks().forEach((t) => {
      t.enabled = !off;
    });
  };

  const handleSwitchCamera = async () => {
    if (groupCallSessionRef.current?.switchCamera) {
      const updated = await groupCallSessionRef.current.switchCamera();
      if (updated) {
        setActiveCallState((prev) => (prev ? { ...prev, localStream: updated } : null));
      } else {
        addToast('info', 'Camera switch unavailable', 'No secondary camera detected on this device.');
      }
      return;
    }
    if (!webrtcSessionRef.current) return;
    const updatedStream = await switchCallCamera(webrtcSessionRef.current);
    if (updatedStream) {
      setActiveCallState((prev) => (prev ? { ...prev, localStream: updatedStream } : null));
    } else {
      addToast('info', 'Camera switch unavailable', 'No secondary camera detected on this device.');
    }
  };

  // Account & Social Handlers
  const handleStartDirectChat = async (target: PublicUser) => {
    if (!authUid) return;
    try {
      const conv = await getOrCreateDirectConversation(authUid, target, conversations);
      selectConversation(conv.id);
      setShowNewChatModal(false);
    } catch (err: any) {
      addToast('error', 'Could not open chat', err?.message);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicUser || !newGroupName.trim()) return;
    setCreatingGroup(true);
    try {
      const selectedMembers = allUsers.filter((u) => newGroupMemberUids.includes(u.uid));
      const conv = await createGroupConversation({
        creator: publicUser,
        groupName: newGroupName,
        groupDescription: newGroupDesc,
        members: selectedMembers,
        myKeys,
      });
      setShowNewGroupModal(false);
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupMemberUids([]);
      selectConversation(conv.id);
      addToast('success', 'Group created', conv.groupName);
    } catch (err: any) {
      addToast('error', 'Failed to create group', err?.message);
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleJoinGroupByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !joinCode.trim()) return;
    setJoiningGroup(true);
    try {
      const convId = await joinGroupByInviteCode(joinCode, authUid);
      setShowJoinGroupModal(false);
      setJoinCode('');
      selectConversation(convId);
      addToast('success', 'Joined group');
    } catch (err: any) {
      addToast('error', 'Unable to join group', err?.message);
    } finally {
      setJoiningGroup(false);
    }
  };

  const handleToggleStar = async (msg: ChatMessage) => {
    if (!authUid || !privateUser) return;
    const refs = privateUser.starredMessageRefs || [];
    const exists = refs.some((r) => r.conversationId === msg.conversationId && r.messageId === msg.id);
    const nextRefs = exists
      ? refs.filter((r) => !(r.conversationId === msg.conversationId && r.messageId === msg.id))
      : [...refs, { conversationId: msg.conversationId, messageId: msg.id }];
    await updateDoc(doc(db, 'users', authUid), { starredMessageRefs: nextRefs });
    addToast('info', exists ? 'Removed from starred' : 'Message starred');
  };

  const handleToggleBlock = async (uid: string) => {
    if (!authUid) return;
    const isBlocked = blockedUids.includes(uid);
    await updateDoc(doc(db, 'users', authUid), {
      blockedUids: isBlocked ? arrayRemove(uid) : arrayUnion(uid),
    });
    addToast('info', isBlocked ? 'User unblocked' : 'User blocked');
  };

  const handleToggleMute = async (id: string) => {
    if (!authUid) return;
    const isMuted = mutedIds.includes(id);
    await updateDoc(doc(db, 'users', authUid), {
      mutedIds: isMuted ? arrayRemove(id) : arrayUnion(id),
    });
  };

  const handleReport = async (targetType: 'user' | 'group', targetId: string, reason: string) => {
    if (!authUid) return;
    await setDoc(doc(collection(db, 'reports')), {
      reporterId: authUid,
      targetType,
      targetId,
      reason,
      createdAt: Date.now(),
    });
    addToast('success', 'Report submitted', 'Thank you for helping keep Simple Chat safe.');
  };

  // Compute Presence helper respecting user privacy settings
  const getPeerPresenceLabel = (peer: PublicUser) => {
    const isContact = contactUidSet.has(peer.uid);
    const onlinePriv = peer.privacy?.onlineStatus || 'everyone';
    const lastSeenPriv = peer.privacy?.lastSeen || 'everyone';

    const canSeeOnline =
      onlinePriv === 'everyone' || (onlinePriv === 'contacts' && isContact);
    const canSeeLastSeen =
      lastSeenPriv === 'everyone' || (lastSeenPriv === 'contacts' && isContact);

    if (canSeeOnline && peer.status === 'online') return 'Online';
    if (canSeeOnline && peer.status === 'away') return 'Away';
    if (canSeeLastSeen) return `Last seen ${formatLastSeen(peer.lastSeen)}`;
    return `@${peer.username}`;
  };

  const canSeePeerPhoto = (peer: PublicUser | null) => {
    if (!peer) return false;
    const priv = peer.privacy?.profilePhoto || 'everyone';
    if (priv === 'nobody') return false;
    if (priv === 'contacts') return contactUidSet.has(peer.uid);
    return true;
  };

  // Unread & Missed Counts
  const unreadTotal = useMemo(() => {
    if (!authUid) return 0;
    return conversations.reduce((sum, c) => sum + (c.unreadCounts?.[authUid] || 0), 0);
  }, [conversations, authUid]);

  const missedCallsCount = useMemo(() => {
    if (!authUid) return 0;
    return calls.filter(
      (c) => c.callerId !== authUid && (c.status === 'missed' || c.status === 'rejected')
    ).length;
  }, [calls, authUid]);

  const starredMessages = useMemo(() => {
    const refs = privateUser?.starredMessageRefs || [];
    const out: ChatMessage[] = [];
    for (const ref of refs) {
      const list = messagesByConv[ref.conversationId] || [];
      const found = list.find((m) => m.id === ref.messageId);
      if (found) out.push(found);
    }
    return out;
  }, [privateUser?.starredMessageRefs, messagesByConv]);

  // Wallpaper classes
  const wallpaperClass =
    settings.appearance.wallpaper === 'amethyst-nebula'
      ? 'bg-gradient-to-br from-transparent via-[var(--accent-soft)]/55 to-transparent'
      : settings.appearance.wallpaper === 'aurora-glass'
      ? 'bg-gradient-to-tr from-[var(--accent-soft)]/35 via-transparent to-[var(--accent-soft)]/45'
      : settings.appearance.wallpaper === 'midnight-silk'
      ? 'bg-gradient-to-b from-black/25 via-transparent to-black/35'
      : settings.appearance.wallpaper === 'champagne'
      ? 'bg-gradient-to-b from-[var(--accent)]/8 to-transparent'
      : settings.appearance.wallpaper === 'linen'
      ? 'bg-[var(--bg-secondary)]/35'
      : settings.appearance.wallpaper === 'slate'
      ? 'bg-slate-950/35'
      : 'bg-transparent';

  // Render Startup or Auth Screens
  if (!initReady) {
    return (
      <MotionConfig reducedMotion="user">
        <StartupScreen
          stageLabel={initStage}
          error={initError}
          onRetry={() => setInitAttempt((n) => n + 1)}
        />
      </MotionConfig>
    );
  }

  if (!authUid || !publicUser || !privateUser) {
    return (
      <MotionConfig reducedMotion="user">
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
        <AuthPage />
      </MotionConfig>
    );
  }

  // Active Chat Meta
  const activePeerUid =
    activeConversation && !activeConversation.isGroup
      ? activeConversation.participants.find((p) => p !== authUid)
      : undefined;
  const activePeer = activePeerUid ? usersMap[activePeerUid] || null : null;
  const isPeerBlocked = activePeer ? blockedUids.includes(activePeer.uid) : false;

  const typingMemberNames = activeConversation
    ? Object.entries(activeConversation.typingUsers || {})
        .filter(([uid, ts]) => uid !== authUid && Date.now() - ts < 5000)
        .map(([uid]) => usersMap[uid]?.displayName || 'Someone')
    : [];

  const canSendInActiveGroup =
    !activeConversation?.isGroup ||
    activeConversation.whoCanSend !== 'admins' ||
    ['owner', 'admin'].includes(activeConversation.participantRoles?.[authUid] || 'member');

  const filteredConversations = conversations.filter((c) => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return true;
    if (c.isGroup) return (c.groupName || '').toLowerCase().includes(q);
    const peerUid = c.participants.find((p) => p !== authUid);
    const peer = peerUid ? usersMap[peerUid] : null;
    return Boolean(
      peer && (peer.displayName.toLowerCase().includes(q) || peer.username.toLowerCase().includes(q))
    );
  });

  return (
    <MotionConfig reducedMotion={settings.appearance.reducedMotion ? 'always' : 'user'}>
    <div className="relative h-screen w-screen overflow-hidden flex bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <AmbientBackdrop />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />

      <CallOverlay
        currentUid={authUid}
        activeCall={activeCallState}
        incomingCall={incomingCall}
        onAcceptIncoming={handleAcceptIncoming}
        onRejectIncoming={handleRejectIncoming}
        onEndCall={handleEndCall}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onSwitchCamera={handleSwitchCamera}
      />

      {/* Desktop Navigation Rail */}
      <DesktopNavRail
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        currentUser={publicUser}
        unreadTotal={unreadTotal}
        missedCallsCount={missedCallsCount}
        currentTheme={settings.appearance.theme}
        onSelectTheme={async (nextTheme) => {
          const nextSettings: UserSettings = {
            ...settings,
            appearance: { ...settings.appearance, theme: nextTheme },
          };
          setPrivateUser((prev) => (prev ? { ...prev, settings: nextSettings } : prev));
          await updateDoc(doc(db, 'users', authUid), {
            settings: nextSettings,
            updatedAt: Date.now(),
          }).catch(() => {});
        }}
        onOpenGlobalSearch={() => setShowGlobalSearch(true)}
        onOpenAiAssistant={() => setShowAiModal(true)}
      />

      {/* Main Content Workspace */}
      <main className="relative z-10 flex-1 flex overflow-hidden min-w-0">
        {activeTab === 'chats' && (
          <>
            {/* Conversation Sidebar */}
            <section
              className={`${
                activeConvId ? 'hidden md:flex' : 'flex'
              } w-full md:w-80 lg:w-96 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex-col shrink-0 pb-16 md:pb-0`}
            >
              <div className="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
                <div className="flex items-center justify-between">
                  <h1 className="font-script text-4xl text-[var(--accent)] leading-none">
                    Simple Chat
                  </h1>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setShowGlobalSearch(true)}
                      title="Global Search"
                      className="md:hidden p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setShowAiModal(true)}
                      title="Simple Chat Intelligence"
                      className="md:hidden p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)]"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setShowJoinGroupModal(true)}
                      title="Join Group by Invite Code"
                      className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setShowNewGroupModal(true)}
                      title="New Group"
                      className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      <Users className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setShowNewChatModal(true)}
                      title="New Message"
                      className="p-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-90"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={convSearch}
                    onChange={(e) => setConvSearch(e.target.value)}
                    placeholder="Filter conversations..."
                    className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]/40">
                {filteredConversations.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="font-editorial italic text-xl text-[var(--text-secondary)]">
                      No conversations yet
                    </p>
                    <button
                      onClick={() => setShowNewChatModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" /> Start a Conversation
                    </button>
                  </div>
                ) : (
                  filteredConversations.map((conv, index) => {
                    const peerUid = conv.participants.find((p) => p !== authUid);
                    const peer = peerUid ? usersMap[peerUid] || null : null;
                    const title = conv.isGroup
                      ? conv.groupName || 'Group'
                      : peer?.displayName || 'Member';
                    const photo = conv.isGroup
                      ? conv.groupPhotoURL
                      : canSeePeerPhoto(peer)
                      ? peer?.photoURL
                      : undefined;
                    const unread = conv.unreadCounts?.[authUid] || 0;
                    const savedDraft = localStorage.getItem(`sc_draft_${conv.id}`);
                    const someoneTyping = Object.entries(conv.typingUsers || {}).some(
                      ([uid, ts]) => uid !== authUid && Date.now() - ts < 5000
                    );
                    const isSelected = activeConvId === conv.id;

                    return (
                      <motion.button
                        key={conv.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: Math.min(index * 0.025, 0.25) }}
                        whileHover={{ x: 3 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => selectConversation(conv.id)}
                        className={`no-btn-lift relative w-full px-4 py-3.5 flex items-center gap-3.5 text-left transition ${
                          isSelected
                            ? 'bg-[var(--bg-elevated)] shadow-[inset_3px_0_0_var(--accent)]'
                            : 'hover:bg-[var(--bg-elevated)]/40'
                        }`}
                      >
                        <Avatar
                          src={photo}
                          name={title}
                          size="md"
                          online={
                            !conv.isGroup &&
                            Boolean(peer && (peer.privacy?.onlineStatus || 'everyone') !== 'nobody' && peer.status === 'online')
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold truncate">{title}</p>
                            <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                              {formatTimeShort(conv.lastMessageTime)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-xs text-[var(--text-secondary)] truncate">
                              {someoneTyping ? (
                                <span className="inline-flex items-center gap-1 text-[var(--accent)] italic">
                                  Typing
                                  <span className="inline-flex gap-0.5 items-center ml-0.5">
                                    <span className="w-1 h-1 rounded-full bg-[var(--accent)] typing-dot" />
                                    <span className="w-1 h-1 rounded-full bg-[var(--accent)] typing-dot" style={{ animationDelay: '0.15s' }} />
                                    <span className="w-1 h-1 rounded-full bg-[var(--accent)] typing-dot" style={{ animationDelay: '0.3s' }} />
                                  </span>
                                </span>
                              ) : savedDraft ? (
                                <span>
                                  <span className="text-[var(--accent)]">Draft:</span> {savedDraft}
                                </span>
                              ) : (
                                conv.lastMessage || 'No messages yet'
                              )}
                            </p>
                            {unread > 0 && (
                              <motion.span
                                initial={{ scale: 0.6 }}
                                animate={{ scale: 1 }}
                                className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-semibold flex items-center justify-center tabular-nums shrink-0 shadow-[0_0_10px_var(--glow-soft)]"
                              >
                                {unread}
                              </motion.span>
                            )}
                          </div>
                        </div>
                      </motion.button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Active Conversation Workspace */}
            <section
              className={`${
                activeConvId ? 'flex' : 'hidden md:flex'
              } flex-1 flex-col min-w-0 ${wallpaperClass} ${
                !activeConvId ? 'pb-16 md:pb-0' : ''
              }`}
            >
              {activeConversation ? (
                <>
                  {/* Chat Header */}
                  <header className="px-4 sm:px-6 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        onClick={() => setActiveConvId(null)}
                        className="md:hidden p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
                        aria-label="Back to chats"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <Avatar
                        src={
                          activeConversation.isGroup
                            ? activeConversation.groupPhotoURL
                            : canSeePeerPhoto(activePeer)
                            ? activePeer?.photoURL
                            : undefined
                        }
                        name={
                          activeConversation.isGroup
                            ? activeConversation.groupName
                            : activePeer?.displayName || 'Member'
                        }
                        size="md"
                        online={
                          !activeConversation.isGroup &&
                          Boolean(
                            activePeer &&
                              (activePeer.privacy?.onlineStatus || 'everyone') !== 'nobody' &&
                              activePeer.status === 'online'
                          )
                        }
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="font-editorial text-xl font-semibold truncate">
                            {activeConversation.isGroup
                              ? activeConversation.groupName
                              : activePeer?.displayName || 'Member'}
                          </h2>
                          {activeConvE2EE.isE2EE && (
                            <span title="End-to-End Encrypted">
                              <Lock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {typingMemberNames.length > 0 ? (
                            <span className="text-[var(--accent)]">
                              {typingMemberNames.join(', ')} typing...
                            </span>
                          ) : activeConversation.isGroup ? (
                            `${activeConversation.participants.length} members`
                          ) : activePeer ? (
                            getPeerPresenceLabel(activePeer)
                          ) : (
                            'Direct Conversation'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => setShowChatSearch(!showChatSearch)}
                        title="Search within chat"
                        className={`p-2 rounded-xl border transition ${
                          showChatSearch
                            ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--accent)]'
                            : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        <Search className="w-4 h-4" />
                      </button>

                      {!activeConversation.isGroup && activePeer && (
                        <>
                          <button
                            onClick={() => handleStartDirectCall(activePeer, 'audio')}
                            title="Voice call"
                            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleStartDirectCall(activePeer, 'video')}
                            title="Video call"
                            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      {activeConversation.isGroup && (
                        <>
                          <button
                            onClick={() => handleStartGroupCall(activeConversation.id, 'audio', activeConversation)}
                            title="Group voice call"
                            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleStartGroupCall(activeConversation.id, 'video', activeConversation)}
                            title="Group video call"
                            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      <button
                        onClick={() => setShowInfoPanel(!showInfoPanel)}
                        title="Conversation info"
                        className={`p-2 rounded-xl border transition ${
                          showInfoPanel
                            ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--accent)]'
                            : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>
                  </header>

                  {/* In-Chat Search & Advanced Filter Strip */}
                  {showChatSearch && (
                    <div className="px-4 sm:px-6 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]/90 space-y-2.5 text-xs">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={chatQuery}
                          onChange={(e) => setChatQuery(e.target.value)}
                          placeholder="Search messages in this conversation..."
                          className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-[var(--accent)]"
                        />
                        <button
                          onClick={() => {
                            setShowChatSearch(false);
                            setChatQuery('');
                            setChatTypeFilter('all');
                            setChatSenderFilter('all');
                            setChatDateFrom('');
                            setChatDateTo('');
                          }}
                          className="p-2 rounded-lg hover:bg-[var(--bg-elevated)]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={chatTypeFilter}
                          onChange={(e) => setChatTypeFilter(e.target.value as 'all' | MessageMediaType)}
                          className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1"
                        >
                          <option value="all">All Types</option>
                          <option value="text">Text</option>
                          <option value="image">Photos</option>
                          <option value="video">Videos</option>
                          <option value="audio">Audio &amp; Voice</option>
                          <option value="document">Documents</option>
                          <option value="gif">GIFs</option>
                          <option value="sticker">Stickers</option>
                          <option value="poll">Polls</option>
                          <option value="link">Links</option>
                        </select>
                        <select
                          value={chatSenderFilter}
                          onChange={(e) => setChatSenderFilter(e.target.value)}
                          className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1"
                        >
                          <option value="all">All Senders</option>
                          {activeConversation.participants.map((uid) => (
                            <option key={uid} value={uid}>
                              {uid === authUid ? 'Me' : usersMap[uid]?.displayName || 'Member'}
                            </option>
                          ))}
                        </select>
                        <label className="inline-flex items-center gap-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1">
                          <Calendar className="w-3 h-3 text-[var(--text-secondary)]" />
                          <input
                            type="date"
                            value={chatDateFrom}
                            onChange={(e) => setChatDateFrom(e.target.value)}
                            className="bg-transparent focus:outline-none"
                          />
                        </label>
                        <span>–</span>
                        <input
                          type="date"
                          value={chatDateTo}
                          onChange={(e) => setChatDateTo(e.target.value)}
                          className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Pinned Message Banner */}
                  {activeConversation.pinnedMessageId && activeConversation.pinnedMessageText && (
                    <div className="px-4 sm:px-6 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 flex items-center justify-between gap-3 text-xs">
                      <button
                        onClick={() => {
                          const el = document.getElementById(`msg-${activeConversation.pinnedMessageId}`);
                          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                        className="flex items-center gap-2 min-w-0 text-left"
                      >
                        <Pin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span className="truncate text-[var(--text-secondary)]">
                          <strong className="text-[var(--text-primary)]">Pinned:</strong>{' '}
                          {activeConversation.pinnedMessageText}
                        </span>
                      </button>
                      <button
                        onClick={() =>
                          togglePinMessage(activeConversation.id, activeConversation.pinnedMessageId!, '', false)
                        }
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3">
                    {activeMessages.length >= 50 && !showChatSearch && (
                      <div className="flex justify-center pb-2">
                        <button
                          onClick={handleLoadOlder}
                          disabled={loadingOlder}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                          {loadingOlder ? 'Loading history...' : 'Load Older Messages'}
                        </button>
                      </div>
                    )}

                    {filteredActiveMessages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-2">
                        <Lock className="w-6 h-6 text-[var(--accent)] opacity-75" />
                        <p className="font-editorial italic text-xl text-[var(--text-secondary)]">
                          {showChatSearch
                            ? 'No messages match these filters'
                            : 'End-to-End Encrypted Correspondence'}
                        </p>
                        {!showChatSearch && (
                          <p className="text-xs text-[var(--text-secondary)] max-w-xs">
                            Messages in this conversation are secured with ECDH P-256 and AES-256-GCM encryption.
                          </p>
                        )}
                      </div>
                    ) : (
                      filteredActiveMessages.map((msg, idx) => {
                        const prev = idx > 0 ? filteredActiveMessages[idx - 1] : null;
                        const showDate =
                          !prev ||
                          new Date(prev.createdAt).toDateString() !==
                            new Date(msg.createdAt).toDateString();

                        const showUnreadDivider =
                          unreadSnapshotCount > 0 &&
                          idx === Math.max(0, filteredActiveMessages.length - unreadSnapshotCount);

                        const isStarred = Boolean(
                          privateUser.starredMessageRefs?.some(
                            (r) => r.conversationId === msg.conversationId && r.messageId === msg.id
                          )
                        );

                        return (
                          <React.Fragment key={msg.id}>
                            {showDate && (
                              <div className="flex justify-center my-4">
                                <span className="px-3 py-1 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                                  {formatDateSeparator(msg.createdAt)}
                                </span>
                              </div>
                            )}

                            {showUnreadDivider && (
                              <div className="flex items-center gap-3 my-3">
                                <div className="flex-1 h-px bg-[var(--accent)]/40" />
                                <span className="text-[11px] font-medium text-[var(--accent)]">
                                  Unread messages
                                </span>
                                <div className="flex-1 h-px bg-[var(--accent)]/40" />
                              </div>
                            )}

                            <MessageBubble
                              message={msg}
                              isMe={msg.senderId === authUid}
                              isGroup={activeConversation.isGroup}
                              isStarred={isStarred}
                              bubbleStyle={settings.appearance.bubbleStyle}
                              fontSize={settings.appearance.fontSize}
                              density={settings.appearance.density}
                              currentUid={authUid}
                              onReply={(m) => {
                                setEditingMsg(null);
                                setReplyTo(m);
                              }}
                              onEdit={(m) => {
                                setReplyTo(null);
                                setEditingMsg(m);
                                setDraft(m.text);
                              }}
                              onDeleteForMe={(m) => deleteMessageForMe(m.conversationId, m.id, authUid)}
                              onDeleteForEveryone={(m) =>
                                deleteMessageForEveryone(m.conversationId, m.id)
                              }
                              onForward={(m) => setForwardMsg(m)}
                              onTogglePin={(m) =>
                                togglePinMessage(
                                  m.conversationId,
                                  m.id,
                                  m.text || m.fileName || m.mediaType,
                                  !m.isPinned
                                )
                              }
                              onToggleStar={handleToggleStar}
                              onReact={(m, emoji) =>
                                toggleMessageReaction(
                                  m.conversationId,
                                  m.id,
                                  emoji,
                                  authUid,
                                  Boolean(m.reactions?.[emoji]?.includes(authUid))
                                )
                              }
                              onVotePoll={handleVotePoll}
                              onOpenMedia={(url, type, caption) =>
                                setLightboxMedia({ url, type, caption })
                              }
                              onOpenContact={(uid) => {
                                const u = usersMap[uid];
                                if (u) handleStartDirectChat(u);
                              }}
                              onRetryFailed={handleRetryFailed}
                            />
                          </React.Fragment>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Composer */}
                  <MessageComposer
                    value={draft}
                    onChange={handleDraftChange}
                    onSendText={handleSendText}
                    onSendAttachment={handleSendAttachment}
                    onSendVoiceNote={handleSendVoiceNote}
                    onSendGifBlob={handleSendGifBlob}
                    onSendSticker={handleSendSticker}
                    onSendPoll={handleSendPoll}
                    onShareLocation={handleShareLocation}
                    onShareContact={handleShareContact}
                    replyTo={replyTo}
                    onCancelReply={() => setReplyTo(null)}
                    editingMessage={editingMsg}
                    onCancelEdit={() => {
                      setEditingMsg(null);
                      handleDraftChange('');
                    }}
                    disabled={isPeerBlocked || !canSendInActiveGroup}
                    disabledReason={
                      isPeerBlocked
                        ? 'You blocked this contact. Unblock in Contact Details to resume messaging.'
                        : 'Only group administrators can send messages in this group.'
                    }
                    groupMembers={
                      activeConversation.isGroup
                        ? activeConversation.participants
                            .map((uid) => usersMap[uid])
                            .filter(Boolean)
                        : []
                    }
                    availableContacts={contactsList.length > 0 ? contactsList : allUsers.filter((u) => u.uid !== authUid)}
                  />
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-4">
                  <span className="font-script text-6xl text-[var(--accent)]">Simple Chat</span>
                  <p className="font-editorial italic text-2xl text-[var(--text-secondary)] max-w-md">
                    Select a conversation or begin a new encrypted correspondence
                  </p>
                  <button
                    onClick={() => setShowNewChatModal(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold"
                  >
                    <MessageSquare className="w-4 h-4" /> New Message
                  </button>
                </div>
              )}
            </section>

            {/* Right Conversation / Group Info Panel */}
            <AnimatePresence>
              {activeConversation && showInfoPanel && (
              <GroupInfoPanel
                conversation={activeConversation}
                currentUid={authUid}
                peerUser={activePeer}
                usersMap={usersMap}
                messages={activeMessages}
                isE2EE={activeConvE2EE.isE2EE}
                isMuted={mutedIds.includes(activeConversation.id)}
                isBlocked={isPeerBlocked}
                allUsers={allUsers.filter((u) => u.uid !== authUid)}
                onClose={() => setShowInfoPanel(false)}
                onToggleMute={() => handleToggleMute(activeConversation.id)}
                onToggleBlock={handleToggleBlock}
                onReport={handleReport}
                onUpdateEphemeralSeconds={async (seconds) => {
                  await updateDoc(doc(db, 'conversations', activeConversation.id), {
                    ephemeralSeconds: seconds,
                    updatedAt: Date.now(),
                  });
                  addToast(
                    'success',
                    seconds === 0 ? 'Disappearing messages turned off' : 'Disappearing timer updated'
                  );
                }}
                onUpdateGroupInfo={async (name, desc) => {
                  await updateDoc(doc(db, 'conversations', activeConversation.id), {
                    groupName: name.trim(),
                    groupDescription: desc.trim(),
                    updatedAt: Date.now(),
                  });
                  addToast('success', 'Group details updated');
                }}
                onUpdateGroupPermissions={async (whoCanSend, whoCanEditInfo) => {
                  await updateDoc(doc(db, 'conversations', activeConversation.id), {
                    whoCanSend,
                    whoCanEditInfo,
                    updatedAt: Date.now(),
                  });
                  addToast('success', 'Group permissions updated');
                }}
                onAddMember={async (member) => {
                  const updates: Record<string, unknown> = {
                    participants: arrayUnion(member.uid),
                    [`participantRoles.${member.uid}`]: 'member',
                    updatedAt: Date.now(),
                  };
                  // Share group AES key with newly added member if available
                  if (myKeys && activeConversation.groupKeys?.[authUid] && member.publicKeyJwk) {
                    const roomKey = await unwrapGroupKey(
                      activeConversation.groupKeys[authUid],
                      myKeys.privateKey
                    ).catch(() => null);
                    if (roomKey) {
                      updates[`groupKeys.${member.uid}`] = await wrapGroupKeyForMember(
                        roomKey,
                        myKeys.privateKey,
                        myKeys.publicJwk,
                        member.publicKeyJwk
                      );
                    }
                  }
                  await updateDoc(doc(db, 'conversations', activeConversation.id), updates);
                  addToast('success', `${member.displayName} added to group`);
                }}
                onRemoveMember={async (uid) => {
                  await updateDoc(doc(db, 'conversations', activeConversation.id), {
                    participants: arrayRemove(uid),
                    updatedAt: Date.now(),
                  });
                  addToast('info', 'Member removed');
                }}
                onChangeMemberRole={async (uid, role: GroupRole) => {
                  await updateDoc(doc(db, 'conversations', activeConversation.id), {
                    [`participantRoles.${uid}`]: role,
                    updatedAt: Date.now(),
                  });
                  addToast('success', 'Role updated');
                }}
                onLeaveGroup={async () => {
                  await leaveGroupConversation(activeConversation.id, authUid);
                  setShowInfoPanel(false);
                  setActiveConvId(null);
                  addToast('info', 'Left group conversation');
                }}
                onOpenMedia={(url, type, caption) => setLightboxMedia({ url, type, caption })}
              />
              )}
            </AnimatePresence>
          </>
        )}

        {activeTab === 'calls' && (
          <CallsPage
            currentUid={authUid}
            calls={calls}
            contacts={allUsers.filter((u) => u.uid !== authUid)}
            groupConversations={conversations.filter((c) => c.isGroup)}
            onStartDirectCall={handleStartDirectCall}
            onStartGroupCall={handleStartGroupCall}
          />
        )}

        {activeTab === 'status' && (
          <StatusPage
            currentUser={publicUser}
            statuses={statuses}
            mutedUids={mutedIds}
            contactUids={Array.from(contactUidSet)}
            onToggleMuteStatus={handleToggleMute}
            onReplyToStatus={async (authorUid, statusCaption, replyBody) => {
              const target = usersMap[authorUid];
              if (!target) return;
              const conv = await getOrCreateDirectConversation(authUid, target, conversations);
              const { aesKey } = await resolveConversationAesKey(conv, authUid, myKeys, usersMap);
              await sendChatMessage({
                conversation: conv,
                sender: publicUser,
                rawText: `Status reply ("${statusCaption.slice(0, 40)}"): ${replyBody}`,
                aesKey,
                myKeys,
              });
            }}
            onToast={(type, title, msg) => addToast(type, title, msg)}
          />
        )}

        {activeTab === 'channels' && (
          <ChannelsPage
            currentUser={publicUser}
            channels={channels}
            onToast={(type, title, msg) => addToast(type, title, msg)}
          />
        )}

        {activeTab === 'contacts' && (
          <ContactsPage
            currentUid={authUid}
            currentUsername={publicUser.username}
            allUsers={allUsers}
            contactEntries={contactEntries}
            blockedUids={blockedUids}
            onAddContact={async (user) => {
              await setDoc(doc(db, 'users', authUid, 'contacts', user.uid), {
                userId: authUid,
                contactUserId: user.uid,
                createdAt: Date.now(),
              });
              addToast('success', 'Contact saved', user.displayName);
            }}
            onRemoveContact={async (contactUid) => {
              await deleteDoc(doc(db, 'users', authUid, 'contacts', contactUid));
              addToast('info', 'Contact removed');
            }}
            onStartChat={handleStartDirectChat}
            onStartCall={handleStartDirectCall}
            onToggleBlock={handleToggleBlock}
            onReportUser={(uid, reason) => handleReport('user', uid, reason)}
            onToast={(type, title, msg) => addToast(type, title, msg)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfilePage
            publicUser={publicUser}
            privateUser={privateUser}
            emailVerified={emailVerified}
            starredMessages={starredMessages}
            onUpdateProfileFields={async ({ displayName, bio, photoURL }) => {
              const updates: Record<string, unknown> = {
                displayName,
                bio,
                updatedAt: Date.now(),
                ...(photoURL !== undefined ? { photoURL } : {}),
              };
              await Promise.all([
                updateDoc(doc(db, 'publicUsers', authUid), updates),
                updateDoc(doc(db, 'users', authUid), updates),
              ]);
              if (auth.currentUser) {
                await updateProfile(auth.currentUser, {
                  displayName,
                  ...(photoURL !== undefined ? { photoURL } : {}),
                }).catch(() => {});
              }
              setPublicUser((p) => (p ? { ...p, ...updates } as PublicUser : p));
            }}
            onJumpToMessage={(cid, mid) => selectConversation(cid, mid)}
            onUnstarMessage={async (cid, mid) => {
              const nextRefs = (privateUser.starredMessageRefs || []).filter(
                (r) => !(r.conversationId === cid && r.messageId === mid)
              );
              await updateDoc(doc(db, 'users', authUid), { starredMessageRefs: nextRefs });
            }}
            onToast={(type, title, msg) => addToast(type, title, msg)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            publicUser={publicUser}
            privateUser={privateUser}
            blockedUsers={allUsers.filter((u) => blockedUids.includes(u.uid))}
            myKeys={myKeys}
            onUpdateSettings={async (nextSettings) => {
              await updateDoc(doc(db, 'users', authUid), {
                settings: nextSettings,
                updatedAt: Date.now(),
              });
              await updateDoc(doc(db, 'publicUsers', authUid), {
                privacy: nextSettings.privacy,
                updatedAt: Date.now(),
              });
            }}
            onSaveKeyBackup={async (backup) => {
              await updateDoc(doc(db, 'users', authUid), {
                encryptedKeyBackup: backup,
                updatedAt: Date.now(),
              });
            }}
            onKeysRestored={async (keys) => {
              setMyKeys(keys);
              await updateDoc(doc(db, 'publicUsers', authUid), {
                publicKeyJwk: keys.publicJwk,
                keyFingerprint: keys.fingerprint,
                updatedAt: Date.now(),
              });
            }}
            onUsernameChanged={(newUname) => {
              setPublicUser((p) => (p ? { ...p, username: newUname } : p));
              setPrivateUser((p) => (p ? { ...p, username: newUname } : p));
            }}
            onUnblockUser={handleToggleBlock}
            onToast={addToast}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation (hidden when full-screen chat is open on mobile) */}
      {!(activeTab === 'chats' && activeConvId) && (
        <MobileBottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          unreadTotal={unreadTotal}
        />
      )}

      {/* New Chat Modal */}
      <AnimatePresence>
        {showNewChatModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              className="w-full max-w-md glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl font-semibold">New Conversation</h3>
                <button onClick={() => setShowNewChatModal(false)} className="p-1.5 rounded-lg">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto space-y-2">
                {allUsers
                  .filter((u) => u.uid !== authUid && !blockedUids.includes(u.uid))
                  .map((user) => (
                    <motion.button
                      key={user.uid}
                      whileHover={{ x: 3 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleStartDirectChat(user)}
                      className="no-btn-lift w-full p-3 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-subtle)] flex items-center gap-3 text-left hover:border-[var(--accent)]"
                    >
                      <Avatar src={user.photoURL} name={user.displayName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{user.displayName}</p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">@{user.username}</p>
                      </div>
                    </motion.button>
                  ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Group Modal */}
      <AnimatePresence>
        {showNewGroupModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              onSubmit={handleCreateGroup}
              className="w-full max-w-md glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl font-semibold">Create Encrypted Group</h3>
                <button type="button" onClick={() => setShowNewGroupModal(false)} className="p-1.5">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Group name"
                className="w-full bg-[var(--bg-primary)]/80 border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
              />
              <input
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Description (optional)"
                className="w-full bg-[var(--bg-primary)]/80 border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
              />
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--text-secondary)]">Select Members</p>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {allUsers
                    .filter((u) => u.uid !== authUid)
                    .map((u) => {
                      const checked = newGroupMemberUids.includes(u.uid);
                      return (
                        <label
                          key={u.uid}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-subtle)] text-xs cursor-pointer"
                        >
                          <span>
                            {u.displayName} (@{u.username})
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewGroupMemberUids((prev) =>
                                checked ? prev.filter((x) => x !== u.uid) : [...prev, u.uid]
                              )
                            }
                            className="accent-[var(--accent)]"
                          />
                        </label>
                      );
                    })}
                </div>
              </div>
              <button
                type="submit"
                disabled={creatingGroup}
                className="w-full py-3 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-semibold disabled:opacity-50"
              >
                {creatingGroup ? 'Creating...' : 'Create Group'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Join Group by Invite Code Modal */}
      <AnimatePresence>
        {showJoinGroupModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              onSubmit={handleJoinGroupByCode}
              className="w-full max-w-sm glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl font-semibold">Join Group</h3>
                <button type="button" onClick={() => setShowJoinGroupModal(false)} className="p-1.5">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Enter 8-character invite code"
                className="w-full bg-[var(--bg-primary)]/80 border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm font-mono uppercase"
              />
              <button
                type="submit"
                disabled={joiningGroup}
                className="w-full py-3 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-semibold disabled:opacity-50"
              >
                {joiningGroup ? 'Joining...' : 'Join Group'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shared Modals */}
      <GlobalSearchModal
        open={showGlobalSearch}
        onClose={() => setShowGlobalSearch(false)}
        currentUid={authUid}
        usersMap={usersMap}
        conversations={conversations}
        channels={channels}
        messagesByConv={messagesByConv}
        onSelectConversation={selectConversation}
        onSelectChannel={() => setActiveTab('channels')}
        onStartDirectChat={handleStartDirectChat}
      />

      <AiAssistantModal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        capabilities={capabilities}
        hasActiveChat={Boolean(activeConvId)}
        onInsertTextToDraft={(txt) => handleDraftChange(draft ? `${draft}\n${txt}` : txt)}
      />

      <MediaLightbox media={lightboxMedia} onClose={() => setLightboxMedia(null)} />

      <ForwardModal
        message={forwardMsg}
        conversations={conversations}
        currentUid={authUid}
        usersMap={usersMap}
        onForwardTo={handleForwardTo}
        onClose={() => setForwardMsg(null)}
      />
    </div>
    </MotionConfig>
  );
}
