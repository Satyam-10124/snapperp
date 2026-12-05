// Cute, zero-dependency Web Audio API tactile sound effects (Duolingo/Nintendo-style warm marimba & chimes).
// Unlocks cleanly on first touch/click on iOS Safari, Android Chrome, and desktop browsers!

export type SfxKind = "pop" | "tap" | "snap" | "win" | "loss" | "ratchet" | "sparkle";

let audioCtx: AudioContext | null = null;
let unlocked = false;

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  return audioCtx;
}

/** Call once on app boot so iOS Safari / Android Chrome unlocks WebAudio on the very first tap. */
export function initAudioUnlock(): () => void {
  if (typeof window === "undefined") return () => {};
  const unlock = () => {
    const ctx = ensureCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (!unlocked) {
      try {
        // 1-sample silent buffer unlocks iOS Safari hardware audio path immediately
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        unlocked = true;
      } catch {
        // ignore
      }
    }
  };
  const events = ["pointerdown", "touchstart", "click", "keydown"] as const;
  for (const ev of events) window.addEventListener(ev, unlock, { passive: true });
  return () => {
    for (const ev of events) window.removeEventListener(ev, unlock);
  };
}

function playNote(
  ctx: AudioContext,
  freq: number,
  dur: number,
  delay = 0,
  type: OscillatorType = "triangle",
  gainVal = 0.14,
  endFreq?: number
) {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur * 0.85);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.03);
}

function fireSound(ctx: AudioContext, kind: SfxKind) {
  if (kind === "tap") {
    // Soft bubble click for tabs & filter chips
    playNote(ctx, 560, 0.055, 0, "sine", 0.09, 720);
  } else if (kind === "pop") {
    // Cute bouncy sticker pop for card swipe, risk chips, coin switches
    playNote(ctx, 490, 0.065, 0, "sine", 0.12, 660);
    playNote(ctx, 740, 0.06, 0.035, "triangle", 0.09, 860);
  } else if (kind === "sparkle") {
    // Cheerful two-note chime (unmuting audio, onboarding complete, bonus unlock)
    playNote(ctx, 659.25, 0.09, 0, "triangle", 0.12);
    playNote(ctx, 987.77, 0.14, 0.07, "sine", 0.13);
  } else if (kind === "snap") {
    // Crisp rising 3-note snap arpeggio when executing a trade!
    playNote(ctx, 440, 0.085, 0, "triangle", 0.14);
    playNote(ctx, 659.25, 0.095, 0.055, "triangle", 0.14);
    playNote(ctx, 880, 0.16, 0.11, "sine", 0.16);
  } else if (kind === "win") {
    // Warm Duolingo-style C-major victory fanfare
    playNote(ctx, 523.25, 0.11, 0, "triangle", 0.15);
    playNote(ctx, 659.25, 0.11, 0.075, "triangle", 0.15);
    playNote(ctx, 783.99, 0.13, 0.15, "triangle", 0.15);
    playNote(ctx, 1046.5, 0.28, 0.23, "sine", 0.18);
  } else if (kind === "ratchet") {
    // Bright metallic shield lock chime for BE+ ratchet
    playNote(ctx, 587.33, 0.085, 0, "triangle", 0.13);
    playNote(ctx, 880, 0.14, 0.065, "sine", 0.15);
    playNote(ctx, 1174.66, 0.18, 0.13, "sine", 0.11);
  } else if (kind === "loss") {
    // Gentle soft descending two-note tone (never harsh!)
    playNote(ctx, 350, 0.12, 0, "sine", 0.1, 310);
    playNote(ctx, 275, 0.18, 0.11, "sine", 0.1, 240);
  }
}

export function playSfx(kind: SfxKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = ensureCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => fireSound(ctx, kind))
        .catch(() => {});
      return;
    }
    fireSound(ctx, kind);
  } catch {
    // ignore audio autoplay restrictions
  }
}
