import React, { useState } from 'react';
import {
  X,
  Lock,
  Copy,
  UserPlus,
  LogOut,
  Shield,
  Bell,
  BellOff,
  FileText,
  Image as ImageIcon,
  Flag,
  Ban,
  Check,
  Edit2,
  Trash2,
  Clock,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ChatMessage, Conversation, GroupRole, PublicUser } from '../../types';
import { Avatar } from '../shared/Avatar';
import { ResolvedImg, ResolvedDownloadLink } from '../shared/ResolvedMedia';
import { formatFileSize, useResolvedMediaUrl } from '../../utils/media';
import { formatLastSeen } from '../../utils/format';

const SharedVideoThumb: React.FC<{ src?: string }> = ({ src }) => {
  const { resolvedUrl } = useResolvedMediaUrl(src);
  if (!resolvedUrl) return <div className="w-full h-full bg-black/40" />;
  return <video src={resolvedUrl} className="w-full h-full object-cover" />;
};

interface GroupInfoPanelProps {
  conversation: Conversation;
  currentUid: string;
  peerUser: PublicUser | null;
  usersMap: Record<string, PublicUser>;
  messages: ChatMessage[];
  isE2EE: boolean;
  isMuted: boolean;
  isBlocked: boolean;
  allUsers: PublicUser[];
  onClose: () => void;
  onToggleMute: () => void;
  onToggleBlock?: (uid: string) => void;
  onReport: (targetType: 'user' | 'group', targetId: string, reason: string) => Promise<void>;
  onUpdateGroupInfo: (name: string, desc: string) => Promise<void>;
  onUpdateGroupPermissions: (whoCanSend: 'all' | 'admins', whoCanEditInfo: 'admins' | 'all') => Promise<void>;
  onAddMember: (member: PublicUser) => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
  onChangeMemberRole: (uid: string, role: GroupRole) => Promise<void>;
  onLeaveGroup: () => Promise<void>;
  onUpdateEphemeralSeconds?: (seconds: number) => Promise<void>;
  onOpenMedia: (url: string, type: 'image' | 'video', caption?: string) => void;
}

