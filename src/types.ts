export type NavTab = 'home' | 'games' | 'proxy' | 'chat' | 'settings';

export type ThemeId = 'obsidian' | 'paper' | 'forest' | 'midnight' | 'sandstone' | 'mono';

export type GameCategory = 'All' | 'Arcade' | 'Puzzle' | 'Action' | 'Retro' | 'Custom';

export interface BuiltInGameMeta {
  id: string;
  kind: 'builtin';
  title: string;
  category: Exclude<GameCategory, 'All' | 'Custom'>;
  description: string;
  controls: string;
  coverImage?: string;
  accent: string;
}

export interface CustomGameSummary {
  id: string;
  kind: 'custom';
  title: string;
  category: string;
  description: string;
  sourceType: 'html' | 'url';
  url?: string;
  accent: string;
  author: string;
  createdAt: number;
  sizeBytes?: number;
  scope: 'shared' | 'local';
  htmlContent?: string;
}

export type PlayableGame =
  | {
      id: string;
      kind: 'builtin';
      title: string;
      category: string;
    }
  | {
      id: string;
      kind: 'custom';
      title: string;
      category: string;
      sourceType: 'html' | 'url';
      url?: string;
      htmlContent?: string;
      scope: 'shared' | 'local';
    };

export interface ChatMessage {
  id: string;
  room: string;
  author: string;
  authorId: string;
  color: string;
  text: string;
  timestamp: number;
  replyTo?: {
    id: string;
    author: string;
    text: string;
  };
}

export interface PresenceMember {
  clientId: string;
  name: string;
  color: string;
  room: string;
}

export interface CloakPreset {
  id: string;
  label: string;
  title: string;
  faviconType: 'default' | 'classroom' | 'docs' | 'canvas' | 'khan' | 'desmos' | 'wikipedia';
}

export type PanicAction = 'decoy' | 'redirect';
export type DecoyScreenType = 'docs' | 'classroom' | 'math';

export interface PanicSettings {
  key: string; // e.g. '`' or 'Escape' or 'F9' or 'x'
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  doubleShift: boolean;
  action: PanicAction;
  decoyType: DecoyScreenType;
  redirectUrl: string;
  hideOnBlur: boolean;
  hideOnMouseLeave: boolean;
  idleSeconds: number; // 0 = off
}

export interface StealthSettings {
  theme: ThemeId;
  customAccent: string; // '' = theme default
  lowKeyMode: boolean;
  hideThumbnails: boolean;
  reduceMotion: boolean;
  cloakPresetId: string;
  customTitle: string;
  customFavicon: CloakPreset['faviconType'];
  brandLabel: string;
  soundEnabled: boolean;
  panic: PanicSettings;
}

export interface ProxySearchResult {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
}

export interface ProxySearchResponse {
  query: string;
  instantAnswer: {
    heading: string;
    text: string;
    source: string;
    url: string;
    image?: string;
  } | null;
  results: ProxySearchResult[];
  relatedTopics: Array<{ text: string; url: string }>;
  fallbackUrl: string;
}

export interface ProxyReaderResponse {
  url: string;
  domain: string;
  title: string;
  description: string;
  blocks: Array<{ type: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'quote'; text: string }>;
  links: Array<{ text: string; url: string }>;
}
