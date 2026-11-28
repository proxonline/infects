import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Edit2,
  Shield,
  Star,
  Calendar,
  Mail,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { ChatMessage, PrivateUser, PublicUser } from '../../types';
import { Avatar } from '../../components/shared/Avatar';
import { AvatarCropModal } from '../../components/shared/AvatarCropModal';
import { uploadMediaToStorage } from '../../utils/media';
import { formatTimeShort } from '../../utils/format';

interface ProfilePageProps {
  publicUser: PublicUser;
  privateUser: PrivateUser;
  emailVerified: boolean;
  starredMessages: ChatMessage[];
  onUpdateProfileFields: (fields: { displayName: string; bio: string; photoURL?: string }) => Promise<void>;
  onJumpToMessage: (conversationId: string, messageId: string) => void;
  onUnstarMessage: (conversationId: string, messageId: string) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  publicUser,
  privateUser,
  emailVerified,
  starredMessages,
  onUpdateProfileFields,
  onJumpToMessage,
  onUnstarMessage,
  onToast,
}) => {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(publicUser.displayName);
  const [bio, setBio] = useState(publicUser.bio || '');
  const [saving, setSaving] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      onToast('error', 'Display name required');
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfileFields({
        displayName: displayName.trim(),
        bio: bio.trim(),
      });
      setEditing(false);
      onToast('success', 'Profile updated');
    } catch (err: any) {
      onToast('error', 'Update failed', err?.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadCroppedAvatar = async (blob: Blob) => {
    try {
      const path = `avatars/${publicUser.uid}/profile_${Date.now()}.jpg`;
      const { downloadUrl } = await uploadMediaToStorage(path, blob, 'image/jpeg');
      await onUpdateProfileFields({
        displayName: publicUser.displayName,
        bio: publicUser.bio,
        photoURL: downloadUrl,
      });
      onToast('success', 'Profile photo updated');
    } catch (err: any) {
      onToast('error', 'Photo upload failed', err?.message || 'Unable to upload avatar.');
      throw err;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-24 md:pb-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-5">
          <h1 className="font-editorial italic text-3xl text-[var(--accent)]">Profile</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Your identity, encryption fingerprint, and starred correspondence
          </p>
        </div>

        {/* Identity Card */}
        <section className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="relative group shrink-0">
              <Avatar src={publicUser.photoURL} name={publicUser.displayName} size="xl" />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) setCropFile(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Change profile photo"
                className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shadow-lg hover:opacity-90 transition"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 w-full text-center sm:text-left space-y-3">
              {editing ? (
                <form onSubmit={handleSaveText} className="space-y-3 text-left">
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={80}
                      className="mt-1 w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                      Biography
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      maxLength={240}
                      className="mt-1 w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(false);
                        setDisplayName(publicUser.displayName);
                        setBio(publicUser.bio || '');
                      }}
                      className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="font-editorial text-3xl font-semibold">{publicUser.displayName}</h2>
                      <p className="text-xs text-[var(--accent)] mt-0.5">@{publicUser.username}</p>
                    </div>
                    <button
                      onClick={() => {
                        setDisplayName(publicUser.displayName);
                        setBio(publicUser.bio || '');
                        setEditing(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent)] self-center sm:self-start"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit Profile
                    </button>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {publicUser.bio || 'No biography set.'}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[var(--border-subtle)] text-xs">
            <div className="p-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--text-secondary)]">Account Email</p>
                  <p className="truncate font-medium">{privateUser.email || 'Not set'}</p>
                </div>
              </div>
              {emailVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 shrink-0">
                  <AlertCircle className="w-3.5 h-3.5" /> Unverified
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <div>
                <p className="text-[11px] text-[var(--text-secondary)]">Member Since</p>
                <p className="font-medium">
                  {new Date(publicUser.createdAt).toLocaleDateString([], {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
              </div>
            </div>
          </div>

          {publicUser.keyFingerprint && (
            <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-1.5">
              <p className="text-xs font-medium text-[var(--accent)] flex items-center gap-2">
                <Shield className="w-4 h-4" /> Device E2EE Public Key Fingerprint
              </p>
              <p className="text-xs font-mono text-[var(--text-secondary)] break-all">
                {publicUser.keyFingerprint}
              </p>
            </div>
          )}
        </section>

        {/* Starred Messages */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
              <Star className="w-3.5 h-3.5 text-[var(--accent)]" /> Starred Messages ({starredMessages.length})
            </h3>
          </div>

          {starredMessages.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-center space-y-1">
              <p className="font-editorial italic text-lg text-[var(--text-secondary)]">
                No starred messages yet
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Star important messages inside any chat to keep them here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {starredMessages.map((msg) => (
                <div
                  key={`${msg.conversationId}_${msg.id}`}
                  className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-[var(--accent)] font-medium">
                      {msg.senderName} · {formatTimeShort(msg.createdAt)}
                    </p>
                    <p className="text-sm text-[var(--text-primary)] break-words">
                      {msg.text || msg.fileName || msg.mediaType}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onJumpToMessage(msg.conversationId, msg.id)}
                      title="Open in conversation"
                      className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)]"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onUnstarMessage(msg.conversationId, msg.id)}
                      title="Unstar"
                      className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Star className="w-3.5 h-3.5 fill-current text-[var(--accent)]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <AvatarCropModal
        file={cropFile}
        onClose={() => setCropFile(null)}
        onConfirm={handleUploadCroppedAvatar}
      />
    </div>
  );
};
