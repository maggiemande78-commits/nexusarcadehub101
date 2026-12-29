import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import express, { type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Data persistence directory (confined safely inside project root)
const DATA_DIR = path.resolve(__dirname, 'data');
const CHAT_FILE = path.join(DATA_DIR, 'chat.json');
const GAMES_FILE = path.join(DATA_DIR, 'games.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ---------- Types ----------
interface ChatMessage {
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

interface ChatStore {
  rooms: string[];
  messages: Record<string, ChatMessage[]>;
}

interface CustomGameRecord {
  id: string;
  title: string;
  category: string;
  description: string;
  sourceType: 'html' | 'url';
  url?: string;
  htmlContent?: string;
  accent: string;
  author: string;
  createdAt: number;
}

interface PresenceMember {
  clientId: string;
  name: string;
  color: string;
  room: string;
}

// ---------- Safe File Persistence ----------
const DEFAULT_ROOMS = ['general', 'games', 'study', 'requests'];
const MAX_MESSAGES_PER_ROOM = 200;
const MAX_ROOMS = 24;
const MAX_GAMES = 200;
const MAX_HTML_BYTES = 2.5 * 1024 * 1024; // 2.5 MB

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

const chatStore: ChatStore = readJsonFile<ChatStore>(CHAT_FILE, {
  rooms: [...DEFAULT_ROOMS],
  messages: {
    general: [],
    games: [],
    study: [],
    requests: [],
  },
});

// Ensure default rooms always exist
for (const r of DEFAULT_ROOMS) {
  if (!chatStore.rooms.includes(r)) chatStore.rooms.push(r);
  if (!chatStore.messages[r]) chatStore.messages[r] = [];
}

let customGames: CustomGameRecord[] = readJsonFile<CustomGameRecord[]>(GAMES_FILE, []);

let chatSaveTimer: NodeJS.Timeout | null = null;
function scheduleChatSave(): void {
  if (chatSaveTimer) clearTimeout(chatSaveTimer);
  chatSaveTimer = setTimeout(() => {
    try {
      writeJsonAtomic(CHAT_FILE, chatStore);
    } catch {
      // ignore transient fs errors
    }
  }, 400);
}

function saveGamesNow(): void {
  try {
    writeJsonAtomic(GAMES_FILE, customGames);
  } catch {
    // ignore transient fs errors
  }
}

// ---------- Security Helpers ----------
function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function sanitizeRoomSlug(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
}

function sanitizeHexColor(value: unknown, fallback = '#e59a3a'): string {
  if (typeof value !== 'string') return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function isPrivateIpAddress(ip: string): boolean {
  const normalized = ip.toLowerCase();

  // IPv4-mapped IPv6 address (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith('::ffff:')) {
    const v4Part = normalized.slice(7);
    if (net.isIPv4(v4Part)) return isPrivateIpAddress(v4Part);
  }

  const family = net.isIP(normalized);
  if (family === 4) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 0 && parts[2] === 0) return true;
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (family === 6) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true; // link-local fe80::/10
    if (normalized.startsWith('ff')) return true; // multicast
    return false;
  }

  return true;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Requests to local or internal hosts are blocked.');
  }

  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error('Requests to private network addresses are blocked.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      throw new Error('Could not resolve host.');
    }
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        throw new Error('Resolved address points to a restricted network.');
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'DNS resolution failed.';
    if (msg.includes('restricted') || msg.includes('blocked')) throw err;
    throw new Error('Could not resolve website address.');
  }

  return parsed;
}

const PROXY_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function safeFetchWithRedirects(
  initialUrl: string,
  opts: { timeoutMs?: number; maxBytes?: number; accept?: string } = {}
): Promise<{ response: globalThis.Response; finalUrl: string; body: Buffer }> {
  const timeoutMs = opts.timeoutMs ?? 12000;
  const maxBytes = opts.maxBytes ?? 5 * 1024 * 1024;
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: globalThis.Response;
    try {
      res = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': PROXY_USER_AGENT,
          Accept: opts.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Redirect without destination.');
      }
      currentUrl = new URL(location, safeUrl.toString()).toString();
      continue;
    }

    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > maxBytes) {
      throw new Error('Page exceeds maximum allowed size.');
    }

    const reader = res.body?.getReader();
    if (!reader) {
      return { response: res, finalUrl: safeUrl.toString(), body: Buffer.alloc(0) };
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error('Response exceeded maximum allowed size.');
        }
        chunks.push(value);
      }
    }

    return {
      response: res,
      finalUrl: safeUrl.toString(),
      body: Buffer.concat(chunks),
    };
  }

  throw new Error('Too many redirects.');
}

