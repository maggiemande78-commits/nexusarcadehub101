import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playFailTone, playScoreChime, playTone } from '../../lib/sound';

const BEST_KEY = 'relay_best_breakout';
const W = 520;
const H = 380;

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  color: string;
}

function buildBricks(level: number): Brick[] {
  const rows = Math.min(6, 4 + Math.floor((level - 1) / 2));
  const cols = 8;
  const gap = 8;
  const padX = 24;
  const bw = (W - padX * 2 - gap * (cols - 1)) / cols;
  const bh = 18;
  const palette = ['#e59a3a', '#ec7a44', '#5ea1ff', '#2dd4a0', '#a78bfa', '#94a3b8'];
  const bricks: Brick[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push({
        x: padX + c * (bw + gap),
        y: 44 + r * (bh + gap),
        w: bw,
        h: bh,
        alive: true,
        color: palette[(r + level - 1) % palette.length],
      });
    }
  }
  return bricks;
}

export function GameBreakout({ soundEnabled }: { soundEnabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY) || 0));

  const stateRef = useRef({
    paddleX: W / 2 - 44,
    paddleW: 88,
    ballX: W / 2,
    ballY: H - 62,
    vx: 3.1,
    vy: -3.5,
    bricks: buildBricks(1),
    left: false,
    right: false,
    score: 0,
    lives: 3,
    level: 1,
  });

  const resetBall = () => {
    const s = stateRef.current;
    s.ballX = s.paddleX + s.paddleW / 2;
    s.ballY = H - 46;
    const speed = 3.2 + (s.level - 1) * 0.35;
    s.vx = (Math.random() > 0.5 ? 1 : -1) * speed;
    s.vy = -speed - 0.3;
  };

  const startNew = useCallback(() => {
    stateRef.current = {
      paddleX: W / 2 - 44,
      paddleW: 88,
      ballX: W / 2,
      ballY: H - 46,
      vx: 3.1,
      vy: -3.5,
      bricks: buildBricks(1),
      left: false,
      right: false,
      score: 0,
      lives: 3,
      level: 1,
    };
    setScore(0);
    setLives(3);
    setLevel(1);
    setStatus('playing');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    let raf = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const styles = getComputedStyle(document.documentElement);
      const bg = styles.getPropertyValue('--surface').trim() || '#15181e';
      const text = styles.getPropertyValue('--text').trim() || '#f1f3f5';
      const accent = styles.getPropertyValue('--accent').trim() || '#e59a3a';

      const s = stateRef.current;

      if (status === 'playing') {
        if (s.left) s.paddleX -= 6.5;
        if (s.right) s.paddleX += 6.5;
        s.paddleX = Math.max(8, Math.min(W - s.paddleW - 8, s.paddleX));

        s.ballX += s.vx;
        s.ballY += s.vy;

        if (s.ballX < 7 || s.ballX > W - 7) {
          s.vx *= -1;
          s.ballX = Math.max(7, Math.min(W - 7, s.ballX));
          playTone(280, 0.03, 0.025, 'sine', soundEnabled);
        }
        if (s.ballY < 7) {
          s.vy *= -1;
          s.ballY = 7;
          playTone(280, 0.03, 0.025, 'sine', soundEnabled);
        }

        // Paddle collision
        const py = H - 28;
        if (s.vy > 0 && s.ballY + 7 >= py && s.ballY - 7 <= py + 10 && s.ballX >= s.paddleX - 4 && s.ballX <= s.paddleX + s.paddleW + 4) {
          const hit = (s.ballX - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
          const speed = Math.hypot(s.vx, s.vy);
          s.vx = hit * speed * 0.9;
          s.vy = -Math.sqrt(Math.max(4, speed * speed - s.vx * s.vx));
          s.ballY = py - 7;
          playTone(340, 0.04, 0.035, 'triangle', soundEnabled);
        }

        // Bricks collision
        let remaining = 0;
        for (const b of s.bricks) {
          if (!b.alive) continue;
          remaining++;
          if (s.ballX + 7 > b.x && s.ballX - 7 < b.x + b.w && s.ballY + 7 > b.y && s.ballY - 7 < b.y + b.h) {
            b.alive = false;
            remaining--;
            s.vy *= -1;
            s.score += 10;
            setScore(s.score);
            if (s.score > best) {
              setBest(s.score);
              localStorage.setItem(BEST_KEY, String(s.score));
            }
            playTone(460, 0.045, 0.04, 'triangle', soundEnabled);
            break;
          }
        }

        if (remaining === 0) {
          s.level += 1;
          setLevel(s.level);
          s.bricks = buildBricks(s.level);
          resetBall();
          playScoreChime(soundEnabled);
        }

        if (s.ballY > H + 12) {
          s.lives -= 1;
          setLives(s.lives);
          playFailTone(soundEnabled);
          if (s.lives <= 0) {
            setStatus('over');
          } else {
            resetBall();
          }
        }
      }

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      for (const b of s.bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 4);
        ctx.fill();
      }

      ctx.fillStyle = text;
      ctx.beginPath();
      ctx.roundRect(s.paddleX, H - 28, s.paddleW, 10, 5);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(s.ballX, s.ballY, 7, 0, Math.PI * 2);
      ctx.fill();

      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [best, soundEnabled, status]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    stateRef.current.paddleX = Math.max(8, Math.min(W - stateRef.current.paddleW - 8, x - stateRef.current.paddleW / 2));
  };

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6 select-none">
      <div className="w-full max-w-[540px]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-6">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Score</div>
              <div className="text-2xl font-display font-semibold tabular-nums">{score}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Level</div>
              <div className="text-2xl font-display font-semibold tabular-nums">{level}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Lives</div>
              <div className="text-2xl font-display font-semibold tabular-nums">{lives}</div>
            </div>
          </div>
          <button
            onClick={startNew}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {status === 'ready' ? 'Start' : 'Restart'}
          </button>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            onPointerMove={handlePointerMove}
            className="w-full h-auto block cursor-crosshair"
          />
          {status === 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
              <div className="text-xl font-display font-semibold mb-1">Brick Breaker</div>
              <div className="text-xs text-neutral-300 mb-4">Move paddle with mouse or Left/Right keys</div>
              <button onClick={startNew} className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer">
                Start game
              </button>
            </div>
          )}
          {status === 'over' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-white">
              <div className="text-2xl font-display font-semibold mb-1">Game over</div>
              <div className="text-sm text-neutral-300 tabular-nums mb-4">Score: {score} · Best: {best}</div>
              <button onClick={startNew} className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer">
                Play again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
