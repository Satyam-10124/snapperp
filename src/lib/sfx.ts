// Tiny zero-dependency Web Audio API sticker sound effects (muted cleanly if user disables SFX)

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq: number, dur: number, delay = 0, type: OscillatorType = "triangle", gainVal = 0.08) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playSfx(kind: "pop" | "snap" | "win" | "loss" | "ratchet", enabled: boolean): void {
  if (!enabled) return;
  // Browsers block audio before the first tap; background events (auto-ratchet on load) stay silent until then.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return;
  try {
    if (kind === "pop") {
      tone(520, 0.07, 0, "sine", 0.06);
      tone(680, 0.06, 0.03, "sine", 0.04);
    } else if (kind === "snap") {
      tone(440, 0.08, 0, "triangle", 0.08);
      tone(660, 0.09, 0.05, "triangle", 0.08);
      tone(880, 0.14, 0.1, "sine", 0.09);
    } else if (kind === "win") {
      tone(523.25, 0.1, 0, "triangle", 0.09);
      tone(659.25, 0.1, 0.07, "triangle", 0.09);
      tone(783.99, 0.12, 0.14, "triangle", 0.09);
      tone(1046.5, 0.24, 0.22, "sine", 0.11);
    } else if (kind === "ratchet") {
      tone(587.33, 0.08, 0, "sine", 0.08);
      tone(880, 0.14, 0.07, "sine", 0.09);
    } else if (kind === "loss") {
      tone(340, 0.12, 0, "sine", 0.06);
      tone(270, 0.18, 0.1, "sine", 0.06);
    }
  } catch {
    // ignore audio autoplay restrictions
  }
}
