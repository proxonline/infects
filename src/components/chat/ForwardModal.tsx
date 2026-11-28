import React, { useState } from 'react';
import { X, CornerUpRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ChatMessage, Conversation, PublicUser } from '../../types';
import { Avatar } from '../shared/Avatar';

interface ForwardModalProps {
  message: ChatMessage | null;
  conversations: Conversation[];
  currentUid: string;
  usersMap: Record<string, PublicUser>;
  onForwardTo: (conversationIds: string[]) => Promise<void>;
  onClose: () => void;
}

export const ForwardModal: React.FC<ForwardModalProps> = ({
  message,
  conversations,
  currentUid,
  usersMap,
  onForwardTo,
  onClose,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0) return;
    setSending(true);
    try {
      await onForwardTo(selectedIds);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="w-full max-w-md glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold">Forward Message</h3>
              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] truncate">
              {message.text || message.fileName || message.mediaType}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {conversations.map((conv) => {
                const peerUid = conv.participants.find((p) => p !== currentUid);
                const peer = peerUid ? usersMap[peerUid] : null;
                const title = conv.isGroup ? conv.groupName || 'Group' : peer?.displayName || 'Member';
                const photo = conv.isGroup ? conv.groupPhotoURL : peer?.photoURL;
                const checked = selectedIds.includes(conv.id);

                return (
                  <motion.button
                    key={conv.id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => toggle(conv.id)}
                    className={`no-btn-lift w-full p-2.5 rounded-xl border flex items-center justify-between text-left transition ${
                      checked
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)] shadow-[0_0_14px_-5px_var(--glow-soft)]'
                        : 'bg-[var(--bg-primary)]/60 border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={photo} name={title} size="sm" />
                      <span className="text-xs font-medium truncate">{title}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      className="accent-[var(--accent)]"
                    />
                  </motion.button>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0 || sending}
                onClick={handleConfirm}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
              >
                <CornerUpRight className="w-3.5 h-3.5" />
                {sending ? 'Forwarding...' : `Forward (${selectedIds.length})`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
