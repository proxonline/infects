import React, { useState } from 'react';
import {
  User,
  Lock,
  Bell,
  Palette,
  HardDrive,
  HelpCircle,
  LogOut,
  Trash2,
  Shield,
  KeyRound,
  Mail,
  Check,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PrivateUser, PublicUser, ThemeId, UserSettings, WallpaperId } from '../../types';
import { changeUsernameAtomic, deleteAccountPermanently, logoutUser } from '../../services/authService';
import { auth, sendEmailVerification, updatePassword, mapAuthError } from '../../firebase';
import { createEncryptedKeyBackup, restoreEncryptedKeyBackup, UserIdentityKeys } from '../../utils/crypto';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { THEME_CATALOG, WALLPAPER_CATALOG } from '../../utils/themes';

interface SettingsPageProps {
  publicUser: PublicUser;
  privateUser: PrivateUser;
  blockedUsers: PublicUser[];
  myKeys: UserIdentityKeys | null;
  onUpdateSettings: (nextSettings: UserSettings) => Promise<void>;
  onSaveKeyBackup: (backup: PrivateUser['encryptedKeyBackup']) => Promise<void>;
  onKeysRestored: (keys: UserIdentityKeys) => void;
  onUsernameChanged: (newUsername: string) => void;
  onUnblockUser: (uid: string) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

type SettingsTab = 'account' | 'privacy' | 'notifications' | 'appearance' | 'storage' | 'about';
type ThemeFilter = 'all' | 'glass' | 'classic' | 'light';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  publicUser,
  privateUser,
  blockedUsers,
  myKeys,
  onUpdateSettings,
  onSaveKeyBackup,
  onKeysRestored,
  onUsernameChanged,
  onUnblockUser,
  onToast,
}) => {
  const [section, setSection] = useState<SettingsTab>('appearance');
  const [themeFilter, setThemeFilter] = useState<ThemeFilter>('all');
  const [newUsername, setNewUsername] = useState(publicUser.username);
  const [savingUsername, setSavingUsername] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [storageTick, setStorageTick] = useState(0);

  const settings = privateUser.settings;

  const updatePrivacy = (patch: Partial<UserSettings['privacy']>) => {
    onUpdateSettings({
      ...settings,
      privacy: { ...settings.privacy, ...patch },
    });
  };

  const updateAppearance = (patch: Partial<UserSettings['appearance']>) => {
    onUpdateSettings({
      ...settings,
      appearance: { ...settings.appearance, ...patch },
    });
  };

  const updateNotifications = async (patch: Partial<UserSettings['notifications']>) => {
    if (patch.browserPush === true && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        onToast('warning', 'Browser notifications blocked', 'Enable notifications in your browser site settings.');
        return;
      }
    }
    await onUpdateSettings({
      ...settings,
      notifications: { ...settings.notifications, ...patch },
    });
  };

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUsername(true);
    try {
      const updated = await changeUsernameAtomic(publicUser.uid, publicUser.username, newUsername);
      onUsernameChanged(updated);
      setNewUsername(updated);
      onToast('success', 'Username updated', `@${updated}`);
    } catch (err: any) {
      onToast('error', 'Username unavailable', err?.message);
    } finally {
      setSavingUsername(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      onToast('error', 'Password too short', 'Minimum 6 characters required.');
      return;
    }
    if (!auth.currentUser) return;
    setSavingPassword(true);
    try {
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword('');
      onToast('success', 'Password updated');
    } catch (err) {
      onToast('error', 'Password update failed', mapAuthError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      onToast('success', 'Verification email sent', 'Check your inbox.');
    } catch (err) {
      onToast('error', 'Failed to send verification', mapAuthError(err));
    }
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myKeys) return;
    if (backupPassphrase.length < 8) {
      onToast('error', 'Passphrase too short', 'Use at least 8 characters for key encryption.');
      return;
    }
    setKeyBusy(true);
    try {
      const backup = await createEncryptedKeyBackup(myKeys.privateJwk, myKeys.publicJwk, backupPassphrase);
      await onSaveKeyBackup(backup);
      setBackupPassphrase('');
      onToast('success', 'Encrypted key backup saved', 'Your E2EE identity is backed up.');
    } catch (err: any) {
      onToast('error', 'Key backup failed', err?.message);
    } finally {
      setKeyBusy(false);
    }
  };

  const handleRestoreBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!privateUser.encryptedKeyBackup) {
      onToast('error', 'No backup found', 'Create an encrypted key backup first.');
      return;
    }
    setKeyBusy(true);
    try {
      const restored = await restoreEncryptedKeyBackup(
        publicUser.uid,
        privateUser.encryptedKeyBackup,
        restorePassphrase
      );
      onKeysRestored(restored);
      setRestorePassphrase('');
      onToast('success', 'E2EE key restored', `Fingerprint: ${restored.fingerprint}`);
    } catch {
      onToast('error', 'Restore failed', 'Incorrect passphrase or corrupted key backup.');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccountPermanently(publicUser.uid, publicUser.username);
      onToast('info', 'Account deleted');
    } catch (err) {
      onToast('error', 'Account deletion failed', mapAuthError(err));
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  const computeDraftStats = () => {
    void storageTick;
    let draftCount = 0;
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) || '';
      totalBytes += (k.length + v.length) * 2;
      if (k.startsWith('sc_draft_')) draftCount++;
    }
    return { draftCount, kb: (totalBytes / 1024).toFixed(1) };
  };

  const stats = computeDraftStats();

  const navItems: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'appearance', label: 'Themes & Studio', icon: Palette },
    { id: 'account', label: 'Account', icon: User },
    { id: 'privacy', label: 'Privacy & Security', icon: Lock },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'storage', label: 'Storage & Data', icon: HardDrive },
    { id: 'about', label: 'About & Legal', icon: HelpCircle },
  ];

  const filteredThemes = THEME_CATALOG.filter((t) => {
    if (themeFilter === 'all') return true;
    if (themeFilter === 'glass') return t.isGlass && t.isDark;
    if (themeFilter === 'classic') return !t.isGlass && t.isDark;
    if (themeFilter === 'light') return !t.isDark;
    return true;
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-24 md:pb-10 relative z-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-5">
          <div>
            <h1 className="font-editorial italic text-3xl text-[var(--accent)] glow-text">Settings</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Manage account credentials, encryption, privacy, and luxury themes
            </p>
          </div>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => logoutUser(publicUser.uid)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-red-400 hover:bg-red-500/10 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </motion.button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sub-navigation */}
          <aside className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 bg-transparent border-0 shadow-none backdrop-blur-none">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <motion.button
                  key={item.id}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setSection(item.id)}
                  className={`relative flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="settingsTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[var(--bg-secondary)] border border-[var(--accent)]/40 shadow-[0_0_18px_-6px_var(--glow-soft)]"
                    />
                  )}
                  <Icon className="relative z-10 w-4 h-4 shrink-0" />
                  <span className="relative z-10">{item.label}</span>
                </motion.button>
              );
            })}
          </aside>

          {/* Active Panel */}
          <div className="lg:col-span-3 space-y-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={section}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                {section === 'appearance' && (
                  <>
                    <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-[var(--accent)]" /> Theme Studio
                          </h2>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                            {THEME_CATALOG.length} signature dark glassmorphism, classic obsidian, and frosted light palettes
                          </p>
                        </div>

                        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-subtle)] text-[11px]">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'glass', label: 'Glass Glow' },
                              { id: 'classic', label: 'Obsidian' },
                              { id: 'light', label: 'Light' },
                            ] as { id: ThemeFilter; label: string }[]
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setThemeFilter(f.id)}
                              className={`relative px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition ${
                                themeFilter === f.id
                                  ? 'text-[var(--accent-contrast)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {themeFilter === f.id && (
                                <motion.span
                                  layoutId="themeFilterPill"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  className="absolute inset-0 rounded-lg bg-[var(--accent)]"
                                />
                              )}
                              <span className="relative z-10">{f.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        {filteredThemes.map((t) => {
                          const active = settings.appearance.theme === t.id;
                          return (
                            <motion.button
                              key={t.id}
                              type="button"
                              whileHover={{ y: -3, scale: 1.015 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() => updateAppearance({ theme: t.id as ThemeId })}
                              className={`no-btn-lift relative group p-3.5 rounded-2xl border text-left transition overflow-hidden ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)] shadow-[0_0_26px_-6px_var(--glow-strong)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-primary)]/60 hover:border-[var(--accent)]/60'
                              }`}
                            >
                              {/* Miniature Live Preview Window */}
                              <div
                                style={{ backgroundColor: t.swatches[0] }}
                                className="relative h-20 rounded-xl border border-white/10 overflow-hidden p-2.5 flex flex-col justify-between mb-3"
                              >
                                {/* Ambient glow dot inside miniature */}
                                <div
                                  style={{ background: t.tokens['--orb-1'] }}
                                  className="absolute -top-4 -right-4 w-16 h-16 rounded-full blur-md opacity-90"
                                />
                                <div className="relative flex items-center justify-between">
                                  <span
                                    style={{ backgroundColor: t.swatches[1], borderColor: t.tokens['--border-subtle'] }}
                                    className="px-2 py-0.5 rounded-md border text-[9px] font-medium"
                                  >
                                    <span style={{ color: t.tokens['--text-primary'] }}>Preview</span>
                                  </span>
                                  <div className="flex -space-x-1">
                                    {t.swatches.map((hex, i) => (
                                      <span
                                        key={i}
                                        style={{ backgroundColor: hex }}
                                        className="w-3.5 h-3.5 rounded-full border border-white/30"
                                      />
                                    ))}
                                  </div>
                                </div>

                                <div className="relative flex items-end justify-between gap-2">
                                  <span
                                    style={{
                                      backgroundColor: t.tokens['--bubble-in'],
                                      color: t.tokens['--bubble-in-text'],
                                    }}
                                    className="px-2 py-1 rounded-lg text-[9px] border border-white/10"
                                  >
                                    Encrypted
                                  </span>
                                  <span
                                    style={{
                                      backgroundColor: t.swatches[2],
                                      color: t.tokens['--accent-contrast'],
                                      boxShadow: t.isGlass ? `0 0 12px ${t.swatches[2]}` : undefined,
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[9px] font-semibold"
                                  >
                                    Send
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                                    {t.name}
                                  </p>
                                  <p className="text-[10px] text-[var(--text-secondary)] line-clamp-2 mt-0.5 leading-snug">
                                    {t.tagline}
                                  </p>
                                </div>
                                {active && (
                                  <motion.span
                                    layoutId="activeThemeCheck"
                                    className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shrink-0 shadow-[0_0_12px_var(--glow-soft)]"
                                  >
                                    <Check className="w-3 h-3" />
                                  </motion.span>
                                )}
                              </div>
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Chat Wallpaper Studio */}
                    <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-5">
                      <div className="space-y-1">
                        <h2 className="font-editorial text-xl font-semibold">Chat Backdrop Canvas</h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Choose the atmospheric texture behind your encrypted conversations
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {WALLPAPER_CATALOG.map((wp) => {
                          const active = settings.appearance.wallpaper === wp.id;
                          return (
                            <motion.button
                              key={wp.id}
                              type="button"
                              whileHover={{ scale: 1.03 }}
                              whileTap={{ scale: 0.96 }}
                              onClick={() => updateAppearance({ wallpaper: wp.id as WallpaperId })}
                              className={`no-btn-lift p-2.5 rounded-xl border text-left transition ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)] shadow-[0_0_18px_-6px_var(--glow-soft)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-primary)]/50 hover:border-[var(--accent)]/50'
                              }`}
                            >
                              <div
                                className={`h-12 rounded-lg border border-white/10 mb-2 ${wp.previewClass}`}
                              />
                              <p className="text-xs font-semibold truncate">{wp.name}</p>
                              <p className="text-[10px] text-[var(--text-secondary)] truncate">{wp.desc}</p>
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2 border-t border-[var(--border-subtle)]">
                        <label className="space-y-1.5">
                          <span className="text-[var(--text-secondary)]">Message Font Size</span>
                          <select
                            value={settings.appearance.fontSize}
                            onChange={(e) =>
                              updateAppearance({ fontSize: e.target.value as 'small' | 'medium' | 'large' })
                            }
                            className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5"
                          >
                            <option value="small">Small</option>
                            <option value="medium">Medium</option>
                            <option value="large">Large</option>
                          </select>
                        </label>

                        <label className="space-y-1.5">
                          <span className="text-[var(--text-secondary)]">Chat Density</span>
                          <select
                            value={settings.appearance.density}
                            onChange={(e) =>
                              updateAppearance({ density: e.target.value as 'comfortable' | 'compact' })
                            }
                            className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5"
                          >
                            <option value="comfortable">Comfortable</option>
                            <option value="compact">Compact</option>
                          </select>
                        </label>

                        <label className="space-y-1.5">
                          <span className="text-[var(--text-secondary)]">Bubble Style</span>
                          <select
                            value={settings.appearance.bubbleStyle}
                            onChange={(e) =>
                              updateAppearance({ bubbleStyle: e.target.value as 'rounded' | 'editorial' })
                            }
                            className="w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5"
                          >
                            <option value="rounded">Tailored Rounded</option>
                            <option value="editorial">Editorial Card</option>
                          </select>
                        </label>
                      </div>

                      <label className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border-subtle)] cursor-pointer">
                        <span>Reduced Motion</span>
                        <input
                          type="checkbox"
                          checked={settings.appearance.reducedMotion}
                          onChange={(e) => updateAppearance({ reducedMotion: e.target.checked })}
                          className="accent-[var(--accent)]"
                        />
                      </label>
                    </div>
                  </>
                )}

                {section === 'account' && (
                  <>
                    <form
                      onSubmit={handleChangeUsername}
                      className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4"
                    >
                      <h2 className="font-editorial text-xl font-semibold">Unique Handle</h2>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="text"
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
                        />
                        <button
                          type="submit"
                          disabled={savingUsername}
                          className="px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
                        >
                          {savingUsername ? 'Updating...' : 'Update Username'}
                        </button>
                      </div>
                    </form>

                    <form
                      onSubmit={handleChangePassword}
                      className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4"
                    >
                      <h2 className="font-editorial text-xl font-semibold">Change Password</h2>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New password (min 6 characters)"
                          className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-sm"
                        />
                        <button
                          type="submit"
                          disabled={savingPassword}
                          className="px-5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-50"
                        >
                          {savingPassword ? 'Saving...' : 'Update Password'}
                        </button>
                      </div>
                    </form>

                    <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center justify-between gap-4">
                      <div>
                        <h2 className="font-editorial text-xl font-semibold">Email Verification</h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {auth.currentUser?.emailVerified
                            ? `Verified (${privateUser.email})`
                            : `Unverified (${privateUser.email})`}
                        </p>
                      </div>
                      {!auth.currentUser?.emailVerified && (
                        <button
                          onClick={handleResendVerification}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent)]"
                        >
                          <Mail className="w-3.5 h-3.5" /> Resend Email
                        </button>
                      )}
                    </div>

                    <div className="p-6 rounded-2xl glass-card bg-red-500/5 border border-red-500/25 flex items-center justify-between gap-4">
                      <div>
                        <h2 className="font-editorial text-xl font-semibold text-red-400">Delete Account</h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Permanently remove your profile, username handle, and local encryption keys.
                        </p>
                      </div>
                      <button
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-500 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Account
                      </button>
                    </div>
                  </>
                )}

                {section === 'privacy' && (
                  <>
                    <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4">
                      <h2 className="font-editorial text-xl font-semibold">Presence & Visibility</h2>

                      {[
                        {
                          label: 'Last Seen',
                          val: settings.privacy.lastSeen,
                          onChange: (v: 'everyone' | 'contacts' | 'nobody') => updatePrivacy({ lastSeen: v }),
                        },
                        {
                          label: 'Online Status',
                          val: settings.privacy.onlineStatus,
                          onChange: (v: 'everyone' | 'contacts' | 'nobody') => updatePrivacy({ onlineStatus: v }),
                        },
                        {
                          label: 'Profile Photo',
                          val: settings.privacy.profilePhoto,
                          onChange: (v: 'everyone' | 'contacts' | 'nobody') => updatePrivacy({ profilePhoto: v }),
                        },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between text-xs py-1">
                          <span>{row.label}</span>
                          <select
                            value={row.val}
                            onChange={(e) => row.onChange(e.target.value as 'everyone' | 'contacts' | 'nobody')}
                            className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-3 py-1.5"
                          >
                            <option value="everyone">Everyone</option>
                            <option value="contacts">Contacts Only</option>
                            <option value="nobody">Nobody</option>
                          </select>
                        </div>
                      ))}

                      <div className="flex items-center justify-between text-xs py-1">
                        <span>Group Invites</span>
                        <select
                          value={settings.privacy.groupInvites}
                          onChange={(e) =>
                            updatePrivacy({ groupInvites: e.target.value as 'everyone' | 'contacts' })
                          }
                          className="bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg px-3 py-1.5"
                        >
                          <option value="everyone">Everyone</option>
                          <option value="contacts">Contacts Only</option>
                        </select>
                      </div>

                      <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
                        <span>Send Read Receipts</span>
                        <input
                          type="checkbox"
                          checked={settings.privacy.readReceipts}
                          onChange={(e) => updatePrivacy({ readReceipts: e.target.checked })}
                          className="accent-[var(--accent)]"
                        />
                      </label>
                    </div>

                    {/* E2EE Key Backup & Restore */}
                    <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-5">
                      <div className="space-y-1">
                        <h2 className="font-editorial text-xl font-semibold flex items-center gap-2">
                          <Shield className="w-5 h-5 text-[var(--accent)]" /> E2EE Identity Key Backup
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Protect your ECDH P-256 private key with a passphrase (PBKDF2 + AES-256-GCM) so you can decrypt past correspondence on new devices.
                        </p>
                      </div>

                      <form onSubmit={handleCreateBackup} className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="password"
                          value={backupPassphrase}
                          onChange={(e) => setBackupPassphrase(e.target.value)}
                          placeholder="Create backup passphrase (8+ chars)"
                          className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={keyBusy}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {privateUser.encryptedKeyBackup ? 'Update Key Backup' : 'Back Up Key'}
                        </button>
                      </form>

                      {privateUser.encryptedKeyBackup && (
                        <form onSubmit={handleRestoreBackup} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
                          <input
                            type="password"
                            value={restorePassphrase}
                            onChange={(e) => setRestorePassphrase(e.target.value)}
                            placeholder="Enter passphrase to restore key on this browser"
                            className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-4 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={keyBusy}
                            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-50"
                          >
                            Restore Key
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Blocked Users */}
                    <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-3">
                      <h2 className="font-editorial text-xl font-semibold">Blocked Users ({blockedUsers.length})</h2>
                      {blockedUsers.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)]">No blocked users.</p>
                      ) : (
                        <div className="space-y-2">
                          {blockedUsers.map((u) => (
                            <div
                              key={u.uid}
                              className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs"
                            >
                              <span>
                                {u.displayName} (@{u.username})
                              </span>
                              <button
                                onClick={() => onUnblockUser(u.uid)}
                                className="text-[var(--accent)] hover:underline font-medium"
                              >
                                Unblock
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {section === 'notifications' && (
                  <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4">
                    <h2 className="font-editorial text-xl font-semibold">Notification Preferences</h2>
                    {[
                      { key: 'messages', label: 'Direct Messages' },
                      { key: 'groups', label: 'Group Conversations' },
                      { key: 'calls', label: 'Incoming Calls & Ringtone' },
                      { key: 'channels', label: 'Channel Dispatches' },
                      { key: 'sound', label: 'In-App Audio Chimes' },
                      { key: 'dnd', label: 'Do Not Disturb (Silence Alerts)' },
                      { key: 'browserPush', label: 'Desktop Browser Notifications' },
                    ].map((item) => {
                      const k = item.key as keyof UserSettings['notifications'];
                      return (
                        <label
                          key={item.key}
                          className="flex items-center justify-between py-2 border-b last:border-b-0 border-[var(--border-subtle)]/50 text-xs cursor-pointer"
                        >
                          <span>{item.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(settings.notifications[k])}
                            onChange={(e) => updateNotifications({ [k]: e.target.checked })}
                            className="accent-[var(--accent)]"
                          />
                        </label>
                      );
                    })}
                    {typeof Notification !== 'undefined' && (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Browser notification permission status: <span className="font-mono">{Notification.permission}</span>
                      </p>
                    )}
                  </div>
                )}

                {section === 'storage' && (
                  <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-5">
                    <h2 className="font-editorial text-xl font-semibold">Local Cache & Drafts</h2>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                        <p className="text-xs text-[var(--text-secondary)]">Saved Message Drafts</p>
                        <p className="text-2xl font-editorial font-semibold mt-1 tabular-nums">{stats.draftCount}</p>
                      </div>
                      <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                        <p className="text-xs text-[var(--text-secondary)]">Local Storage Footprint</p>
                        <p className="text-2xl font-editorial font-semibold mt-1 tabular-nums">{stats.kb} KB</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        const keysToRemove: string[] = [];
                        for (let i = 0; i < localStorage.length; i++) {
                          const k = localStorage.key(i);
                          if (k && (k.startsWith('sc_draft_') || k.startsWith('sc_queue_'))) {
                            keysToRemove.push(k);
                          }
                        }
                        keysToRemove.forEach((k) => localStorage.removeItem(k));
                        setStorageTick((t) => t + 1);
                        onToast('success', 'Local drafts and offline queue cleared');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--accent)]"
                    >
                      <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> Clear Cached Drafts
                    </button>
                  </div>
                )}

                {section === 'about' && (
                  <div className="p-6 rounded-2xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <div>
                      <h2 className="font-script text-4xl text-[var(--accent)] glow-text">Simple Chat</h2>
                      <p className="text-[var(--text-primary)] font-medium mt-1">
                        Private correspondence, crafted with quiet precision.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-2">
                      <p className="font-medium text-[var(--text-primary)]">Cryptographic Architecture</p>
                      <p>
                        1-to-1 and group chats derive AES-256-GCM keys via ECDH P-256 key pairs persisted in browser IndexedDB. Voice & video calls use peer-to-peer WebRTC signaling over Firestore with DTLS-SRTP and optional Insertable Streams frame encryption when supported.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-2">
                      <p className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--accent)]" /> Privacy & Terms
                      </p>
                      <p>
                        Account emails and settings reside strictly in owner-scoped documents. Public user records expose only display name, @username, biography, public key JWK, and presence preferences you allow.
                      </p>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete your Simple Chat account?"
        description="This permanently deletes your profile, releases your @username handle, and wipes local E2EE keys. You must have signed in recently to complete this action."
        confirmLabel="Delete Permanently"
        destructive
        loading={deleting}
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
