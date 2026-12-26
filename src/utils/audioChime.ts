/**
 * Synthesizes high-fidelity audio chimes using standard browser Web Audio API.
 * 100% offline, zero network payload, works across iOS/Android and desktop.
 */

let kitchenLoopTimer: any = null;

// One shared AudioContext: a new one per chime is never closed and browsers cap how many may exist
let sharedCtx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') sharedCtx = new AudioCtx();
  return sharedCtx;
}

// The chime waiting for the context to start. While it is suspended (no tap yet) or interrupted (iOS call),
// its clock stands still: scheduling now would pile chimes up and play them all at once later.
let pendingChime: (() => void) | null = null;
function readyOrQueue(ctx: AudioContext, play: () => void): boolean {
  if (ctx.state === 'running') return true;
  pendingChime = play;
  ctx
    .resume()
    .then(() => {
      const next = pendingChime;
      pendingChime = null;
      if (ctx.state === 'running') next?.();
    })
    .catch(() => {});
  return false;
}

export function playKitchenChime() {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    if (!readyOrQueue(ctx, playKitchenChime)) return;

    const now = ctx.currentTime;

    // Harmonic 1: Fundamental warm bell strike (880 Hz - A5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    osc1.frequency.exponentialRampToValueAtTime(876, now + 0.9);
    gain1.gain.setValueAtTime(0.4, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);

    // Harmonic 2: Sparkling high tone (1320 Hz - E6) with 70ms delayed strike
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1320, now + 0.07);
    osc2.frequency.exponentialRampToValueAtTime(1318, now + 1.2);
    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.setValueAtTime(0.45, now + 0.07);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);

    // Harmonic 3: Crystal shimmer (2093 Hz - C7)
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(2093, now + 0.1);
    gain3.gain.setValueAtTime(0.0001, now);
    gain3.gain.setValueAtTime(0.2, now + 0.1);
    gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    osc3.connect(gain3);
    gain3.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.95);

    osc2.start(now + 0.07);
    osc2.stop(now + 1.25);

    osc3.start(now + 0.1);
    osc3.stop(now + 1.0);
  } catch (err) {
    console.warn('Kitchen chime could not be played:', err);
  }
}

/**
 * High-urgency alert sound for couriers when assigned a new order.
 * Dual high-tone pulses (987Hz -> 1318Hz).
 */
export function playCourierAlertChime() {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    if (!readyOrQueue(ctx, playCourierAlertChime)) return;

    const now = ctx.currentTime;
    
    // Tone 1
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'square';
    osc1.frequency.setValueAtTime(987.77, now); // B5
    gain1.gain.setValueAtTime(0.3, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.2);

    // Tone 2 (higher, urgent)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(1318.51, now + 0.22); // E6
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.setValueAtTime(0.35, now + 0.22);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.22);
    osc2.stop(now + 0.48);
  } catch {}
}

/**
 * Continuous alarm loop for Kitchen (plays chime every 8 seconds until stopped).
 */
export function startKitchenAlertLoop() {
  playKitchenChime();
  if (!kitchenLoopTimer) {
    kitchenLoopTimer = setInterval(() => {
      playKitchenChime();
    }, 8000);
  }
}

export function stopKitchenAlertLoop() {
  if (pendingChime === playKitchenChime) pendingChime = null;
  if (kitchenLoopTimer) {
    clearInterval(kitchenLoopTimer);
    kitchenLoopTimer = null;
  }
}
