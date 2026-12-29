let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(freq: number, duration = 0.06, volume = 0.06, type: OscillatorType = 'triangle', enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // ignore audio failures
  }
}

export function playScoreChime(enabled = true): void {
  playTone(523.25, 0.06, 0.05, 'sine', enabled);
  setTimeout(() => playTone(659.25, 0.08, 0.05, 'sine', enabled), 50);
}

export function playFailTone(enabled = true): void {
  playTone(220, 0.12, 0.06, 'sawtooth', enabled);
  setTimeout(() => playTone(165, 0.18, 0.05, 'triangle', enabled), 80);
}
