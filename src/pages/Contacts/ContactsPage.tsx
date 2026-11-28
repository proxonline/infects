import React, { useState } from 'react';
import {
  Search,
  UserPlus,
  UserMinus,
  MessageSquare,
  Phone,
  Video,
  Ban,
  Flag,
  Copy,
  Check,
  Shield,
  X,
  Users,
} from 'lucide-react';
import { ContactEntry, PublicUser } from '../../types';
import { Avatar } from '../../components/shared/Avatar';
import { formatLastSeen } from '../../utils/format';

interface ContactsPageProps {
  currentUid: string;
  currentUsername: string;
  allUsers: PublicUser[];
  contactEntries: ContactEntry[];
  blockedUids: string[];
  onAddContact: (user: PublicUser) => Promise<void>;
  onRemoveContact: (contactUserId: string) => Promise<void>;
  onStartChat: (user: PublicUser) => Promise<void>;
  onStartCall: (user: PublicUser, type: 'audio' | 'video') => void;
  onToggleBlock: (uid: string) => Promise<void>;
  onReportUser: (uid: string, reason: string) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const ContactsPage: React.FC<ContactsPageProps> = ({
  currentUid,
  currentUsername,
  allUsers,
  contactEntries,
  blockedUids,
  onAddContact,
  onRemoveContact,
  onStartChat,
  onStartCall,
  onToggleBlock,
  onReportUser,
  onToast,
}) => {
  const [tab, setTab] = useState<'contacts' | 'discover' | 'blocked'>('contacts');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectUser, setInspectUser] = useState<PublicUser | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const contactUidSet = new Set(contactEntries.map((c) => c.contactUserId));
  const otherUsers = allUsers.filter((u) => u.uid !== currentUid);

  const filterList = (list: PublicUser[]) => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!q) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.bio || '').toLowerCase().includes(q)
    );
  };

  const savedContacts = filterList(otherUsers.filter((u) => contactUidSet.has(u.uid) && !blockedUids.includes(u.uid)));
  const discoverUsers = filterList(otherUsers.filter((u) => !blockedUids.includes(u.uid)));
  const blockedUsers = filterList(otherUsers.filter((u) => blockedUids.includes(u.uid)));

  const visibleList =
    tab === 'contacts' ? savedContacts : tab === 'discover' ? discoverUsers : blockedUsers;

  const canSeePresence = (u: PublicUser, field: 'onlineStatus' | 'lastSeen' | 'profilePhoto') => {
    const setting = u.privacy?.[field] || 'everyone';
    if (setting === 'nobody') return false;
    if (setting === 'contacts') return contactUidSet.has(u.uid);
    return true;
  };

  const handleCopyInvite = () => {
    const url = `${window.location.origin}/?add=${encodeURIComponent(currentUsername)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    onToast('success', 'Invite link copied', `@${currentUsername}`);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <h1 className="font-editorial italic text-3xl text-[var(--accent)]">Contacts</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Find members by name or @username across Simple Chat
            </p>
          </div>
          <button
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent)] transition self-start"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />}
            Copy My Invite Link
          </button>
        </div>

        {/* Controls Row */}
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by display name or @username..."
              className="w-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-xl pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] self-start">
            {[
              { id: 'contacts', label: `Saved (${savedContacts.length})` },
              { id: 'discover', label: `Directory (${discoverUsers.length})` },
              { id: 'blocked', label: `Blocked (${blockedUsers.length})` },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  tab === item.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contacts List */}
        {visibleList.length === 0 ? (
          <div className="p-12 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-center space-y-2">
            <Users className="w-8 h-8 mx-auto text-[var(--accent)] opacity-70" />
            <p className="font-editorial italic text-xl">
              {tab === 'contacts'
                ? 'No saved contacts yet'
                : tab === 'blocked'
                ? 'No blocked accounts'
                : 'No matching members found'}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {tab === 'contacts'
                ? 'Switch to Directory to find and add people on Simple Chat.'
                : 'Try adjusting your search query.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleList.map((user) => {
              const isSaved = contactUidSet.has(user.uid);
              const isBlocked = blockedUids.includes(user.uid);
              const showOnline = canSeePresence(user, 'onlineStatus') && user.status === 'online';
              const showPhoto = canSeePresence(user, 'profilePhoto');
              const showLastSeen = canSeePresence(user, 'lastSeen');

              return (
                <div
                  key={user.uid}
                  className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                >
                  <button
                    onClick={() => {
                      setInspectUser(user);
                      setShowReport(false);
                    }}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                  >
                    <Avatar
                      src={showPhoto ? user.photoURL : undefined}
                      name={user.displayName}
                      size="md"
                      online={showOnline}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{user.displayName}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        @{user.username}
                        {showOnline
                          ? ' · Online'
                          : showLastSeen
                          ? ` · ${formatLastSeen(user.lastSeen)}`
                          : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isBlocked && (
                      <>
                        <button
                          onClick={() => onStartChat(user)}
                          title="Message"
                          className="p-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-90"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onStartCall(user, 'audio')}
                          title="Voice call"
                          className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onStartCall(user, 'video')}
                          title="Video call"
                          className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    {isBlocked ? (
                      <button
                        onClick={() => onToggleBlock(user.uid)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent)]"
                      >
                        Unblock
                      </button>
                    ) : isSaved ? (
                      <button
                        onClick={() => onRemoveContact(user.uid)}
                        title="Remove from contacts"
                        className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-400"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        onClick={() => onAddContact(user)}
                        title="Add to contacts"
                        className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                      >
                        <UserPlus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Public Profile Modal */}
      {inspectUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <h3 className="font-editorial text-xl font-semibold">Member Profile</h3>
              <button
                onClick={() => setInspectUser(null)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center space-y-2.5">
              <Avatar
                src={canSeePresence(inspectUser, 'profilePhoto') ? inspectUser.photoURL : undefined}
                name={inspectUser.displayName}
                size="xl"
                online={canSeePresence(inspectUser, 'onlineStatus') && inspectUser.status === 'online'}
              />
              <div>
                <h4 className="font-editorial text-2xl font-semibold">{inspectUser.displayName}</h4>
                <p className="text-xs text-[var(--accent)]">@{inspectUser.username}</p>
              </div>
              {inspectUser.bio && (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xs">
                  {inspectUser.bio}
                </p>
              )}
            </div>

            {inspectUser.keyFingerprint && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
                <p className="text-[11px] font-medium text-[var(--accent)] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" /> E2EE Safety Fingerprint
                </p>
                <p className="text-[11px] font-mono text-[var(--text-secondary)] break-all">
                  {inspectUser.keyFingerprint}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  onStartChat(inspectUser);
                  setInspectUser(null);
                }}
                className="py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Message
              </button>
              <button
                onClick={() => onToggleBlock(inspectUser.uid)}
                className="py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-red-400 hover:bg-red-500/10 flex items-center justify-center gap-2"
              >
                <Ban className="w-3.5 h-3.5" />
                {blockedUids.includes(inspectUser.uid) ? 'Unblock' : 'Block'}
              </button>
            </div>

            <button
              onClick={() => setShowReport(!showReport)}
              className="w-full py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5"
            >
              <Flag className="w-3.5 h-3.5" /> Report User
            </button>

            {showReport && (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Describe the issue..."
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2 text-xs"
                />
                <button
                  onClick={async () => {
                    if (!reportReason.trim()) return;
                    await onReportUser(inspectUser.uid, reportReason.trim());
                    setReportReason('');
                    setShowReport(false);
                    setInspectUser(null);
                  }}
                  className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                >
                  Submit Report
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
