import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Paperclip,
  Smile,
  Mic,
  Image as ImageIcon,
  Video,
  Music,
  FileText,
  MapPin,
  User as UserIcon,
  X,
  Sparkles,
  AlertCircle,
  Sticker,
  BarChart2,
  EyeOff,
  Wand2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ChatMessage, MessageEffectType, PollData, PublicUser } from '../../types';
import { VoiceRecorder } from './VoiceRecorder';
import { MediaExtrasPicker, ExtrasTab } from './MediaExtrasPicker';
import { StickerItem } from '../../utils/gifStudio';
import { validateFileForCategory, formatFileSize } from '../../utils/media';
import { fetchApiJson } from '../../utils/http';
import { auth } from '../../firebase';

interface MessageComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSendText: (effect?: MessageEffectType, isSpoiler?: boolean) => Promise<void>;
  onSendAttachment: (
    file: File,
    category: 'image' | 'video' | 'audio' | 'document',
    caption: string,
    onProgress: (pct: number) => void,
    isSpoiler?: boolean
  ) => Promise<void>;
  onSendVoiceNote: (blob: Blob, durationSec: number, mimeType: string) => Promise<void>;
  onSendGifBlob: (blob: Blob, label: string) => Promise<void>;
  onSendSticker: (sticker: StickerItem) => Promise<void>;
  onSendPoll: (poll: PollData) => Promise<void>;
  onShareLocation: () => Promise<void>;
  onShareContact: (contact: PublicUser) => Promise<void>;
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  editingMessage: ChatMessage | null;
  onCancelEdit: () => void;
  disabled?: boolean;
  disabledReason?: string;
  groupMembers?: PublicUser[];
  availableContacts?: PublicUser[];
}

const EFFECTS: { id: MessageEffectType | ''; label: string; desc: string }[] = [
  { id: '', label: 'Standard', desc: 'Default delivery' },
  { id: 'celebrate', label: 'Celebrate ✨', desc: 'Festive gold shimmer' },
  { id: 'spotlight', label: 'Spotlight', desc: 'High-contrast accent frame' },
  { id: 'echo', label: 'Echo', desc: 'Layered ripple emphasis' },
  { id: 'gentle', label: 'Gentle', desc: 'Soft understated arrival' },
];

