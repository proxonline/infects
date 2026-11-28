import React, { useState, useRef } from 'react';
import { X, Sparkles, Send, Image as ImageIcon, AlertCircle, Paperclip, Copy, Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { auth } from '../../firebase';
import { fileToBase64 } from '../../utils/media';
import { fetchApiJson } from '../../utils/http';
import { ServerCapabilities } from '../../types';

interface AiAssistantModalProps {
  open: boolean;
  onClose: () => void;
  capabilities: ServerCapabilities | null;
  hasActiveChat: boolean;
  onInsertTextToDraft: (text: string) => void;
}

type AssistantMode = 'standard' | 'deep' | 'fast' | 'image';

const ASPECT_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'];

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  open,
  onClose,
  capabilities,
  hasActiveChat,
  onInsertTextToDraft,
}) => {
  const [mode, setMode] = useState<AssistantMode>('standard');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultText, setResultText] = useState('');
  const [resultImage, setResultImage] = useState('');
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const geminiConfigured = capabilities ? capabilities.geminiConfigured : true;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !attachedFile) return;

    setLoading(true);
    setError('');
    setResultText('');
    setResultImage('');

    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Authentication required.');

      if (attachedFile) {
        const base64 = await fileToBase64(attachedFile);
        const { resp, data } = await fetchApiJson<{ text?: string; error?: string }>('/api/ai/analyze-media', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            mimeType: attachedFile.type || 'image/jpeg',
            data: base64,
            prompt: prompt.trim() || undefined,
          }),
        });
        if (!resp.ok) throw new Error(data.error || 'Media analysis failed.');
        setResultText(data.text || '');
      } else if (mode === 'image') {
        const { resp, data } = await fetchApiJson<{ imageUrl?: string; text?: string; error?: string }>('/api/ai/generate-image', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ prompt: prompt.trim(), aspectRatio }),
        });
        if (!resp.ok) throw new Error(data.error || 'Image generation failed.');
        if (!data.imageUrl) throw new Error('Image generation did not return an asset.');
        setResultImage(data.imageUrl);
        if (data.text) setResultText(data.text);
      } else {
        const { resp, data } = await fetchApiJson<{ text?: string; error?: string }>('/api/ai/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ prompt: prompt.trim(), mode }),
        });
        if (!resp.ok) throw new Error(data.error || 'AI request failed.');
        setResultText(data.text || '');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to complete AI request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="w-full max-w-xl glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5 shadow-2xl max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-[var(--accent)]" />
                <h3 className="font-editorial text-2xl font-semibold">Simple Chat Intelligence</h3>
              </div>
              <motion.button whileTap={{ scale: 0.88 }} onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]">
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            {!geminiConfigured && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  GEMINI_API_KEY is not configured in server secrets. Configure it in Settings Secrets to enable AI features.
                </span>
              </div>
            )}

            {/* Mode Selector */}
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-subtle)] text-xs">
              {[
                { id: 'standard', label: 'Standard' },
                { id: 'deep', label: 'Deep Think' },
                { id: 'fast', label: 'Fast Draft' },
                { id: 'image', label: 'Image Studio' },
              ].map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMode(m.id as AssistantMode);
                      if (m.id === 'image') setAttachedFile(null);
                    }}
                    className={`relative py-2 rounded-lg font-medium transition ${
                      active
                        ? 'text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="aiModePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[var(--accent)]"
                      />
                    )}
                    <span className="relative z-10">{m.label}</span>
                  </button>
                );
              })}
            </div>

        {mode === 'image' && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5" /> Aspect Ratio
            </span>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-3 py-1.5"
            >
              {ASPECT_RATIOS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Prompt Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {attachedFile && (
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
              <span className="truncate">Analyzing: {attachedFile.name}</span>
              <button type="button" onClick={() => setAttachedFile(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              mode === 'image'
                ? 'Describe the artwork or visual to generate...'
                : attachedFile
                ? 'Ask a question about the attached image or video...'
                : 'Ask Simple Chat Intelligence to draft, summarize, translate, or reason...'
            }
            className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl p-3.5 text-sm focus:outline-none focus:border-[var(--accent)]"
          />

          <div className="flex items-center justify-between gap-2">
            {mode !== 'image' ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Paperclip className="w-3.5 h-3.5" /> Attach Media
                </button>
              </>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={loading || !geminiConfigured}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {loading ? 'Processing...' : mode === 'image' ? 'Generate Image' : 'Run Assistant'}
            </button>
          </div>
        </form>

        {/* Output / Honest Error */}
        <div className="flex-1 overflow-y-auto space-y-3">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {resultImage && (
            <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-black">
              <img src={resultImage} alt="Generated output" className="w-full max-h-72 object-contain" />
            </div>
          )}

          {resultText && (
            <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-3">
              <p className="text-xs leading-relaxed whitespace-pre-wrap">{resultText}</p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(resultText).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </button>
                {hasActiveChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onInsertTextToDraft(resultText);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold"
                  >
                    Insert Into Chat
                  </button>
                )}
              </div>
            </div>
          )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
