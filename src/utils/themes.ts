import { ThemeId, WallpaperId } from '../types';

export interface ThemeTokens {
  '--bg-primary': string;
  '--bg-secondary': string;
  '--bg-elevated': string;
  '--text-primary': string;
  '--text-secondary': string;
  '--accent': string;
  '--accent-contrast': string;
  '--accent-soft': string;
  '--border-subtle': string;
  '--bubble-out': string;
  '--bubble-out-text': string;
  '--bubble-in': string;
  '--bubble-in-text': string;
  '--glass-surface': string;
  '--glass-elevated': string;
  '--glass-header': string;
  '--glass-border': string;
  '--glow-soft': string;
  '--glow-strong': string;
  '--orb-1': string;
  '--orb-2': string;
  '--orb-3': string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  category: 'glass' | 'classic' | 'light' | 'adaptive';
  isDark: boolean;
  isGlass: boolean;
  swatches: [string, string, string];
  tokens: ThemeTokens;
}

export const DEFAULT_THEME_ID: ThemeId = 'amethyst-noir';
export const THEME_STORAGE_KEY = 'sc_last_theme';

export const THEME_CATALOG: ThemeDefinition[] = [
  {
    id: 'amethyst-noir',
    name: 'Amethyst Noir',
    tagline: 'Pitch black obsidian with glowing purple glassmorphism',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#05040A', '#1B1134', '#A855F7'],
    tokens: {
      '--bg-primary': '#05040A',
      '--bg-secondary': 'rgba(15, 10, 28, 0.58)',
      '--bg-elevated': 'rgba(28, 18, 52, 0.72)',
      '--text-primary': '#F7F3FF',
      '--text-secondary': '#B6A8D9',
      '--accent': '#A855F7',
      '--accent-contrast': '#FFFFFF',
      '--accent-soft': 'rgba(168, 85, 247, 0.2)',
      '--border-subtle': 'rgba(192, 132, 252, 0.24)',
      '--bubble-out': '#8B5CF6',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(24, 16, 44, 0.74)',
      '--bubble-in-text': '#F7F3FF',
      '--glass-surface': 'rgba(14, 9, 26, 0.56)',
      '--glass-elevated': 'rgba(26, 16, 48, 0.72)',
      '--glass-header': 'rgba(12, 8, 22, 0.68)',
      '--glass-border': 'rgba(192, 132, 252, 0.28)',
      '--glow-soft': 'rgba(168, 85, 247, 0.36)',
      '--glow-strong': 'rgba(168, 85, 247, 0.62)',
      '--orb-1': 'rgba(168, 85, 247, 0.34)',
      '--orb-2': 'rgba(109, 40, 217, 0.3)',
      '--orb-3': 'rgba(217, 70, 239, 0.2)',
    },
  },
  {
    id: 'velvet-violet',
    name: 'Velvet Violet',
    tagline: 'Deep plum carbon & neon orchid smoked glass',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#09040E', '#231036', '#E879F9'],
    tokens: {
      '--bg-primary': '#08030D',
      '--bg-secondary': 'rgba(22, 9, 34, 0.58)',
      '--bg-elevated': 'rgba(38, 16, 56, 0.72)',
      '--text-primary': '#FCF2FF',
      '--text-secondary': '#CAA5DB',
      '--accent': '#E879F9',
      '--accent-contrast': '#120319',
      '--accent-soft': 'rgba(232, 121, 249, 0.2)',
      '--border-subtle': 'rgba(240, 171, 252, 0.24)',
      '--bubble-out': '#D946EF',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(32, 14, 48, 0.74)',
      '--bubble-in-text': '#FCF2FF',
      '--glass-surface': 'rgba(20, 8, 32, 0.56)',
      '--glass-elevated': 'rgba(35, 14, 52, 0.72)',
      '--glass-header': 'rgba(16, 6, 26, 0.68)',
      '--glass-border': 'rgba(240, 171, 252, 0.28)',
      '--glow-soft': 'rgba(232, 121, 249, 0.36)',
      '--glow-strong': 'rgba(217, 70, 239, 0.6)',
      '--orb-1': 'rgba(217, 70, 239, 0.3)',
      '--orb-2': 'rgba(147, 51, 234, 0.28)',
      '--orb-3': 'rgba(244, 114, 182, 0.2)',
    },
  },
  {
    id: 'midnight-sapphire',
    name: 'Midnight Sapphire',
    tagline: 'Abyssal night black with electric cobalt glass',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#040711', '#101C3B', '#38BDF8'],
    tokens: {
      '--bg-primary': '#040711',
      '--bg-secondary': 'rgba(11, 20, 44, 0.58)',
      '--bg-elevated': 'rgba(18, 32, 68, 0.72)',
      '--text-primary': '#EFF6FF',
      '--text-secondary': '#94B2D8',
      '--accent': '#38BDF8',
      '--accent-contrast': '#031322',
      '--accent-soft': 'rgba(56, 189, 248, 0.2)',
      '--border-subtle': 'rgba(125, 211, 252, 0.24)',
      '--bubble-out': '#0284C7',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(15, 27, 58, 0.76)',
      '--bubble-in-text': '#EFF6FF',
      '--glass-surface': 'rgba(10, 18, 40, 0.56)',
      '--glass-elevated': 'rgba(18, 31, 64, 0.72)',
      '--glass-header': 'rgba(8, 15, 34, 0.68)',
      '--glass-border': 'rgba(56, 189, 248, 0.26)',
      '--glow-soft': 'rgba(56, 189, 248, 0.34)',
      '--glow-strong': 'rgba(56, 189, 248, 0.58)',
      '--orb-1': 'rgba(56, 189, 248, 0.28)',
      '--orb-2': 'rgba(59, 130, 246, 0.28)',
      '--orb-3': 'rgba(99, 102, 241, 0.22)',
    },
  },
  {
    id: 'emerald-velvet',
    name: 'Emerald Velvet',
    tagline: 'Deep forest onyx with luminous jade glass',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#030B08', '#0D261D', '#10B981'],
    tokens: {
      '--bg-primary': '#030A07',
      '--bg-secondary': 'rgba(10, 28, 21, 0.58)',
      '--bg-elevated': 'rgba(16, 44, 33, 0.72)',
      '--text-primary': '#ECFDF5',
      '--text-secondary': '#8FC4AE',
      '--accent': '#10B981',
      '--accent-contrast': '#021C13',
      '--accent-soft': 'rgba(16, 185, 129, 0.2)',
      '--border-subtle': 'rgba(52, 211, 153, 0.22)',
      '--bubble-out': '#059669',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(14, 38, 28, 0.74)',
      '--bubble-in-text': '#ECFDF5',
      '--glass-surface': 'rgba(9, 24, 18, 0.56)',
      '--glass-elevated': 'rgba(16, 40, 30, 0.72)',
      '--glass-header': 'rgba(7, 20, 15, 0.68)',
      '--glass-border': 'rgba(52, 211, 153, 0.26)',
      '--glow-soft': 'rgba(16, 185, 129, 0.32)',
      '--glow-strong': 'rgba(16, 185, 129, 0.56)',
      '--orb-1': 'rgba(16, 185, 129, 0.28)',
      '--orb-2': 'rgba(20, 184, 166, 0.24)',
      '--orb-3': 'rgba(5, 150, 105, 0.22)',
    },
  },
  {
    id: 'crimson-noir',
    name: 'Crimson Noir',
    tagline: 'Carbon black & glowing ruby garnet glass',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#0B0406', '#280D14', '#FB7185'],
    tokens: {
      '--bg-primary': '#0B0406',
      '--bg-secondary': 'rgba(28, 10, 15, 0.58)',
      '--bg-elevated': 'rgba(46, 16, 24, 0.72)',
      '--text-primary': '#FFF1F2',
      '--text-secondary': '#D49CA5',
      '--accent': '#FB7185',
      '--accent-contrast': '#1F0509',
      '--accent-soft': 'rgba(251, 113, 133, 0.2)',
      '--border-subtle': 'rgba(251, 113, 133, 0.24)',
      '--bubble-out': '#E11D48',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(38, 13, 20, 0.74)',
      '--bubble-in-text': '#FFF1F2',
      '--glass-surface': 'rgba(26, 9, 14, 0.56)',
      '--glass-elevated': 'rgba(44, 14, 22, 0.72)',
      '--glass-header': 'rgba(20, 7, 11, 0.68)',
      '--glass-border': 'rgba(251, 113, 133, 0.26)',
      '--glow-soft': 'rgba(244, 63, 94, 0.34)',
      '--glow-strong': 'rgba(244, 63, 94, 0.58)',
      '--orb-1': 'rgba(244, 63, 94, 0.28)',
      '--orb-2': 'rgba(190, 18, 60, 0.26)',
      '--orb-3': 'rgba(217, 70, 239, 0.16)',
    },
  },
  {
    id: 'cyber-noir',
    name: 'Cyber Noir',
    tagline: 'Stealth obsidian with glacier cyan glassmorphism',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#04090C', '#0D222B', '#22D3EE'],
    tokens: {
      '--bg-primary': '#04090C',
      '--bg-secondary': 'rgba(9, 24, 30, 0.58)',
      '--bg-elevated': 'rgba(15, 38, 48, 0.72)',
      '--text-primary': '#ECFEFF',
      '--text-secondary': '#88BCC6',
      '--accent': '#22D3EE',
      '--accent-contrast': '#03181C',
      '--accent-soft': 'rgba(34, 211, 238, 0.2)',
      '--border-subtle': 'rgba(34, 211, 238, 0.24)',
      '--bubble-out': '#0891B2',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(12, 31, 39, 0.74)',
      '--bubble-in-text': '#ECFEFF',
      '--glass-surface': 'rgba(8, 22, 28, 0.56)',
      '--glass-elevated': 'rgba(14, 36, 45, 0.72)',
      '--glass-header': 'rgba(6, 18, 23, 0.68)',
      '--glass-border': 'rgba(34, 211, 238, 0.26)',
      '--glow-soft': 'rgba(34, 211, 238, 0.34)',
      '--glow-strong': 'rgba(6, 182, 212, 0.58)',
      '--orb-1': 'rgba(34, 211, 238, 0.26)',
      '--orb-2': 'rgba(14, 165, 233, 0.24)',
      '--orb-3': 'rgba(168, 85, 247, 0.16)',
    },
  },
  {
    id: 'solstice-amber',
    name: 'Solstice Amber',
    tagline: 'Roasted espresso black & molten amber glass',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#0A0704', '#24180B', '#F59E0B'],
    tokens: {
      '--bg-primary': '#0A0704',
      '--bg-secondary': 'rgba(26, 18, 10, 0.6)',
      '--bg-elevated': 'rgba(44, 30, 15, 0.74)',
      '--text-primary': '#FFFBEB',
      '--text-secondary': '#D1B38A',
      '--accent': '#F59E0B',
      '--accent-contrast': '#1A1003',
      '--accent-soft': 'rgba(245, 158, 11, 0.2)',
      '--border-subtle': 'rgba(251, 191, 36, 0.24)',
      '--bubble-out': '#D97706',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(34, 23, 12, 0.76)',
      '--bubble-in-text': '#FFFBEB',
      '--glass-surface': 'rgba(24, 16, 9, 0.58)',
      '--glass-elevated': 'rgba(40, 27, 14, 0.74)',
      '--glass-header': 'rgba(18, 12, 7, 0.7)',
      '--glass-border': 'rgba(251, 191, 36, 0.26)',
      '--glow-soft': 'rgba(245, 158, 11, 0.34)',
      '--glow-strong': 'rgba(245, 158, 11, 0.56)',
      '--orb-1': 'rgba(245, 158, 11, 0.26)',
      '--orb-2': 'rgba(234, 88, 12, 0.22)',
      '--orb-3': 'rgba(251, 191, 36, 0.16)',
    },
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    tagline: 'Signature midnight black & glowing champagne gold glass',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#090806', '#1F1B13', '#D4AF37'],
    tokens: {
      '--bg-primary': '#090806',
      '--bg-secondary': 'rgba(22, 19, 14, 0.62)',
      '--bg-elevated': 'rgba(36, 31, 22, 0.75)',
      '--text-primary': '#FAF6EC',
      '--text-secondary': '#B8AE9A',
      '--accent': '#D4AF37',
      '--accent-contrast': '#12100B',
      '--accent-soft': 'rgba(212, 175, 55, 0.2)',
      '--border-subtle': 'rgba(212, 175, 55, 0.26)',
      '--bubble-out': '#C5A46D',
      '--bubble-out-text': '#11110F',
      '--bubble-in': 'rgba(28, 25, 19, 0.78)',
      '--bubble-in-text': '#FAF6EC',
      '--glass-surface': 'rgba(20, 17, 13, 0.58)',
      '--glass-elevated': 'rgba(34, 29, 21, 0.74)',
      '--glass-header': 'rgba(15, 13, 10, 0.7)',
      '--glass-border': 'rgba(212, 175, 55, 0.28)',
      '--glow-soft': 'rgba(212, 175, 55, 0.32)',
      '--glow-strong': 'rgba(212, 175, 55, 0.54)',
      '--orb-1': 'rgba(212, 175, 55, 0.24)',
      '--orb-2': 'rgba(180, 138, 62, 0.2)',
      '--orb-3': 'rgba(168, 85, 247, 0.12)',
    },
  },
  {
    id: 'platinum-glass',
    name: 'Platinum Glass',
    tagline: 'Monochrome graphite obsidian & liquid silver frost',
    category: 'glass',
    isDark: true,
    isGlass: true,
    swatches: ['#07080B', '#171A21', '#E2E8F0'],
    tokens: {
      '--bg-primary': '#07080B',
      '--bg-secondary': 'rgba(18, 20, 26, 0.6)',
      '--bg-elevated': 'rgba(30, 34, 44, 0.74)',
      '--text-primary': '#F8FAFC',
      '--text-secondary': '#A3B1C6',
      '--accent': '#E2E8F0',
      '--accent-contrast': '#0B0D12',
      '--accent-soft': 'rgba(226, 232, 240, 0.16)',
      '--border-subtle': 'rgba(226, 232, 240, 0.22)',
      '--bubble-out': '#CBD5E1',
      '--bubble-out-text': '#0B0D12',
      '--bubble-in': 'rgba(24, 27, 36, 0.76)',
      '--bubble-in-text': '#F8FAFC',
      '--glass-surface': 'rgba(16, 18, 24, 0.58)',
      '--glass-elevated': 'rgba(28, 32, 42, 0.74)',
      '--glass-header': 'rgba(12, 14, 19, 0.7)',
      '--glass-border': 'rgba(241, 245, 249, 0.24)',
      '--glow-soft': 'rgba(226, 232, 240, 0.24)',
      '--glow-strong': 'rgba(248, 250, 252, 0.42)',
      '--orb-1': 'rgba(148, 163, 184, 0.22)',
      '--orb-2': 'rgba(100, 116, 139, 0.2)',
      '--orb-3': 'rgba(226, 232, 240, 0.14)',
    },
  },
  {
    id: 'dark',
    name: 'Classic Obsidian',
    tagline: 'Matte obsidian & antique champagne gold',
    category: 'classic',
    isDark: true,
    isGlass: false,
    swatches: ['#11110F', '#191816', '#C5A46D'],
    tokens: {
      '--bg-primary': '#11110F',
      '--bg-secondary': '#191816',
      '--bg-elevated': '#211F1C',
      '--text-primary': '#F5F0E7',
      '--text-secondary': '#A7A094',
      '--accent': '#C5A46D',
      '--accent-contrast': '#11110F',
      '--accent-soft': 'rgba(197, 164, 109, 0.18)',
      '--border-subtle': '#373229',
      '--bubble-out': '#C5A46D',
      '--bubble-out-text': '#11110F',
      '--bubble-in': '#191816',
      '--bubble-in-text': '#F5F0E7',
      '--glass-surface': '#191816',
      '--glass-elevated': '#211F1C',
      '--glass-header': '#191816',
      '--glass-border': '#373229',
      '--glow-soft': 'rgba(197, 164, 109, 0.24)',
      '--glow-strong': 'rgba(197, 164, 109, 0.42)',
      '--orb-1': 'rgba(197, 164, 109, 0.08)',
      '--orb-2': 'rgba(120, 100, 68, 0.06)',
      '--orb-3': 'rgba(197, 164, 109, 0.04)',
    },
  },
  {
    id: 'light',
    name: 'Warm Parchment',
    tagline: 'Editorial ivory paper & muted antique bronze',
    category: 'light',
    isDark: false,
    isGlass: false,
    swatches: ['#F6F3EC', '#EFEAE0', '#A88954'],
    tokens: {
      '--bg-primary': '#F6F3EC',
      '--bg-secondary': '#EFEAE0',
      '--bg-elevated': '#FFFEFA',
      '--text-primary': '#24221F',
      '--text-secondary': '#736C62',
      '--accent': '#A88954',
      '--accent-contrast': '#FFFEFA',
      '--accent-soft': 'rgba(168, 137, 84, 0.15)',
      '--border-subtle': '#E3DDD1',
      '--bubble-out': '#24221F',
      '--bubble-out-text': '#F6F3EC',
      '--bubble-in': '#FFFEFA',
      '--bubble-in-text': '#24221F',
      '--glass-surface': '#EFEAE0',
      '--glass-elevated': '#FFFEFA',
      '--glass-header': '#EFEAE0',
      '--glass-border': '#E3DDD1',
      '--glow-soft': 'rgba(168, 137, 84, 0.22)',
      '--glow-strong': 'rgba(168, 137, 84, 0.36)',
      '--orb-1': 'rgba(168, 137, 84, 0.08)',
      '--orb-2': 'rgba(197, 164, 109, 0.06)',
      '--orb-3': 'rgba(168, 137, 84, 0.04)',
    },
  },
  {
    id: 'rose-quartz',
    name: 'Rose Quartz Frost',
    tagline: 'Luminous blush pearl with frosted crystal glass',
    category: 'light',
    isDark: false,
    isGlass: true,
    swatches: ['#FDF4F7', '#F9E6EE', '#C026D3'],
    tokens: {
      '--bg-primary': '#FDF4F7',
      '--bg-secondary': 'rgba(255, 245, 249, 0.72)',
      '--bg-elevated': 'rgba(255, 255, 255, 0.85)',
      '--text-primary': '#2A1221',
      '--text-secondary': '#7D5169',
      '--accent': '#A21CAF',
      '--accent-contrast': '#FFFFFF',
      '--accent-soft': 'rgba(162, 28, 175, 0.14)',
      '--border-subtle': 'rgba(192, 38, 211, 0.2)',
      '--bubble-out': '#9333EA',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(255, 255, 255, 0.86)',
      '--bubble-in-text': '#2A1221',
      '--glass-surface': 'rgba(255, 246, 250, 0.68)',
      '--glass-elevated': 'rgba(255, 255, 255, 0.84)',
      '--glass-header': 'rgba(255, 244, 248, 0.76)',
      '--glass-border': 'rgba(192, 38, 211, 0.22)',
      '--glow-soft': 'rgba(192, 38, 211, 0.24)',
      '--glow-strong': 'rgba(192, 38, 211, 0.42)',
      '--orb-1': 'rgba(232, 121, 249, 0.24)',
      '--orb-2': 'rgba(244, 114, 182, 0.2)',
      '--orb-3': 'rgba(168, 85, 247, 0.15)',
    },
  },
  {
    id: 'arctic-pearl',
    name: 'Arctic Pearl',
    tagline: 'Crystalline alabaster light with frosted indigo glass',
    category: 'light',
    isDark: false,
    isGlass: true,
    swatches: ['#F3F7FD', '#E4ECF9', '#4F46E5'],
    tokens: {
      '--bg-primary': '#F3F7FD',
      '--bg-secondary': 'rgba(245, 249, 255, 0.74)',
      '--bg-elevated': 'rgba(255, 255, 255, 0.88)',
      '--text-primary': '#0F172A',
      '--text-secondary': '#475569',
      '--accent': '#4F46E5',
      '--accent-contrast': '#FFFFFF',
      '--accent-soft': 'rgba(79, 70, 229, 0.14)',
      '--border-subtle': 'rgba(99, 102, 241, 0.22)',
      '--bubble-out': '#4F46E5',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(255, 255, 255, 0.88)',
      '--bubble-in-text': '#0F172A',
      '--glass-surface': 'rgba(244, 248, 255, 0.7)',
      '--glass-elevated': 'rgba(255, 255, 255, 0.86)',
      '--glass-header': 'rgba(242, 247, 255, 0.78)',
      '--glass-border': 'rgba(99, 102, 241, 0.22)',
      '--glow-soft': 'rgba(79, 70, 229, 0.24)',
      '--glow-strong': 'rgba(79, 70, 229, 0.4)',
      '--orb-1': 'rgba(99, 102, 241, 0.2)',
      '--orb-2': 'rgba(56, 189, 248, 0.2)',
      '--orb-3': 'rgba(168, 85, 247, 0.14)',
    },
  },
  {
    id: 'system',
    name: 'Adaptive System',
    tagline: 'Follows device preference (Amethyst Glass / Arctic Frost)',
    category: 'adaptive',
    isDark: true,
    isGlass: true,
    swatches: ['#05040A', '#A855F7', '#F3F7FD'],
    tokens: {
      '--bg-primary': '#05040A',
      '--bg-secondary': 'rgba(15, 10, 28, 0.58)',
      '--bg-elevated': 'rgba(28, 18, 52, 0.72)',
      '--text-primary': '#F7F3FF',
      '--text-secondary': '#B6A8D9',
      '--accent': '#A855F7',
      '--accent-contrast': '#FFFFFF',
      '--accent-soft': 'rgba(168, 85, 247, 0.2)',
      '--border-subtle': 'rgba(192, 132, 252, 0.24)',
      '--bubble-out': '#8B5CF6',
      '--bubble-out-text': '#FFFFFF',
      '--bubble-in': 'rgba(24, 16, 44, 0.74)',
      '--bubble-in-text': '#F7F3FF',
      '--glass-surface': 'rgba(14, 9, 26, 0.56)',
      '--glass-elevated': 'rgba(26, 16, 48, 0.72)',
      '--glass-header': 'rgba(12, 8, 22, 0.68)',
      '--glass-border': 'rgba(192, 132, 252, 0.28)',
      '--glow-soft': 'rgba(168, 85, 247, 0.36)',
      '--glow-strong': 'rgba(168, 85, 247, 0.62)',
      '--orb-1': 'rgba(168, 85, 247, 0.34)',
      '--orb-2': 'rgba(109, 40, 217, 0.3)',
      '--orb-3': 'rgba(217, 70, 239, 0.2)',
    },
  },
];

