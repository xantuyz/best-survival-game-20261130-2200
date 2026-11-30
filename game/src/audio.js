// Sound: small WebAudio blips, no audio files and no network. Everything is guarded:
// if the browser has no audio, the game plays silent and nothing breaks.

let context = null;
let muted = false;
let droneNodes = null;

function ensureContext() {
  if (context !== null) return context;
  try {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
  } catch {
    context = null;
  }
  return context;
}

function blip(freq, duration, type, gain) {
  if (muted) return;
  const ctx = ensureContext();
  if (ctx === null) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Sound is garnish; a failure here never stops the game.
  }
}

export function createAudio() {
  return {
    setMuted(value) {
      muted = value;
      if (muted && droneNodes !== null) {
        try {
          droneNodes.osc.stop();
        } catch {
          // Already stopped.
        }
        droneNodes = null;
      }
    },
    pickup() {
      blip(880, 0.12, 'sine', 0.12);
      setTimeout(() => blip(1320, 0.1, 'sine', 0.08), 60);
    },
    craft() {
      blip(520, 0.1, 'triangle', 0.12);
      setTimeout(() => blip(780, 0.14, 'triangle', 0.1), 70);
    },
    flare() {
      blip(220, 0.35, 'sawtooth', 0.1);
      setTimeout(() => blip(440, 0.3, 'sine', 0.1), 90);
    },
    bell() {
      blip(392, 0.9, 'sine', 0.14);
      setTimeout(() => blip(523, 0.9, 'sine', 0.1), 180);
    },
    hit() {
      blip(140, 0.2, 'square', 0.12);
    },
    snuff() {
      blip(660, 0.4, 'sine', 0.1);
      setTimeout(() => blip(330, 0.5, 'sine', 0.08), 120);
    },
    eat() {
      blip(660, 0.09, 'sine', 0.1);
    },
    light() {
      blip(1046, 0.2, 'sine', 0.1);
    },
    /** A low night drone that starts at dusk and stops at dawn. */
    startDrone() {
      if (muted || droneNodes !== null) return;
      const ctx = ensureContext();
      if (ctx === null) return;
      try {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 55;
        amp.gain.value = 0.035;
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start();
        droneNodes = { osc, amp };
      } catch {
        droneNodes = null;
      }
    },
    stopDrone() {
      if (droneNodes === null) return;
      try {
        droneNodes.amp.gain.linearRampToValueAtTime(0.0001, droneNodes.amp.context.currentTime + 0.5);
        droneNodes.osc.stop(droneNodes.amp.context.currentTime + 0.6);
      } catch {
        // Already stopped.
      }
      droneNodes = null;
    },
  };
}
