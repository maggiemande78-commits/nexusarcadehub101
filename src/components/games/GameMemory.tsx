import {
  Anchor,
  Compass,
  Feather,
  Flame,
  Layers,
  Moon,
  RotateCcw,
  Sun,
  Triangle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { playScoreChime, playTone } from '../../lib/sound';

const ICONS = [Anchor, Compass, Feather, Flame, Layers, Moon, Sun, Triangle];
const BEST_KEY = 'relay_best_memory';

interface Card {
  id: number;
  pair: number;
  flipped: boolean;
  matched: boolean;
}

function createDeck(): Card[] {
  const deck = [...ICONS.keys(), ...ICONS.keys()].map((pair, idx) => ({
    id: idx,
    pair,
    flipped: false,
    matched: false,
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function GameMemory({ soundEnabled }: { soundEnabled: boolean }) {
  const [cards, setCards] = useState<Card[]>(() => createDeck());
  const [openIds, setOpenIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [best, setBest] = useState<number>(() => Number(localStorage.getItem(BEST_KEY) || 0));
  const [locked, setLocked] = useState(false);

  const won = cards.every((c) => c.matched);

  const reset = useCallback(() => {
    setCards(createDeck());
    setOpenIds([]);
    setMoves(0);
    setLocked(false);
  }, []);

  useEffect(() => {
    if (won && moves > 0 && (best === 0 || moves < best)) {
      setBest(moves);
      localStorage.setItem(BEST_KEY, String(moves));
    }
  }, [best, moves, won]);

  const flip = (id: number) => {
    if (locked || openIds.includes(id)) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.matched) return;

    const nextOpen = [...openIds, id];
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, flipped: true } : c)));
    setOpenIds(nextOpen);
    playTone(360, 0.04, 0.03, 'triangle', soundEnabled);

    if (nextOpen.length === 2) {
      setMoves((m) => m + 1);
      const first = cards.find((c) => c.id === nextOpen[0])!;
      if (first.pair === card.pair) {
        setCards((prev) =>
          prev.map((c) => (nextOpen.includes(c.id) ? { ...c, matched: true, flipped: true } : c))
        );
        setOpenIds([]);
        playScoreChime(soundEnabled);
      } else {
        setLocked(true);
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (nextOpen.includes(c.id) ? { ...c, flipped: false } : c))
          );
          setOpenIds([]);
          setLocked(false);
        }, 650);
      }
    }
  };

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6 select-none">
      <div className="w-full max-w-[380px]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-6">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Moves</div>
              <div className="text-2xl font-display font-semibold tabular-nums">{moves}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Best</div>
              <div className="text-2xl font-display font-semibold tabular-nums text-[var(--accent)]">
                {best > 0 ? best : '—'}
              </div>
            </div>
          </div>
          <button
            onClick={reset}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Shuffle
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2.5 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {cards.map((card) => {
            const Icon = ICONS[card.pair];
            const show = card.flipped || card.matched;
            return (
              <button
                key={card.id}
                onClick={() => flip(card.id)}
                aria-label={show ? 'Matched tile' : 'Hidden tile'}
                className={`aspect-square flex items-center justify-center rounded-lg border transition-all duration-150 cursor-pointer ${
                  card.matched
                    ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]'
                    : show
                      ? 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-2)] text-transparent'
                }`}
              >
                {show ? <Icon className="w-6 h-6" /> : <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />}
              </button>
            );
          })}
        </div>

        {won && (
          <p className="text-xs text-[var(--accent)] font-medium text-center mt-4 tabular-nums">
            Board cleared in {moves} moves.
          </p>
        )}
      </div>
    </div>
  );
}
