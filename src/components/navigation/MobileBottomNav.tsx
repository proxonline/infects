import React from 'react';
import { MessageSquare, Phone, CircleDot, Radio, Users, Settings } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { NavTab } from '../../types';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadTotal: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  unreadTotal,
}) => {
  const items: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
    { id: 'calls', label: 'Calls', icon: Phone },
    { id: 'status', label: 'Status', icon: CircleDot },
    { id: 'channels', label: 'Channels', icon: Radio },
    { id: 'contacts', label: 'Contacts', icon: Users },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[var(--bg-secondary)] border-t border-[var(--border-subtle)] grid grid-cols-6 items-center px-1.5">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <motion.button
            key={item.id}
            whileTap={{ scale: 0.9 }}
            onClick={() => onSelectTab(item.id)}
            className={`no-btn-lift relative min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
              active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId="mobileNavPill"
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute inset-x-1 inset-y-0.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--accent)]/40 shadow-[0_0_16px_-4px_var(--glow-soft)]"
              />
            )}
            <Icon className="relative z-10 w-5 h-5 stroke-[1.75]" />
            <span className="relative z-10 text-[10px] font-medium whitespace-nowrap">{item.label}</span>
            <AnimatePresence>
              {item.badge && item.badge > 0 ? (
                <motion.span
                  key={item.badge}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  className="absolute top-1 right-2.5 z-10 min-w-[15px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[9px] font-semibold flex items-center justify-center tabular-nums"
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </motion.button>
        );
      })}
    </nav>
  );
};
