import type { BuiltInGameMeta } from '../types';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_desk_arcade_1798518527583.jpg';
export const PUZZLE_COVER_IMAGE = '/src/assets/images/cover_puzzle_grid_1798518526398.jpg';
export const ARCADE_COVER_IMAGE = '/src/assets/images/cover_arcade_retro_1798518527468.jpg';
export const PROXY_COVER_IMAGE = '/src/assets/images/cover_proxy_compass_1798518526068.jpg';

export const BUILTIN_GAMES: BuiltInGameMeta[] = [
  {
    id: '2048',
    kind: 'builtin',
    title: '2048',
    category: 'Puzzle',
    description: 'Slide and merge matching numbered tiles to reach 2048 and beyond.',
    controls: 'Arrow keys or WASD',
    coverImage: PUZZLE_COVER_IMAGE,
    accent: '#e59a3a',
  },
  {
    id: 'snake',
    kind: 'builtin',
    title: 'Snake',
    category: 'Arcade',
    description: 'Collect nodes, grow longer, and stay clear of the walls and your own tail.',
    controls: 'Arrow keys or WASD',
    coverImage: ARCADE_COVER_IMAGE,
    accent: '#2dd4a0',
  },
  {
    id: 'breakout',
    kind: 'builtin',
    title: 'Brick Breaker',
    category: 'Action',
    description: 'Clear every brick row with crisp paddle control and advancing speed.',
    controls: 'Mouse or Left/Right arrows',
    accent: '#ec7a44',
  },
  {
    id: 'minesweeper',
    kind: 'builtin',
    title: 'Minesweeper',
    category: 'Puzzle',
    description: 'Deduce hidden mines using adjacency numbers and right-click flags.',
    controls: 'Click to reveal, Right-click to flag',
    accent: '#5ea1ff',
  },
  {
    id: 'skyhop',
    kind: 'builtin',
    title: 'Sky Hop',
    category: 'Action',
    description: 'Thread the gap between rising pillars for as long as your rhythm holds.',
    controls: 'Space, Up, or Click',
    accent: '#f59e0b',
  },
  {
    id: 'memory',
    kind: 'builtin',
    title: 'Memory Grid',
    category: 'Retro',
    description: 'Flip pairs and clear the entire 4x4 symbol board in the fewest moves.',
    controls: 'Click or Tap tiles',
    accent: '#94a3b8',
  },
];
