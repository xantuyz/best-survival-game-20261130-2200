// Lighting: every pool of light in the world, and the tint of the sky by the hour.
// The renderer cuts these pools out of the night; the rules ask them whether a spot
// is lit (health in the dark, the tide held back, wisps choosing a target).
import { LIGHT, PALETTE } from './config.js';

/** The lamplighter's own light radius: lantern fuel plus torch levels. */
export function torchRadius(state) {
  const player = state.player;
  const lantern = player.lamp > 0 ? LIGHT.lantern : 34;
  return lantern + (player.torchLevel - 1) * LIGHT.torchPerLevel;
}

/** Every light in the world right now, as {x, y, r} pools. */
export function lightPools(state) {
  const pools = [];
  pools.push({ x: state.player.x, y: state.player.y - 8, r: torchRadius(state) });
  for (const lamp of state.lamps) {
    if (lamp.lit) pools.push({ x: lamp.x, y: lamp.y - 34, r: LIGHT.lamp });
  }
  for (const brazier of state.braziers) {
    if (brazier.lit) pools.push({ x: brazier.x, y: brazier.y - 18, r: LIGHT.brazier });
  }
  for (const flare of state.flares) {
    if (flare.alive) pools.push({ x: flare.x, y: flare.y, r: LIGHT.flare * Math.min(1, flare.life) });
  }
  if (state.lighthouseLit) pools.push({ x: 1150, y: 300, r: LIGHT.lighthouse });
  return pools;
}

/** A flare burst: a short-lived pool of light at the lamplighter's feet. */
export function flareBurst(state) {
  for (const flare of state.flares) {
    if (flare.alive) return { x: flare.x, y: flare.y, r: LIGHT.flare * Math.min(1, flare.life) };
  }
  return null;
}

/** Sky colours and darkness for the phase: 0 is full day, 1 is deep night. */
export function dayNightTint(state) {
  if (state.phase === 'day') return { top: PALETTE.skyDay[0], bottom: PALETTE.skyDay[1], dark: 0, moor: PALETTE.moorDay };
  if (state.phase === 'dusk') {
    const p = Math.min(1, state.phaseTime / 10);
    return { top: PALETTE.skyDusk[0], bottom: PALETTE.skyDusk[1], dark: 0.3 + p * 0.15, moor: PALETTE.moorDusk };
  }
  if (state.phase === 'night') return { top: PALETTE.skyNight[0], bottom: PALETTE.skyNight[1], dark: 0.76, moor: PALETTE.moorNight };
  return { top: PALETTE.skyDawn[0], bottom: PALETTE.skyDawn[1], dark: 0.12, moor: PALETTE.moorDawn };
}
