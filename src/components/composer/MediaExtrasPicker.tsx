import React, { useState } from 'react';
import { X, Search, Sparkles, Upload, Plus, Trash2, BarChart2, Smile, Sticker } from 'lucide-react';
import {
  GIF_PRESETS,
  GifPreset,
  STICKER_PACKS,
  STICKERS,
  StickerItem,
  generateAnimatedGifBlob,
} from '../../utils/gifStudio';
import { PollData } from '../../types';

export type ExtrasTab = 'emoji' | 'gif' | 'sticker' | 'poll';

interface MediaExtrasPickerProps {
  activeTab: ExtrasTab;
  onChangeTab: (tab: ExtrasTab) => void;
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
  onSendGifBlob: (blob: Blob, label: string) => Promise<void>;
  onUploadGifFile: (file: File) => Promise<void>;
  onSendSticker: (sticker: StickerItem) => Promise<void>;
  onSendPoll: (poll: PollData) => Promise<void>;
}

const EMOJI_GROUPS: { label: string; items: string[] }[] = [
  {
    label: 'Favorites & Reactions',
    items: ['😀', '😂', '🥹', '😍', '🤩', '😎', '🥳', '🤔', '🙏', '👏', '🙌', '🔥', '✨', '❤️', '💯', '✅'],
  },
  {
    label: 'Warmth & Mood',
    items: ['🥰', '😘', '🤗', '🫶', '🥂', '☕', '🕊️', '🌙', '🌟', '💎', '👑', '⚡', '🎉', '🏆', '💼', '📌'],
  },
  {
    label: 'Gestures',
    items: ['👍', '👎', '👌', '🤝', '✌️', '🤙', '💪', '👀', '💬', '🚀', '📍', '🔒', '🎁', '🎂', '🎧', '🎬'],
  },
];