export interface WallpaperOption {
  id: WallpaperId;
  name: string;
  desc: string;
  previewClass: string;
}

export const WALLPAPER_CATALOG: WallpaperOption[] = [
  {
    id: 'amethyst-nebula',
    name: 'Amethyst Nebula',
    desc: 'Deep black with radial glowing purple mist',
    previewClass: 'bg-gradient-to-br from-[#07040F] via-[#1B0D36] to-[#05030A]',
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Glass',
    desc: 'Translucent prism shimmer synced to active theme',
    previewClass: 'bg-gradient-to-tr from-[var(--bg-primary)] via-[var(--accent-soft)] to-[var(--bg-primary)]',
  },
  {
    id: 'midnight-silk',
    name: 'Midnight Silk',
    desc: 'Velvet obsidian gradient with subtle highlight',
    previewClass: 'bg-gradient-to-b from-[#090710] via-[#120D1E] to-[#040308]',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Matte',
    desc: 'Clean uninterrupted theme backdrop',
    previewClass: 'bg-[var(--bg-primary)]',
  },
  {
    id: 'champagne',
    name: 'Accent Tinted',
    desc: 'Soft top-down luminous wash',
    previewClass: 'bg-gradient-to-b from-[var(--accent-soft)] to-[var(--bg-primary)]',
  },
  {
    id: 'linen',
    name: 'Woven Linen',
    desc: 'Muted subtle paper elevation',
    previewClass: 'bg-[var(--bg-secondary)]',
  },
  {
    id: 'slate',
    name: 'Deep Slate',
    desc: 'Cool slate-tinted shadow canvas',
    previewClass: 'bg-gradient-to-br from-slate-950 via-slate-900 to-black',
  },
];

