import React, { useState, useMemo } from 'react';
import {
  Search,
  X,
  MessageSquare,
  Users,
  Radio,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  Calendar,
  Video,
  Music,
  Sparkles,
  BarChart2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Channel, ChatMessage, Conversation, MessageMediaType, PublicUser } from '../../types';
import { formatTimeShort } from '../../utils/format';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  currentUid: string;
  usersMap: Record<string, PublicUser>;
  conversations: Conversation[];
  channels: Channel[];
  messagesByConv: Record<string, ChatMessage[]>;
  onSelectConversation: (convId: string, highlightMessageId?: string) => void;
  onSelectChannel: (channelId: string) => void;
  onStartDirectChat: (user: PublicUser) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  currentUid,
  usersMap,
  conversations,
  channels,
  messagesByConv,
  onSelectConversation,
  onSelectChannel,
  onStartDirectChat,
}) => {
  const [queryText, setQueryText] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MessageMediaType>('all');
  const [senderFilter, setSenderFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const allUsers = useMemo(
    () => Object.values(usersMap).filter((u) => u.uid !== currentUid),
    [usersMap, currentUid]
  );

  const matchingUsers = useMemo(() => {
    const q = queryText.trim().toLowerCase().replace(/^@/, '');
    if (!q) return [];
    return allUsers
      .filter((u) => u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      .slice(0, 6);
  }, [allUsers, queryText]);

  const matchingConversations = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return [];
    return conversations
      .filter((c) => {
        if (c.isGroup) return (c.groupName || '').toLowerCase().includes(q);
        const peerUid = c.participants.find((p) => p !== currentUid);
        const peer = peerUid ? usersMap[peerUid] : null;
        return Boolean(
          peer && (peer.displayName.toLowerCase().includes(q) || peer.username.toLowerCase().includes(q))
        );
      })
      .slice(0, 6);
  }, [conversations, currentUid, queryText, usersMap]);

  const matchingChannels = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return [];
    return channels
      .filter((ch) => ch.name.toLowerCase().includes(q) || ch.description.toLowerCase().includes(q))
      .slice(0, 5);
  }, [channels, queryText]);

  const matchingMessages = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toTs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;
    const hasFilter = q.length > 0 || typeFilter !== 'all' || senderFilter !== 'all' || fromTs || toTs;
    if (!hasFilter) return [];

    const results: ChatMessage[] = [];
    for (const list of Object.values(messagesByConv)) {
      for (const m of list) {
        if (m.deletedForEveryone || m.deletedFor?.includes(currentUid)) continue;
        if (m.expiresAt && m.expiresAt <= Date.now()) continue;
        if (typeFilter !== 'all' && m.mediaType !== typeFilter) continue;
        if (senderFilter !== 'all' && m.senderId !== senderFilter) continue;
        if (fromTs && m.createdAt < fromTs) continue;
        if (toTs && m.createdAt > toTs) continue;
        if (
          q &&
          !(m.text || '').toLowerCase().includes(q) &&
          !(m.fileName || '').toLowerCase().includes(q) &&
          !(m.poll?.question || '').toLowerCase().includes(q) &&
          !(m.linkPreview?.title || '').toLowerCase().includes(q)
        ) {
          continue;
        }
        results.push(m);
      }
    }
    return results.sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
  }, [messagesByConv, queryText, typeFilter, senderFilter, dateFrom, dateTo, currentUid]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] flex items-start justify-center bg-black/75 backdrop-blur-md p-4 sm:pt-14"
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="w-full max-w-2xl glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          >
        {/* Search Bar */}
        <div className="p-4 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <input
              autoFocus
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search messages, media, files, links, contacts, or channels..."
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Advanced Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | MessageMediaType)}
              className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1.5"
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
              value={senderFilter}
              onChange={(e) => setSenderFilter(e.target.value)}
              className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1.5 max-w-[160px]"
            >
              <option value="all">Any Sender</option>
              <option value={currentUid}>Sent by Me</option>
              {allUsers.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1">
              <Calendar className="w-3 h-3 text-[var(--text-secondary)]" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="bg-transparent text-xs focus:outline-none"
                title="From date"
              />
            </label>
            <span className="text-[var(--text-secondary)]">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs focus:outline-none"
              title="To date"
            />
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {matchingConversations.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                Conversations
              </p>
              {matchingConversations.map((c) => {
                const peerUid = c.participants.find((p) => p !== currentUid);
                const title = c.isGroup ? c.groupName : peerUid ? usersMap[peerUid]?.displayName : 'Chat';
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      onSelectConversation(c.id);
                      onClose();
                    }}
                    className="w-full p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center gap-3 text-left hover:border-[var(--accent)]"
                  >
                    <MessageSquare className="w-4 h-4 text-[var(--accent)]" />
                    <span className="text-xs font-medium">{title}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchingUsers.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                People
              </p>
              {matchingUsers.map((u) => (
                <button
                  key={u.uid}
                  onClick={() => {
                    onStartDirectChat(u);
                    onClose();
                  }}
                  className="w-full p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center justify-between text-left hover:border-[var(--accent)]"
                >
                  <span className="flex items-center gap-2.5 text-xs font-medium">
                    <Users className="w-4 h-4 text-[var(--accent)]" />
                    {u.displayName}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">@{u.username}</span>
                </button>
              ))}
            </div>
          )}

          {matchingChannels.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                Channels
              </p>
              {matchingChannels.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => {
                    onSelectChannel(ch.id);
                    onClose();
                  }}
                  className="w-full p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center gap-2.5 text-left hover:border-[var(--accent)]"
                >
                  <Radio className="w-4 h-4 text-[var(--accent)]" />
                  <span className="text-xs font-medium">{ch.name}</span>
                </button>
              ))}
            </div>
          )}

          {matchingMessages.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                Messages ({matchingMessages.length})
              </p>
              {matchingMessages.map((m) => (
                <button
                  key={`${m.conversationId}_${m.id}`}
                  onClick={() => {
                    onSelectConversation(m.conversationId, m.id);
                    onClose();
                  }}
                  className="w-full p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-left hover:border-[var(--accent)] space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span className="text-[var(--accent)] font-medium">{m.senderName}</span>
                    <span>{formatTimeShort(m.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {(m.mediaType === 'image' || m.mediaType === 'gif') && (
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    )}
                    {m.mediaType === 'video' && <Video className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    {m.mediaType === 'audio' && <Music className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    {m.mediaType === 'sticker' && <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    {m.mediaType === 'poll' && <BarChart2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    {m.mediaType === 'document' && <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    {m.mediaType === 'link' && <LinkIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    <span className="truncate">
                      {m.text || m.poll?.question || m.stickerLabel || m.fileName || m.linkPreview?.title}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {matchingConversations.length === 0 &&
            matchingUsers.length === 0 &&
            matchingChannels.length === 0 &&
            matchingMessages.length === 0 && (
              <div className="py-12 text-center text-xs text-[var(--text-secondary)] font-editorial italic">
                Enter keywords or pick a filter (type, sender, or date range) to search across Simple Chat.
              </div>
            )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
