import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Radio,
  Search,
  Send,
  Users,
  Lock,
  Globe,
  Pin,
  Trash2,
  Edit2,
  Paperclip,
  X,
  Check,
  Share2,
  ExternalLink,
} from 'lucide-react';
import { Channel, ChannelPost, PublicUser } from '../../types';
import { ResolvedImg, ResolvedDownloadLink } from '../../components/shared/ResolvedMedia';
import {
  db,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  arrayUnion,
  arrayRemove,
  increment,
  getDoc,
} from '../../firebase';
import { uploadMediaToStorage, validateFileForCategory } from '../../utils/media';
import { formatTimeShort } from '../../utils/format';
import {
  connectGoogleChatWorkspace,
  getWorkspaceToken,
  GoogleChatMessage,
  GoogleChatSpace,
  listGoogleChatMessages,
  listGoogleChatSpaces,
  sendGoogleChatMessage,
} from '../../services/workspaceService';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { VideoPlayer } from '../../components/messages/VideoPlayer';

interface ChannelsPageProps {
  currentUser: PublicUser;
  channels: Channel[];
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const ChannelsPage: React.FC<ChannelsPageProps> = ({
  currentUser,
  channels,
  onToast,
}) => {
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [posts, setPosts] = useState<ChannelPost[]>([]);
  const [subscribedIds, setSubscribedIds] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  // Create channel form
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [reactionsEnabled, setReactionsEnabled] = useState(true);
  const [creating, setCreating] = useState(false);

  // Post composer
  const [postText, setPostText] = useState('');
  const [editingPost, setEditingPost] = useState<ChannelPost | null>(null);
  const [posting, setPosting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);

  // Google Chat Workspace Bridge State
  const [mode, setMode] = useState<'channels' | 'google-chat'>('channels');
  const [gchatSpaces, setGchatSpaces] = useState<GoogleChatSpace[]>([]);
  const [activeSpace, setActiveSpace] = useState<GoogleChatSpace | null>(null);
  const [gchatMessages, setGchatMessages] = useState<GoogleChatMessage[]>([]);
  const [gchatDraft, setGchatDraft] = useState('');
  const [confirmGchatSend, setConfirmGchatSend] = useState(false);
  const [gchatConnected, setGchatConnected] = useState(Boolean(getWorkspaceToken()));

  // Check subscription status for visible channels
  useEffect(() => {
    let active = true;
    const checkAll = async () => {
      const next = new Set<string>();
      for (const ch of channels) {
        const subSnap = await getDoc(doc(db, 'channels', ch.id, 'subscribers', currentUser.uid)).catch(
          () => null
        );
        if (subSnap?.exists()) next.add(ch.id);
      }
      if (active) setSubscribedIds(next);
    };
    if (channels.length > 0) checkAll();
    return () => {
      active = false;
    };
  }, [channels, currentUser.uid]);

  // Listen to posts for selected channel
  useEffect(() => {
    if (!selectedChannelId) {
      setPosts([]);
      return;
    }
    const q = query(
      collection(db, 'channels', selectedChannelId, 'posts'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(q, (snap) => {
      setPosts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChannelPost)));
    });
    return () => unsub();
  }, [selectedChannelId]);

  const activeChannel = channels.find((c) => c.id === selectedChannelId) || null;
  const isAdmin = Boolean(
    activeChannel &&
      (activeChannel.ownerId === currentUser.uid ||
        activeChannel.adminUids?.includes(currentUser.uid))
  );
  const isSubscribed = Boolean(activeChannel && subscribedIds.has(activeChannel.id));

