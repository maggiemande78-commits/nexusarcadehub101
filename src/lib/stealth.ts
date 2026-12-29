import type { CloakPreset, PanicSettings, StealthSettings } from '../types';

export const CLOAK_PRESETS: CloakPreset[] = [
  {
    id: 'default',
    label: 'nexusarcadehub101',
    title: 'nexusarcadehub101 — Unblocked Games, Chat & Proxy',
    faviconType: 'default',
  },
  {
    id: 'classroom',
    label: 'Google Classroom',
    title: 'Classes — Google Classroom',
    faviconType: 'classroom',
  },
  {
    id: 'docs',
    label: 'Google Docs',
    title: 'Unit 4 Research Paper - Google Docs',
    faviconType: 'docs',
  },
  {
    id: 'canvas',
    label: 'Canvas LMS',
    title: 'Dashboard — Canvas',
    faviconType: 'canvas',
  },
  {
    id: 'khan',
    label: 'Khan Academy',
    title: 'Dashboard | Khan Academy',
    faviconType: 'khan',
  },
  {
    id: 'desmos',
    label: 'Desmos Calculator',
    title: 'Desmos | Graphing Calculator',
    faviconType: 'desmos',
  },
  {
    id: 'wikipedia',
    label: 'Wikipedia',
    title: 'World History — Wikipedia',
    faviconType: 'wikipedia',
  },
];

export const REDIRECT_PRESETS = [
  { label: 'Google Classroom', url: 'https://classroom.google.com' },
  { label: 'Google Docs', url: 'https://docs.google.com' },
  { label: 'Khan Academy', url: 'https://www.khanacademy.org' },
  { label: 'Desmos Graphing', url: 'https://www.desmos.com/calculator' },
  { label: 'Wikipedia', url: 'https://en.wikipedia.org' },
];

export const DEFAULT_STEALTH_SETTINGS: StealthSettings = {
  theme: 'obsidian',
  customAccent: '',
  lowKeyMode: false,
  hideThumbnails: false,
  reduceMotion: false,
  cloakPresetId: 'default',
  customTitle: 'nexusarcadehub101 — Unblocked Games, Chat & Proxy',
  customFavicon: 'default',
  brandLabel: 'nexusarcadehub101',
  soundEnabled: true,
  panic: {
    key: '`',
    ctrl: false,
    shift: false,
    alt: false,
    doubleShift: true,
    action: 'decoy',
    decoyType: 'docs',
    redirectUrl: 'https://classroom.google.com',
    hideOnBlur: false,
    hideOnMouseLeave: false,
    idleSeconds: 0,
  },
};

export function getFaviconDataUri(type: CloakPreset['faviconType']): string {
  const icons: Record<CloakPreset['faviconType'], string> = {
    default: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#15181e"/><path d="M9 11h14v3H12v4h9v3H9z" fill="#e59a3a"/></svg>`,
    classroom: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="#1e8e3e"/><rect x="4" y="6" width="24" height="20" rx="2" fill="#0f702d" stroke="#fbbc04" stroke-width="2"/><circle cx="16" cy="14" r="3.5" fill="#fff"/><path d="M10 23c0-3 2.7-4.5 6-4.5s6 1.5 6 4.5" fill="#fff"/></svg>`,
    docs: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="6" y="3" width="20" height="26" rx="3" fill="#4285f4"/><rect x="10" y="10" width="12" height="2.4" rx="1" fill="#fff"/><rect x="10" y="15" width="12" height="2.4" rx="1" fill="#fff"/><rect x="10" y="20" width="8" height="2.4" rx="1" fill="#fff"/></svg>`,
    canvas: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#fff"/><circle cx="16" cy="16" r="10" fill="none" stroke="#e13f2b" stroke-width="4" stroke-dasharray="6 3"/></svg>`,
    khan: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#14bf96"/><circle cx="16" cy="11" r="3" fill="#fff"/><path d="M16 16c-5 0-8 3-8 8 4 0 6.5-1.5 8-3.8 1.5 2.3 4 3.8 8 3.8 0-5-3-8-8-8z" fill="#fff"/></svg>`,
    desmos: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1f6f3b"/><path d="M5 24c4-14 8-14 11 0s7-10 11-16" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>`,
    wikipedia: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#fff"/><text x="16" y="23" font-family="Georgia,serif" font-size="20" text-anchor="middle" fill="#111">W</text></svg>`,
  };
  return `data:image/svg+xml,${encodeURIComponent(icons[type] || icons.default)}`;
}

export function applyTabCloak(title: string, faviconType: CloakPreset['faviconType']): void {
  document.title = title || 'nexusarcadehub101';
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = getFaviconDataUri(faviconType);
}

export function formatPanicShortcut(p: PanicSettings): string {
  const parts: string[] = [];
  if (p.ctrl) parts.push('Ctrl');
  if (p.alt) parts.push('Alt');
  if (p.shift) parts.push('Shift');
  const displayKey = p.key === ' ' ? 'Space' : p.key === '`' ? '`' : p.key.length === 1 ? p.key.toUpperCase() : p.key;
  parts.push(displayKey);
  return parts.join('+');
}

export function matchesPanicEvent(e: KeyboardEvent, p: PanicSettings): boolean {
  if (!p.key) return false;
  if (Boolean(p.ctrl) !== (e.ctrlKey || e.metaKey)) return false;
  if (Boolean(p.shift) !== e.shiftKey) return false;
  if (Boolean(p.alt) !== e.altKey) return false;
  return e.key.toLowerCase() === p.key.toLowerCase();
}

export function sanitizeRedirectUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://classroom.google.com';
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback
  }
  return 'https://classroom.google.com';
}