export function resolveThemeDefinition(themeId?: ThemeId | string): ThemeDefinition {
  const id = (themeId || DEFAULT_THEME_ID) as ThemeId;
  if (id === 'system') {
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const targetId: ThemeId = prefersDark ? 'amethyst-noir' : 'arctic-pearl';
    return THEME_CATALOG.find((t) => t.id === targetId) || THEME_CATALOG[0];
  }
  return THEME_CATALOG.find((t) => t.id === id) || THEME_CATALOG[0];
}

export function getStoredThemeId(): ThemeId {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored && THEME_CATALOG.some((t) => t.id === stored)) {
      return stored as ThemeId;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_THEME_ID;
}

export function applyThemeToDocument(themeId?: ThemeId | string, reducedMotion?: boolean): ThemeDefinition {
  const requestedId = (themeId || DEFAULT_THEME_ID) as ThemeId;
  const resolved = resolveThemeDefinition(requestedId);
  const root = document.documentElement;

  root.classList.toggle('dark', resolved.isDark);
  root.setAttribute('data-theme', resolved.id);
  root.setAttribute('data-glass', resolved.isGlass ? 'true' : 'false');

  if (typeof reducedMotion === 'boolean') {
    root.classList.toggle('reduced-motion', reducedMotion);
  }

  for (const [prop, value] of Object.entries(resolved.tokens)) {
    root.style.setProperty(prop, value);
  }

  try {
    if (THEME_CATALOG.some((t) => t.id === requestedId)) {
      localStorage.setItem(THEME_STORAGE_KEY, requestedId);
    }
  } catch {
    // Ignore storage errors
  }

  return resolved;
}
