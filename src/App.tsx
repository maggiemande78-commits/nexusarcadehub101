import {
  EyeOff,
  Gamepad2,
  Globe,
  Home,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatView } from './components/ChatView';
import { DecoyScreen } from './components/DecoyScreen';
import { GamesHub } from './components/GamesHub';
import { HomeView } from './components/HomeView';
import { ProxyView } from './components/ProxyView';
import { SettingsView } from './components/SettingsView';
import {
  DEFAULT_STEALTH_SETTINGS,
  applyTabCloak,
  formatPanicShortcut,
  matchesPanicEvent,
  sanitizeRedirectUrl,
} from './lib/stealth';
import { contrastInkForHex } from './lib/themes';
import type {
  CustomGameSummary,
  NavTab,
  PlayableGame,
  StealthSettings,
} from './types';

const SETTINGS_KEY = 'relay_settings_v1';
const FAVORITES_KEY = 'relay_favorites_v1';
const RECENT_KEY = 'relay_recent_games_v1';
const LOCAL_GAMES_KEY = 'relay_local_games_v1';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [tab, setTab] = useState<NavTab>('home');
  const [proxyInitialQuery, setProxyInitialQuery] = useState('');
  const [activeGame, setActiveGame] = useState<PlayableGame | null>(null);
  const [decoyActive, setDecoyActive] = useState(false);

  const [settings, setSettings] = useState<StealthSettings>(() => {
    const saved = loadJson<Partial<StealthSettings>>(SETTINGS_KEY, {});
    const migratedBrand =
      !saved.brandLabel || saved.brandLabel === 'Relay'
        ? 'nexusarcadehub101'
        : saved.brandLabel;
    const migratedTitle =
      !saved.customTitle || saved.customTitle === 'Relay — Unblocked Games, Chat & Proxy'
        ? 'nexusarcadehub101 — Unblocked Games, Chat & Proxy'
        : saved.customTitle;
    return {
      ...DEFAULT_STEALTH_SETTINGS,
      ...saved,
      brandLabel: migratedBrand,
      customTitle: migratedTitle,
      panic: {
        ...DEFAULT_STEALTH_SETTINGS.panic,
        ...(saved.panic || {}),
      },
    };
  });

  const [favorites, setFavorites] = useState<string[]>(() => loadJson<string[]>(FAVORITES_KEY, []));
  const [recentIds, setRecentIds] = useState<string[]>(() => loadJson<string[]>(RECENT_KEY, []));
  const [sharedGames, setSharedGames] = useState<CustomGameSummary[]>([]);
  const [localGames, setLocalGames] = useState<CustomGameSummary[]>(() =>
    loadJson<CustomGameSummary[]>(LOCAL_GAMES_KEY, [])
  );
  const [importStatus, setImportStatus] = useState('');

  const lastShiftRef = useRef(0);
  const idleTimerRef = useRef<number | null>(null);
  const panicSettingsRef = useRef(settings.panic);
  panicSettingsRef.current = settings.panic;

  // Persist settings & apply theme + tab cloak
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    if (settings.customAccent) {
      root.style.setProperty('--accent', settings.customAccent);
      root.style.setProperty('--accent-ink', contrastInkForHex(settings.customAccent));
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-ink');
    }
    root.classList.toggle('reduce-motion', settings.reduceMotion);
    applyTabCloak(settings.customTitle, settings.customFavicon);
  }, [settings]);

  // Fetch shared custom games from Express server
  const refreshSharedGames = useCallback(async () => {
    try {
      const res = await fetch('/api/games');
      if (!res.ok) return;
      const data = (await res.json()) as {
        games?: Array<Omit<CustomGameSummary, 'kind' | 'scope'>>;
      };
      if (Array.isArray(data.games)) {
        setSharedGames(
          data.games.map((g) => ({
            ...g,
            kind: 'custom',
            scope: 'shared',
          }))
        );
      }
    } catch {
      // Server offline fallback: local games still work
    }
  }, []);

  useEffect(() => {
    void refreshSharedGames();
  }, [refreshSharedGames]);

  // Panic trigger action
  const triggerPanic = useCallback((toggle = false) => {
    const p = panicSettingsRef.current;
    if (p.action === 'redirect') {
      window.location.replace(sanitizeRedirectUrl(p.redirectUrl));
      return;
    }
    setDecoyActive((prev) => (toggle ? !prev : true));
  }, []);

  // Global panic shortcut + Double-Shift listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const p = panicSettingsRef.current;

      if (p.doubleShift && e.key === 'Shift' && !e.repeat) {
        const now = Date.now();
        if (now - lastShiftRef.current < 340) {
          lastShiftRef.current = 0;
          e.preventDefault();
          triggerPanic(true);
          return;
        }
        lastShiftRef.current = now;
      }

      if (matchesPanicEvent(e, p)) {
        const target = e.target as HTMLElement | null;
        // Allow typing backtick inside a textarea/input unless decoy is already open or modifier held
        const inEditor =
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          p.key.length === 1;
        if (inEditor && !decoyActive) return;
        e.preventDefault();
        triggerPanic(true);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [decoyActive, triggerPanic]);

  // Auto-hide on tab switch / blur
  useEffect(() => {
    if (!settings.panic.hideOnBlur) return;
    const onVisibility = () => {
      if (document.hidden) triggerPanic(false);
    };
    const onBlur = () => {
      triggerPanic(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [settings.panic.hideOnBlur, triggerPanic]);

  // Auto-hide on mouse leaving viewport
  useEffect(() => {
    if (!settings.panic.hideOnMouseLeave) return;
    const onLeave = (e: MouseEvent) => {
      if (!e.relatedTarget && (e.clientY <= 0 || e.clientX <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight)) {
        triggerPanic(false);
      }
    };
    document.addEventListener('mouseout', onLeave);
    return () => document.removeEventListener('mouseout', onLeave);
  }, [settings.panic.hideOnMouseLeave, triggerPanic]);

  // Idle auto-hide timer
  useEffect(() => {
    const secs = settings.panic.idleSeconds;
    if (!secs || secs <= 0 || decoyActive) return;

    const resetTimer = () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        triggerPanic(false);
      }, secs * 1000);
    };

    resetTimer();
    const events = ['mousemove', 'keydown', 'pointerdown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [decoyActive, settings.panic.idleSeconds, triggerPanic]);

  // Game & preference mutations
  const updateSettings = useCallback((patch: Partial<StealthSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updatePanic = useCallback((patch: Partial<StealthSettings['panic']>) => {
    setSettings((prev) => ({
      ...prev,
      panic: { ...prev.panic, ...patch },
    }));
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const recordRecent = useCallback((id: string) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleAddCustomGame = useCallback(
    async (payload: {
      title: string;
      category: string;
      description: string;
      sourceType: 'html' | 'url';
      url?: string;
      htmlContent?: string;
      accent: string;
      scope: 'shared' | 'local';
    }): Promise<{ ok: boolean; error?: string }> => {
      if (payload.scope === 'local') {
        const entry: CustomGameSummary = {
          id: `local-${crypto.randomUUID()}`,
          kind: 'custom',
          scope: 'local',
          title: payload.title,
          category: payload.category,
          description: payload.description,
          sourceType: payload.sourceType,
          url: payload.url,
          htmlContent: payload.htmlContent,
          accent: payload.accent,
          author: 'You',
          createdAt: Date.now(),
          sizeBytes: payload.htmlContent ? new Blob([payload.htmlContent]).size : 0,
        };
        const next = [entry, ...localGames];
        try {
          localStorage.setItem(LOCAL_GAMES_KEY, JSON.stringify(next));
          setLocalGames(next);
          return { ok: true };
        } catch {
          return { ok: false, error: 'Browser storage is full. Try saving to the Shared library or using a URL link.' };
        }
      }

      try {
        const res = await fetch('/api/games', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { game?: Omit<CustomGameSummary, 'kind' | 'scope'>; error?: string };
        if (!res.ok || !data.game) {
          return { ok: false, error: data.error || 'Could not save game.' };
        }
        await refreshSharedGames();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Server unreachable. Try saving to "Only this device".' };
      }
    },
    [localGames, refreshSharedGames]
  );

  const handleDeleteCustomGame = useCallback(
    async (game: CustomGameSummary) => {
      if (game.scope === 'local') {
        const next = localGames.filter((g) => g.id !== game.id);
        setLocalGames(next);
        try {
          localStorage.setItem(LOCAL_GAMES_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return;
      }
      try {
        await fetch(`/api/games/${encodeURIComponent(game.id)}`, { method: 'DELETE' });
        await refreshSharedGames();
      } catch {
        // ignore
      }
    },
    [localGames, refreshSharedGames]
  );

  const handleLoadFullGame = useCallback(async (game: CustomGameSummary): Promise<PlayableGame | null> => {
    if (game.scope === 'local') {
      return {
        id: game.id,
        kind: 'custom',
        scope: 'local',
        title: game.title,
        category: game.category,
        sourceType: game.sourceType,
        url: game.url,
        htmlContent: game.htmlContent,
      };
    }
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(game.id)}`);
      if (!res.ok) return null;
      const data = (await res.json()) as { game: CustomGameSummary };
      return {
        id: data.game.id,
        kind: 'custom',
        scope: 'shared',
        title: data.game.title,
        category: data.game.category,
        sourceType: data.game.sourceType,
        url: data.game.url,
        htmlContent: data.game.htmlContent,
      };
    } catch {
      return null;
    }
  }, []);

  const exportLocalGames = () => {
    const blob = new Blob([JSON.stringify(localGames, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexusarcadehub101-local-games.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importLocalGames = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '[]')) as CustomGameSummary[];
        if (!Array.isArray(parsed)) {
          setImportStatus('Invalid backup file.');
          return;
        }
        const cleaned = parsed
          .filter((item) => item && typeof item.title === 'string' && (item.sourceType === 'html' || item.sourceType === 'url'))
          .map((item) => ({
            ...item,
            id: `local-${crypto.randomUUID()}`,
            kind: 'custom' as const,
            scope: 'local' as const,
          }));
        const next = [...cleaned, ...localGames];
        localStorage.setItem(LOCAL_GAMES_KEY, JSON.stringify(next));
        setLocalGames(next);
        setImportStatus(`Imported ${cleaned.length} game${cleaned.length === 1 ? '' : 's'}.`);
      } catch {
        setImportStatus('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const allCustomGames = [...localGames, ...sharedGames];
  const shortcutLabel = formatPanicShortcut(settings.panic);

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'proxy', label: 'Proxy', icon: Globe },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavigate = (next: NavTab) => {
    setTab(next);
    if (next !== 'games') setActiveGame(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Top Bar — clean 3 zones, single line */}
      <header className="sticky top-0 z-30 h-14 px-5 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm flex items-center justify-between gap-8 shrink-0">
        <button
          onClick={() => handleNavigate('home')}
          className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
        >
          {settings.brandLabel || 'nexusarcadehub101'}
        </button>

        <nav className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                  active
                    ? 'text-[var(--text)] border-[var(--accent)]'
                    : 'text-[var(--text-muted)] border-transparent hover:text-[var(--text)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          onClick={() => triggerPanic(true)}
          title={`Hide screen (${shortcutLabel})`}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>Hide · {shortcutLabel}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 pb-16 md:pb-0">
        {tab === 'home' && (
          <HomeView
            settings={settings}
            customGames={allCustomGames}
            recentIds={recentIds}
            onNavigate={handleNavigate}
            onQuickSearch={(q) => {
              setProxyInitialQuery(q);
              setTab('proxy');
            }}
            onLaunchGame={(g) => {
              recordRecent(g.id);
              setActiveGame(g);
              setTab('games');
            }}
            onLoadFullGame={handleLoadFullGame}
          />
        )}

        {tab === 'games' && (
          <GamesHub
            settings={settings}
            customGames={allCustomGames}
            favorites={favorites}
            recentIds={recentIds}
            onToggleFavorite={toggleFavorite}
            onAddCustomGame={handleAddCustomGame}
            onDeleteCustomGame={handleDeleteCustomGame}
            onLoadFullGame={handleLoadFullGame}
            onRecordRecent={recordRecent}
            onPanic={() => triggerPanic(false)}
            activeGame={activeGame}
            setActiveGame={setActiveGame}
          />
        )}

        {tab === 'proxy' && (
          <ProxyView
            initialQuery={proxyInitialQuery}
            onClearInitialQuery={() => setProxyInitialQuery('')}
          />
        )}

        {tab === 'chat' && <ChatView />}

        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdate={updateSettings}
            onUpdatePanic={updatePanic}
            onTestPanic={() => triggerPanic(false)}
            onExportLocalGames={exportLocalGames}
            onImportLocalGames={importLocalGames}
            importStatus={importStatus}
          />
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 border-t border-[var(--border)] bg-[var(--surface)] grid grid-cols-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Instant Stealth Decoy Screen */}
      {decoyActive && (
        <DecoyScreen
          type={settings.panic.decoyType}
          shortcutLabel={shortcutLabel}
          onUnlock={() => setDecoyActive(false)}
        />
      )}
    </div>
  );
}
