import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Phone,
  CircleDot,
  Radio,
  Users,
  Settings,
  Sparkles,
  Search,
  Palette,
  Check,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { NavTab, PublicUser, ThemeId } from '../../types';
import { Avatar } from '../shared/Avatar';
import { THEME_CATALOG } from '../../utils/themes';

interface DesktopNavRailProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  currentUser: PublicUser;
  unreadTotal: number;
  missedCallsCount: number;
  currentTheme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  onOpenGlobalSearch: () => void;
  onOpenAiAssistant: () => void;
}

export const DesktopNavRail: React.FC<DesktopNavRailProps> = ({
  activeTab,
  onSelectTab,
  currentUser,
  unreadTotal,
  missedCallsCount,
  currentTheme,
  onSelectTheme,
  onOpenGlobalSearch,
  onOpenAiAssistant,
}) => {
  const [showThemePicker, setShowThemePicker] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showThemePicker) return;
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowThemePicker(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [showThemePicker]);

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
    { id: 'calls', label: 'Calls', icon: Phone, badge: missedCallsCount },
    { id: 'status', label: 'Status', icon: CircleDot },
    { id: 'channels', label: 'Channels', icon: Radio },
    { id: 'contacts', label: 'Contacts', icon: Users },
  ];

  return (
    <aside className="relative z-20 hidden md:flex flex-col items-center justify-between w-[78px] border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-5 shrink-0 select-none">
      <div className="flex flex-col items-center gap-5 w-full">
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => onSelectTab('chats')}
          title="Simple Chat"
          className="font-script text-3xl text-[var(--accent)] glow-text leading-none py-1"
        >
          SC
        </motion.button>

        <nav className="flex flex-col items-center gap-1.5 w-full px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.93 }}
                onClick={() => onSelectTab(item.id)}
                title={item.label}
                className={`relative w-full py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktopNavPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[var(--bg-elevated)] border border-[var(--accent)]/45 shadow-[0_0_20px_-4px_var(--glow-soft)]"
                  />
                )}
                <span className="relative z-10 flex flex-col items-center gap-1">
                  <Icon className="w-5 h-5 stroke-[1.75]" />
                  <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
                </span>
                <AnimatePresence>
                  {item.badge && item.badge > 0 ? (
                    <motion.span
                      key={item.badge}
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                      className="relative z-10 -mt-10 ml-7 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-semibold flex items-center justify-center tabular-nums shadow-[0_0_12px_var(--glow-soft)]"
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </nav>
      </div>

      <div className="relative flex flex-col items-center gap-2.5 w-full px-2" ref={popoverRef}>
        <motion.button
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.92 }}
          onClick={onOpenGlobalSearch}
          title="Global Search"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
        >
          <Search className="w-5 h-5 stroke-[1.75]" />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.92 }}
          onClick={onOpenAiAssistant}
          title="Simple Chat Intelligence"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--accent)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[0_0_16px_-4px_var(--glow-soft)]"
        >
          <Sparkles className="w-5 h-5 stroke-[1.75]" />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => setShowThemePicker((p) => !p)}
          title="Switch Theme"
          className={`w-11 h-11 rounded-xl flex items-center justify-center border transition-colors ${
            showThemePicker
              ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border-[var(--accent)] shadow-[0_0_18px_-4px_var(--glow-soft)]'
              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          <Palette className="w-5 h-5 stroke-[1.75]" />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => onSelectTab('settings')}
          title="Settings"
          className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
            activeTab === 'settings'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {activeTab === 'settings' && (
            <motion.span
              layoutId="desktopNavPill"
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 rounded-xl bg-[var(--bg-elevated)] border border-[var(--accent)]/45 shadow-[0_0_20px_-4px_var(--glow-soft)]"
            />
          )}
          <Settings className="relative z-10 w-5 h-5 stroke-[1.75]" />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => onSelectTab('profile')}
          title="Profile"
          className={`p-1 rounded-full transition ${
            activeTab === 'profile' ? 'ring-2 ring-[var(--accent)] glow-ring' : ''
          }`}
        >
          <Avatar src={currentUser.photoURL} name={currentUser.displayName} size="sm" />
        </motion.button>

        {/* Quick Floating Theme Switcher */}
        <AnimatePresence>
          {showThemePicker && (
            <motion.div
              initial={{ opacity: 0, x: -12, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="absolute left-full ml-3 bottom-2 z-50 w-72 max-h-[72vh] flex flex-col rounded-2xl glass-elevated bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <p className="font-editorial text-lg font-semibold text-[var(--accent)]">Theme Studio</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{THEME_CATALOG.length} curated aesthetics</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowThemePicker(false);
                    onSelectTab('settings');
                  }}
                  className="text-[11px] text-[var(--accent)] hover:underline whitespace-nowrap"
                >
                  Full Studio
                </button>
              </div>
              <div className="overflow-y-auto p-2.5 space-y-1.5">
                {THEME_CATALOG.map((theme) => {
                  const selected = currentTheme === theme.id;
                  return (
                    <motion.button
                      key={theme.id}
                      type="button"
                      whileHover={{ x: 2 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => onSelectTheme(theme.id)}
                      className={`no-btn-lift w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2.5 text-left transition ${
                        selected
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-primary)]/50 border-transparent hover:border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex -space-x-1 shrink-0">
                          {theme.swatches.map((hex, i) => (
                            <span
                              key={i}
                              style={{ backgroundColor: hex }}
                              className="w-4 h-4 rounded-full border border-white/25 shadow-sm"
                            />
                          ))}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                            {theme.name}
                            {theme.isGlass && (
                              <span className="text-[9px] uppercase tracking-wider text-[var(--accent)]">Glass</span>
                            )}
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)] truncate">{theme.tagline}</p>
                        </div>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </aside>
  );
};
