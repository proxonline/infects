import React, { useState } from 'react';
import {
  Check,
  CheckCheck,
  Lock,
  Reply,
  Edit2,
  Trash2,
  CornerUpRight,
  Copy,
  Pin,
  Star,
  SmilePlus,
  FileText,
  Download,
  MapPin,
  User as UserIcon,
  ExternalLink,
  Sparkles,
  Loader2,
  EyeOff,
  Clock,
  BarChart2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ChatMessage } from '../../types';
import { formatTimeShort } from '../../utils/format';
import { formatFileSize, resolveMediaUrl } from '../../utils/media';
import { fetchApiJson } from '../../utils/http';
import { getStickerById } from '../../utils/gifStudio';
import { AudioPlayer } from './AudioPlayer';
import { VideoPlayer } from './VideoPlayer';
import { ResolvedImg, ResolvedDownloadLink } from '../shared/ResolvedMedia';
import { auth } from '../../firebase';

interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  isGroup: boolean;
  isStarred: boolean;
  bubbleStyle: 'rounded' | 'editorial';
  fontSize: 'small' | 'medium' | 'large';
  density: 'comfortable' | 'compact';
  currentUid: string;
  onReply: (msg: ChatMessage) => void;
  onEdit: (msg: ChatMessage) => void;
  onDeleteForMe: (msg: ChatMessage) => void;
  onDeleteForEveryone: (msg: ChatMessage) => void;
  onForward: (msg: ChatMessage) => void;
  onTogglePin: (msg: ChatMessage) => void;
  onToggleStar: (msg: ChatMessage) => void;
  onReact: (msg: ChatMessage, emoji: string) => void;
  onVotePoll?: (msg: ChatMessage, optionId: string) => void;
  onOpenMedia: (url: string, type: 'image' | 'video', caption?: string) => void;
  onOpenContact?: (uid: string) => void;
  onRetryFailed?: (msg: ChatMessage) => void;
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'];

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isMe,
  isGroup,
  isStarred,
  bubbleStyle,
  fontSize,
  density,
  currentUid,
  onReply,
  onEdit,
  onDeleteForMe,
  onDeleteForEveryone,
  onForward,
  onTogglePin,
  onToggleStar,
  onReact,
  onVotePoll,
  onOpenMedia,
  onOpenContact,
  onRetryFailed,
}) => {
  const [showActions, setShowActions] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);

  const textSizeClass =
    fontSize === 'small' ? 'text-xs' : fontSize === 'large' ? 'text-base' : 'text-sm';
  const paddingClass = density === 'compact' ? 'px-3.5 py-2' : 'px-4 py-3';
  const radiusClass =
    bubbleStyle === 'editorial'
      ? 'rounded-xl'
      : isMe
      ? 'rounded-2xl rounded-br-sm'
      : 'rounded-2xl rounded-bl-sm';

  const isReadByPeer = (message.readBy || []).some((u) => u !== message.senderId);
  const isDeliveredToPeer = (message.deliveredTo || []).some((u) => u !== message.senderId);

  const handleCopy = () => {
    if (message.text) {
      navigator.clipboard?.writeText(message.text).catch(() => {});
    }
    setShowActions(false);
  };

  const handleAnalyzeMedia = async () => {
    if (!message.mediaUrl || analyzing) return;
    setAnalyzing(true);
    try {
      const targetUrl = await resolveMediaUrl(message.mediaUrl);
      if (!targetUrl) throw new Error('Media unavailable on this device.');
      const resp = await fetch(targetUrl);
      const blob = await resp.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const r = reader.result as string;
          resolve(r.includes(',') ? r.split(',')[1] : r);
        };
        reader.onerror = () => reject(new Error('Failed to load media.'));
        reader.readAsDataURL(blob);
      });
      const idToken = await auth.currentUser?.getIdToken();
      const { resp: apiRes, data } = await fetchApiJson<{ text?: string; error?: string }>('/api/ai/analyze-media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          mimeType: blob.type || message.mimeType || 'image/jpeg',
          data: base64,
        }),
      });
      if (!apiRes.ok) throw new Error(data.error || 'Analysis failed');
      setAiAnalysis(data.text || 'No details returned.');
    } catch (err: any) {
      setAiAnalysis(err?.message || 'Unable to analyze media.');
    } finally {
      setAnalyzing(false);
    }
  };

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, uids]) => Array.isArray(uids) && uids.length > 0
  );

  const safeHref = (url?: string) => {
    if (!url) return '#';
    if (url.startsWith('/api/media/') || url.startsWith('data:')) return url;
    try {
      const u = new URL(url);
      return u.protocol === 'http:' || u.protocol === 'https:' ? url : '#';
    } catch {
      return '#';
    }
  };

  if (message.mediaType === 'system') {
    return (
      <div className="flex justify-center my-2">
        <span className="text-xs font-editorial italic text-[var(--text-secondary)] px-3 py-1">
          {message.text}
        </span>
      </div>
    );
  }

  const stickerItem = message.mediaType === 'sticker' ? getStickerById(message.stickerId) : null;
  const isStickerBubble = message.mediaType === 'sticker' && !message.deletedForEveryone;

  const effectClasses =
    message.effect === 'celebrate'
      ? 'ring-2 ring-[var(--accent)]/60 animate-gentle-fade'
      : message.effect === 'spotlight'
      ? 'ring-2 ring-[var(--accent)] shadow-lg'
      : message.effect === 'echo'
      ? 'shadow-[4px_4px_0px_rgba(197,164,109,0.28)]'
      : message.effect === 'gentle'
      ? 'animate-gentle-fade opacity-95'
      : '';

  const isSpoilerHidden = Boolean(message.isSpoiler && !spoilerRevealed && !message.deletedForEveryone);

  return (
    <motion.div
      id={`msg-${message.id}`}
      initial={{ opacity: 0, x: isMe ? 18 : -18, y: 6, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`group flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
      onMouseLeave={() => {
        setShowActions(false);
        setShowReactions(false);
      }}
    >
      <div className={`flex items-end gap-2 max-w-[85%] sm:max-w-[70%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
        <div
          className={`relative transition-colors ${effectClasses} ${
            isStickerBubble
              ? 'p-1 bg-transparent text-[var(--text-primary)]'
              : `${paddingClass} ${radiusClass} ${
                  isMe
                    ? 'sc-bubble-out bg-[var(--bubble-out)] text-[var(--bubble-out-text)]'
                    : 'sc-bubble-in bg-[var(--bubble-in)] text-[var(--bubble-in-text)] border border-[var(--border-subtle)]'
                }`
          }`}
        >
          {isGroup && !isMe && (
            <p className="text-[11px] font-medium text-[var(--accent)] mb-1">
              {message.senderName}
            </p>
          )}

          {message.effect && !message.deletedForEveryone && (
            <p className="text-[10px] uppercase tracking-wider opacity-70 mb-1">
              {message.effect === 'celebrate'
                ? '✨ Celebrate'
                : message.effect === 'spotlight'
                ? 'Spotlight'
                : message.effect === 'echo'
                ? 'Echo'
                : 'Gentle'}
            </p>
          )}

          {message.forwardedFrom && (
            <p className="text-[10px] italic opacity-75 flex items-center gap-1 mb-1">
              <CornerUpRight className="w-3 h-3" />
              Forwarded from {message.forwardedFrom.senderName}
            </p>
          )}

          {message.replyTo && (
            <div
              className={`mb-2 p-2 rounded-lg text-xs border ${
                isMe
                  ? 'bg-black/15 border-black/15'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              <p className="font-medium text-[11px] opacity-90">{message.replyTo.senderName}</p>
              <p className="truncate opacity-75">{message.replyTo.previewText}</p>
            </div>
          )}

          {message.deletedForEveryone ? (
            <p className={`${textSizeClass} italic opacity-70`}>This message was deleted</p>
          ) : (
            <div className="space-y-2 relative">
              {/* Sticker Tile */}
              {message.mediaType === 'sticker' && (
                <div className="flex flex-col items-center">
                  {stickerItem ? (
                    <div
                      style={{
                        backgroundColor: stickerItem.bg,
                        borderColor: `${stickerItem.accent}70`,
                      }}
                      className="w-32 h-32 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 shadow-lg hover:scale-105 transition-transform select-none"
                    >
                      <span className="text-5xl leading-none">{stickerItem.emoji}</span>
                      <span
                        style={{ color: stickerItem.accent }}
                        className="text-[10px] font-bold tracking-widest uppercase"
                      >
                        {stickerItem.subtitle}
                      </span>
                    </div>
                  ) : message.mediaUrl ? (
                    <ResolvedImg src={message.mediaUrl} alt={message.stickerLabel || 'Sticker'} className="w-32 h-32 object-contain" />
                  ) : (
                    <span className="text-4xl">{message.text || '✨'}</span>
                  )}
                </div>
              )}

              {/* Image */}
              {message.mediaType === 'image' && message.mediaUrl && (
                <div className="space-y-1.5 relative">
                  <div className="relative rounded-xl overflow-hidden">
                    <ResolvedImg
                      src={message.mediaUrl}
                      alt={message.fileName || 'Shared photo'}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onClick={() => !isSpoilerHidden && onOpenMedia(message.mediaUrl!, 'image', message.text)}
                      className={`rounded-xl max-h-72 w-auto object-cover cursor-pointer transition ${
                        isSpoilerHidden ? 'blur-xl scale-105 brightness-50' : 'hover:opacity-95'
                      }`}
                    />
                    {isSpoilerHidden && (
                      <button
                        type="button"
                        onClick={() => setSpoilerRevealed(true)}
                        className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 text-[#F5F0E7] text-xs font-medium"
                      >
                        <EyeOff className="w-5 h-5" />
                        <span>Tap to reveal spoiler</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleAnalyzeMedia}
                    disabled={analyzing}
                    className="inline-flex items-center gap-1 text-[11px] opacity-75 hover:opacity-100 underline"
                  >
                    {analyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    {analyzing ? 'Analyzing...' : 'Analyze with AI'}
                  </button>
                </div>
              )}

              {/* Animated GIF */}
              {message.mediaType === 'gif' && message.mediaUrl && (
                <div className="relative rounded-xl overflow-hidden">
                  <ResolvedImg
                    src={message.mediaUrl}
                    alt={message.fileName || 'Animated GIF'}
                    loading="lazy"
                    onClick={() => !isSpoilerHidden && onOpenMedia(message.mediaUrl!, 'image', message.text)}
                    className={`rounded-xl max-h-64 w-auto object-contain cursor-pointer transition ${
                      isSpoilerHidden ? 'blur-xl brightness-50' : ''
                    }`}
                  />
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[#F5F0E7] text-[10px] font-bold tracking-wider">
                    GIF
                  </span>
                  {isSpoilerHidden && (
                    <button
                      type="button"
                      onClick={() => setSpoilerRevealed(true)}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 text-[#F5F0E7] text-xs font-medium"
                    >
                      <EyeOff className="w-5 h-5" />
                      <span>Tap to reveal GIF</span>
                    </button>
                  )}
                </div>
              )}

              {/* Custom Luxury Video Player */}
              {message.mediaType === 'video' && message.mediaUrl && (
                <div className="space-y-1.5 relative">
                  <div className={isSpoilerHidden ? 'blur-xl brightness-50 pointer-events-none' : ''}>
                    <VideoPlayer
                      src={message.mediaUrl}
                      fileName={message.fileName}
                      onExpand={() => onOpenMedia(message.mediaUrl!, 'video', message.text)}
                    />
                  </div>
                  {isSpoilerHidden && (
                    <button
                      type="button"
                      onClick={() => setSpoilerRevealed(true)}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/40 rounded-xl text-[#F5F0E7] text-xs font-medium"
                    >
                      <EyeOff className="w-5 h-5" />
                      <span>Tap to reveal video</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAnalyzeMedia}
                    disabled={analyzing}
                    className="inline-flex items-center gap-1 text-[11px] opacity-75 hover:opacity-100 underline"
                  >
                    {analyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    {analyzing ? 'Analyzing...' : 'Analyze video with AI'}
                  </button>
                </div>
              )}

              {/* Waveform Audio Player */}
              {message.mediaType === 'audio' && message.mediaUrl && (
                <AudioPlayer
                  src={message.mediaUrl}
                  durationHint={message.audioDuration}
                  mimeType={message.mimeType}
                  fileName={message.fileName}
                  isOutgoing={isMe}
                />
              )}

              {/* Interactive Poll Card */}
              {message.mediaType === 'poll' && message.poll && (() => {
                const votesMap = message.pollVotes || {};
                const totalVotes = Object.values(votesMap).reduce(
                  (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
                  0
                );
                return (
                  <div className="min-w-[230px] sm:min-w-[270px] space-y-2.5">
                    <div className="flex items-start gap-2">
                      <BarChart2 className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
                      <div>
                        <p className="text-sm font-semibold leading-snug">{message.poll.question}</p>
                        <p className="text-[10px] opacity-75">
                          {message.poll.allowMultiple ? 'Multiple choices allowed' : 'Single choice'} ·{' '}
                          {totalVotes} vote{totalVotes === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {message.poll.options.map((opt) => {
                        const voters = votesMap[opt.id] || [];
                        const votedByMe = voters.includes(currentUid);
                        const pct = totalVotes > 0 ? Math.round((voters.length / totalVotes) * 100) : 0;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onVotePoll?.(message, opt.id)}
                            className={`relative w-full text-left px-3 py-2 rounded-xl border overflow-hidden transition ${
                              votedByMe
                                ? 'border-current bg-black/15 font-semibold'
                                : isMe
                                ? 'border-black/20 bg-black/5 hover:bg-black/10'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-current opacity-15 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                            <div className="relative flex items-center justify-between gap-2 text-xs">
                              <span className="flex items-center gap-1.5 truncate">
                                {votedByMe && <Check className="w-3.5 h-3.5 shrink-0" />}
                                <span className="truncate">{opt.text}</span>
                              </span>
                              <span className="tabular-nums text-[11px] opacity-85 shrink-0">
                                {pct}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Document */}
              {message.mediaType === 'document' && message.mediaUrl && (
                <ResolvedDownloadLink
                  href={safeHref(message.mediaUrl)}
                  target="_blank"
                  rel="noreferrer"
                  download={message.fileName}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border ${
                    isMe
                      ? 'bg-black/15 border-black/15'
                      : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <FileText className="w-5 h-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{message.fileName || 'Document'}</p>
                    <p className="text-[10px] opacity-75 tabular-nums">
                      {formatFileSize(message.fileSize)}
                    </p>
                  </div>
                  <Download className="w-4 h-4 shrink-0 opacity-80" />
                </ResolvedDownloadLink>
              )}

              {/* Location */}
              {message.mediaType === 'location' && message.location && (
                <a
                  href={`https://maps.google.com/?q=${message.location.lat},${message.location.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                    isMe
                      ? 'bg-black/15 border-black/15'
                      : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <MapPin className="w-4 h-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium">{message.location.label || 'Shared Location'}</p>
                    <p className="text-[10px] opacity-75 tabular-nums">
                      {message.location.lat.toFixed(5)}, {message.location.lng.toFixed(5)}
                    </p>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              )}

              {/* Shared Contact */}
              {message.mediaType === 'contact' && message.sharedContact && (
                <button
                  type="button"
                  onClick={() => onOpenContact?.(message.sharedContact!.uid)}
                  className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left ${
                    isMe
                      ? 'bg-black/15 border-black/15'
                      : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <UserIcon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium">{message.sharedContact.displayName}</p>
                    <p className="text-[10px] opacity-75">@{message.sharedContact.username}</p>
                  </div>
                </button>
              )}

              {/* Message Text (hide redundant fallback label on sticker/poll) */}
              {message.text && !isStickerBubble && message.mediaType !== 'poll' && (
                <div className="relative">
                  <p
                    onClick={() => isSpoilerHidden && setSpoilerRevealed(true)}
                    className={`${textSizeClass} leading-relaxed whitespace-pre-wrap break-words transition ${
                      isSpoilerHidden ? 'blur-sm select-none cursor-pointer' : ''
                    }`}
                  >
                    {message.text}
                  </p>
                  {isSpoilerHidden && message.mediaType === 'text' && (
                    <button
                      type="button"
                      onClick={() => setSpoilerRevealed(true)}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] opacity-80 underline"
                    >
                      <EyeOff className="w-3 h-3" /> Tap to reveal spoiler
                    </button>
                  )}
                </div>
              )}

              {aiAnalysis && (
                <div className="p-2.5 rounded-xl bg-black/20 text-xs leading-relaxed border border-current/15">
                  <p className="font-medium text-[10px] uppercase tracking-wider opacity-75 mb-1">
                    AI Analysis
                  </p>
                  <p>{aiAnalysis}</p>
                </div>
              )}

              {message.linkPreview && (
                <a
                  href={safeHref(message.linkPreview.url)}
                  target="_blank"
                  rel="noreferrer"
                  className={`block rounded-xl overflow-hidden border transition hover:opacity-95 ${
                    isMe
                      ? 'bg-black/15 border-black/15'
                      : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {message.linkPreview.image && (
                    <img
                      src={message.linkPreview.image}
                      alt={message.linkPreview.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-32 object-cover"
                    />
                  )}
                  <div className="p-2.5 space-y-0.5">
                    {message.linkPreview.siteName && (
                      <p className="text-[10px] uppercase tracking-wider opacity-70">
                        {message.linkPreview.siteName}
                      </p>
                    )}
                    <p className="text-xs font-semibold line-clamp-1">{message.linkPreview.title}</p>
                    {message.linkPreview.description && (
                      <p className="text-[11px] opacity-80 line-clamp-2">
                        {message.linkPreview.description}
                      </p>
                    )}
                  </div>
                </a>
              )}
            </div>
          )}

          {/* Metadata Footer */}
          <div className="flex items-center justify-end gap-1.5 mt-1.5 text-[10px] opacity-75 tabular-nums">
            {message.expiresAt && (
              <span title="Disappearing message">
                <Clock className="w-2.5 h-2.5" />
              </span>
            )}
            {message.isPinned && <Pin className="w-2.5 h-2.5" />}
            {isStarred && <Star className="w-2.5 h-2.5 fill-current" />}
            {message.isEdited && <span>Edited</span>}
            {message.isEncrypted && (
              <span title="End-to-End Encrypted">
                <Lock className="w-2.5 h-2.5" />
              </span>
            )}
            <span>{formatTimeShort(message.createdAt)}</span>
            {isMe && !message.localPending && !message.localFailed && (
              isReadByPeer ? (
                <CheckCheck className="w-3.5 h-3.5" />
              ) : isDeliveredToPeer ? (
                <CheckCheck className="w-3.5 h-3.5 opacity-60" />
              ) : (
                <Check className="w-3.5 h-3.5 opacity-60" />
              )
            )}
            {message.localPending && <span>Sending...</span>}
            {message.localFailed && onRetryFailed && (
              <button
                type="button"
                onClick={() => onRetryFailed(message)}
                className="text-red-300 underline font-medium"
              >
                Retry
              </button>
            )}
          </div>
        </div>

        {/* Hover / Context Action Trigger */}
        {!message.deletedForEveryone && !message.localPending && (
          <div className="relative flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setShowReactions(!showReactions)}
              title="React"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <SmilePlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReply(message)}
              title="Reply"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Reply className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowActions(!showActions)}
              title="More actions"
              className="px-1.5 py-1 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              ···
            </button>

            <AnimatePresence>
              {showReactions && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.86, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.86, y: 4 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 28 }}
                  className={`absolute bottom-8 z-30 flex items-center gap-1 p-1.5 rounded-xl glass-elevated bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl ${
                    isMe ? 'right-0' : 'left-0'
                  }`}
                >
                  {QUICK_EMOJIS.map((em) => (
                    <motion.button
                      key={em}
                      type="button"
                      whileHover={{ scale: 1.28, y: -2 }}
                      whileTap={{ scale: 0.88 }}
                      onClick={() => {
                        onReact(message, em);
                        setShowReactions(false);
                      }}
                      className="w-7 h-7 rounded-lg hover:bg-[var(--bg-secondary)] flex items-center justify-center text-sm"
                    >
                      {em}
                    </motion.button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {showActions && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: 4 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                  className={`absolute bottom-8 z-30 w-44 py-1.5 rounded-xl glass-elevated bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl text-xs ${
                    isMe ? 'right-0' : 'left-0'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy text
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onForward(message);
                      setShowActions(false);
                    }}
                    className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <CornerUpRight className="w-3.5 h-3.5" /> Forward
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePin(message);
                      setShowActions(false);
                    }}
                    className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Pin className="w-3.5 h-3.5" /> {message.isPinned ? 'Unpin' : 'Pin message'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleStar(message);
                      setShowActions(false);
                    }}
                    className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Star className="w-3.5 h-3.5" /> {isStarred ? 'Unstar' : 'Star message'}
                  </button>
                  {isMe && message.mediaType === 'text' && (
                    <button
                      type="button"
                      onClick={() => {
                        onEdit(message);
                        setShowActions(false);
                      }}
                      className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-secondary)] text-left"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteForMe(message);
                      setShowActions(false);
                    }}
                    className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete for me
                  </button>
                  {isMe && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteForEveryone(message);
                        setShowActions(false);
                      }}
                      className="no-btn-lift w-full px-3 py-2 flex items-center gap-2 hover:bg-red-500/10 text-red-400 text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete for everyone
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Reaction Summary Row */}
      {reactionEntries.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {reactionEntries.map(([emoji, uids]) => {
            const reacted = uids.includes(currentUid);
            return (
              <motion.button
                key={emoji}
                type="button"
                whileHover={{ scale: 1.12 }}
                whileTap={{ scale: 0.88 }}
                onClick={() => onReact(message, emoji)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border transition ${
                  reacted
                    ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--text-primary)] shadow-[0_0_10px_-3px_var(--glow-soft)]'
                    : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <span>{emoji}</span>
                <span className="tabular-nums text-[10px]">{uids.length}</span>
              </motion.button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
