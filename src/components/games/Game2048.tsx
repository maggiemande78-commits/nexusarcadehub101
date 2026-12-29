import { RotateCcw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { playFailTone, playScoreChime, playTone } from '../../lib/sound';

type Board = number[][];
type Dir = 'up' | 'down' | 'left' | 'right';

const BEST_KEY = 'relay_best_2048';

function emptyBoard(): Board {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

function spawnTile(b: Board): Board {
  const next = cloneBoard(b);
  const empties: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] === 0) empties.push([r, c]);
    }
  }
  if (!empties.length) return next;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideLine(line: number[]): { row: number[]; gained: number } {
  const compact = line.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i++) {
    if (i < compact.length - 1 && compact[i] === compact[i + 1]) {
      const val = compact[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(compact[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function moveBoard(board: Board, dir: Dir): { board: Board; moved: boolean; gained: number } {
  const next = emptyBoard();
  let moved = false;
  let gained = 0;

  if (dir === 'left' || dir === 'right') {
    for (let r = 0; r < 4; r++) {
      const src = dir === 'left' ? board[r] : [...board[r]].reverse();
      const { row, gained: g } = slideLine(src);
      const finalRow = dir === 'left' ? row : row.reverse();
      next[r] = finalRow;
      gained += g;
      if (finalRow.some((v, c) => v !== board[r][c])) moved = true;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [board[0][c], board[1][c], board[2][c], board[3][c]];
      const src = dir === 'up' ? col : col.reverse();
      const { row, gained: g } = slideLine(src);
      const finalCol = dir === 'up' ? row : row.reverse();
      gained += g;
      for (let r = 0; r < 4; r++) {
        next[r][c] = finalCol[r];
        if (finalCol[r] !== board[r][c]) moved = true;
      }
    }
  }

  return { board: next, moved, gained };
}

function canMove(board: Board): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) return true;
      if (c < 3 && board[r][c] === board[r][c + 1]) return true;
      if (r < 3 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_STYLES: Record<number, { bg: string; color: string }> = {
  0: { bg: 'var(--surface-2)', color: 'transparent' },
  2: { bg: '#2c313b', color: '#f3f4f6' },
  4: { bg: '#3b4250', color: '#f3f4f6' },
  8: { bg: '#b4692c', color: '#fff' },
  16: { bg: '#ca6d26', color: '#fff' },
  32: { bg: '#d95838', color: '#fff' },
  64: { bg: '#cf3e2e', color: '#fff' },
  128: { bg: '#c9972e', color: '#141008' },
  256: { bg: '#d6a433', color: '#141008' },
  512: { bg: '#e0b03b', color: '#141008' },
  1024: { bg: '#ecc044', color: '#141008' },
  2048: { bg: '#f7d04d', color: '#141008' },
};

export function Game2048({ soundEnabled }: { soundEnabled: boolean }) {
  const [board, setBoard] = useState<Board>(() => spawnTile(spawnTile(emptyBoard())));
  const [prev, setPrev] = useState<{ board: Board; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY) || 0));
  const [gameOver, setGameOver] = useState(false);

  const reset = useCallback(() => {
    setBoard(spawnTile(spawnTile(emptyBoard())));
    setPrev(null);
    setScore(0);
    setGameOver(false);
  }, []);

  const handleMove = useCallback(
    (dir: Dir) => {
      if (gameOver) return;
      const result = moveBoard(board, dir);
      if (!result.moved) return;
      setPrev({ board: cloneBoard(board), score });
      const nextBoard = spawnTile(result.board);
      const nextScore = score + result.gained;
      setBoard(nextBoard);
      setScore(nextScore);
      if (nextScore > best) {
        setBest(nextScore);
        localStorage.setItem(BEST_KEY, String(nextScore));
      }
      if (result.gained >= 32) {
        playScoreChime(soundEnabled);
      } else {
        playTone(result.gained > 0 ? 390 : 210, 0.04, 0.035, 'triangle', soundEnabled);
      }
      if (!canMove(nextBoard)) {
        setGameOver(true);
        playFailTone(soundEnabled);
      }
    },
    [best, board, gameOver, score, soundEnabled]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const map: Record<string, Dir> = {
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMove]);

  const undo = () => {
    if (!prev) return;
    setBoard(prev.board);
    setScore(prev.score);
    setGameOver(false);
    setPrev(null);
  };

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6 select-none">
      <div className="w-full max-w-[400px]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-6">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Score</div>
              <div className="text-2xl font-display font-semibold tabular-nums">{score}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Best</div>
              <div className="text-2xl font-display font-semibold tabular-nums text-[var(--accent)]">{best}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={undo}
              disabled={!prev}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              onClick={reset}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="relative p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="grid grid-cols-4 gap-2.5 aspect-square">
            {board.flat().map((val, idx) => {
              const st = TILE_STYLES[val] || { bg: '#f7d04d', color: '#141008' };
              return (
                <div
                  key={idx}
                  style={{ backgroundColor: st.bg, color: st.color }}
                  className="flex items-center justify-center rounded-lg font-display font-bold tabular-nums transition-transform duration-100 text-2xl sm:text-3xl"
                >
                  {val > 0 ? val : ''}
                </div>
              );
            })}
          </div>

          {gameOver && (
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-black/75 backdrop-blur-sm text-white">
              <div className="text-2xl font-display font-semibold mb-1">No moves left</div>
              <div className="text-sm text-neutral-300 tabular-nums mb-4">Final score: {score}</div>
              <button
                onClick={reset}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
              >
                Play again
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4 max-w-[200px] mx-auto sm:hidden">
          <div />
          <button onClick={() => handleMove('up')} className="py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium">Up</button>
          <div />
          <button onClick={() => handleMove('left')} className="py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium">Left</button>
          <button onClick={() => handleMove('down')} className="py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium">Down</button>
          <button onClick={() => handleMove('right')} className="py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium">Right</button>
        </div>

        <p className="text-xs text-[var(--text-muted)] text-center mt-4">
          Use Arrow keys or WASD to combine matching tiles.
        </p>
      </div>
    </div>
  );
}
