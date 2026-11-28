import React, { useState } from 'react';
import { X, CornerUpRight } from 'lucide-react';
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

  if (!message) return null;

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
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-editorial text-xl font-semibold">Forward Message</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] truncate">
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
              <button
                key={conv.id}
                type="button"
                onClick={() => toggle(conv.id)}
                className={`w-full p-2.5 rounded-xl border flex items-center justify-between text-left transition ${
                  checked
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent)]'
                    : 'bg-[var(--bg-primary)] border-[var(--border-subtle)]'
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
              </button>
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
      </div>
    </div>
  );
};
