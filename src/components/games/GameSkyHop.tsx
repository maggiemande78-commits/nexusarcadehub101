import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playFailTone, playTone } from '../../lib/sound';

const W = 480;
const H = 360;
const BEST_KEY = 'relay_best_skyhop';

interface Pillar {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

export function GameSkyHop({ soundEnabled }: { soundEnabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY) || 0));

  const sRef = useRef({
    y: H / 2,
    vy: 0,
    pillars: [] as Pillar[],
    frame: 0,
    score: 0,
  });

  const reset = useCallback(() => {
    sRef.current = {
      y: H / 2,
      vy: -5.2,
      pillars: [
        { x: W + 80, gapY: 110 + Math.random() * 110, gapH: 116, passed: false },
        { x: W + 300, gapY: 110 + Math.random() * 110, gapH: 116, passed: false },
      ],
      frame: 0,
      score: 0,
    };
    setScore(0);
    setStatus('playing');
    playTone(460, 0.05, 0.04, 'sine', soundEnabled);
  }, [soundEnabled]);

  const hop = useCallback(() => {
    if (status === 'ready' || status === 'over') {
      reset();
      return;
    }
    sRef.current.vy = -5.4;
    playTone(430, 0.045, 0.035, 'triangle', soundEnabled);
  }, [reset, soundEnabled, status]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        hop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hop]);

  useEffect(() => {
    let raf = 0;

    const tick = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const styles = getComputedStyle(document.documentElement);
      const bg = styles.getPropertyValue('--surface').trim() || '#15181e';
      const border = styles.getPropertyValue('--border-strong').trim() || '#373e4c';
      const accent = styles.getPropertyValue('--accent').trim() || '#e59a3a';
      const text = styles.getPropertyValue('--text').trim() || '#f1f3f5';

      const s = sRef.current;
      const birdX = 110;
      const birdR = 11;

      if (status === 'playing') {
        s.frame++;
        s.vy += 0.28;
        s.y += s.vy;

        for (const p of s.pillars) {
          p.x -= 2.6 + Math.min(1.6, s.score * 0.05);
          if (!p.passed && p.x + 48 < birdX - birdR) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            if (s.score > best) {
              setBest(s.score);
              localStorage.setItem(BEST_KEY, String(s.score));
            }
            playTone(620, 0.06, 0.04, 'sine', soundEnabled);
          }

          const inX = birdX + birdR > p.x && birdX - birdR < p.x + 48;
          const hitTop = birdX + birdR > p.x && s.y - birdR < p.gapY - p.gapH / 2;
          const hitBottom = s.y + birdR > p.gapY + p.gapH / 2;
          if (inX && (hitTop || hitBottom)) {
            setStatus('over');
            playFailTone(soundEnabled);
          }
        }

        if (s.pillars.length > 0 && s.pillars[0].x < -60) {
          s.pillars.shift();
          s.pillars.push({
            x: s.pillars[s.pillars.length - 1].x + 220,
            gapY: 88 + Math.random() * (H - 176),
            gapH: Math.max(92, 118 - Math.floor(s.score / 5) * 3),
            passed: false,
          });
        }

        if (s.y - birdR < 0 || s.y + birdR > H) {
          setStatus('over');
          playFailTone(soundEnabled);
        }
      }

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Pillars
      ctx.fillStyle = border;
      for (const p of s.pillars) {
        const topH = Math.max(0, p.gapY - p.gapH / 2);
        const botY = p.gapY + p.gapH / 2;
        ctx.beginPath();
        ctx.roundRect(p.x, 0, 48, topH, [0, 0, 6, 6]);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(p.x, botY, 48, H - botY, [6, 6, 0, 0]);
        ctx.fill();
      }

      // Player dot
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(birdX, s.y, birdR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = text;
      ctx.beginPath();
      ctx.arc(birdX + 3, s.y - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [best, soundEnabled, status]);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6 select-none">
      <div className="w-full max-w-[500px]">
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
          <button
            onClick={reset}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer"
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
            onPointerDown={hop}
            className="w-full h-auto block cursor-pointer"
          />
          {status === 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white pointer-events-none">
              <div className="text-xl font-display font-semibold mb-1">Sky Hop</div>
              <div className="text-xs text-neutral-300">Click, tap, or press Space to jump</div>
            </div>
          )}
          {status === 'over' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-white">
              <div className="text-2xl font-display font-semibold mb-1">Run ended</div>
              <div className="text-sm text-neutral-300 tabular-nums mb-4">Score: {score} · Best: {best}</div>
              <button onClick={reset} className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] cursor-pointer">
                Play again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