export const MediaExtrasPicker: React.FC<MediaExtrasPickerProps> = ({
  activeTab,
  onChangeTab,
  onClose,
  onSelectEmoji,
  onSendGifBlob,
  onUploadGifFile,
  onSendSticker,
  onSendPoll,
}) => {
  const [gifQuery, setGifQuery] = useState('');
  const [customGifText, setCustomGifText] = useState('');
  const [customGifEmoji, setCustomGifEmoji] = useState('✨');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [stickerPack, setStickerPack] = useState<StickerItem['pack']>('atelier');

  // Poll form state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);

  const filteredGifs = GIF_PRESETS.filter((g) => {
    const q = gifQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      g.title.toLowerCase().includes(q) ||
      g.caption.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q)
    );
  });

  const handleTriggerPresetGif = async (preset: GifPreset) => {
    if (sendingId) return;
    setSendingId(preset.id);
    try {
      const blob = await generateAnimatedGifBlob({
        caption: preset.caption,
        emoji: preset.emoji,
        bg1: preset.bg1,
        bg2: preset.bg2,
        accent: preset.accent,
      });
      await onSendGifBlob(blob, preset.title);
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  const handleCreateCustomGif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customGifText.trim() || sendingId) return;
    setSendingId('custom');
    try {
      const blob = await generateAnimatedGifBlob({
        caption: customGifText.trim(),
        emoji: customGifEmoji,
      });
      await onSendGifBlob(blob, customGifText.trim());
      setCustomGifText('');
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  const handleSubmitPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleaned.length < 2) return;
    setSendingId('poll');
    try {
      await onSendPoll({
        question: pollQuestion.trim(),
        options: cleaned.map((text, idx) => ({ id: `opt_${idx + 1}`, text })),
        allowMultiple,
      });
      setPollQuestion('');
      setPollOptions(['', '']);
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="absolute bottom-full left-2 sm:left-4 mb-2 z-40 w-[calc(100vw-1rem)] sm:w-[390px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl overflow-hidden">
      {/* Top Tabs */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
        <div className="flex items-center gap-1">
          {[
            { id: 'emoji' as ExtrasTab, label: 'Emoji', icon: <Smile className="w-3.5 h-3.5" /> },
            { id: 'gif' as ExtrasTab, label: 'GIFs', icon: <Sparkles className="w-3.5 h-3.5" /> },
            { id: 'sticker' as ExtrasTab, label: 'Stickers', icon: <Sticker className="w-3.5 h-3.5" /> },
            { id: 'poll' as ExtrasTab, label: 'Poll', icon: <BarChart2 className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeTab === t.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-3 max-h-80 overflow-y-auto">
        {activeTab === 'emoji' && (
          <div className="space-y-3">
            {EMOJI_GROUPS.map((grp) => (
              <div key={grp.label} className="space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">{grp.label}</p>
                <div className="grid grid-cols-8 gap-1">
                  {grp.items.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onSelectEmoji(em)}
                      className="h-9 rounded-lg hover:bg-[var(--bg-secondary)] text-lg flex items-center justify-center"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'gif' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={gifQuery}
                  onChange={(e) => setGifQuery(e.target.value)}
                  placeholder="Search animated GIFs..."
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs cursor-pointer hover:border-[var(--accent)]">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/gif"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) {
                      await onUploadGifFile(f);
                      onClose();
                    }
                  }}
                />
              </label>
            </div>

            {/* Custom Text GIF Studio */}
            <form onSubmit={handleCreateCustomGif} className="flex items-center gap-1.5">
              <select
                value={customGifEmoji}
                onChange={(e) => setCustomGifEmoji(e.target.value)}
                className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1.5 text-xs"
              >
                {['✨', '🔥', '🥂', '❤️', '😂', '👑', '🎉', '💯'].map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customGifText}
                onChange={(e) => setCustomGifText(e.target.value)}
                placeholder="Create custom animated GIF text..."
                maxLength={22}
                className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={!customGifText.trim() || Boolean(sendingId)}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
              >
                {sendingId === 'custom' ? '...' : 'Make'}
              </button>
            </form>

            {/* Preset GIF Grid */}
            <div className="grid grid-cols-2 gap-2">
              {filteredGifs.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={Boolean(sendingId)}
                  onClick={() => handleTriggerPresetGif(g)}
                  style={{
                    background: `linear-gradient(135deg, ${g.bg1}, ${g.bg2})`,
                    borderColor: `${g.accent}55`,
                  }}
                  className="relative h-20 rounded-xl border p-2.5 flex flex-col items-center justify-center gap-1 hover:scale-[1.02] transition text-center overflow-hidden"
                >
                  <span className="text-2xl animate-bounce">{g.emoji}</span>
                  <span className="font-editorial text-xs font-semibold tracking-wide text-[#F5F0E7]">
                    {sendingId === g.id ? 'Creating GIF...' : g.caption}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'sticker' && (
          <div className="space-y-3">
            <div className="flex gap-1 overflow-x-auto pb-1">
              {STICKER_PACKS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setStickerPack(p.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition ${
                    stickerPack === p.id
                      ? 'bg-[var(--bg-secondary)] text-[var(--accent)] border border-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {STICKERS.filter((s) => s.pack === stickerPack).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={async () => {
                    await onSendSticker(st);
                    onClose();
                  }}
                  style={{ backgroundColor: st.bg, borderColor: `${st.accent}55` }}
                  className="p-2 rounded-xl border flex flex-col items-center justify-center gap-1 hover:scale-105 transition"
                >
                  <span className="text-3xl leading-none">{st.emoji}</span>
                  <span className="text-[9px] font-semibold tracking-wider text-[#F5F0E7] truncate max-w-full">
                    {st.subtitle}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'poll' && (
          <form onSubmit={handleSubmitPoll} className="space-y-3">
            <input
              type="text"
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              maxLength={140}
              className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="space-y-1.5">
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    required={idx < 2}
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptions];
                      next[idx] = e.target.value;
                      setPollOptions(next);
                    }}
                    placeholder={`Option ${idx + 1}`}
                    maxLength={80}
                    className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--accent)]"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-[var(--text-secondary)] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add option
                </button>
              )}
            </div>
            <label className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Allow multiple answers</span>
              <input
                type="checkbox"
                checked={allowMultiple}
                onChange={(e) => setAllowMultiple(e.target.checked)}
                className="accent-[var(--accent)]"
              />
            </label>
            <button
              type="submit"
              disabled={
                !pollQuestion.trim() ||
                pollOptions.filter((o) => o.trim()).length < 2 ||
                Boolean(sendingId)
              }
              className="w-full py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
            >
              {sendingId === 'poll' ? 'Sending Poll...' : 'Send Poll'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
