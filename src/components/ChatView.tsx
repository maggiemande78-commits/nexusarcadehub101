import {
  Check,
  Hash,
  Plus,
  Reply,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, PresenceMember } from '../types';

const PROFILE_KEY = 'relay_chat_profile';
const AVATAR_COLORS = ['#e59a3a', '#2dd4a0', '#5ea1ff', '#ec7a44', '#e11d48', '#818cf8', '#94a3b8'];

interface Profile {
  clientId: string;
  name: string;
  color: string;
}

function getOrCreateProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Profile;
      if (parsed.clientId && parsed.name && parsed.color) return parsed;
    }
  } catch {
    // ignore
  }
  const fresh: Profile = {
    clientId: crypto.randomUUID(),
    name: `Student-${Math.floor(100 + Math.random() * 899)}`,
    color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatView() {
  const [profile, setProfile] = useState<Profile>(() => getOrCreateProfile());
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftColor, setDraftColor] = useState(profile.color);

  const [rooms, setRooms] = useState<string[]>(['general', 'games', 'study', 'requests']);
  const [roomCounts, setRoomCounts] = useState<Record<string, number>>({});
  const [activeRoom, setActiveRoom] = useState('general');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<PresenceMember[]>([]);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [connected, setConnected] = useState(false);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [showNewRoom, setShowNewRoom] = useState(false);
  const [showMembers, setShowMembers] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const activeRoomRef = useRef(activeRoom);
  const profileRef = useRef(profile);

  activeRoomRef.current = activeRoom;
  profileRef.current = profile;

  const sendPacket = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  useEffect(() => {
    let closedByEffect = false;

    const connect = () => {
      if (closedByEffect) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            room: activeRoomRef.current,
            clientId: profileRef.current.clientId,
            name: profileRef.current.name,
            color: profileRef.current.color,
          })
        );
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(data.type || '');
        if (type === 'init') {
          if (Array.isArray(data.rooms)) setRooms(data.rooms as string[]);
          if (data.counts && typeof data.counts === 'object') {
            setRoomCounts(data.counts as Record<string, number>);
          }
          if (Array.isArray(data.messages)) setMessages(data.messages as ChatMessage[]);
          if (Array.isArray(data.members)) setMembers(data.members as PresenceMember[]);
          setTypingUsers({});
        } else if (type === 'rooms:update') {
          if (Array.isArray(data.rooms)) setRooms(data.rooms as string[]);
          if (data.counts && typeof data.counts === 'object') {
            setRoomCounts(data.counts as Record<string, number>);
          }
        } else if (type === 'presence:update') {
          if (data.room === activeRoomRef.current && Array.isArray(data.members)) {
            setMembers(data.members as PresenceMember[]);
          }
        } else if (type === 'message:created') {
          const msg = data.message as ChatMessage | undefined;
          if (!msg || msg.room !== activeRoomRef.current) return;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        } else if (type === 'message:deleted') {
          const id = String(data.id || '');
          setMessages((prev) => prev.filter((m) => m.id !== id));
        } else if (type === 'typing') {
          if (data.room !== activeRoomRef.current) return;
          const cid = String(data.clientId || '');
          const name = String(data.name || '');
          const isTyping = Boolean(data.isTyping);
          setTypingUsers((prev) => {
            const next = { ...prev };
            if (isTyping && cid !== profileRef.current.clientId) next[cid] = name;
            else delete next[cid];
            return next;
          });
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByEffect) {
          reconnectRef.current = window.setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeRoom]);

  const switchRoom = (room: string) => {
    if (room === activeRoom) return;
    setActiveRoom(room);
    setReplyTo(null);
    sendPacket({
      type: 'join',
      room,
      clientId: profile.clientId,
      name: profile.name,
      color: profile.color,
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim().slice(0, 24) || 'Student';
    const next: Profile = { clientId: profile.clientId, name: cleanName, color: draftColor };
    setProfile(next);
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    sendPacket({ type: 'profile:update', name: next.name, color: next.color });
    setEditingProfile(false);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || !connected) return;
    const msgId = crypto.randomUUID();
    sendPacket({
      type: 'message:send',
      id: msgId,
      text: cleaned,
      replyTo: replyTo
        ? { id: replyTo.id, author: replyTo.author, text: replyTo.text.slice(0, 120) }
        : undefined,
    });
    sendPacket({ type: 'typing', isTyping: false });
    setText('');
    setReplyTo(null);
  };

  const handleInputChange = (value: string) => {
    setText(value);
    sendPacket({ type: 'typing', isTyping: value.trim().length > 0 });
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      sendPacket({ type: 'typing', isTyping: false });
    }, 1800);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newRoomName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    if (!slug) return;
    sendPacket({ type: 'room:create', room: slug });
    setNewRoomName('');
    setShowNewRoom(false);
    setTimeout(() => switchRoom(slug), 150);
  };

  const typingLabel = useMemo(() => {
    const names = Object.values(typingUsers);
    if (names.length === 0) return '';
    if (names.length === 1) return `${names[0]} is typing...`;
    return `${names.slice(0, 2).join(', ')} are typing...`;
  }, [typingUsers]);

  return (
    <div className="flex h-[calc(100vh-57px)] min-h-[520px] overflow-hidden">
      {/* Rooms Sidebar */}
      <aside className="hidden md:flex flex-col w-56 border-r border-[var(--border)] bg-[var(--surface)] shrink-0">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border)]">
          <span className="text-xs font-semibold text-[var(--text-muted)]">Channels</span>
          <button
            onClick={() => setShowNewRoom((v) => !v)}
            title="New channel"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {showNewRoom && (
          <form onSubmit={handleCreateRoom} className="p-2.5 border-b border-[var(--border)] flex gap-1.5">
            <input
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="room-name"
              maxLength={24}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--bg)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="px-2 py-1.5 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
            >
              Add
            </button>
          </form>
        )}

        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {rooms.map((room) => (
            <button
              key={room}
              onClick={() => switchRoom(room)}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                activeRoom === room
                  ? 'bg-[var(--surface-2)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Hash className="w-3.5 h-3.5 opacity-60 shrink-0" />
                <span className="truncate">{room}</span>
              </span>
              {(roomCounts[room] || 0) > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-dim)]">
                  {roomCounts[room]}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Profile Footer */}
        <div className="p-3 border-t border-[var(--border)]">
          {editingProfile ? (
            <form onSubmit={handleSaveProfile} className="space-y-2.5">
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={24}
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--bg)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex items-center gap-1.5">
                {AVATAR_COLORS.map((hex) => (
                  <button
                    type="button"
                    key={hex}
                    onClick={() => setDraftColor(hex)}
                    className={`w-5 h-5 rounded-full cursor-pointer ${draftColor === hex ? 'ring-2 ring-[var(--text)] ring-offset-1 ring-offset-[var(--surface)]' : ''}`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="px-2 py-1 text-xs rounded border border-[var(--border)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  Save
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={() => {
                setDraftName(profile.name);
                setDraftColor(profile.color);
                setEditingProfile(true);
              }}
              className="w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-[var(--surface-hover)] text-left cursor-pointer"
            >
              <span
                className="w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold text-[#111] shrink-0"
                style={{ backgroundColor: profile.color }}
              >
                {profile.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{profile.name}</div>
                <div className="text-[11px] text-[var(--text-dim)]">Edit handle</div>
              </div>
            </button>
          )}
        </div>
      </aside>

      {/* Main Message Pane */}
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--bg)]">
        <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Hash className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h1 className="font-display text-base font-semibold truncate">{activeRoom}</h1>
            <span className="text-xs text-[var(--text-dim)] hidden sm:inline">
              · {connected ? `${members.length} online` : 'Reconnecting...'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile room selector */}
            <select
              value={activeRoom}
              onChange={(e) => switchRoom(e.target.value)}
              className="md:hidden px-2 py-1 text-xs rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
            >
              {rooms.map((r) => (
                <option key={r} value={r}>#{r}</option>
              ))}
            </select>
            <button
              onClick={() => setShowMembers((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                showMembers
                  ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent)]/10'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="tabular-nums">{members.length}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 flex flex-col min-w-0">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-1">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <Hash className="w-8 h-8 text-[var(--border-strong)] mb-2" />
                  <p className="text-sm font-medium">Welcome to #{activeRoom}</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1 max-w-xs">
                    Messages sync live across everyone connected to this room. Say hello or drop a game link.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.authorId === profile.clientId;
                  return (
                    <div
                      key={msg.id}
                      className="group flex items-start gap-3 px-2.5 py-2 rounded-lg hover:bg-[var(--surface)] transition-colors"
                    >
                      <span
                        className="w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold text-[#111] shrink-0 mt-0.5"
                        style={{ backgroundColor: msg.color }}
                      >
                        {msg.author.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-semibold truncate">{msg.author}</span>
                          <span className="text-[11px] font-mono tabular-nums text-[var(--text-dim)]">
                            {formatTime(msg.timestamp)}
                          </span>
                        </div>
                        {msg.replyTo && (
                          <div className="text-xs text-[var(--text-dim)] mt-0.5 truncate">
                            Replying to <span className="text-[var(--text-muted)] font-medium">{msg.replyTo.author}</span>: {msg.replyTo.text}
                          </div>
                        )}
                        <p className="text-sm text-[var(--text)] mt-0.5 whitespace-pre-wrap break-words leading-relaxed">
                          {msg.text}
                        </p>
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 transition-opacity">
                        <button
                          onClick={() => setReplyTo(msg)}
                          title="Reply"
                          className="p-1.5 rounded hover:bg-[var(--surface-2)] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {mine && (
                          <button
                            onClick={() => sendPacket({ type: 'message:delete', id: msg.id })}
                            title="Delete"
                            className="p-1.5 rounded hover:bg-[var(--surface-2)] text-[var(--text-dim)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] shrink-0">
              {typingLabel && (
                <div className="text-[11px] text-[var(--text-dim)] mb-1.5">{typingLabel}</div>
              )}
              {replyTo && (
                <div className="flex items-center justify-between gap-2 mb-2 px-3 py-1.5 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs">
                  <span className="truncate text-[var(--text-muted)]">
                    Replying to <strong className="text-[var(--text)]">{replyTo.author}</strong>: {replyTo.text}
                  </span>
                  <button
                    onClick={() => setReplyTo(null)}
                    className="text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <form onSubmit={handleSend} className="flex items-center gap-2">
                <input
                  value={text}
                  onChange={(e) => handleInputChange(e.target.value)}
                  maxLength={600}
                  disabled={!connected}
                  placeholder={connected ? `Message #${activeRoom}...` : 'Connecting to chat...'}
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)] disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!connected || !text.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </div>

          {showMembers && (
            <div className="w-52 border-l border-[var(--border)] bg-[var(--surface)] p-4 overflow-y-auto shrink-0 hidden sm:block">
              <div className="text-xs font-semibold text-[var(--text-muted)] mb-3">
                In #{activeRoom} ({members.length})
              </div>
              <div className="space-y-2">
                {members.map((m) => (
                  <div key={m.clientId} className="flex items-center gap-2">
                    <span
                      className="w-6 h-6 rounded flex items-center justify-center text-[11px] font-bold text-[#111] shrink-0"
                      style={{ backgroundColor: m.color }}
                    >
                      {m.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="text-xs truncate">{m.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
