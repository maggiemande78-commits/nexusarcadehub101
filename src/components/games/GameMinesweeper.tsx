import { Flag, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { playFailTone, playScoreChime, playTone } from '../../lib/sound';

interface Cell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  count: number;
}

type Diff = 'easy' | 'medium';

const CONFIGS: Record<Diff, { rows: number; cols: number; mines: number }> = {
  easy: { rows: 9, cols: 9, mines: 10 },
  medium: { rows: 12, cols: 12, mines: 24 },
};

const NUM_COLORS = ['', '#5ea1ff', '#2dd4a0', '#e5534b', '#818cf8', '#ec7a44', '#14b8a6', '#d1d5db', '#9ca3af'];

function makeBoard(rows: number, cols: number, mines: number, safeR?: number, safeC?: number): Cell[][] {
  const board: Cell[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ mine: false, revealed: false, flagged: false, count: 0 }))
  );
  let placed = 0;
  while (placed < mines) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if (board[r][c].mine) continue;
    if (safeR !== undefined && safeC !== undefined && Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
    board[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc].mine) count++;
        }
      }
      board[r][c].count = count;
    }
  }
  return board;
}

export function GameMinesweeper({ soundEnabled }: { soundEnabled: boolean }) {
  const [diff, setDiff] = useState<Diff>('easy');
  const [board, setBoard] = useState<Cell[][]>(() => makeBoard(CONFIGS.easy.rows, CONFIGS.easy.cols, CONFIGS.easy.mines));
  const [initialized, setInitialized] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [flagMode, setFlagMode] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const cfg = CONFIGS[diff];
  const flagsUsed = board.flat().filter((c) => c.flagged).length;

  const reset = useCallback((nextDiff: Diff = diff) => {
    const c = CONFIGS[nextDiff];
    setDiff(nextDiff);
    setBoard(makeBoard(c.rows, c.cols, c.mines));
    setInitialized(false);
    setStatus('playing');
    setSeconds(0);
  }, [diff]);

  useEffect(() => {
    if (!initialized || status !== 'playing') return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [initialized, status]);

  const reveal = (r: number, c: number) => {
    if (status !== 'playing') return;
    let next = initialized
      ? board.map((row) => row.map((cell) => ({ ...cell })))
      : makeBoard(cfg.rows, cfg.cols, cfg.mines, r, c);
    if (!initialized) setInitialized(true);

    if (flagMode) {
      if (!next[r][c].revealed) {
        next[r][c].flagged = !next[r][c].flagged;
        playTone(320, 0.03, 0.03, 'sine', soundEnabled);
        setBoard(next);
      }
      return;
    }

    const cell = next[r][c];
    if (cell.revealed || cell.flagged) return;

    if (cell.mine) {
      next = next.map((row) => row.map((item) => (item.mine ? { ...item, revealed: true } : item)));
      setBoard(next);
      setStatus('lost');
      playFailTone(soundEnabled);
      return;
    }

    const stack: Array<[number, number]> = [[r, c]];
    while (stack.length > 0) {
      const [cr, cc] = stack.pop()!;
      const cur = next[cr][cc];
      if (cur.revealed || cur.flagged) continue;
      cur.revealed = true;
      if (cur.count === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols && !next[nr][nc].revealed) {
              stack.push([nr, nc]);
            }
          }
        }
      }
    }

    setBoard(next);
    const unrevealedSafe = next.flat().filter((item) => !item.mine && !item.revealed).length;
    if (unrevealedSafe === 0) {
      setStatus('won');
      playScoreChime(soundEnabled);
    } else {
      playTone(400, 0.035, 0.03, 'triangle', soundEnabled);
    }
  };

  const handleRightClick = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    if (status !== 'playing') return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    if (!next[r][c].revealed) {
      next[r][c].flagged = !next[r][c].flagged;
      playTone(320, 0.03, 0.03, 'sine', soundEnabled);
      setBoard(next);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6 select-none">
      <div className="w-full max-w-[460px]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-5">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Mines</div>
              <div className="text-xl font-display font-semibold tabular-nums">{cfg.mines - flagsUsed}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Time</div>
              <div className="text-xl font-display font-semibold tabular-nums">{seconds}s</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
              <button
                onClick={() => reset('easy')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${diff === 'easy' ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
              >
                9×9
              </button>
              <button
                onClick={() => reset('medium')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${diff === 'medium' ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
              >
                12×12
              </button>
            </div>
            <button
              onClick={() => setFlagMode((f) => !f)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                flagMode
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              Flag
            </button>
            <button
              onClick={() => reset(diff)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))` }}
          >
            {board.map((row, r) =>
              row.map((cell, c) => (
                <button
                  key={`${r}-${c}`}
                  onClick={() => reveal(r, c)}
                  onContextMenu={(e) => handleRightClick(e, r, c)}
                  className={`aspect-square flex items-center justify-center rounded text-xs sm:text-sm font-mono font-semibold transition-colors cursor-pointer ${
                    cell.revealed
                      ? cell.mine
                        ? 'bg-[#e5534b] text-white'
                        : 'bg-[var(--bg)] border border-[var(--border)]/50'
                      : 'bg-[var(--surface-2)] hover:bg-[var(--surface-hover)] border border-[var(--border)]'
                  }`}
                  style={{ color: cell.revealed && !cell.mine ? NUM_COLORS[cell.count] : undefined }}
                >
                  {cell.revealed ? (cell.mine ? '×' : cell.count > 0 ? cell.count : '') : cell.flagged ? <Flag className="w-3 h-3 text-[var(--accent)]" /> : ''}
                </button>
              ))
            )}
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)] text-center mt-3">
          {status === 'won'
            ? `Cleared in ${seconds} seconds. Nice work.`
            : status === 'lost'
              ? 'Mine triggered. Press Reset to try again.'
              : 'Click to reveal tiles. Right-click or enable Flag mode to mark mines.'}
        </p>
      </div>
    </div>
  );
}
