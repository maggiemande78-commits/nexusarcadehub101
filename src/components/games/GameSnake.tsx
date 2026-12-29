import { Pause, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playFailTone, playTone } from '../../lib/sound';

const GRID = 20;
const BEST_KEY = 'relay_best_snake';

interface Pt {
  x: number;
  y: number;
}

function randomFood(snake: Pt[]): Pt {
  while (true) {
    const pt = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    if (!snake.some((s) => s.x === pt.x && s.y === pt.y)) return pt;
  }
}

export function GameSnake({ soundEnabled }: { soundEnabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'paused' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY) || 0));

  const stateRef = useRef({
    snake: [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 15, y: 10 },
    score: 0,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const bg = styles.getPropertyValue('--surface').trim() || '#15181e';
    const gridColor = styles.getPropertyValue('--border').trim() || '#272c36';
    const accent = styles.getPropertyValue('--accent').trim() || '#e59a3a';
    const text = styles.getPropertyValue('--text').trim() || '#f1f3f5';

    const size = canvas.width;
    const cell = size / GRID;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = gridColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Food
    const { food, snake } = stateRef.current;
    ctx.fillStyle = '#e5534b';
    ctx.beginPath();
    ctx.arc(food.x * cell + cell / 2, food.y * cell + cell / 2, cell * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Snake
    snake.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? accent : text;
      ctx.globalAlpha = idx === 0 ? 1 : Math.max(0.42, 0.92 - idx * 0.015);
      const pad = idx === 0 ? 1.5 : 2.5;
      ctx.beginPath();
      ctx.roundRect(seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, 5);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, []);

  const reset = useCallback(() => {
    const startSnake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    stateRef.current = {
      snake: startSnake,
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: randomFood(startSnake),
      score: 0,
    };
    setScore(0);
    setStatus('playing');
    draw();
  }, [draw]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const cur = stateRef.current.dir;
      let nd: Pt | null = null;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') nd = { x: 0, y: -1 };
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') nd = { x: 0, y: 1 };
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') nd = { x: -1, y: 0 };
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') nd = { x: 1, y: 0 };
      else if (e.key === ' ') {
        e.preventDefault();
        setStatus((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
        return;
      }

      if (nd) {
        e.preventDefault();
        if (nd.x !== -cur.x || nd.y !== -cur.y) {
          stateRef.current.nextDir = nd;
        }
        if (status === 'ready') setStatus('playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status]);

  useEffect(() => {
    if (status !== 'playing') return;
    const speedMs = Math.max(70, 145 - Math.floor(score / 4) * 8);
    const id = window.setInterval(() => {
      const s = stateRef.current;
      s.dir = s.nextDir;
      const head = { x: s.snake[0].x + s.dir.x, y: s.snake[0].y + s.dir.y };
      const hitWall = head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID;
      const hitSelf = s.snake.some((seg) => seg.x === head.x && seg.y === head.y);
      if (hitWall || hitSelf) {
        playFailTone(soundEnabled);
        setStatus('over');
        return;
      }
      s.snake.unshift(head);
      if (head.x === s.food.x && head.y === s.food.y) {
        s.score += 1;
        setScore(s.score);
        if (s.score > best) {
          setBest(s.score);
          localStorage.setItem(BEST_KEY, String(s.score));
        }
        s.food = randomFood(s.snake);
        playTone(540, 0.06, 0.045, 'triangle', soundEnabled);
      } else {
        s.snake.pop();
      }
      draw();
    }, speedMs);

    return () => window.clearInterval(id);
  }, [best, draw, score, soundEnabled, status]);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6 select-none">
      <div className="w-full max-w-[440px]">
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
            {(status === 'playing' || status === 'paused') && (
              <button
                onClick={() => setStatus(status === 'playing' ? 'paused' : 'playing')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                {status === 'playing' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {status === 'playing' ? 'Pause' : 'Resume'}
              </button>
            )}
            <button
              onClick={reset}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {status === 'ready' ? 'Start' : 'Restart'}
            </button>
          </div>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
          <canvas ref={canvasRef} width={440} height={440} className="w-full h-auto block" />
          {status === 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
              <div className="text-xl font-display font-semibold mb-1">Snake</div>
              <div className="text-xs text-neutral-300 mb-4">Press any arrow key or click Start</div>
              <button onClick={reset} className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer">
                Start game
              </button>
            </div>
          )}
          {status === 'paused' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white">
              <div className="text-xl font-display font-semibold mb-3">Paused</div>
              <button onClick={() => setStatus('playing')} className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer">
                Resume
              </button>
            </div>
          )}
          {status === 'over' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-white">
              <div className="text-2xl font-display font-semibold mb-1">Game over</div>
              <div className="text-sm text-neutral-300 tabular-nums mb-4">Score: {score} · Best: {best}</div>
              <button onClick={reset} className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer">
                Play again
              </button>
            </div>
          )}
        </div>

        <p className="text-xs text-[var(--text-muted)] text-center mt-3">
          Arrow keys or WASD to move. Space to pause.
        </p>
      </div>
    </div>
  );
}
