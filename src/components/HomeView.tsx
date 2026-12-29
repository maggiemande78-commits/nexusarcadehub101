import {
  ArrowRight,
  Gamepad2,
  Globe,
  MessageSquare,
  Search,
  Shield,
} from 'lucide-react';
import { useState } from 'react';
import { BUILTIN_GAMES, HERO_BANNER_IMAGE } from '../lib/builtinGames';
import { formatPanicShortcut } from '../lib/stealth';
import type { CustomGameSummary, NavTab, PlayableGame, StealthSettings } from '../types';

interface HomeViewProps {
  settings: StealthSettings;
  customGames: CustomGameSummary[];
  recentIds: string[];
  onNavigate: (tab: NavTab) => void;
  onQuickSearch: (query: string) => void;
  onLaunchGame: (game: PlayableGame) => void;
  onLoadFullGame: (game: CustomGameSummary) => Promise<PlayableGame | null>;
}

export function HomeView({
  settings,
  customGames,
  recentIds,
  onNavigate,
  onQuickSearch,
  onLaunchGame,
  onLoadFullGame,
}: HomeViewProps) {
  const [query, setQuery] = useState('');

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onQuickSearch(query.trim());
    setQuery('');
  };

  const quickGames = (() => {
    const picked: Array<{
      id: string;
      title: string;
      category: string;
      kind: 'builtin' | 'custom';
      accent: string;
      coverImage?: string;
      customRef?: CustomGameSummary;
    }> = [];

    for (const id of recentIds) {
      if (picked.length >= 4) break;
      const b = BUILTIN_GAMES.find((g) => g.id === id);
      if (b) {
        picked.push({ id: b.id, title: b.title, category: b.category, kind: 'builtin', accent: b.accent, coverImage: b.coverImage });
        continue;
      }
      const c = customGames.find((g) => g.id === id);
      if (c) {
        picked.push({ id: c.id, title: c.title, category: c.category, kind: 'custom', accent: c.accent, customRef: c });
      }
    }

    for (const b of BUILTIN_GAMES) {
      if (picked.length >= 4) break;
      if (!picked.some((p) => p.id === b.id)) {
        picked.push({ id: b.id, title: b.title, category: b.category, kind: 'builtin', accent: b.accent, coverImage: b.coverImage });
      }
    }
    return picked;
  })();

  const shortcut = formatPanicShortcut(settings.panic);

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-8 space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[var(--border)] min-h-[260px] flex items-end">
        {!settings.lowKeyMode && (
          <img
            src={HERO_BANNER_IMAGE}
            alt="Quiet workspace"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div
          className={`absolute inset-0 ${
            settings.lowKeyMode
              ? 'bg-[var(--surface)]'
              : 'bg-gradient-to-r from-black/88 via-black/68 to-black/30'
          }`}
        />
        <div
          className={`relative z-10 w-full p-8 sm:p-10 max-w-2xl ${
            settings.lowKeyMode ? 'text-[var(--text)]' : 'text-white'
          }`}
        >
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-balance">
            Your games, chat, and private web in one quiet tab.
          </h1>
          <p
            className={`text-sm sm:text-base mt-3 max-w-xl leading-relaxed ${
              settings.lowKeyMode ? 'text-[var(--text-muted)]' : 'text-neutral-300'
            }`}
          >
            Add your own HTML game files or links, message friends live, search through DuckDuckGo, and press{' '}
            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-white/15">{shortcut}</span> anytime to hide the screen.
          </p>

          <form onSubmit={submitSearch} className="mt-6 flex items-center gap-2 max-w-lg">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search via DuckDuckGo proxy..."
                className={`w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border focus:outline-none focus:border-[var(--accent)] ${
                  settings.lowKeyMode
                    ? 'bg-[var(--bg)] border-[var(--border)] text-[var(--text)]'
                    : 'bg-black/55 border-white/20 text-white placeholder:text-neutral-400 backdrop-blur-sm'
                }`}
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Primary Workspace Shortcuts */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            tab: 'games' as NavTab,
            icon: Gamepad2,
            title: 'Games library',
            detail: `${customGames.length} custom · ${BUILTIN_GAMES.length} built-in`,
          },
          {
            tab: 'proxy' as NavTab,
            icon: Globe,
            title: 'DuckDuckGo proxy',
            detail: 'Search and reader mode',
          },
          {
            tab: 'chat' as NavTab,
            icon: MessageSquare,
            title: 'Live chat',
            detail: 'Real-time rooms and presence',
          },
          {
            tab: 'settings' as NavTab,
            icon: Shield,
            title: 'Stealth & themes',
            detail: `Panic key: ${shortcut}`,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.tab}
              onClick={() => onNavigate(card.tab)}
              className="group p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors text-left cursor-pointer"
            >
              <Icon className="w-5 h-5 text-[var(--accent)] mb-3" />
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-semibold">{card.title}</span>
                <ArrowRight className="w-4 h-4 text-[var(--text-dim)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">{card.detail}</p>
            </button>
          );
        })}
      </section>

      {/* Jump Back In */}
      <section>
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-display text-xl font-semibold">
            {recentIds.length > 0 ? 'Jump back in' : 'Instant play'}
          </h2>
          <button
            onClick={() => onNavigate('games')}
            className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            View all games
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickGames.map((g) => (
            <button
              key={g.id}
              onClick={async () => {
                if (g.kind === 'builtin') {
                  onLaunchGame({ id: g.id, kind: 'builtin', title: g.title, category: g.category });
                } else if (g.customRef) {
                  const full = await onLoadFullGame(g.customRef);
                  if (full) onLaunchGame(full);
                }
              }}
              className="group flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--border-strong)] transition-colors text-left cursor-pointer"
            >
              {!settings.hideThumbnails && !settings.lowKeyMode && (
                <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--surface-2)]">
                  {g.coverImage ? (
                    <img
                      src={g.coverImage}
                      alt={g.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-end p-4"
                      style={{
                        background: `radial-gradient(circle at 80% 25%, ${g.accent}35 0%, transparent 65%), linear-gradient(145deg, var(--surface-2), var(--bg))`,
                      }}
                    >
                      <span className="font-display text-lg font-semibold">{g.title}</span>
                    </div>
                  )}
                </div>
              )}
              <div className="p-3.5">
                <div className="text-sm font-semibold truncate">{g.title}</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {g.category} · {g.kind === 'custom' ? 'Custom' : 'Built-in'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
