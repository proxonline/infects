import React from 'react';
import {
  MessageSquare,
  Phone,
  CircleDot,
  Radio,
  Users,
  Settings,
  Sparkles,
  Search,
} from 'lucide-react';
import { NavTab, PublicUser } from '../../types';
import { Avatar } from '../shared/Avatar';

interface DesktopNavRailProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  currentUser: PublicUser;
  unreadTotal: number;
  missedCallsCount: number;
  onOpenGlobalSearch: () => void;
  onOpenAiAssistant: () => void;
}

export const DesktopNavRail: React.FC<DesktopNavRailProps> = ({
  activeTab,
  onSelectTab,
  currentUser,
  unreadTotal,
  missedCallsCount,
  onOpenGlobalSearch,
  onOpenAiAssistant,
}) => {
  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadTotal },
    { id: 'calls', label: 'Calls', icon: Phone, badge: missedCallsCount },
    { id: 'status', label: 'Status', icon: CircleDot },
    { id: 'channels', label: 'Channels', icon: Radio },
    { id: 'contacts', label: 'Contacts', icon: Users },
  ];

  return (
    <aside className="hidden md:flex flex-col items-center justify-between w-[76px] border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-5 shrink-0 select-none">
      <div className="flex flex-col items-center gap-5 w-full">
        <button
          onClick={() => onSelectTab('chats')}
          title="Simple Chat"
          className="font-script text-3xl text-[var(--accent)] leading-none py-1 hover:opacity-85 transition"
        >
          SC
        </button>

        <nav className="flex flex-col items-center gap-1.5 w-full px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                title={item.label}
                className={`relative w-full py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/50'
                }`}
              >
                <Icon className="w-5 h-5 stroke-[1.75]" />
                <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="absolute top-1.5 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2.5 w-full px-2">
        <button
          onClick={onOpenGlobalSearch}
          title="Global Search"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
        >
          <Search className="w-5 h-5 stroke-[1.75]" />
        </button>

        <button
          onClick={onOpenAiAssistant}
          title="Simple Chat Assistant"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--accent)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:opacity-90 transition"
        >
          <Sparkles className="w-5 h-5 stroke-[1.75]" />
        </button>

        <button
          onClick={() => onSelectTab('settings')}
          title="Settings"
          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
            activeTab === 'settings'
              ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/50'
          }`}
        >
          <Settings className="w-5 h-5 stroke-[1.75]" />
        </button>

        <button
          onClick={() => onSelectTab('profile')}
          title="Profile"
          className={`p-1 rounded-full transition ${
            activeTab === 'profile' ? 'ring-2 ring-[var(--accent)]' : 'hover:opacity-90'
          }`}
        >
          <Avatar src={currentUser.photoURL} name={currentUser.displayName} size="sm" />
        </button>
      </div>
    </aside>
  );
};