  const filteredChannels = channels.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const chRef = doc(collection(db, 'channels'));
      const now = Date.now();
      const ch: Channel = {
        id: chRef.id,
        name: name.trim(),
        description: description.trim(),
        photoURL: '',
        ownerId: currentUser.uid,
        adminUids: [currentUser.uid],
        isPublic,
        inviteCode: Math.random().toString(36).slice(2, 10).toUpperCase(),
        reactionsEnabled,
        commentsEnabled: true,
        subscriberCount: 1,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(chRef, ch);
      await setDoc(doc(db, 'channels', ch.id, 'subscribers', currentUser.uid), {
        uid: currentUser.uid,
        subscribedAt: now,
      });
      setSubscribedIds((prev) => new Set(prev).add(ch.id));
      setSelectedChannelId(ch.id);
      setShowCreate(false);
      setName('');
      setDescription('');
      onToast('success', 'Channel created');
    } catch (err: any) {
      onToast('error', 'Failed to create channel', err?.message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleSubscribe = async (ch: Channel) => {
    const subRef = doc(db, 'channels', ch.id, 'subscribers', currentUser.uid);
    const chRef = doc(db, 'channels', ch.id);
    const currently = subscribedIds.has(ch.id);
    try {
      if (currently) {
        await deleteDoc(subRef);
        await updateDoc(chRef, { subscriberCount: increment(-1), updatedAt: Date.now() });
        setSubscribedIds((prev) => {
          const next = new Set(prev);
          next.delete(ch.id);
          return next;
        });
        onToast('info', `Unsubscribed from ${ch.name}`);
      } else {
        await setDoc(subRef, { uid: currentUser.uid, subscribedAt: Date.now() });
        await updateDoc(chRef, { subscriberCount: increment(1), updatedAt: Date.now() });
        setSubscribedIds((prev) => new Set(prev).add(ch.id));
        onToast('success', `Subscribed to ${ch.name}`);
      }
    } catch (err: any) {
      onToast('error', 'Subscription failed', err?.message);
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || (!postText.trim() && !attachment)) return;
    setPosting(true);
    try {
      if (editingPost) {
        await updateDoc(doc(db, 'channels', activeChannel.id, 'posts', editingPost.id), {
          text: postText.trim(),
          isEdited: true,
          updatedAt: Date.now(),
        });
        setEditingPost(null);
        setPostText('');
        onToast('success', 'Post updated');
        return;
      }

      const postRef = doc(collection(db, 'channels', activeChannel.id, 'posts'));
      let mediaUrl = '';
      let mediaType: ChannelPost['mediaType'] = 'text';
      let fileName = '';

      if (attachment) {
        const lowerName = attachment.name.toLowerCase();
        const cat =
          attachment.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|heic|svg)$/i.test(lowerName)
            ? 'image'
            : attachment.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|3gp)$/i.test(lowerName)
            ? 'video'
            : 'document';
        const err = validateFileForCategory(attachment, cat);
        if (err) throw new Error(err);
        const up = await uploadMediaToStorage(
          `channels/${activeChannel.id}/${postRef.id}_${attachment.name}`,
          attachment,
          attachment.type || 'application/octet-stream'
        );
        mediaUrl = up.downloadUrl;
        mediaType = cat;
        fileName = attachment.name;
      }

      const post: ChannelPost = {
        id: postRef.id,
        channelId: activeChannel.id,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        text: postText.trim(),
        mediaType,
        ...(mediaUrl ? { mediaUrl, fileName } : {}),
        reactions: {},
        createdAt: Date.now(),
      };
      await setDoc(postRef, post);
      setPostText('');
      setAttachment(null);
    } catch (err: any) {
      onToast('error', 'Failed to publish post', err?.message);
    } finally {
      setPosting(false);
    }
  };

