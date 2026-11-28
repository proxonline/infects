import React from 'react';
import { MessageSquare, Phone, CircleDot, Radio, Users, Settings } from 'lucide-react';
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
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[var(--bg-secondary)] border-t border-[var(--border-subtle)] grid grid-cols-6 items-center px-1">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onSelectTab(item.id)}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Icon className="w-5 h-5 stroke-[1.75]" />
            <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span className="absolute top-1 right-2.5 min-w-[15px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[9px] font-semibold flex items-center justify-center tabular-nums">
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
};
