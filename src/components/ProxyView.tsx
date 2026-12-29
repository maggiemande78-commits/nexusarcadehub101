import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PROXY_COVER_IMAGE } from '../lib/builtinGames';
import type { ProxyReaderResponse, ProxySearchResponse } from '../types';

interface HistoryEntry {
  kind: 'search' | 'page' | 'reader';
  value: string;
}

const BOOKMARKS = [
  { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page' },
  { label: 'DuckDuckGo Lite', url: 'https://lite.duckduckgo.com/lite/' },
  { label: 'MDN Docs', url: 'https://developer.mozilla.org/en-US/' },
  { label: 'Archive.org', url: 'https://archive.org' },
  { label: 'Hacker News', url: 'https://news.ycombinator.com' },
  { label: 'Project Gutenberg', url: 'https://www.gutenberg.org' },
];

const RECENT_KEY = 'relay_proxy_recent';

interface ProxyViewProps {
  initialQuery?: string;
  onClearInitialQuery?: () => void;
}

export function ProxyView({ initialQuery, onClearInitialQuery }: ProxyViewProps) {
  const [address, setAddress] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [histIdx, setHistIdx] = useState(-1);

  const [loading, setLoading] = useState(false);
  const [frameLoading, setFrameLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchData, setSearchData] = useState<ProxySearchResponse | null>(null);
  const [readerData, setReaderData] = useState<ProxyReaderResponse | null>(null);
  const [iframeKey, setIframeKey] = useState(0);

  const [recentQueries, setRecentQueries] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const currentEntry = histIdx >= 0 ? history[histIdx] : null;

  const pushEntry = (entry: HistoryEntry) => {
    setHistory((prev) => {
      const next = prev.slice(0, histIdx + 1);
      next.push(entry);
      return next;
    });
    setHistIdx((i) => i + 1);
  };

  const rememberQuery = (q: string) => {
    setRecentQueries((prev) => {
      const next = [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const executeSearch = async (query: string, record = true) => {
    const cleaned = query.trim();
    if (!cleaned) return;
    setAddress(cleaned);
    setError('');
    setLoading(true);
    setReaderData(null);
    if (record) pushEntry({ kind: 'search', value: cleaned });
    rememberQuery(cleaned);

    try {
      const res = await fetch(`/api/proxy/search?q=${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as ProxySearchResponse & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Search failed.');
        setSearchData(null);
      } else {
        setSearchData(data);
      }
    } catch {
      setError('Could not reach the search proxy.');
      setSearchData(null);
    } finally {
      setLoading(false);
    }
  };

  const openPage = (rawUrl: string, mode: 'page' | 'reader' = 'page', record = true) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setError('Only http:// and https:// URLs are supported.');
        return;
      }
      setAddress(parsed.toString());
      setError('');
      setSearchData(null);
      if (record) pushEntry({ kind: mode, value: parsed.toString() });

      if (mode === 'reader') {
        setFrameLoading(false);
        void loadReader(parsed.toString());
      } else {
        setReaderData(null);
        setFrameLoading(true);
        setIframeKey((k) => k + 1);
      }
    } catch {
      setError('Enter a valid URL or search term.');
    }
  };

  const loadReader = async (url: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/proxy/reader?url=${encodeURIComponent(url)}`);
      const data = (await res.json()) as ProxyReaderResponse & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Reader view is unavailable for this page.');
        setReaderData(null);
      } else {
        setReaderData(data);
      }
    } catch {
      setError('Unable to load reader view.');
      setReaderData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = address.trim();
    if (!raw) return;
    const looksLikeUrl =
      /^https?:\/\//i.test(raw) ||
      (!raw.includes(' ') && /\.[a-z]{2,}(\/|$)/i.test(raw));
    if (looksLikeUrl) {
      openPage(raw, 'page', true);
    } else {
      void executeSearch(raw, true);
    }
  };

  const goBack = () => {
    if (histIdx <= 0) return;
    const nextIdx = histIdx - 1;
    const entry = history[nextIdx];
    setHistIdx(nextIdx);
    if (entry.kind === 'search') void executeSearch(entry.value, false);
    else openPage(entry.value, entry.kind, false);
  };

  const goForward = () => {
    if (histIdx >= history.length - 1) return;
    const nextIdx = histIdx + 1;
    const entry = history[nextIdx];
    setHistIdx(nextIdx);
    if (entry.kind === 'search') void executeSearch(entry.value, false);
    else openPage(entry.value, entry.kind, false);
  };

  const goHome = () => {
    setAddress('');
    setSearchData(null);
    setReaderData(null);
    setError('');
    setHistIdx(-1);
    setHistory([]);
  };

  const reloadCurrent = () => {
    if (!currentEntry) return;
    if (currentEntry.kind === 'search') void executeSearch(currentEntry.value, false);
    else if (currentEntry.kind === 'reader') void loadReader(currentEntry.value);
    else setIframeKey((k) => k + 1);
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      void executeSearch(initialQuery, true);
      onClearInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const toggleReaderMode = () => {
    if (!currentEntry || currentEntry.kind === 'search') return;
    if (currentEntry.kind === 'page') {
      openPage(currentEntry.value, 'reader', true);
    } else {
      openPage(currentEntry.value, 'page', true);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[calc(100vh-57px)]">
      {/* Browser Address Toolbar */}
      <div className="flex items-center gap-2 px-4 sm:px-6 py-3 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={goBack}
            disabled={histIdx <= 0}
            title="Back"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={goForward}
            disabled={histIdx >= history.length - 1}
            title="Forward"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={reloadCurrent}
            disabled={!currentEntry}
            title="Reload"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-35 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={goHome}
            title="Proxy home"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Search with DuckDuckGo or enter any URL..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Go
          </button>
        </form>

        {currentEntry && currentEntry.kind !== 'search' && (
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              onClick={toggleReaderMode}
              title="Switch between Proxied Web and clean Reader View"
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                currentEntry.kind === 'reader'
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Reader
            </button>
            <a
              href={currentEntry.value}
              target="_blank"
              rel="noopener noreferrer"
              title="Open directly in new tab"
              className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        )}
      </div>

      {/* Main Viewport */}
      <div className="flex-1 min-h-0 flex flex-col">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            Fetching via DuckDuckGo proxy...
          </div>
        )}

        {!loading && error && (
          <div className="max-w-xl mx-auto mt-10 p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-center">
            <p className="text-sm font-medium text-[var(--danger)] mb-1">Unable to load request</p>
            <p className="text-xs text-[var(--text-muted)]">{error}</p>
          </div>
        )}

        {/* Home Start Screen */}
        {!loading && !currentEntry && (
          <div className="flex-1 overflow-y-auto px-6 py-12">
            <div className="max-w-2xl mx-auto">
              <div className="relative rounded-xl overflow-hidden border border-[var(--border)] mb-8 h-44">
                <img
                  src={PROXY_COVER_IMAGE}
                  alt="DuckDuckGo Web Proxy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20 flex flex-col justify-end p-6 text-white">
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                    DuckDuckGo Web Proxy
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-300 mt-1">
                    Private server-routed search, clean reader mode, and sandboxed page browsing.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="flex gap-2 mb-8">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Ask DuckDuckGo anything or paste a website URL..."
                    className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-3 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              <div>
                <h2 className="text-xs font-medium text-[var(--text-muted)] mb-3">Quick destinations</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {BOOKMARKS.map((bm) => (
                    <button
                      key={bm.url}
                      onClick={() => openPage(bm.url, 'page', true)}
                      className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] hover:bg-[var(--surface-hover)] transition-colors text-left cursor-pointer"
                    >
                      <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{bm.label}</div>
                        <div className="text-[11px] text-[var(--text-dim)] truncate">
                          {bm.url.replace(/^https?:\/\//, '').split('/')[0]}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {recentQueries.length > 0 && (
                <div className="mt-8 pt-6 border-t border-[var(--border)]">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-xs font-medium text-[var(--text-muted)]">Recent searches</h2>
                    <button
                      onClick={() => {
                        setRecentQueries([]);
                        localStorage.removeItem(RECENT_KEY);
                      }}
                      className="flex items-center gap-1 text-xs text-[var(--text-dim)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentQueries.map((rq) => (
                      <button
                        key={rq}
                        onClick={() => void executeSearch(rq, true)}
                        className="px-3 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {rq}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Search Results View */}
        {!loading && currentEntry?.kind === 'search' && searchData && (
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-baseline justify-between gap-4 pb-4 mb-5 border-b border-[var(--border)]">
                <p className="text-sm text-[var(--text-muted)]">
                  Results for <span className="text-[var(--text)] font-medium">{searchData.query}</span>
                  <span className="ml-2 text-xs text-[var(--text-dim)] tabular-nums">
                    ({searchData.results.length} found)
                  </span>
                </p>
                <button
                  onClick={() => openPage(searchData.fallbackUrl, 'page', true)}
                  className="text-xs text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Open full DuckDuckGo
                </button>
              </div>

              {searchData.instantAnswer && (
                <div className="mb-6 p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-[var(--accent)] font-medium mb-1">
                        Instant answer · {searchData.instantAnswer.source}
                      </div>
                      <h2 className="font-display text-lg font-semibold mb-2">
                        {searchData.instantAnswer.heading}
                      </h2>
                      <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                        {searchData.instantAnswer.text}
                      </p>
                      {searchData.instantAnswer.url && (
                        <div className="flex items-center gap-3 mt-3">
                          <button
                            onClick={() => openPage(searchData.instantAnswer!.url, 'reader', true)}
                            className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Read in clean view
                          </button>
                          <button
                            onClick={() => openPage(searchData.instantAnswer!.url, 'page', true)}
                            className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            Open via proxy
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {searchData.results.length === 0 ? (
                <div className="py-10 text-center rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  <p className="text-sm font-medium mb-1">DuckDuckGo returned no direct web snippets</p>
                  <p className="text-xs text-[var(--text-muted)] mb-4">
                    Some queries trigger rate limits on the HTML endpoint. You can try again or open DuckDuckGo Lite.
                  </p>
                  <button
                    onClick={() => openPage(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(searchData.query)}`, 'page', true)}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
                  >
                    Browse DuckDuckGo Lite
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {searchData.results.map((item) => (
                    <article key={item.url} className="py-4">
                      <button
                        onClick={() => openPage(item.url, 'page', true)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="text-xs text-[var(--text-dim)] truncate mb-0.5 font-mono">
                          {item.displayUrl}
                        </div>
                        <h3 className="text-base font-medium text-[var(--text)] group-hover:text-[var(--accent)] transition-colors">
                          {item.title}
                        </h3>
                      </button>
                      {item.snippet && (
                        <p className="text-sm text-[var(--text-muted)] mt-1 leading-relaxed">
                          {item.snippet}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-2">
                        <button
                          onClick={() => openPage(item.url, 'page', true)}
                          className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Open via proxy
                        </button>
                        <button
                          onClick={() => openPage(item.url, 'reader', true)}
                          className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          Reader view
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {searchData.relatedTopics.length > 0 && (
                <div className="mt-8 pt-6 border-t border-[var(--border)]">
                  <h3 className="text-xs font-medium text-[var(--text-muted)] mb-3">Related topics</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {searchData.relatedTopics.map((topic) => (
                      <button
                        key={topic.url}
                        onClick={() => openPage(topic.url, 'reader', true)}
                        className="p-3 text-left rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <p className="text-xs text-[var(--text)] line-clamp-2">{topic.text}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Reader Mode View */}
        {!loading && currentEntry?.kind === 'reader' && readerData && (
          <div className="flex-1 overflow-y-auto px-6 py-8">
            <article className="max-w-2xl mx-auto">
              <div className="text-xs font-mono text-[var(--accent)] mb-2">{readerData.domain}</div>
              <h1 className="font-display text-3xl font-semibold tracking-tight mb-3">{readerData.title}</h1>
              {readerData.description && (
                <p className="text-base text-[var(--text-muted)] pb-5 mb-6 border-b border-[var(--border)] leading-relaxed">
                  {readerData.description}
                </p>
              )}

              <div className="space-y-4">
                {readerData.blocks.map((block, i) => {
                  if (block.type === 'h1' || block.type === 'h2') {
                    return <h2 key={i} className="font-display text-xl font-semibold pt-3">{block.text}</h2>;
                  }
                  if (block.type === 'h3') {
                    return <h3 key={i} className="text-base font-semibold pt-2">{block.text}</h3>;
                  }
                  if (block.type === 'li') {
                    return <li key={i} className="text-sm text-[var(--text)] ml-5 leading-relaxed">{block.text}</li>;
                  }
                  if (block.type === 'quote') {
                    return (
                      <blockquote key={i} className="px-4 py-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text-muted)] italic">
                        {block.text}
                      </blockquote>
                    );
                  }
                  return <p key={i} className="text-sm text-[var(--text)] leading-relaxed">{block.text}</p>;
                })}
              </div>

              {readerData.links.length > 0 && (
                <div className="mt-10 pt-6 border-t border-[var(--border)]">
                  <h3 className="text-xs font-medium text-[var(--text-muted)] mb-3">Links on this page</h3>
                  <div className="flex flex-wrap gap-2">
                    {readerData.links.map((link) => (
                      <button
                        key={link.url}
                        onClick={() => openPage(link.url, 'reader', true)}
                        className="px-3 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] cursor-pointer truncate max-w-[260px]"
                      >
                        {link.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          </div>
        )}

        {/* Sandboxed Proxied Page View */}
        {!loading && currentEntry?.kind === 'page' && (
          <div className="relative flex-1 min-h-0 flex flex-col">
            {frameLoading && (
              <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-center gap-2 py-2.5 bg-[var(--surface)]/95 border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                Loading {currentEntry.value.replace(/^https?:\/\//, '').slice(0, 60)}...
              </div>
            )}
            <iframe
              key={`${iframeKey}-${currentEntry.value}`}
              title="Proxied Page"
              src={`/api/proxy/browse?url=${encodeURIComponent(currentEntry.value)}`}
              sandbox="allow-forms allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              onLoad={() => setFrameLoading(false)}
              className="w-full flex-1 min-h-[560px] border-0 bg-[var(--bg)]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
