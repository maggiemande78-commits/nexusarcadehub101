import type { ThemeId } from '../types';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  bg: string;
  surface: string;
  accent: string;
  text: string;
  isLight?: boolean;
}

export const THEMES: ThemeOption[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Deep graphite with warm amber',
    bg: '#0d0f13',
    surface: '#15181e',
    accent: '#e59a3a',
    text: '#f1f3f5',
  },
  {
    id: 'paper',
    name: 'Paper Light',
    description: 'Clean study-desk white and cobalt',
    bg: '#f5f4ef',
    surface: '#ffffff',
    accent: '#2563eb',
    text: '#181a1f',
    isLight: true,
  },
  {
    id: 'forest',
    name: 'Forest Slate',
    description: 'Quiet pine dark with sage green',
    bg: '#0c1311',
    surface: '#121c19',
    accent: '#2dd4a0',
    text: '#edf5f2',
  },
  {
    id: 'midnight',
    name: 'Midnight Ink',
    description: 'Cool navy slate with clear sky blue',
    bg: '#0a101d',
    surface: '#111a2c',
    accent: '#5ea1ff',
    text: '#eef3fc',
  },
  {
    id: 'sandstone',
    name: 'Sandstone',
    description: 'Warm espresso dark with muted copper',
    bg: '#14110f',
    surface: '#1d1815',
    accent: '#ec7a44',
    text: '#f5f0ec',
  },
  {
    id: 'mono',
    name: 'Mono Minimal',
    description: 'True neutral monochrome',
    bg: '#101010',
    surface: '#181818',
    accent: '#e4e4e7',
    text: '#f4f4f5',
  },
];

export const ACCENT_SWATCHES = [
  { label: 'Default', hex: '' },
  { label: 'Amber', hex: '#e59a3a' },
  { label: 'Cobalt', hex: '#3b82f6' },
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Coral', hex: '#f97316' },
  { label: 'Rose', hex: '#e11d48' },
  { label: 'Teal', hex: '#14b8a6' },
  { label: 'Slate', hex: '#94a3b8' },
];

export function contrastInkForHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111111';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#111318' : '#ffffff';
}