  const handleReactPost = async (post: ChannelPost, emoji: string) => {
    if (!activeChannel || !activeChannel.reactionsEnabled) return;
    const reacted = (post.reactions?.[emoji] || []).includes(currentUser.uid);
    await updateDoc(doc(db, 'channels', activeChannel.id, 'posts', post.id), {
      [`reactions.${emoji}`]: reacted ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid),
    }).catch(() => {});
  };

  const handleConnectGoogleChat = async () => {
    try {
      await connectGoogleChatWorkspace();
      setGchatConnected(true);
      const spaces = await listGoogleChatSpaces();
      setGchatSpaces(spaces);
      onToast('success', 'Connected to Google Chat');
    } catch (err: any) {
      onToast('error', 'Google Chat connection failed', err?.message);
    }
  };

  const handleOpenGoogleSpace = async (space: GoogleChatSpace) => {
    setActiveSpace(space);
    try {
      const msgs = await listGoogleChatMessages(space.name);
      setGchatMessages(msgs);
    } catch (err: any) {
      onToast('error', 'Unable to load Google Chat messages', err?.message);
    }
  };

  const executeGoogleChatSend = async () => {
    if (!activeSpace || !gchatDraft.trim()) return;
    setConfirmGchatSend(false);
    try {
      const sent = await sendGoogleChatMessage(activeSpace.name, gchatDraft.trim());
      setGchatMessages((prev) => [...prev, sent]);
      setGchatDraft('');
      onToast('success', 'Message sent to Google Chat');
    } catch (err: any) {
      onToast('error', 'Failed to send Google Chat message', err?.message);
    }
  };

  return (
    <div className="flex-1 flex overflow-hidden pb-16 md:pb-0">
      {/* Left Sidebar: Channels List */}
      <div
        className={`${
          selectedChannelId || activeSpace ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-96 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex-col shrink-0`}
      >
        <div className="p-5 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="font-editorial italic text-2xl text-[var(--accent)]">Channels</h1>
            <button
              onClick={() => setShowCreate(true)}
              className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)]"
              title="Create Channel"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs">
            <button
              onClick={() => {
                setMode('channels');
                setActiveSpace(null);
              }}
              className={`py-1.5 rounded-lg font-medium ${
                mode === 'channels' ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              Simple Channels
            </button>
            <button
              onClick={() => {
                setMode('google-chat');
                setSelectedChannelId(null);
              }}
              className={`py-1.5 rounded-lg font-medium ${
                mode === 'google-chat' ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              Google Chat
            </button>
          </div>

          {mode === 'channels' && (
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Discover channels..."
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]/40">
          {mode === 'channels' ? (
            filteredChannels.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-secondary)] font-editorial italic">
                No channels found. Create the first broadcast channel.
              </div>
            ) : (
              filteredChannels.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => setSelectedChannelId(ch.id)}
                  className={`w-full p-4 text-left flex items-start gap-3 transition ${
                    selectedChannelId === ch.id
                      ? 'bg-[var(--bg-elevated)]'
                      : 'hover:bg-[var(--bg-elevated)]/40'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0">
                    <Radio className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">{ch.name}</p>
                      {ch.isPublic ? (
                        <Globe className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
                      ) : (
                        <Lock className="w-3 h-3 text-[var(--accent)] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {ch.description || 'Broadcast channel'}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 tabular-nums">
                      {ch.subscriberCount} subscriber{ch.subscriberCount === 1 ? '' : 's'}
                    </p>
                  </div>
                </button>
              ))
            )
          ) : (
            <div className="p-4 space-y-3">
              {!gchatConnected ? (
                <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3 text-center">
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Connect your Google Workspace account to read and send messages in Google Chat spaces.
                  </p>
                  <button
                    onClick={handleConnectGoogleChat}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#F5F0E7] text-[#11110F] text-xs font-semibold hover:bg-white transition"
                  >
                    Sign in with Google Workspace
                  </button>
                </div>
              ) : gchatSpaces.length === 0 ? (
                <div className="space-y-2 text-center py-6">
                  <p className="text-xs text-[var(--text-secondary)]">No Google Chat spaces loaded.</p>
                  <button
                    onClick={handleConnectGoogleChat}
                    className="text-xs text-[var(--accent)] underline"
                  >
                    Refresh spaces
                  </button>
                </div>
              ) : (
                gchatSpaces.map((s) => (
                  <button
                    key={s.name}
                    onClick={() => handleOpenGoogleSpace(s)}
                    className={`w-full p-3 rounded-xl text-left border ${
                      activeSpace?.name === s.name
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <p className="text-sm font-medium">{s.displayName || s.name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{s.spaceType}</p>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Channel Feed */}
      <div className="flex-1 flex flex-col bg-[var(--bg-primary)] min-w-0">
        {mode === 'google-chat' && activeSpace ? (
          <>
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between">
              <div>
                <h2 className="font-editorial text-xl font-semibold">
                  {activeSpace.displayName || activeSpace.name}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">Google Chat Space</p>
              </div>
              <button
                onClick={() => setActiveSpace(null)}
                className="md:hidden text-xs text-[var(--accent)]"
              >
                Back
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {gchatMessages.map((m) => (
                <div
                  key={m.name}
                  className="p-3.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] max-w-xl"
                >
                  <p className="text-xs font-medium text-[var(--accent)]">
                    {m.sender?.displayName || 'Workspace Member'}
                  </p>
                  <p className="text-sm mt-1">{m.text}</p>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (gchatDraft.trim()) setConfirmGchatSend(true);
              }}
              className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex gap-2"
            >
              <input
                type="text"
                value={gchatDraft}
                onChange={(e) => setGchatDraft(e.target.value)}
                placeholder="Send message to Google Chat..."
                className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold"
              >
                Send
              </button>
            </form>
          </>
        ) : activeChannel ? (
          <>
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedChannelId(null)}
                    className="md:hidden text-xs text-[var(--accent)] mr-1"
                  >
                    Back
                  </button>
                  <h2 className="font-editorial text-xl font-semibold truncate">{activeChannel.name}</h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {activeChannel.subscriberCount} subscribers · {activeChannel.description}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(activeChannel.id).catch(() => {});
                    onToast('success', 'Channel ID copied');
                  }}
                  className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title="Share channel"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleToggleSubscribe(activeChannel)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                    isSubscribed
                      ? 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                      : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  }`}
                >
                  {isSubscribed ? 'Subscribed' : 'Subscribe'}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {posts.length === 0 ? (
                <div className="py-16 text-center font-editorial italic text-lg text-[var(--text-secondary)]">
                  No posts published in this channel yet.
                </div>
              ) : (
                posts.map((post) => (
                  <article
                    key={post.id}
                    className="max-w-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>
                        {post.authorName} · {formatTimeShort(post.createdAt)}
                        {post.isEdited ? ' · Edited' : ''}
                      </span>
                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              updateDoc(doc(db, 'channels', activeChannel.id, 'posts', post.id), {
                                isPinned: !post.isPinned,
                              })
                            }
                            className={`p-1 rounded ${post.isPinned ? 'text-[var(--accent)]' : ''}`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingPost(post);
                              setPostText(post.text);
                            }}
                            className="p-1 rounded hover:text-[var(--text-primary)]"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              deleteDoc(doc(db, 'channels', activeChannel.id, 'posts', post.id))
                            }
                            className="p-1 rounded text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {post.mediaType === 'image' && post.mediaUrl && (
                      <ResolvedImg
                        src={post.mediaUrl}
                        alt={post.fileName || 'Channel post'}
                        className="rounded-xl max-h-80 object-cover"
                      />
                    )}
                    {post.mediaType === 'video' && post.mediaUrl && (
                      <VideoPlayer src={post.mediaUrl} fileName={post.fileName} />
                    )}
                    {post.mediaType === 'document' && post.mediaUrl && (
                      <ResolvedDownloadLink
                        href={post.mediaUrl}
                        download={post.fileName}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 text-xs text-[var(--accent)] underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> {post.fileName || 'Download attachment'}
                      </ResolvedDownloadLink>
                    )}

                    {post.text && <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.text}</p>}

                    {activeChannel.reactionsEnabled && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {['👍', '❤️', '🔥', '👏'].map((em) => {
                          const count = post.reactions?.[em]?.length || 0;
                          const reacted = post.reactions?.[em]?.includes(currentUser.uid);
                          return (
                            <button
                              key={em}
                              onClick={() => handleReactPost(post, em)}
                              className={`px-2 py-0.5 rounded-lg text-xs border transition ${
                                reacted
                                  ? 'bg-[var(--accent)]/15 border-[var(--accent)]'
                                  : 'bg-[var(--bg-primary)] border-[var(--border-subtle)]'
                              }`}
                            >
                              {em} {count > 0 ? count : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>

            {isAdmin ? (
              <form
                onSubmit={handlePublishPost}
                className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] space-y-2"
              >
                {attachment && (
                  <div className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)]">
                    <span className="truncate">{attachment.name}</span>
                    <button type="button" onClick={() => setAttachment(null)}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                  <input
                    type="text"
                    value={postText}
                    onChange={(e) => setPostText(e.target.value)}
                    placeholder={editingPost ? 'Edit announcement...' : 'Broadcast an update to subscribers...'}
                    className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={posting}
                    className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-center text-xs text-[var(--text-secondary)] font-editorial italic">
                Only channel administrators can publish posts.
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <Radio className="w-10 h-10 text-[var(--accent)] opacity-70" />
            <h2 className="font-editorial italic text-2xl">Select a Channel</h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm">
              Subscribe to public dispatches or create your own private or public broadcast channel.
            </p>
          </div>
        )}
      </div>

      {/* Create Channel Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleCreateChannel}
            className="w-full max-w-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl font-semibold">Create Channel</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[var(--text-secondary)]">Channel Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Atelier Dispatches"
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[var(--text-secondary)]">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What will you share in this channel?"
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span>Visibility</span>
              <select
                value={isPublic ? 'public' : 'private'}
                onChange={(e) => setIsPublic(e.target.value === 'public')}
                className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-3 py-1.5"
              >
                <option value="public">Public (Discoverable)</option>
                <option value="private">Private (Invite Only)</option>
              </select>
            </div>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span>Allow post reactions</span>
              <input
                type="checkbox"
                checked={reactionsEnabled}
                onChange={(e) => setReactionsEnabled(e.target.checked)}
                className="accent-[var(--accent)]"
              />
            </label>
            <button
              type="submit"
              disabled={creating}
              className="w-full py-3 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-semibold disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Channel'}
            </button>
          </form>
        </div>
      )}

      {/* Confirmation Dialog before sending to Google Chat */}
      <ConfirmDialog
        open={confirmGchatSend}
        title="Send message to Google Chat?"
        description={`This will post "${gchatDraft}" to Google Chat space "${activeSpace?.displayName || activeSpace?.name}".`}
        confirmLabel="Send to Google Chat"
        onConfirm={executeGoogleChatSend}
        onCancel={() => setConfirmGchatSend(false)}
      />
    </div>
  );
};
