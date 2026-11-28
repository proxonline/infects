import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  X,
  Eye,
  Trash2,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  Send,
  VolumeX,
  Image as ImageIcon,
  Type,
  Video,
  Loader2,
  ImageOff,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PublicUser, StatusStory } from '../../types';
import { Avatar } from '../../components/shared/Avatar';
import {
  db,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  OperationType,
  handleFirestoreError,
} from '../../firebase';
import {
  compressImageFile,
  ensureMediaBackedUpToFirestore,
  uploadMediaToStorage,
  useResolvedMediaUrl,
  validateFileForCategory,
} from '../../utils/media';
import { formatTimeShort } from '../../utils/format';

interface StatusPageProps {
  currentUser: PublicUser;
  statuses: StatusStory[];
  mutedUids: string[];
  contactUids: string[];
  onToggleMuteStatus: (uid: string) => void;
  onReplyToStatus: (authorUid: string, statusCaption: string, replyText: string) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const BG_SWATCHES = ['#160B29', '#191816', '#2E261E', '#1D2926', '#2B1F24', '#1E2430'];

export const StatusPage: React.FC<StatusPageProps> = ({
  currentUser,
  statuses,
  mutedUids,
  contactUids,
  onToggleMuteStatus,
  onReplyToStatus,
  onToast,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [createType, setCreateType] = useState<'text' | 'image' | 'video'>('text');
  const [textBody, setTextBody] = useState('');
  const [bgColor, setBgColor] = useState(BG_SWATCHES[0]);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<'everyone' | 'contacts'>('everyone');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Story Viewer State
  const [viewerStories, setViewerStories] = useState<StatusStory[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [showViewersList, setShowViewersList] = useState(false);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [mediaRenderError, setMediaRenderError] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const storyVideoRef = useRef<HTMLVideoElement | null>(null);

  const now = Date.now();
  const activeStatuses = statuses.filter((s) => {
    if (s.expiresAt <= now) return false;
    if (s.userId === currentUser.uid) return true;
    if (s.audience === 'contacts' && !contactUids.includes(s.userId)) return false;
    return true;
  });

  // Group by user
  const myStatuses = activeStatuses.filter((s) => s.userId === currentUser.uid);
  const othersByUser = new Map<string, StatusStory[]>();
  for (const s of activeStatuses) {
    if (s.userId === currentUser.uid) continue;
    const list = othersByUser.get(s.userId) || [];
    list.push(s);
    othersByUser.set(s.userId, list);
  }

  const recentGroups: StatusStory[][] = [];
  const viewedGroups: StatusStory[][] = [];
  const mutedGroups: StatusStory[][] = [];

  othersByUser.forEach((list, uid) => {
    list.sort((a, b) => a.createdAt - b.createdAt);
    if (mutedUids.includes(uid)) {
      mutedGroups.push(list);
    } else if (list.every((s) => s.viewers.includes(currentUser.uid))) {
      viewedGroups.push(list);
    } else {
      recentGroups.push(list);
    }
  });

  const currentViewerStory = viewerStories[viewerIndex] || null;
  const {
    resolvedUrl: viewerMediaUrl,
    loading: viewerMediaResolving,
    failed: viewerMediaFailed,
  } = useResolvedMediaUrl(currentViewerStory?.mediaUrl);

  // Create local preview URL when picking a photo or video to publish
  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  // Backfill any pre-existing local owner statuses into shared Firestore media storage
  useEffect(() => {
    for (const s of myStatuses) {
      if (s.mediaUrl) {
        ensureMediaBackedUpToFirestore(s.mediaUrl, s.storagePath);
      }
    }
  }, [myStatuses.map((s) => s.id).join(',')]);

  // Reset per-story media load state
  useEffect(() => {
    setProgress(0);
    setMediaRenderError(false);
    setMediaLoaded(currentViewerStory?.mediaType === 'text');
  }, [currentViewerStory?.id, currentViewerStory?.mediaType, viewerMediaUrl]);

  // Record view when opening a story
  useEffect(() => {
    if (!currentViewerStory) return;
    if (
      currentViewerStory.userId !== currentUser.uid &&
      !currentViewerStory.viewers.includes(currentUser.uid)
    ) {
      updateDoc(doc(db, 'statuses', currentViewerStory.id), {
        viewers: arrayUnion(currentUser.uid),
      }).catch(() => {});
    }
  }, [currentViewerStory?.id, currentUser.uid]);

  // Pause/play active story video element when user toggles pause
  useEffect(() => {
    const vid = storyVideoRef.current;
    if (!vid || currentViewerStory?.mediaType !== 'video') return;
    if (paused) {
      vid.pause();
    } else if (viewerMediaUrl) {
      vid.play().catch(() => {
        // Fallback to muted autoplay if browser blocks unmuted autoplay
        vid.muted = true;
        setVideoMuted(true);
        vid.play().catch(() => {});
      });
    }
  }, [paused, currentViewerStory?.id, currentViewerStory?.mediaType, viewerMediaUrl]);

  // Story timer (runs for text & loaded image stories; video stories advance via onTimeUpdate/onEnded)
  useEffect(() => {
    if (!currentViewerStory || paused) return;
    if (currentViewerStory.mediaType === 'video') return;
    if (
      currentViewerStory.mediaType === 'image' &&
      (!mediaLoaded || viewerMediaResolving) &&
      !viewerMediaFailed &&
      !mediaRenderError
    ) {
      return;
    }
    setProgress(0);
    const stepMs = 50;
    const totalMs = 5000;
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / totalMs) * 100;
        if (next >= 100) {
          if (viewerIndex < viewerStories.length - 1) {
            setViewerIndex((i) => i + 1);
          } else {
            setViewerStories([]);
          }
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [
    currentViewerStory?.id,
    currentViewerStory?.mediaType,
    paused,
    mediaLoaded,
    viewerMediaResolving,
    viewerMediaFailed,
    mediaRenderError,
    viewerIndex,
    viewerStories.length,
  ]);

  const openViewer = (list: StatusStory[]) => {
    setViewerStories(list);
    setViewerIndex(0);
    setPaused(false);
    setShowViewersList(false);
  };

  const handlePublish = async () => {
    if (createType === 'text' && !textBody.trim()) {
      onToast('error', 'Empty status', 'Write a message for your text status.');
      return;
    }
    if ((createType === 'image' || createType === 'video') && !selectedFile) {
      onToast('error', 'No media selected', 'Please choose an image or video file.');
      return;
    }

    setPublishing(true);
    try {
      let mediaUrl = '';
      let storagePath = '';
      const statusRef = doc(collection(db, 'statuses'));

      if (selectedFile && (createType === 'image' || createType === 'video')) {
        const err = validateFileForCategory(selectedFile, createType);
        if (err) throw new Error(err);

        const blob =
          createType === 'image' ? await compressImageFile(selectedFile, 1440, 0.85) : selectedFile;
        const path = `statuses/${currentUser.uid}/${statusRef.id}_${selectedFile.name}`;
        const uploaded = await uploadMediaToStorage(
          path,
          blob,
          selectedFile.type || (createType === 'image' ? 'image/jpeg' : 'video/mp4'),
          (pct) => setUploadPct(pct)
        );
        mediaUrl = uploaded.downloadUrl;
        storagePath = uploaded.storagePath;
      }

      const createdAt = Date.now();
      const story: StatusStory = {
        id: statusRef.id,
        userId: currentUser.uid,
        authorName: currentUser.displayName || 'Member',
        authorPhotoURL: currentUser.photoURL || '',
        mediaType: createType,
        ...(createType === 'text' ? { text: textBody.trim(), bgColor } : {}),
        ...(mediaUrl ? { mediaUrl, storagePath } : {}),
        ...(caption.trim() ? { caption: caption.trim() } : {}),
        audience,
        viewers: [],
        reactions: {},
        createdAt,
        expiresAt: createdAt + 24 * 60 * 60 * 1000,
      };

      await setDoc(statusRef, story);
      setShowCreate(false);
      setTextBody('');
      setCaption('');
      setSelectedFile(null);
      setUploadPct(null);
      onToast('success', 'Status published', 'Visible for the next 24 hours.');
    } catch (err: any) {
      onToast('error', 'Failed to publish status', err?.message);
      setUploadPct(null);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteStatus = async (status: StatusStory) => {
    try {
      await deleteDoc(doc(db, 'statuses', status.id));
      setViewerStories((prev) => prev.filter((s) => s.id !== status.id));
      onToast('success', 'Status removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `statuses/${status.id}`);
    }
  };

  const handleReact = async (emoji: string) => {
    if (!currentViewerStory) return;
    await updateDoc(doc(db, 'statuses', currentViewerStory.id), {
      [`reactions.${currentUser.uid}`]: emoji,
    }).catch(() => {});
    onToast('success', `Reacted ${emoji}`);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentViewerStory || !replyText.trim()) return;
    await onReplyToStatus(
      currentViewerStory.userId,
      currentViewerStory.caption || currentViewerStory.text || 'Status update',
      replyText.trim()
    );
    setReplyText('');
    onToast('success', 'Reply sent privately');
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-5">
          <div>
            <h1 className="font-editorial italic text-3xl text-[var(--accent)]">Status</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              24-hour ephemeral updates
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold hover:opacity-90 transition"
          >
            <Plus className="w-4 h-4" />
            New Status
          </button>
        </div>

        {/* My Status */}
        <section className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            My Status
          </h2>
          <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center justify-between gap-4">
            <button
              onClick={() => (myStatuses.length > 0 ? openViewer(myStatuses) : setShowCreate(true))}
              className="flex items-center gap-3.5 text-left flex-1"
            >
              <Avatar
                src={currentUser.photoURL}
                name={currentUser.displayName}
                size="lg"
                statusRing={myStatuses.length > 0 ? 'unseen' : 'none'}
              />
              <div>
                <p className="text-sm font-semibold">
                  {myStatuses.length > 0 ? 'View My Updates' : 'Share an update'}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {myStatuses.length > 0
                    ? `${myStatuses.length} active · Last updated ${formatTimeShort(myStatuses[myStatuses.length - 1].createdAt)}`
                    : 'Text, photo, or video visible for 24 hours'}
                </p>
              </div>
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--bg-elevated)]"
            >
              Add
            </button>
          </div>
        </section>

        {/* Recent Updates */}
        <section className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Recent Updates
          </h2>
          {recentGroups.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] font-editorial italic py-4">
              No unseen updates from your network.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recentGroups.map((group) => {
                const latest = group[group.length - 1];
                return (
                  <button
                    key={latest.userId}
                    onClick={() => openViewer(group)}
                    className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center gap-3.5 text-left hover:border-[var(--accent)] transition"
                  >
                    <Avatar
                      src={latest.authorPhotoURL}
                      name={latest.authorName}
                      size="lg"
                      statusRing="unseen"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{latest.authorName}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {group.length} update{group.length > 1 ? 's' : ''} · {formatTimeShort(latest.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Viewed Updates */}
        {viewedGroups.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              Viewed Updates
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {viewedGroups.map((group) => {
                const latest = group[group.length - 1];
                return (
                  <button
                    key={latest.userId}
                    onClick={() => openViewer(group)}
                    className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center gap-3.5 text-left opacity-80 hover:opacity-100 transition"
                  >
                    <Avatar
                      src={latest.authorPhotoURL}
                      name={latest.authorName}
                      size="lg"
                      statusRing="seen"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{latest.authorName}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Viewed · {formatTimeShort(latest.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Muted Updates */}
        {mutedGroups.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              Muted Updates
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {mutedGroups.map((group) => {
                const latest = group[group.length - 1];
                return (
                  <div
                    key={latest.userId}
                    className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 opacity-60"
                  >
                    <button
                      onClick={() => openViewer(group)}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      <Avatar src={latest.authorPhotoURL} name={latest.authorName} size="md" />
                      <p className="text-sm font-medium truncate">{latest.authorName}</p>
                    </button>
                    <button
                      onClick={() => onToggleMuteStatus(latest.userId)}
                      className="text-xs text-[var(--accent)] hover:underline shrink-0"
                    >
                      Unmute
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Create Status Modal */}
      <AnimatePresence>
        {showCreate && (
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
              className="w-full max-w-md glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5 shadow-2xl"
            >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl font-semibold">Publish Status</h3>
              <button onClick={() => setShowCreate(false)} className="p-1.5 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'text', label: 'Text', icon: Type },
                { id: 'image', label: 'Photo', icon: ImageIcon },
                { id: 'video', label: 'Video', icon: Video },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setCreateType(t.id as any);
                      setSelectedFile(null);
                    }}
                    className={`py-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 ${
                      createType === t.id
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                        : 'bg-[var(--bg-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>

            {createType === 'text' ? (
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={textBody}
                  onChange={(e) => setTextBody(e.target.value)}
                  placeholder="Share a thought..."
                  style={{ backgroundColor: bgColor }}
                  className="w-full rounded-2xl p-5 text-center font-editorial italic text-xl text-[#F5F0E7] border border-[var(--border-subtle)] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-secondary)]">Backdrop:</span>
                  {BG_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-6 h-6 rounded-full border ${
                        bgColor === c ? 'border-[var(--accent)] scale-110' : 'border-[var(--border-subtle)]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={createType === 'image' ? 'image/*' : 'video/*'}
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-6 rounded-2xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] transition overflow-hidden"
                >
                  {previewUrl && createType === 'image' ? (
                    <div className="space-y-2 px-3">
                      <img src={previewUrl} alt="Preview" className="max-h-44 mx-auto rounded-xl object-contain" />
                      <span className="block text-[11px] truncate">{selectedFile?.name}</span>
                    </div>
                  ) : previewUrl && createType === 'video' ? (
                    <div className="space-y-2 px-3">
                      <video src={previewUrl} controls muted className="max-h-44 mx-auto rounded-xl bg-black" />
                      <span className="block text-[11px] truncate">{selectedFile?.name}</span>
                    </div>
                  ) : (
                    <span>Choose {createType} file</span>
                  )}
                </button>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a caption (optional)..."
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-xs"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Audience</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as 'everyone' | 'contacts')}
                className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-3 py-1.5 text-xs"
              >
                <option value="everyone">Everyone</option>
                <option value="contacts">Contacts Only</option>
              </select>
            </div>

            {uploadPct !== null && (
              <div className="w-full h-1.5 bg-[var(--bg-primary)] rounded-full overflow-hidden">
                <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
            )}

            <button
              onClick={handlePublish}
              disabled={publishing}
              className="w-full py-3 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-semibold disabled:opacity-50"
            >
              {publishing ? 'Publishing...' : 'Publish Status'}
            </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Story Viewer */}
      <AnimatePresence>
        {currentViewerStory && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[95] bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col justify-between p-4 sm:p-8"
          >
            {/* Progress Bars */}
            <div className="max-w-lg w-full mx-auto space-y-3">
              <div className="flex gap-1.5">
                {viewerStories.map((s, idx) => (
                  <div key={s.id} className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{
                        width: idx < viewerIndex ? '100%' : idx === viewerIndex ? `${progress}%` : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar
                  src={currentViewerStory.authorPhotoURL}
                  name={currentViewerStory.authorName}
                  size="sm"
                />
                <div>
                  <p className="text-sm font-medium">{currentViewerStory.authorName}</p>
                  <p className="text-[11px] text-[#A7A094]">
                    {formatTimeShort(currentViewerStory.createdAt)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button onClick={() => setPaused(!paused)} className="p-2 rounded-lg hover:bg-white/10">
                  {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
                {currentViewerStory.userId === currentUser.uid ? (
                  <button
                    onClick={() => handleDeleteStatus(currentViewerStory)}
                    className="p-2 rounded-lg text-red-400 hover:bg-white/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => onToggleMuteStatus(currentViewerStory.userId)}
                    title="Mute updates from this user"
                    className="p-2 rounded-lg hover:bg-white/10"
                  >
                    <VolumeX className="w-4 h-4" />
                  </button>
                )}
                <button onClick={() => setViewerStories([])} className="p-2 rounded-lg hover:bg-white/10">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Story Canvas */}
          <div className="relative flex-1 max-w-lg w-full mx-auto my-4 flex items-center justify-center rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-black">
            {currentViewerStory.mediaType === 'text' && (
              <div
                style={{ backgroundColor: currentViewerStory.bgColor || '#160B29' }}
                className="w-full h-full flex items-center justify-center p-10 text-center text-[#F7F3FF]"
              >
                <p className="font-editorial italic text-3xl leading-relaxed">
                  {currentViewerStory.text}
                </p>
              </div>
            )}

            {(currentViewerStory.mediaType === 'image' || currentViewerStory.mediaType === 'video') &&
              (viewerMediaResolving || (!mediaLoaded && !viewerMediaFailed && !mediaRenderError)) && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/70 text-[var(--text-secondary)]">
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
                  <span className="text-xs">Loading status media...</span>
                </div>
              )}

            {(currentViewerStory.mediaType === 'image' || currentViewerStory.mediaType === 'video') &&
              (viewerMediaFailed || mediaRenderError || (!viewerMediaResolving && !viewerMediaUrl)) && (
                <div className="flex flex-col items-center justify-center gap-3 p-8 text-center text-[var(--text-secondary)]">
                  <ImageOff className="w-10 h-10 text-[var(--accent)]/60" />
                  <p className="text-sm font-medium text-[var(--text-primary)]">Media unavailable on this device</p>
                  <p className="text-xs max-w-xs leading-relaxed">
                    The status image or video has not finished syncing or is no longer hosted on this server.
                  </p>
                </div>
              )}

            {currentViewerStory.mediaType === 'image' && viewerMediaUrl && !mediaRenderError && (
              <img
                src={viewerMediaUrl}
                alt={currentViewerStory.caption || 'Status'}
                onLoad={() => setMediaLoaded(true)}
                onError={() => setMediaRenderError(true)}
                className="w-full h-full object-contain bg-black"
              />
            )}

            {currentViewerStory.mediaType === 'video' && viewerMediaUrl && !mediaRenderError && (
              <>
                <video
                  ref={storyVideoRef}
                  src={viewerMediaUrl}
                  autoPlay
                  playsInline
                  muted={videoMuted}
                  controls
                  onLoadedData={() => setMediaLoaded(true)}
                  onCanPlay={() => setMediaLoaded(true)}
                  onError={() => setMediaRenderError(true)}
                  onTimeUpdate={(e) => {
                    const vid = e.currentTarget;
                    if (isFinite(vid.duration) && vid.duration > 0) {
                      setProgress((vid.currentTime / vid.duration) * 100);
                    }
                  }}
                  onEnded={() => {
                    if (viewerIndex < viewerStories.length - 1) {
                      setViewerIndex((i) => i + 1);
                    } else {
                      setViewerStories([]);
                    }
                  }}
                  className="w-full h-full object-contain bg-black"
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !videoMuted;
                    setVideoMuted(nextMuted);
                    if (storyVideoRef.current) storyVideoRef.current.muted = nextMuted;
                  }}
                  title={videoMuted ? 'Unmute video' : 'Mute video'}
                  className="absolute top-3 right-3 z-20 p-2 rounded-full bg-black/65 border border-white/15 text-[#F5F0E7] hover:bg-black/85 transition"
                >
                  {videoMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </>
            )}

            {currentViewerStory.caption && (
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-5 text-center text-sm">
                {currentViewerStory.caption}
              </div>
            )}

            {viewerIndex > 0 && (
              <button
                onClick={() => setViewerIndex((i) => i - 1)}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {viewerIndex < viewerStories.length - 1 && (
              <button
                onClick={() => setViewerIndex((i) => i + 1)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Footer: Viewers (if owner) or Reactions & Reply */}
          <div className="max-w-lg w-full mx-auto space-y-3">
            {currentViewerStory.userId === currentUser.uid ? (
              <div className="flex flex-col items-center">
                <button
                  onClick={() => setShowViewersList(!showViewersList)}
                  className="inline-flex items-center gap-2 text-xs text-[var(--accent)]"
                >
                  <Eye className="w-4 h-4" />
                  {currentViewerStory.viewers.length} view{currentViewerStory.viewers.length === 1 ? '' : 's'}
                </button>
                {showViewersList && currentViewerStory.viewers.length > 0 && (
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Viewed by {currentViewerStory.viewers.length} member(s)
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex justify-center gap-3">
                  {['❤️', '👏', '🔥', '😮', '🙏'].map((em) => (
                    <motion.button
                      key={em}
                      whileHover={{ scale: 1.15 }}
                      whileTap={{ scale: 0.88 }}
                      onClick={() => handleReact(em)}
                      className="w-10 h-10 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-lg"
                    >
                      {em}
                    </motion.button>
                  ))}
                </div>
                <form onSubmit={handleSendReply} className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply privately..."
                    className="flex-1 bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] font-medium"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