export const GroupInfoPanel: React.FC<GroupInfoPanelProps> = ({
  conversation,
  currentUid,
  peerUser,
  usersMap,
  messages,
  isE2EE,
  isMuted,
  isBlocked,
  allUsers,
  onClose,
  onToggleMute,
  onToggleBlock,
  onReport,
  onUpdateGroupInfo,
  onUpdateGroupPermissions,
  onAddMember,
  onRemoveMember,
  onChangeMemberRole,
  onLeaveGroup,
  onUpdateEphemeralSeconds,
  onOpenMedia,
}) => {
  const [tab, setTab] = useState<'overview' | 'media' | 'files'>('overview');
  const [editingInfo, setEditingInfo] = useState(false);
  const [groupName, setGroupName] = useState(conversation.groupName || '');
  const [groupDesc, setGroupDesc] = useState(conversation.groupDescription || '');
  const [showAddMember, setShowAddMember] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [showReportBox, setShowReportBox] = useState(false);

  const myRole: GroupRole = conversation.participantRoles?.[currentUid] || 'member';
  const isAdmin = myRole === 'owner' || myRole === 'admin';
  const canEditInfo = isAdmin || conversation.whoCanEditInfo === 'all';

  const mediaItems = messages.filter(
    (m) =>
      !m.deletedForEveryone &&
      (m.mediaType === 'image' || m.mediaType === 'video' || m.mediaType === 'gif') &&
      m.mediaUrl
  );
  const fileItems = messages.filter(
    (m) => !m.deletedForEveryone && m.mediaType === 'document' && m.mediaUrl
  );

  const nonMembers = allUsers.filter((u) => !conversation.participants.includes(u.uid));

  const copyInvite = () => {
    if (!conversation.inviteCode) return;
    navigator.clipboard?.writeText(conversation.inviteCode).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  return (
    <motion.aside
      initial={{ opacity: 0, x: 32 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 32 }}
      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
      className="w-full lg:w-80 xl:w-96 border-l border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col h-full shrink-0 overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
        <h3 className="font-editorial text-lg font-semibold">
          {conversation.isGroup ? 'Group Information' : 'Contact Details'}
        </h3>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-[var(--border-subtle)] text-xs font-medium">
        {[
          { id: 'overview', label: 'Details' },
          { id: 'media', label: `Media (${mediaItems.length})` },
          { id: 'files', label: `Files (${fileItems.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`py-2.5 border-b-2 transition ${
              tab === t.id
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {tab === 'overview' && (
          <>
            {/* Profile / Group Summary */}
            <div className="flex flex-col items-center text-center space-y-2.5">
              <Avatar
                src={conversation.isGroup ? conversation.groupPhotoURL : peerUser?.photoURL}
                name={conversation.isGroup ? conversation.groupName : peerUser?.displayName}
                size="xl"
              />
              {editingInfo && conversation.isGroup ? (
                <div className="w-full space-y-2.5 pt-2 text-left">
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-sm"
                    placeholder="Group name"
                  />
                  <textarea
                    rows={2}
                    value={groupDesc}
                    onChange={(e) => setGroupDesc(e.target.value)}
                    className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs"
                    placeholder="Group description"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setEditingInfo(false)}
                      className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={async () => {
                        await onUpdateGroupInfo(groupName, groupDesc);
                        setEditingInfo(false);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs bg-[var(--accent)] text-[var(--accent-contrast)] font-medium"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <h4 className="font-editorial text-2xl font-semibold">
                      {conversation.isGroup ? conversation.groupName : peerUser?.displayName || 'Member'}
                    </h4>
                    {conversation.isGroup && canEditInfo && (
                      <button
                        onClick={() => {
                          setGroupName(conversation.groupName || '');
                          setGroupDesc(conversation.groupDescription || '');
                          setEditingInfo(true);
                        }}
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent)]"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {!conversation.isGroup && peerUser && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      @{peerUser.username} · {peerUser.status === 'online' ? 'Online' : `Last seen ${formatLastSeen(peerUser.lastSeen)}`}
                    </p>
                  )}
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xs">
                    {conversation.isGroup
                      ? conversation.groupDescription || `${conversation.participants.length} members`
                      : peerUser?.bio || ''}
                  </p>
                </>
              )}
            </div>

            {/* Encryption Verification */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent)]">
                <Lock className="w-3.5 h-3.5" />
                <span>{isE2EE ? 'End-to-End Encrypted' : 'Standard Transport Encryption'}</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                {isE2EE
                  ? 'Messages are encrypted on your device using ECDH P-256 key exchange and AES-256-GCM.'
                  : 'Waiting for all participants to publish their public encryption keys.'}
              </p>
              {!conversation.isGroup && peerUser?.keyFingerprint && (
                <p className="text-[10px] font-mono text-[var(--text-secondary)] pt-1 break-all">
                  Key: {peerUser.keyFingerprint}
                </p>
              )}
            </div>

            {/* Quick Controls */}
            <div className="space-y-2">
              <button
                onClick={onToggleMute}
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between text-xs font-medium hover:opacity-90 transition"
              >
                <span className="flex items-center gap-2.5">
                  {isMuted ? <BellOff className="w-4 h-4 text-[var(--accent)]" /> : <Bell className="w-4 h-4" />}
                  {isMuted ? 'Notifications Muted' : 'Mute Notifications'}
                </span>
                <span className="text-[var(--text-secondary)]">{isMuted ? 'On' : 'Off'}</span>
              </button>

              {conversation.isGroup && conversation.inviteCode && (
                <button
                  onClick={copyInvite}
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between text-xs font-medium hover:opacity-90 transition"
                >
                  <span className="flex items-center gap-2.5">
                    {copiedInvite ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    Group Invite Code
                  </span>
                  <span className="font-mono text-[var(--accent)]">{conversation.inviteCode}</span>
                </button>
              )}

              {onUpdateEphemeralSeconds && (!conversation.isGroup || isAdmin) && (
                <div className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between text-xs font-medium">
                  <span className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-[var(--accent)]" />
                    Disappearing Messages
                  </span>
                  <select
                    value={conversation.ephemeralSeconds || 0}
                    onChange={(e) => onUpdateEphemeralSeconds(Number(e.target.value))}
                    className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs"
                  >
                    <option value={0}>Off</option>
                    <option value={86400}>24 Hours</option>
                    <option value={604800}>7 Days</option>
                    <option value={2592000}>30 Days</option>
                  </select>
                </div>
              )}
            </div>

            {/* Group Admin Settings */}
            {conversation.isGroup && isAdmin && (
              <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3 text-xs">
                <p className="font-medium flex items-center gap-2 text-[var(--text-primary)]">
                  <Shield className="w-3.5 h-3.5 text-[var(--accent)]" /> Group Permissions
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Send Messages</span>
                  <select
                    value={conversation.whoCanSend || 'all'}
                    onChange={(e) =>
                      onUpdateGroupPermissions(
                        e.target.value as 'all' | 'admins',
                        conversation.whoCanEditInfo || 'admins'
                      )
                    }
                    className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs"
                  >
                    <option value="all">All Members</option>
                    <option value="admins">Admins Only</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Edit Group Info</span>
                  <select
                    value={conversation.whoCanEditInfo || 'admins'}
                    onChange={(e) =>
                      onUpdateGroupPermissions(
                        conversation.whoCanSend || 'all',
                        e.target.value as 'admins' | 'all'
                      )
                    }
                    className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs"
                  >
                    <option value="admins">Admins Only</option>
                    <option value="all">All Members</option>
                  </select>
                </div>
              </div>
            )}

            {/* Group Members List */}
            {conversation.isGroup && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Members ({conversation.participants.length})
                  </span>
                  {isAdmin && (
                    <button
                      onClick={() => setShowAddMember(!showAddMember)}
                      className="inline-flex items-center gap-1 text-xs text-[var(--accent)] font-medium hover:underline"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add
                    </button>
                  )}
                </div>

                {showAddMember && (
                  <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] max-h-40 overflow-y-auto space-y-1">
                    {nonMembers.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-secondary)] p-2 text-center">
                        No other users available to add.
                      </p>
                    ) : (
                      nonMembers.map((u) => (
                        <button
                          key={u.uid}
                          onClick={async () => {
                            await onAddMember(u);
                            setShowAddMember(false);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-elevated)] flex items-center justify-between text-xs"
                        >
                          <span>{u.displayName}</span>
                          <span className="text-[var(--accent)]">Add</span>
                        </button>
                      ))
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  {conversation.participants.map((uid) => {
                    const user = usersMap[uid];
                    const role = conversation.participantRoles?.[uid] || 'member';
                    const isSelf = uid === currentUid;
                    return (
                      <div
                        key={uid}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-[var(--bg-elevated)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={user?.photoURL} name={user?.displayName || 'Member'} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">
                              {user?.displayName || uid.slice(0, 8)} {isSelf ? '(You)' : ''}
                            </p>
                            <p className="text-[10px] text-[var(--text-secondary)] capitalize">{role}</p>
                          </div>
                        </div>

                        {isAdmin && !isSelf && role !== 'owner' && (
                          <div className="flex items-center gap-1">
                            <select
                              value={role}
                              onChange={(e) => onChangeMemberRole(uid, e.target.value as GroupRole)}
                              className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded text-[10px] px-1.5 py-0.5"
                            >
                              <option value="member">Member</option>
                              <option value="moderator">Moderator</option>
                              <option value="admin">Admin</option>
                            </select>
                            <button
                              onClick={() => onRemoveMember(uid)}
                              title="Remove member"
                              className="p-1 text-red-400 hover:bg-red-500/10 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Danger / Moderation Actions */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              {!conversation.isGroup && peerUser && onToggleBlock && (
                <button
                  onClick={() => onToggleBlock(peerUser.uid)}
                  className="w-full px-4 py-2.5 rounded-xl text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 flex items-center justify-center gap-2 hover:bg-red-500/15 transition"
                >
                  <Ban className="w-3.5 h-3.5" />
                  {isBlocked ? 'Unblock User' : 'Block User'}
                </button>
              )}

              {conversation.isGroup && (
                <button
                  onClick={onLeaveGroup}
                  className="w-full px-4 py-2.5 rounded-xl text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 flex items-center justify-center gap-2 hover:bg-red-500/15 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Leave Group
                </button>
              )}

              <button
                onClick={() => setShowReportBox(!showReportBox)}
                className="w-full px-4 py-2 rounded-xl text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-2"
              >
                <Flag className="w-3.5 h-3.5" />
                Report {conversation.isGroup ? 'Group' : 'User'}
              </button>

              {showReportBox && (
                <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-2">
                  <input
                    type="text"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Reason for reporting..."
                    className="w-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={async () => {
                      if (!reportReason.trim()) return;
                      await onReport(
                        conversation.isGroup ? 'group' : 'user',
                        conversation.isGroup ? conversation.id : peerUser?.uid || conversation.id,
                        reportReason
                      );
                      setReportReason('');
                      setShowReportBox(false);
                    }}
                    className="w-full py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium"
                  >
                    Submit Report
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'media' && (
          <div className="grid grid-cols-3 gap-2">
            {mediaItems.length === 0 ? (
              <div className="col-span-3 py-12 text-center text-xs text-[var(--text-secondary)] font-editorial italic">
                <ImageIcon className="w-6 h-6 mx-auto mb-2 opacity-50" />
                No shared photos or videos yet.
              </div>
            ) : (
              mediaItems.map((m) => (
                <button
                  key={m.id}
                  onClick={() => onOpenMedia(m.mediaUrl!, m.mediaType as 'image' | 'video', m.text)}
                  className="aspect-square rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-primary)]"
                >
                  {m.mediaType === 'image' || m.mediaType === 'gif' ? (
                    <ResolvedImg
                      src={m.mediaUrl}
                      alt={m.fileName || 'Shared'}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <SharedVideoThumb src={m.mediaUrl} />
                  )}
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'files' && (
          <div className="space-y-2">
            {fileItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--text-secondary)] font-editorial italic">
                <FileText className="w-6 h-6 mx-auto mb-2 opacity-50" />
                No shared documents yet.
              </div>
            ) : (
              fileItems.map((f) => (
                <ResolvedDownloadLink
                  key={f.id}
                  href={f.mediaUrl}
                  download={f.fileName}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:opacity-90"
                >
                  <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{f.fileName || 'Document'}</p>
                    <p className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                      {formatFileSize(f.fileSize)}
                    </p>
                  </div>
                </ResolvedDownloadLink>
              ))
            )}
          </div>
        )}
      </div>
    </motion.aside>
  );
};