export const MessageComposer: React.FC<MessageComposerProps> = ({
  value,
  onChange,
  onSendText,
  onSendAttachment,
  onSendVoiceNote,
  onSendGifBlob,
  onSendSticker,
  onSendPoll,
  onShareLocation,
  onShareContact,
  replyTo,
  onCancelReply,
  editingMessage,
  onCancelEdit,
  disabled = false,
  disabledReason,
  groupMembers = [],
  availableContacts = [],
}) => {
  const [extrasTab, setExtrasTab] = useState<ExtrasTab | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [showEffectMenu, setShowEffectMenu] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [selectedEffect, setSelectedEffect] = useState<MessageEffectType | ''>('');
  const [isSpoiler, setIsSpoiler] = useState(false);

  const [pendingFile, setPendingFile] = useState<{
    file: File;
    category: 'image' | 'video' | 'audio' | 'document';
    previewUrl?: string;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [polishing, setPolishing] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    };
  }, [pendingFile]);

  const queueIncomingFile = (
    file: File,
    explicitCategory?: 'image' | 'video' | 'audio' | 'document'
  ) => {
    const lower = file.name.toLowerCase();
    const category: 'image' | 'video' | 'audio' | 'document' =
      explicitCategory ||
      (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|heic|svg|bmp)$/i.test(lower)
        ? 'image'
        : file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|3gp|ogv)$/i.test(lower)
        ? 'video'
        : file.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac|opus|flac)$/i.test(lower)
        ? 'audio'
        : 'document');

    const err = validateFileForCategory(file, category);
    if (err) {
      setUploadError(err);
      return;
    }

    setUploadError('');
    const previewUrl =
      category === 'image' || category === 'video' ? URL.createObjectURL(file) : undefined;
    setPendingFile({ file, category, previewUrl });
  };

  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    category: 'image' | 'video' | 'audio' | 'document'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    queueIncomingFile(file, category);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const pastedFile = item.getAsFile();
        if (pastedFile) {
          e.preventDefault();
          queueIncomingFile(pastedFile);
          return;
        }
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) queueIncomingFile(file);
  };

  const handleSend = async () => {
    if (disabled) return;
    setUploadError('');

    if (pendingFile) {
      setUploadProgress(0);
      try {
        await onSendAttachment(
          pendingFile.file,
          pendingFile.category,
          value.trim(),
          (pct) => setUploadProgress(pct),
          isSpoiler
        );
        if (pendingFile.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
        setPendingFile(null);
        setUploadProgress(null);
        setIsSpoiler(false);
        setSelectedEffect('');
        onChange('');
      } catch (err: any) {
        setUploadProgress(null);
        setUploadError(err?.message || 'Attachment upload failed.');
      }
      return;
    }

    if (!value.trim()) return;
    const eff = selectedEffect || undefined;
    const sp = isSpoiler || undefined;
    setSelectedEffect('');
    setIsSpoiler(false);
    await onSendText(eff, sp);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFastPolish = async () => {
    if (!value.trim() || polishing) return;
    setPolishing(true);
    setUploadError('');
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const { resp, data } = await fetchApiJson<{ text?: string; error?: string }>('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          mode: 'fast',
          prompt: `Refine this message to be clear, polite, and concise. Return ONLY the rewritten message text with no quotes or commentary:\n\n${value}`,
        }),
      });
      if (!resp.ok) throw new Error(data.error || 'Could not refine draft.');
      if (data.text) onChange(data.text.trim());
    } catch (err: any) {
      setUploadError(err?.message || 'AI draft refinement failed.');
    } finally {
      setPolishing(false);
    }
  };

  // Detect @mention query at end of text
  const mentionMatch = value.match(/@([a-zA-Z0-9_-]*)$/);
  const mentionSuggestions =
    mentionMatch && groupMembers.length > 0
      ? groupMembers
          .filter(
            (m) =>
              m.username.toLowerCase().includes(mentionMatch[1].toLowerCase()) ||
              m.displayName.toLowerCase().includes(mentionMatch[1].toLowerCase())
          )
          .slice(0, 5)
      : [];

  if (disabled) {
    return (
      <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-center text-xs text-[var(--text-secondary)] font-editorial italic">
        {disabledReason || 'Only group administrators can send messages here.'}
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`relative border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 sm:px-5 py-3 space-y-2.5 transition ${
        isDragging ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--bg-elevated)]' : ''
      }`}
    >
      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileSelect(e, 'image')}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,video/x-matroska,.mkv,.mov,.avi,.m4v"
        className="hidden"
        onChange={(e) => handleFileSelect(e, 'video')}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.opus"
        className="hidden"
        onChange={(e) => handleFileSelect(e, 'audio')}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.txt,.csv,.md,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.rtf"
        className="hidden"
        onChange={(e) => handleFileSelect(e, 'document')}
      />

      {/* Emoji / GIF / Sticker / Poll Studio Popover */}
      {extrasTab && (
        <MediaExtrasPicker
          activeTab={extrasTab}
          onChangeTab={setExtrasTab}
          onClose={() => setExtrasTab(null)}
          onSelectEmoji={(em) => {
            onChange(value + em);
            textareaRef.current?.focus();
          }}
          onSendGifBlob={onSendGifBlob}
          onUploadGifFile={async (file) => {
            await onSendGifBlob(file, file.name.replace(/\.gif$/i, ''));
          }}
          onSendSticker={onSendSticker}
          onSendPoll={onSendPoll}
        />
      )}

      {/* Mention Autocomplete Popover */}
      {mentionSuggestions.length > 0 && (
        <div className="absolute bottom-full left-4 mb-2 w-64 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl shadow-xl py-1.5 z-30">
          {mentionSuggestions.map((m) => (
            <button
              key={m.uid}
              type="button"
              onClick={() => {
                const updated = value.replace(/@([a-zA-Z0-9_-]*)$/, `@${m.username} `);
                onChange(updated);
                textareaRef.current?.focus();
              }}
              className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-[var(--bg-secondary)] text-left"
            >
              <span className="font-medium text-[var(--text-primary)]">{m.displayName}</span>
              <span className="text-[var(--text-secondary)]">@{m.username}</span>
            </button>
          ))}
        </div>
      )}

      {/* Upload / Validation Error */}
      {uploadError && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button type="button" onClick={() => setUploadError('')} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Reply or Edit Banner */}
      {(replyTo || editingMessage) && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
          <div className="min-w-0">
            <p className="font-medium text-[var(--accent)]">
              {editingMessage ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
            </p>
            <p className="text-[var(--text-secondary)] truncate">
              {editingMessage ? editingMessage.text : replyTo?.text || replyTo?.mediaType}
            </p>
          </div>
          <button
            type="button"
            onClick={editingMessage ? onCancelEdit : onCancelReply}
            className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Effect / Spoiler Status Chips */}
      {(selectedEffect || isSpoiler) && (
        <div className="flex items-center gap-2 text-[11px]">
          {selectedEffect && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-[var(--accent)]">
              <Wand2 className="w-3 h-3" /> Effect: {selectedEffect}
              <button type="button" onClick={() => setSelectedEffect('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {isSpoiler && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <EyeOff className="w-3 h-3" /> Spoiler blur enabled
              <button type="button" onClick={() => setIsSpoiler(false)}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Pending Attachment Preview */}
      {pendingFile && (
        <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            {pendingFile.category === 'image' && pendingFile.previewUrl ? (
              <img
                src={pendingFile.previewUrl}
                alt="Preview"
                className="w-12 h-12 rounded-lg object-cover shrink-0"
              />
            ) : pendingFile.category === 'video' && pendingFile.previewUrl ? (
              <video src={pendingFile.previewUrl} className="w-12 h-12 rounded-lg object-cover shrink-0" />
            ) : pendingFile.category === 'audio' ? (
              <div className="w-12 h-12 rounded-lg bg-[var(--bg-secondary)] flex items-center justify-center shrink-0">
                <Music className="w-5 h-5 text-[var(--accent)]" />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[var(--bg-secondary)] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-[var(--accent)]" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{pendingFile.file.name}</p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {pendingFile.category.toUpperCase()} · {formatFileSize(pendingFile.file.size)}
              </p>
              {uploadProgress !== null && (
                <div className="w-40 h-1.5 bg-[var(--bg-primary)] rounded-full overflow-hidden mt-1.5">
                  <div
                    className="h-full bg-[var(--accent)] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={() => setPendingFile(null)}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Voice Recorder or Text Input Row */}
      {isVoiceMode ? (
        <VoiceRecorder
          onCancel={() => setIsVoiceMode(false)}
          onSendVoiceNote={async (blob, dur, mime) => {
            await onSendVoiceNote(blob, dur, mime);
            setIsVoiceMode(false);
          }}
        />
      ) : (
        <div className="relative flex items-end gap-1.5 sm:gap-2">
          {/* Attachment Menu Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowAttachMenu(!showAttachMenu);
                setExtrasTab(null);
                setShowEffectMenu(false);
              }}
              title="Attach media, file, poll, or location"
              className="min-h-[42px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <AnimatePresence>
              {showAttachMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                  className="absolute bottom-12 left-0 z-30 w-52 py-1.5 rounded-xl glass-elevated bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-2xl text-xs"
                >
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <ImageIcon className="w-4 h-4 text-[var(--accent)]" /> Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Video className="w-4 h-4 text-[var(--accent)]" /> Video
                  </button>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Music className="w-4 h-4 text-[var(--accent)]" /> Audio File
                  </button>
                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <FileText className="w-4 h-4 text-[var(--accent)]" /> Document
                  </button>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setExtrasTab('gif');
                    }}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--accent)]" /> GIF Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setExtrasTab('sticker');
                    }}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <Sticker className="w-4 h-4 text-[var(--accent)]" /> Stickers
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setExtrasTab('poll');
                    }}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <BarChart2 className="w-4 h-4 text-[var(--accent)]" /> Create Poll
                  </button>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      onShareLocation();
                    }}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <MapPin className="w-4 h-4 text-[var(--accent)]" /> Location
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowContactPicker(true);
                    }}
                    className="no-btn-lift w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--bg-secondary)] text-left"
                  >
                    <UserIcon className="w-4 h-4 text-[var(--accent)]" /> Contact
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Emoji / GIF / Stickers Trigger */}
          <button
            type="button"
            onClick={() => {
              setExtrasTab(extrasTab ? null : 'emoji');
              setShowAttachMenu(false);
              setShowEffectMenu(false);
            }}
            title="Emoji, GIFs, Stickers & Polls"
            className={`min-h-[42px] min-w-[40px] rounded-xl flex items-center justify-center transition ${
              extrasTab
                ? 'bg-[var(--bg-elevated)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Smile className="w-5 h-5" />
          </button>

          {/* Auto-expanding Textarea */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              pendingFile
                ? 'Add a caption...'
                : isDragging
                ? 'Drop photo, video, audio, or file here...'
                : 'Write a message...'
            }
            className="flex-1 resize-none bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)] max-h-36"
          />

          {/* AI Draft Refine */}
          {value.trim().length > 3 && !pendingFile && (
            <button
              type="button"
              onClick={handleFastPolish}
              disabled={polishing}
              title="Refine draft with AI"
              className="hidden sm:flex min-h-[42px] min-w-[38px] rounded-xl items-center justify-center text-[var(--accent)] hover:bg-[var(--bg-elevated)] transition disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${polishing ? 'animate-spin' : ''}`} />
            </button>
          )}

          {/* Send Effect & Spoiler Controls (when composing) */}
          {(value.trim() || pendingFile) && !editingMessage && (
            <div className="relative flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsSpoiler((p) => !p)}
                title={isSpoiler ? 'Disable spoiler blur' : 'Mark as spoiler / invisible ink'}
                className={`min-h-[42px] min-w-[38px] rounded-xl flex items-center justify-center transition ${
                  isSpoiler
                    ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <EyeOff className="w-4 h-4" />
              </button>

              {!pendingFile && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowEffectMenu((p) => !p)}
                    title="Send with screen effect"
                    className={`min-h-[42px] min-w-[38px] rounded-xl flex items-center justify-center transition ${
                      selectedEffect
                        ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <Wand2 className="w-4 h-4" />
                  </button>

                  <AnimatePresence>
                    {showEffectMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.94 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                        className="absolute bottom-12 right-0 z-30 w-52 py-1.5 rounded-xl glass-elevated bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-2xl text-xs"
                      >
                        {EFFECTS.map((ef) => (
                          <button
                            key={ef.id || 'none'}
                            type="button"
                            onClick={() => {
                              setSelectedEffect(ef.id);
                              setShowEffectMenu(false);
                            }}
                            className={`no-btn-lift w-full px-3.5 py-2 text-left hover:bg-[var(--bg-secondary)] ${
                              selectedEffect === ef.id ? 'text-[var(--accent)] font-semibold' : ''
                            }`}
                          >
                            <div>{ef.label}</div>
                            <div className="text-[10px] text-[var(--text-secondary)]">{ef.desc}</div>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>
          )}

          {/* Voice Note or Send Button */}
          <AnimatePresence mode="wait" initial={false}>
            {value.trim() || pendingFile ? (
              <motion.button
                key="send-btn"
                type="button"
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.75, opacity: 0 }}
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                onClick={handleSend}
                disabled={uploadProgress !== null}
                aria-label="Send message"
                className="min-h-[42px] min-w-[42px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </motion.button>
            ) : (
              <motion.button
                key="mic-btn"
                type="button"
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.75, opacity: 0 }}
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                onClick={() => setIsVoiceMode(true)}
                aria-label="Record voice note"
                title="Record voice note"
                className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
              >
                <Mic className="w-5 h-5" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Share Contact Picker Modal */}
      <AnimatePresence>
        {showContactPicker && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              className="w-full max-w-sm glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-editorial text-lg font-semibold">Share Contact</h4>
                <button onClick={() => setShowContactPicker(false)} className="p-1">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
                {availableContacts.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                    No contacts available to share.
                  </p>
                ) : (
                  availableContacts.map((c) => (
                    <button
                      key={c.uid}
                      type="button"
                      onClick={() => {
                        onShareContact(c);
                        setShowContactPicker(false);
                      }}
                      className="no-btn-lift w-full py-2.5 px-2 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)] rounded-lg"
                    >
                      <div>
                        <p className="text-sm font-medium">{c.displayName}</p>
                        <p className="text-xs text-[var(--text-secondary)]">@{c.username}</p>
                      </div>
                      <span className="text-xs text-[var(--accent)]">Share</span>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