function decodeDuckDuckGoUrl(rawHref: string): string {
  if (!rawHref) return '';
  try {
    const normalized = rawHref.startsWith('//') ? `https:${rawHref}` : rawHref;
    const parsed = new URL(normalized, 'https://duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    if (uddg) {
      const decoded = decodeURIComponent(uddg);
      if (/^https?:\/\//i.test(decoded)) return decoded;
    }
    if (/^https?:\/\//i.test(parsed.toString()) && !parsed.hostname.includes('duckduckgo.com')) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function rewriteRelativeUrl(value: string, baseUrl: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:')) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

// ---------- Express App ----------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ---------- Custom Games REST API ----------
const gamesJsonParser = express.json({ limit: '4mb' });

app.get('/api/games', (_req: Request, res: Response) => {
  const summary = customGames.map(({ htmlContent, ...rest }) => ({
    ...rest,
    sizeBytes: htmlContent ? Buffer.byteLength(htmlContent, 'utf8') : 0,
  }));
  res.json({ games: summary });
});

app.get('/api/games/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const found = customGames.find((g) => g.id === id);
  if (!found) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }
  res.json({ game: found });
});

app.post('/api/games', gamesJsonParser, (req: Request, res: Response) => {
  if (customGames.length >= MAX_GAMES) {
    res.status(400).json({ error: 'Library limit reached (200 shared games).' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const title = sanitizeText(body.title, 60);
  const category = sanitizeText(body.category, 24) || 'Custom';
  const description = sanitizeText(body.description, 240);
  const author = sanitizeText(body.author, 28) || 'Student';
  const accent = sanitizeHexColor(body.accent, '#e59a3a');
  const sourceType = body.sourceType === 'html' ? 'html' : body.sourceType === 'url' ? 'url' : null;

  if (!title) {
    res.status(400).json({ error: 'Please provide a game title.' });
    return;
  }
  if (!sourceType) {
    res.status(400).json({ error: 'Choose either an HTML file/code or a URL link.' });
    return;
  }

  const record: CustomGameRecord = {
    id: crypto.randomUUID(),
    title,
    category,
    description,
    sourceType,
    accent,
    author,
    createdAt: Date.now(),
  };

  if (sourceType === 'url') {
    const rawUrl = sanitizeText(body.url, 2048);
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        res.status(400).json({ error: 'Game link must start with https:// or http://.' });
        return;
      }
      record.url = parsed.toString();
    } catch {
      res.status(400).json({ error: 'Please enter a valid game URL.' });
      return;
    }
  } else {
    const html = typeof body.htmlContent === 'string' ? body.htmlContent : '';
    if (!html.trim()) {
      res.status(400).json({ error: 'HTML content cannot be empty.' });
      return;
    }
    if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) {
      res.status(400).json({ error: 'HTML file is too large (max 2.5 MB for shared library).' });
      return;
    }
    record.htmlContent = html;
  }

  customGames.unshift(record);
  saveGamesNow();

  const { htmlContent, ...summary } = record;
  res.status(201).json({
    game: {
      ...summary,
      sizeBytes: htmlContent ? Buffer.byteLength(htmlContent, 'utf8') : 0,
    },
  });
});

app.delete('/api/games/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const idx = customGames.findIndex((g) => g.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }
  customGames.splice(idx, 1);
  saveGamesNow();
  res.json({ ok: true });
});

// ---------- Chat Initial REST Snapshot ----------
app.get('/api/chat/state', (_req: Request, res: Response) => {
  res.json({
    rooms: chatStore.rooms,
    counts: Object.fromEntries(
      chatStore.rooms.map((r) => [r, presenceCountForRoom(r)])
    ),
  });
});

// ---------- DuckDuckGo Search Proxy ----------
app.get('/api/proxy/search', async (req: Request, res: Response) => {
  const q = sanitizeText(req.query.q, 300);
  if (!q) {
    res.status(400).json({ error: 'Enter a search query.' });
    return;
  }

  const results: Array<{
    title: string;
    url: string;
    displayUrl: string;
    snippet: string;
  }> = [];

  let instantAnswer: {
    heading: string;
    text: string;
    source: string;
    url: string;
    image?: string;
  } | null = null;

  const relatedTopics: Array<{ text: string; url: string }> = [];

  // 1) Fetch DuckDuckGo Instant Answer API in parallel
  const instantPromise = (async () => {
    try {
      const apiUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;
      const { body } = await safeFetchWithRedirects(apiUrl, {
        timeoutMs: 6000,
        maxBytes: 512 * 1024,
        accept: 'application/json',
      });
      const json = JSON.parse(body.toString('utf8')) as {
        Heading?: string;
        AbstractText?: string;
        AbstractSource?: string;
        AbstractURL?: string;
        Answer?: string;
        Image?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };

      const text = json.AbstractText || json.Answer || '';
      if (text) {
        instantAnswer = {
          heading: json.Heading || q,
          text,
          source: json.AbstractSource || 'DuckDuckGo',
          url: json.AbstractURL && /^https?:\/\//i.test(json.AbstractURL) ? json.AbstractURL : '',
          image:
            json.Image && json.Image.startsWith('/')
              ? `https://duckduckgo.com${json.Image}`
              : json.Image && /^https?:\/\//i.test(json.Image)
                ? json.Image
                : undefined,
        };
      }

      if (Array.isArray(json.RelatedTopics)) {
        for (const topic of json.RelatedTopics.slice(0, 6)) {
          if (topic?.Text && topic?.FirstURL && /^https?:\/\//i.test(topic.FirstURL)) {
            relatedTopics.push({ text: topic.Text, url: topic.FirstURL });
          }
        }
      }
    } catch {
      // Non-fatal: instant answer is optional
    }
  })();

  // 2) Fetch DuckDuckGo HTML results
  const htmlPromise = (async () => {
    try {
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
      const { body } = await safeFetchWithRedirects(ddgUrl, {
        timeoutMs: 9000,
        maxBytes: 2 * 1024 * 1024,
      });
      const $ = cheerio.load(body.toString('utf8'));
      $('.result').each((_i, el) => {
        if (results.length >= 20) return;
        const anchor = $(el).find('a.result__a').first();
        const title = anchor.text().trim();
        const rawHref = anchor.attr('href') || '';
        const targetUrl = decodeDuckDuckGoUrl(rawHref);
        if (!title || !targetUrl) return;
        const snippet = $(el).find('.result__snippet').first().text().trim();
        let displayUrl = targetUrl;
        try {
          const parsed = new URL(targetUrl);
          displayUrl = `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}`.slice(0, 72);
        } catch {
          // keep targetUrl
        }
        if (!results.some((r) => r.url === targetUrl)) {
          results.push({ title, url: targetUrl, displayUrl, snippet });
        }
      });
    } catch {
      // Will fall back to Lite below
    }

    // Fallback to DuckDuckGo Lite if HTML returned empty
    if (results.length === 0) {
      try {
        const liteUrl = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(q)}`;
        const { body } = await safeFetchWithRedirects(liteUrl, {
          timeoutMs: 9000,
          maxBytes: 1.5 * 1024 * 1024,
        });
        const $ = cheerio.load(body.toString('utf8'));
        $('a.result-link').each((_i, el) => {
          if (results.length >= 20) return;
          const title = $(el).text().trim();
          const rawHref = $(el).attr('href') || '';
          const targetUrl = decodeDuckDuckGoUrl(rawHref);
          if (!title || !targetUrl) return;
          const row = $(el).closest('tr');
          const snippet = row.next('tr').find('.result-snippet').text().trim();
          let displayUrl = targetUrl;
          try {
            const parsed = new URL(targetUrl);
            displayUrl = `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}`.slice(0, 72);
          } catch {
            // keep
          }
          if (!results.some((r) => r.url === targetUrl)) {
            results.push({ title, url: targetUrl, displayUrl, snippet });
          }
        });
      } catch {
        // Return whatever instant answer / related topics we gathered
      }
    }
  })();

  await Promise.all([instantPromise, htmlPromise]);

  res.json({
    query: q,
    instantAnswer,
    results,
    relatedTopics,
    fallbackUrl: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  });
});

// ---------- DuckDuckGo / Web Reader & Rewriting Proxy ----------
app.get('/api/proxy/reader', async (req: Request, res: Response) => {
  const rawUrl = sanitizeText(req.query.url, 2048);
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing URL parameter.' });
    return;
  }

  try {
    const { response, finalUrl, body } = await safeFetchWithRedirects(rawUrl, {
      timeoutMs: 12000,
      maxBytes: 4 * 1024 * 1024,
    });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      res.status(400).json({ error: 'This address does not return a readable web page.' });
      return;
    }

    const $ = cheerio.load(body.toString('utf8'));
    $('script, style, noscript, iframe, svg, nav, footer, aside, form, button').remove();

    const title =
      $('meta[property="og:title"]').attr('content')?.trim() ||
      $('h1').first().text().trim() ||
      $('title').first().text().trim() ||
      new URL(finalUrl).hostname;

    const description =
      $('meta[name="description"]').attr('content')?.trim() ||
      $('meta[property="og:description"]').attr('content')?.trim() ||
      '';

    const root = $('article').first().length
      ? $('article').first()
      : $('main').first().length
        ? $('main').first()
        : $('body');

    const blocks: Array<{ type: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'quote'; text: string }> = [];
    root.find('h1, h2, h3, p, li, blockquote').each((_i, el) => {
      if (blocks.length >= 160) return;
      const tag = (el as { tagName?: string }).tagName?.toLowerCase() || 'p';
      const text = $(el).text().replace(/\s+/g, ' ').trim();
      if (!text || text.length < 3) return;
      if (blocks.length > 0 && blocks[blocks.length - 1].text === text) return;
      const type =
        tag === 'h1' ? 'h1' : tag === 'h2' ? 'h2' : tag === 'h3' ? 'h3' : tag === 'li' ? 'li' : tag === 'blockquote' ? 'quote' : 'p';
      blocks.push({ type, text: text.slice(0, 2000) });
    });

    const links: Array<{ text: string; url: string }> = [];
    root.find('a[href]').each((_i, el) => {
      if (links.length >= 25) return;
      const text = $(el).text().replace(/\s+/g, ' ').trim();
      const abs = rewriteRelativeUrl($(el).attr('href') || '', finalUrl);
      if (text && text.length >= 2 && text.length <= 80 && abs && !links.some((l) => l.url === abs)) {
        links.push({ text, url: abs });
      }
    });

    res.json({
      url: finalUrl,
      domain: new URL(finalUrl).hostname,
      title: title.slice(0, 160),
      description: description.slice(0, 320),
      blocks,
      links,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch page.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/proxy/asset', async (req: Request, res: Response) => {
  const rawUrl = sanitizeText(req.query.url, 2048);
  if (!rawUrl) {
    res.status(400).send('Missing url');
    return;
  }

  try {
    const { response, body } = await safeFetchWithRedirects(rawUrl, {
      timeoutMs: 10000,
      maxBytes: 4 * 1024 * 1024,
      accept: 'image/*,text/css,font/*,*/*;q=0.5',
    });

    const rawType = (response.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const allowed =
      rawType.startsWith('image/') ||
      rawType === 'text/css' ||
      rawType.startsWith('font/') ||
      rawType === 'application/font-woff' ||
      rawType === 'application/font-woff2';

    if (!allowed) {
      res.status(415).send('Unsupported asset type');
      return;
    }

    res.setHeader('Content-Type', rawType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (rawType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(body);
  } catch {
    res.status(502).send('Asset unavailable');
  }
});

function unwrapSearchRedirect(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.toLowerCase().includes('duckduckgo.com')) {
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) {
        const decoded = decodeURIComponent(uddg);
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
  } catch {
    // keep rawUrl
  }
  return rawUrl;
}

function escapeHtml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderProxyNoticeCard(params: {
  title: string;
  message: string;
  targetUrl?: string;
  showReader?: boolean;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safeMsg = escapeHtml(params.message);
  const safeUrl = params.targetUrl && /^https?:\/\//i.test(params.targetUrl) ? params.targetUrl : '';
  const readerBtn =
    safeUrl && params.showReader
      ? `<a href="/api/proxy/browse?url=${encodeURIComponent(safeUrl)}&amp;mode=text" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#262b35;color:#f1f3f5;text-decoration:none;font-size:13px;font-weight:500;border:1px solid #373e4c;">Try text view</a>`
      : '';
  const directBtn = safeUrl
    ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#e59a3a;color:#141008;text-decoration:none;font-size:13px;font-weight:600;">Open site directly</a>`
    : '';

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0d0f13;color:#f1f3f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;box-sizing:border-box;"><div style="max-width:460px;width:100%;background:#15181e;border:1px solid #272c36;border-radius:14px;padding:28px;text-align:center;"><h2 style="margin:0 0 10px;font-size:20px;font-weight:600;">${safeTitle}</h2><p style="margin:0 0 22px;color:#98a0ad;font-size:14px;line-height:1.55;">${safeMsg}</p><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;">${directBtn}${readerBtn}</div></div></body></html>`;
}

app.get('/api/proxy/browse', async (req: Request, res: Response) => {
  const rawInput = sanitizeText(req.query.url, 2048);
  const textOnlyMode = req.query.mode === 'text';
  if (!rawInput) {
    res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8').send(
      renderProxyNoticeCard({
        title: 'Missing link',
        message: 'Enter a website URL or search with DuckDuckGo to open a page.',
      })
    );
    return;
  }

  // Forward extra query parameters (e.g. from proxied GET search forms)
  let targetUrl = unwrapSearchRedirect(rawInput);
  try {
    const parsedTarget = new URL(targetUrl);
    for (const [key, val] of Object.entries(req.query)) {
      if (key === 'url' || key === 'mode') continue;
      if (typeof val === 'string') {
        parsedTarget.searchParams.set(key, val);
      }
    }
    targetUrl = unwrapSearchRedirect(parsedTarget.toString());
  } catch {
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(
      renderProxyNoticeCard({
        title: 'Invalid URL',
        message: 'That link does not appear to be a valid web address.',
      })
    );
    return;
  }

  // Derive validated request origin for CSP inside sandboxed iframe
  const rawProto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim().toLowerCase();
  const safeProto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  const rawHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d+)?$/.test(rawHost) ? rawHost : '';
  const originSrc = safeHost ? `${safeProto}://${safeHost}` : 'https: http:';

  const applyProxyHeaders = () => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; img-src ${originSrc} data:; style-src ${originSrc} 'unsafe-inline'; font-src ${originSrc} data:; form-action ${originSrc};`
    );
    res.removeHeader('X-Frame-Options');
  };

  try {
    let finalUrl = targetUrl;
    let body: Buffer = Buffer.alloc(0);
    let response: globalThis.Response | null = null;

    // Follow HTTP redirects and <meta http-equiv="refresh"> redirects (up to 3 meta hops)
    for (let metaHop = 0; metaHop < 3; metaHop++) {
      const fetched = await safeFetchWithRedirects(finalUrl, {
        timeoutMs: 12000,
        maxBytes: 5 * 1024 * 1024,
      });
      response = fetched.response;
      finalUrl = fetched.finalUrl;
      body = fetched.body;

      const ct = (response.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html') && !ct.includes('application/xhtml')) break;

      const probe = cheerio.load(body.toString('utf8'));
      const refreshContent = probe('meta[http-equiv="refresh" i]').first().attr('content') || '';
      const match = refreshContent.match(/url\s*=\s*['"]?([^'";]+)['"]?/i);
      if (match && match[1]) {
        const nextUrl = rewriteRelativeUrl(match[1].trim(), finalUrl);
        if (nextUrl && nextUrl !== finalUrl) {
          finalUrl = unwrapSearchRedirect(nextUrl);
          continue;
        }
      }
      break;
    }

    if (!response) {
      applyProxyHeaders();
      res.status(200).send(
        renderProxyNoticeCard({
          title: 'Could not reach site',
          message: 'The server did not return a response for that address.',
          targetUrl,
        })
      );
      return;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const htmlRaw = body.toString('utf8');

    // Friendly error card when target site blocks server requests (403/429/etc.)
    if (response.status >= 400) {
      applyProxyHeaders();
      res.status(200).send(
        renderProxyNoticeCard({
          title: `Site returned ${response.status}`,
          message:
            response.status === 403 || response.status === 429
              ? 'This website blocks automated proxy requests. You can open it directly in a new tab instead.'
              : 'The website could not load that page through the proxy.',
          targetUrl: finalUrl,
        })
      );
      return;
    }

    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(htmlRaw.slice(0, 200_000));
      return;
    }

    const $ = cheerio.load(htmlRaw);
    const pageTitle = $('title').first().text().trim();
    const scriptCount = $('script').length;

    // Detect Cloudflare / bot verification walls
    const lowerHtml = htmlRaw.slice(0, 12000).toLowerCase();
    const isBotWall =
      /just a moment|checking your browser|cf-browser-verification|attention required|verify you are human/i.test(
        pageTitle
      ) ||
      lowerHtml.includes('challenge-platform') ||
      lowerHtml.includes('cf_chl_opt');

    if (isBotWall) {
      applyProxyHeaders();
      res.status(200).send(
        renderProxyNoticeCard({
          title: 'Site requires browser verification',
          message: `${new URL(finalUrl).hostname} uses a bot check that cannot run inside a stripped web proxy. Open it directly in a new tab to view it.`,
          targetUrl: finalUrl,
        })
      );
      return;
    }

    // Text-only clean article view when user requests it from a notice card
    if (textOnlyMode) {
      $('script, style, noscript, iframe, svg, nav, footer, aside, form, button').remove();
      const heading = $('h1').first().text().trim() || pageTitle || new URL(finalUrl).hostname;
      const items: string[] = [];
      ($('article').first().length ? $('article').first() : $('main').first().length ? $('main').first() : $('body'))
        .find('h2, h3, p, li, blockquote')
        .each((_i, el) => {
          if (items.length >= 140) return;
          const t = $(el).text().replace(/\s+/g, ' ').trim();
          if (t.length > 2) items.push(`<p style="margin:0 0 14px;line-height:1.65;">${escapeHtml(t)}</p>`);
        });
      applyProxyHeaders();
      res.status(200).send(
        `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head><body style="margin:0;background:#0d0f13;color:#e5e7eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:32px 20px;"><main style="max-width:700px;margin:0 auto;"><div style="font-size:12px;color:#e59a3a;margin-bottom:8px;">${escapeHtml(new URL(finalUrl).hostname)}</div><h1 style="font-size:26px;line-height:1.25;margin:0 0 24px;">${escapeHtml(heading)}</h1>${items.join('') || '<p style="color:#9ca3af;">No readable article text found on this page.</p>'}</main></body></html>`
      );
      return;
    }

    // Strip active scripts & meta redirects for safe sandboxed proxying
    $('script, meta[http-equiv="refresh"], meta[http-equiv="Content-Security-Policy"], base').remove();

    // Check if the page is an empty JavaScript SPA shell (like YouTube / web apps / HTML5 games)
    const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
    if (bodyText.length < 80 && scriptCount > 0) {
      applyProxyHeaders();
      res.status(200).send(
        renderProxyNoticeCard({
          title: pageTitle || new URL(finalUrl).hostname,
          message:
            'This site requires live browser JavaScript to render its page, so it cannot be displayed inside the static proxy viewer. Try opening it directly in a new tab.',
          targetUrl: finalUrl,
        })
      );
      return;
    }

    // Rewrite links to stay inside the proxy viewer and unwrap DDG redirects
    $('a[href]').each((_i, el) => {
      const abs = rewriteRelativeUrl($(el).attr('href') || '', finalUrl);
      if (abs) {
        const cleanTarget = unwrapSearchRedirect(abs);
        $(el).attr('href', `/api/proxy/browse?url=${encodeURIComponent(cleanTarget)}`);
        $(el).removeAttr('target');
      } else {
        $(el).attr('href', '#');
      }
    });

    // Rewrite images (including common lazy-loaded data-src images) through asset proxy
    $('img').each((_i, el) => {
      const curSrc = $(el).attr('src') || '';
      const lazySrc = $(el).attr('data-src') || $(el).attr('data-original') || '';
      const chosen = (!curSrc || curSrc.startsWith('data:image/svg')) && lazySrc ? lazySrc : curSrc;
      const abs = rewriteRelativeUrl(chosen, finalUrl);
      if (abs) {
        $(el).attr('src', `/api/proxy/asset?url=${encodeURIComponent(abs)}`);
        $(el).attr('referrerpolicy', 'no-referrer');
      }
    });
    $('img[srcset]').removeAttr('srcset');
    $('source[srcset]').removeAttr('srcset');

    // Rewrite stylesheets through asset proxy
    $('link[rel="stylesheet"][href]').each((_i, el) => {
      const abs = rewriteRelativeUrl($(el).attr('href') || '', finalUrl);
      if (abs) {
        $(el).attr('href', `/api/proxy/asset?url=${encodeURIComponent(abs)}`);
      }
    });

    // Rewrite forms to submit GET queries cleanly via proxy (e.g. DuckDuckGo/Wiki forms)
    $('form').each((_i, el) => {
      const actionAttr = $(el).attr('action') || finalUrl;
      const abs = rewriteRelativeUrl(actionAttr, finalUrl) || finalUrl;
      $(el).attr('action', '/api/proxy/browse');
      $(el).attr('method', 'get');
      $(el).removeAttr('target');
      $(el).prepend(`<input type="hidden" name="url" value="${escapeHtml(unwrapSearchRedirect(abs))}" />`);
    });

    // Remove favicon links that may trigger extra cross-origin errors
    $('link[rel="shortcut icon"], link[rel="icon"]').remove();

    // Inject subtle readable fallback styling so stripped pages remain crisp
    $('head').append(
      `<style>
        html, body { max-width: 100%; overflow-x: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; line-height: 1.55; }
        img { max-width: 100%; height: auto; }
        pre, code { white-space: pre-wrap; word-break: break-word; }
      </style>`
    );

    // Strip any inline event handlers (onclick, onerror, etc.)
    $('*').each((_i, el) => {
      const attribs = (el as { attribs?: Record<string, string> }).attribs;
      if (!attribs) return;
      for (const attr of Object.keys(attribs)) {
        if (attr.toLowerCase().startsWith('on')) {
          $(el).removeAttr(attr);
        }
      }
    });

    applyProxyHeaders();
    res.send($.html());
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to load requested page.';
    applyProxyHeaders();
    res.status(200).send(
      renderProxyNoticeCard({
        title: 'Could not load page',
        message: msg,
        targetUrl,
      })
    );
  }
});

// ---------- HTTP Server + WebSocket Real-Time Chat ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const clients = new Map<WebSocket, PresenceMember>();

function presenceCountForRoom(room: string): number {
  let count = 0;
  for (const m of clients.values()) {
    if (m.room === room) count++;
  }
  return count;
}

function getPresenceListForRoom(room: string): PresenceMember[] {
  const seen = new Set<string>();
  const list: PresenceMember[] = [];
  for (const m of clients.values()) {
    if (m.room === room && !seen.has(m.clientId)) {
      seen.add(m.clientId);
      list.push(m);
    }
  }
  return list;
}

function broadcastToRoom(room: string, payload: unknown, exclude?: WebSocket): void {
  const encoded = JSON.stringify(payload);
  for (const [ws, member] of clients.entries()) {
    if (member.room === room && ws !== exclude && ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

function broadcastGlobal(payload: unknown): void {
  const encoded = JSON.stringify(payload);
  for (const ws of clients.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

function broadcastRoomCounts(): void {
  broadcastGlobal({
    type: 'rooms:update',
    rooms: chatStore.rooms,
    counts: Object.fromEntries(chatStore.rooms.map((r) => [r, presenceCountForRoom(r)])),
  });
}

wss.on('connection', (ws: WebSocket) => {
  ws.on('message', (raw) => {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(data.type || '');

    if (type === 'join') {
      const prev = clients.get(ws);
      const requestedRoom = sanitizeRoomSlug(data.room) || 'general';
      const room = chatStore.rooms.includes(requestedRoom) ? requestedRoom : 'general';
      const clientId = sanitizeText(data.clientId, 64) || crypto.randomUUID();
      const name = sanitizeText(data.name, 24) || 'Student';
      const color = sanitizeHexColor(data.color, '#e59a3a');

      clients.set(ws, { clientId, name, color, room });

      if (prev && prev.room !== room) {
        broadcastToRoom(prev.room, {
          type: 'presence:update',
          room: prev.room,
          members: getPresenceListForRoom(prev.room),
        });
      }

      if (!chatStore.messages[room]) chatStore.messages[room] = [];

      ws.send(
        JSON.stringify({
          type: 'init',
          room,
          rooms: chatStore.rooms,
          messages: chatStore.messages[room],
          members: getPresenceListForRoom(room),
          counts: Object.fromEntries(chatStore.rooms.map((r) => [r, presenceCountForRoom(r)])),
        })
      );

      broadcastToRoom(
        room,
        {
          type: 'presence:update',
          room,
          members: getPresenceListForRoom(room),
        },
        ws
      );
      broadcastRoomCounts();
      return;
    }

    const member = clients.get(ws);
    if (!member) return;

    if (type === 'profile:update') {
      const name = sanitizeText(data.name, 24) || member.name;
      const color = sanitizeHexColor(data.color, member.color);
      member.name = name;
      member.color = color;
      clients.set(ws, member);
      broadcastToRoom(member.room, {
        type: 'presence:update',
        room: member.room,
        members: getPresenceListForRoom(member.room),
      });
      return;
    }

    if (type === 'room:create') {
      const slug = sanitizeRoomSlug(data.room);
      if (!slug || chatStore.rooms.length >= MAX_ROOMS) return;
      if (!chatStore.rooms.includes(slug)) {
        chatStore.rooms.push(slug);
        chatStore.messages[slug] = [];
        scheduleChatSave();
        broadcastRoomCounts();
      }
      return;
    }

    if (type === 'message:send') {
      const text = sanitizeText(data.text, 600);
      if (!text) return;
      const room = member.room;
      if (!chatStore.messages[room]) chatStore.messages[room] = [];

      const id = sanitizeText(data.id, 64) || crypto.randomUUID();
      // Idempotency guard against duplicate deliveries
      if (chatStore.messages[room].some((m) => m.id === id)) {
        return;
      }

      let replyTo: ChatMessage['replyTo'];
      if (data.replyTo && typeof data.replyTo === 'object') {
        const rep = data.replyTo as Record<string, unknown>;
        const repId = sanitizeText(rep.id, 64);
        const repAuthor = sanitizeText(rep.author, 24);
        const repText = sanitizeText(rep.text, 120);
        if (repId && repAuthor && repText) {
          replyTo = { id: repId, author: repAuthor, text: repText };
        }
      }

      const msg: ChatMessage = {
        id,
        room,
        author: member.name,
        authorId: member.clientId,
        color: member.color,
        text,
        timestamp: Date.now(),
        replyTo,
      };

      chatStore.messages[room].push(msg);
      if (chatStore.messages[room].length > MAX_MESSAGES_PER_ROOM) {
        chatStore.messages[room] = chatStore.messages[room].slice(-MAX_MESSAGES_PER_ROOM);
      }
      scheduleChatSave();

      broadcastToRoom(room, { type: 'message:created', message: msg });
      return;
    }

    if (type === 'message:delete') {
      const id = sanitizeText(data.id, 64);
      const room = member.room;
      const list = chatStore.messages[room] || [];
      const idx = list.findIndex((m) => m.id === id && m.authorId === member.clientId);
      if (idx !== -1) {
        list.splice(idx, 1);
        scheduleChatSave();
        broadcastToRoom(room, { type: 'message:deleted', id, room });
      }
      return;
    }

    if (type === 'typing') {
      broadcastToRoom(
        member.room,
        {
          type: 'typing',
          room: member.room,
          clientId: member.clientId,
          name: member.name,
          isTyping: Boolean(data.isTyping),
        },
        ws
      );
    }
  });

  ws.on('close', () => {
    const member = clients.get(ws);
    clients.delete(ws);
    if (member) {
      broadcastToRoom(member.room, {
        type: 'presence:update',
        room: member.room,
        members: getPresenceListForRoom(member.room),
      });
      broadcastRoomCounts();
    }
  });
});

// ---------- Vite Dev Middleware / Production Static Assets ----------
async function start(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`nexusarcadehub101 server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
