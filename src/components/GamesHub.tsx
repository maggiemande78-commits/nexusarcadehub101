import {
  ArrowLeft,
  Code2,
  ExternalLink,
  EyeOff,
  FileUp,
  Grid2x2,
  Link2,
  List,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { BUILTIN_GAMES } from '../lib/builtinGames';
import type {
  CustomGameSummary,
  GameCategory,
  PlayableGame,
  StealthSettings,
} from '../types';
import { Game2048 } from './games/Game2048';
import { GameBreakout } from './games/GameBreakout';
import { GameMemory } from './games/GameMemory';
import { GameMinesweeper } from './games/GameMinesweeper';
import { GameSkyHop } from './games/GameSkyHop';
import { GameSnake } from './games/GameSnake';

interface GamesHubProps {
  settings: StealthSettings;
  customGames: CustomGameSummary[];
  favorites: string[];
  recentIds: string[];
  onToggleFavorite: (id: string) => void;
  onAddCustomGame: (payload: {
    title: string;
    category: string;
    description: string;
    sourceType: 'html' | 'url';
    url?: string;
    htmlContent?: string;
    accent: string;
    scope: 'shared' | 'local';
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteCustomGame: (game: CustomGameSummary) => Promise<void>;
  onLoadFullGame: (game: CustomGameSummary) => Promise<PlayableGame | null>;
  onRecordRecent: (id: string) => void;
  onPanic: () => void;
  activeGame: PlayableGame | null;
  setActiveGame: (g: PlayableGame | null) => void;
}

const CATEGORIES: GameCategory[] = ['All', 'Arcade', 'Puzzle', 'Action', 'Retro', 'Custom'];
const CUSTOM_ACCENTS = ['#e59a3a', '#2dd4a0', '#5ea1ff', '#ec7a44', '#e11d48', '#94a3b8'];

export function GamesHub({
  settings,
  customGames,
  favorites,
  onToggleFavorite,
  onAddCustomGame,
  onDeleteCustomGame,
  onLoadFullGame,
  onRecordRecent,
  onPanic,
  activeGame,
  setActiveGame,
}: GamesHubProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<GameCategory>('All');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(settings.lowKeyMode ? 'list' : 'grid');
  const [showAdd, setShowAdd] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playerKey, setPlayerKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  // Add Game Form State
  const [sourceMode, setSourceMode] = useState<'file' | 'code' | 'url'>('file');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('Custom');
  const [formDesc, setFormDesc] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formHtml, setFormHtml] = useState('');
  const [fileName, setFileName] = useState('');
  const [formAccent, setFormAccent] = useState('#e59a3a');
  const [formScope, setFormScope] = useState<'shared' | 'local'>('shared');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveView = settings.lowKeyMode ? 'list' : viewMode;

  const combinedList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const builtIns = BUILTIN_GAMES.map((g) => ({
      ...g,
      searchable: `${g.title} ${g.category} ${g.description}`.toLowerCase(),
    }));
    const customs = customGames.map((g) => ({
      ...g,
      searchable: `${g.title} ${g.category} ${g.description} ${g.url || ''}`.toLowerCase(),
    }));
    const all = [...customs, ...builtIns];
    return all.filter((item) => {
      if (onlyFavorites && !favorites.includes(item.id)) return false;
      if (category === 'Custom' && item.kind !== 'custom') return false;
      if (category !== 'All' && category !== 'Custom' && item.category !== category) return false;
      if (q && !item.searchable.includes(q)) return false;
      return true;
    });
  }, [category, customGames, favorites, onlyFavorites, search]);

  const openBuiltIn = (id: string, title: string, cat: string) => {
    onRecordRecent(id);
    setPlayerKey((k) => k + 1);
    setActiveGame({ id, kind: 'builtin', title, category: cat });
  };

  const openCustom = async (game: CustomGameSummary) => {
    setLoadingId(game.id);
    const full = await onLoadFullGame(game);
    setLoadingId(null);
    if (full) {
      onRecordRecent(game.id);
      setPlayerKey((k) => k + 1);
      setActiveGame(full);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.html') && !file.name.toLowerCase().endsWith('.htm')) {
      setFormError('Please select an .html or .htm file.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setFormError('File is larger than 2.5 MB. Try using a hosted URL link instead.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setFormHtml(content);
      setFileName(file.name);
      if (!formTitle.trim()) {
        setFormTitle(file.name.replace(/\.(html|htm)$/i, '').replace(/[-_]+/g, ' '));
      }
      setFormError('');
    };
    reader.readAsText(file);
  };

  const resetForm = () => {
    setFormTitle('');
    setFormCategory('Custom');
    setFormDesc('');
    setFormUrl('');
    setFormHtml('');
    setFileName('');
    setFormError('');
    setSaving(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formTitle.trim()) {
      setFormError('Enter a game title.');
      return;
    }

    if (sourceMode === 'url') {
      const cleaned = formUrl.trim();
      try {
        const candidate = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setFormError('URL must start with https:// or http://.');
          return;
        }
        setSaving(true);
        const res = await onAddCustomGame({
          title: formTitle.trim(),
          category: formCategory,
          description: formDesc.trim(),
          sourceType: 'url',
          url: parsed.toString(),
          accent: formAccent,
          scope: formScope,
        });
        setSaving(false);
        if (!res.ok) {
          setFormError(res.error || 'Could not save game.');
          return;
        }
        resetForm();
        setShowAdd(false);
        setCategory('All');
      } catch {
        setFormError('Please enter a valid web link.');
      }
      return;
    }

    if (!formHtml.trim()) {
      setFormError(sourceMode === 'file' ? 'Upload an .html game file first.' : 'Paste the HTML game code first.');
      return;
    }

    setSaving(true);
    const res = await onAddCustomGame({
      title: formTitle.trim(),
      category: formCategory,
      description: formDesc.trim(),
      sourceType: 'html',
      htmlContent: formHtml,
      accent: formAccent,
      scope: formScope,
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error || 'Could not save game.');
      return;
    }
    resetForm();
    setShowAdd(false);
    setCategory('All');
  };

  const toggleFullscreen = async () => {
    const el = playerContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fallback gracefully inside sandboxed iframe
      setIsFullscreen((v) => !v);
    }
  };

  // ---------- Active Game Player View ----------
  if (activeGame) {
    const isFav = favorites.includes(activeGame.id);
    return (
      <div
        ref={playerContainerRef}
        className={`flex flex-col bg-[var(--bg)] ${
          isFullscreen ? 'fixed inset-0 z-50' : 'h-full min-h-[calc(100vh-57px)]'
        }`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                setIsFullscreen(false);
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                setActiveGame(null);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to games
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">{activeGame.title}</h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                {activeGame.category} · {activeGame.kind === 'custom' ? (activeGame.sourceType === 'html' ? 'Uploaded HTML' : 'External link') : 'Built-in'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onToggleFavorite(activeGame.id)}
              title={isFav ? 'Remove favorite' : 'Add favorite'}
              className={`p-2 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer ${
                isFav ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Star className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
            </button>
            <button
              onClick={() => setPlayerKey((k) => k + 1)}
              title="Reload game"
              className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {activeGame.kind === 'custom' && activeGame.sourceType === 'url' && activeGame.url && (
              <a
                href={activeGame.url}
                target="_blank"
                rel="noopener noreferrer"
                title="Open direct link"
                className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <button
              onClick={toggleFullscreen}
              title="Toggle fullscreen"
              className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onPanic}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Hide
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[var(--bg)] flex items-stretch justify-center">
          {activeGame.kind === 'builtin' ? (
            <div key={playerKey} className="w-full h-full flex items-center justify-center overflow-auto">
              {activeGame.id === '2048' && <Game2048 soundEnabled={settings.soundEnabled} />}
              {activeGame.id === 'snake' && <GameSnake soundEnabled={settings.soundEnabled} />}
              {activeGame.id === 'breakout' && <GameBreakout soundEnabled={settings.soundEnabled} />}
              {activeGame.id === 'minesweeper' && <GameMinesweeper soundEnabled={settings.soundEnabled} />}
              {activeGame.id === 'skyhop' && <GameSkyHop soundEnabled={settings.soundEnabled} />}
              {activeGame.id === 'memory' && <GameMemory soundEnabled={settings.soundEnabled} />}
            </div>
          ) : activeGame.sourceType === 'html' ? (
            <iframe
              key={playerKey}
              title={activeGame.title}
              srcDoc={activeGame.htmlContent || ''}
              sandbox="allow-scripts allow-pointer-lock allow-forms allow-popups"
              referrerPolicy="no-referrer"
              className="w-full h-full min-h-[540px] border-0 bg-black"
            />
          ) : (
            <iframe
              key={playerKey}
              title={activeGame.title}
              src={activeGame.url}
              sandbox="allow-scripts allow-pointer-lock allow-forms allow-popups allow-same-origin"
              referrerPolicy="no-referrer"
              allow="fullscreen; gamepad"
              className="w-full h-full min-h-[540px] border-0 bg-black"
            />
          )}
        </div>
      </div>
    );
  }

  // ---------- Library View ----------
  return (
    <div className="max-w-[1160px] mx-auto px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border)]">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Games</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {customGames.length} custom · {BUILTIN_GAMES.length} built-in · upload any HTML file or paste a game link.
          </p>
        </div>

        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add HTML or link
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 py-5">
        <div className="flex items-center gap-1 p-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-x-auto max-w-full">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search games..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            onClick={() => setOnlyFavorites((v) => !v)}
            title="Favorites only"
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
              onlyFavorites
                ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Star className="w-3.5 h-3.5" fill={onlyFavorites ? 'currentColor' : 'none'} />
            Saved
          </button>

          {!settings.lowKeyMode && (
            <div className="flex items-center p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] shrink-0">
              <button
                onClick={() => setViewMode('grid')}
                title="Grid view"
                className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'grid' ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
              >
                <Grid2x2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                title="List view"
                className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'list' ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty Custom CTA when Custom tab selected */}
      {combinedList.length === 0 ? (
        <div className="py-16 px-6 text-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)]">
          <h3 className="font-display text-lg font-semibold mb-1">
            {category === 'Custom' ? 'No custom games added yet' : 'No matching games'}
          </h3>
          <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto mb-5">
            Upload a single-file .html game, paste raw HTML/JS code, or link directly to any browser game URL.
          </p>
          <button
            onClick={() => {
              setSearch('');
              setOnlyFavorites(false);
              if (category === 'Custom') setShowAdd(true);
              else setCategory('All');
            }}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
          >
            {category === 'Custom' ? 'Add your first game' : 'Reset filters'}
          </button>
        </div>
      ) : effectiveView === 'list' ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden divide-y divide-[var(--border)]">
          {combinedList.map((item) => {
            const isFav = favorites.includes(item.id);
            const isCustom = item.kind === 'custom';
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--surface-hover)] transition-colors"
              >
                <button
                  onClick={() =>
                    item.kind === 'builtin'
                      ? openBuiltIn(item.id, item.title, item.category)
                      : openCustom(item)
                  }
                  className="flex-1 flex items-center gap-4 text-left min-w-0 cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.accent }}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{item.title}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {item.category} · {isCustom ? (item.sourceType === 'html' ? 'HTML file' : 'Web link') : 'Built-in'}
                      {item.description ? ` · ${item.description}` : ''}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onToggleFavorite(item.id)}
                    className={`p-1.5 rounded-md hover:bg-[var(--surface-2)] cursor-pointer ${isFav ? 'text-[var(--accent)]' : 'text-[var(--text-dim)]'}`}
                    aria-label="Favorite"
                  >
                    <Star className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                  {isCustom && (
                    <button
                      onClick={() => onDeleteCustomGame(item)}
                      className="p-1.5 rounded-md text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                      aria-label="Delete game"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() =>
                      item.kind === 'builtin'
                        ? openBuiltIn(item.id, item.title, item.category)
                        : openCustom(item)
                    }
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                  >
                    {loadingId === item.id ? 'Loading...' : 'Play'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {combinedList.map((item) => {
            const isFav = favorites.includes(item.id);
            const isCustom = item.kind === 'custom';
            const coverImg = item.kind === 'builtin' ? item.coverImage : undefined;

            return (
              <div
                key={item.id}
                className="group flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--border-strong)] transition-colors"
              >
                {!settings.hideThumbnails && (
                  <button
                    onClick={() =>
                      item.kind === 'builtin'
                        ? openBuiltIn(item.id, item.title, item.category)
                        : openCustom(item)
                    }
                    className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-2)] text-left cursor-pointer"
                  >
                    {coverImg ? (
                      <img
                        src={coverImg}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex flex-col items-start justify-end p-5"
                        style={{
                          background: `radial-gradient(circle at 80% 20%, ${item.accent}33 0%, transparent 60%), linear-gradient(145deg, var(--surface-2), var(--bg))`,
                        }}
                      >
                        <div className="font-display text-2xl font-semibold tracking-tight opacity-90">
                          {item.title}
                        </div>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {loadingId === item.id ? 'Loading' : 'Play now'}
                      </span>
                    </div>
                  </button>
                )}

                <div className="flex flex-col flex-1 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold truncate">{item.title}</h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {item.category} · {isCustom ? (item.sourceType === 'html' ? 'HTML upload' : 'Link') : 'Built-in'}
                        {isCustom && item.scope === 'local' ? ' · Local' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onToggleFavorite(item.id)}
                        className={`p-1.5 rounded-md hover:bg-[var(--surface-2)] cursor-pointer ${isFav ? 'text-[var(--accent)]' : 'text-[var(--text-dim)]'}`}
                        aria-label="Favorite"
                      >
                        <Star className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                      {isCustom && (
                        <button
                          onClick={() => onDeleteCustomGame(item)}
                          className="p-1.5 rounded-md text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-2 mb-4 flex-1 leading-relaxed">
                    {item.description || (isCustom && item.url ? item.url : 'Custom game ready to launch inside a sandboxed player.')}
                  </p>
                  <button
                    onClick={() =>
                      item.kind === 'builtin'
                        ? openBuiltIn(item.id, item.title, item.category)
                        : openCustom(item)
                    }
                    className="w-full py-2 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    {loadingId === item.id ? 'Loading...' : 'Launch game'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Game Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
              <div>
                <h2 className="font-display text-lg font-semibold">Add a game</h2>
                <p className="text-xs text-[var(--text-muted)]">Upload an HTML file, paste HTML code, or add a link.</p>
              </div>
              <button
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
              {/* Source Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                {[
                  { id: 'file' as const, label: 'HTML file', icon: FileUp },
                  { id: 'code' as const, label: 'Paste HTML', icon: Code2 },
                  { id: 'url' as const, label: 'Game link', icon: Link2 },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      type="button"
                      key={tab.id}
                      onClick={() => {
                        setSourceMode(tab.id);
                        setFormError('');
                      }}
                      className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        sourceMode === tab.id
                          ? 'bg-[var(--surface-2)] text-[var(--text)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {sourceMode === 'file' && (
                <label className="flex flex-col items-center justify-center p-6 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg)] hover:border-[var(--accent)] transition-colors cursor-pointer text-center">
                  <FileUp className="w-6 h-6 text-[var(--accent)] mb-2" />
                  <span className="text-sm font-medium">
                    {fileName || 'Choose an .html game file'}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] mt-1">
                    {fileName ? `${(new Blob([formHtml]).size / 1024).toFixed(1)} KB loaded · click to replace` : 'Single-file HTML5 games up to 2.5 MB'}
                  </span>
                  <input type="file" accept=".html,.htm,text/html" onChange={handleFileUpload} className="sr-only" />
                </label>
              )}

              {sourceMode === 'code' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">HTML code</label>
                  <textarea
                    value={formHtml}
                    onChange={(e) => setFormHtml(e.target.value)}
                    rows={6}
                    placeholder="<!doctype html><html><body>...</body></html>"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {sourceMode === 'url' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">Game URL</label>
                  <input
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://example.com/game"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">Title</label>
                  <input
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    maxLength={60}
                    placeholder="e.g. Slope, Drift Boss..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    <option value="Custom">Custom</option>
                    <option value="Arcade">Arcade</option>
                    <option value="Action">Action</option>
                    <option value="Puzzle">Puzzle</option>
                    <option value="Retro">Retro</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">Description (optional)</label>
                <input
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  maxLength={240}
                  placeholder="Short note or controls reminder"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[var(--text-muted)] mb-1.5">Card color</div>
                  <div className="flex items-center gap-2">
                    {CUSTOM_ACCENTS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setFormAccent(hex)}
                        aria-label={`Color ${hex}`}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          formAccent === hex ? 'scale-110 ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]' : ''
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[var(--text-muted)] mb-1.5">Save location</div>
                  <div className="flex items-center p-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                    <button
                      type="button"
                      onClick={() => setFormScope('shared')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${formScope === 'shared' ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
                    >
                      Shared library
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormScope('local')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${formScope === 'local' ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
                    >
                      Only this device
                    </button>
                  </div>
                </div>
              </div>

              {formError && (
                <p className="text-xs text-[var(--danger)]">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save game'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
