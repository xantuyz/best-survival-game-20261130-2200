// The dark tide: the night's front, rising from the bottom edge like cold water.
// Only light holds it back — each lit lamp or brazier pushes the line down near it,
// and a flare shoves the whole front back for a while.
import { CYCLE, NIGHTS_TO_WIN, TIDE } from './config.js';
import { lightPools } from './lighting.js';

/** Advance the tide with the night's progress. Called every step. */
export function raiseDarkTide(state, dt) {
  if (state.phase === 'night') {
    const progress = Math.min(1, state.phaseTime / CYCLE.night);
    const surge = state.night >= NIGHTS_TO_WIN ? TIDE.surgeNight3 * progress : 0;
    const target = TIDE.restY - progress * (TIDE.restY - TIDE.crestY) - surge + state.tidePush;
    state.tideY += (target - state.tideY) * Math.min(1, dt * 1.5);
  } else if (state.phase === 'dawn' || state.phase === 'day') {
    // At dawn the tide drains away; by mid-morning the moor is dry again.
    const target = TIDE.restY;
    state.tideY += (target - state.tideY) * Math.min(1, dt * 0.8);
  }
}

/** The tide's surface at one x: lower where a pool of light holds it back. */
export function tideHeightAt(state, x) {
  let push = 0;
  const pools = lightPools(state);
  for (const pool of pools) {
    const dx = Math.abs(x - pool.x);
    if (dx < TIDE.pushRadius) push += TIDE.lightPush * (1 - dx / TIDE.pushRadius);
  }
  return state.tideY - Math.min(110, push);
}

/** A flare bursts: the whole front is shoved back and stays back a while. */
export function flarePushesTide(state, amount) {
  state.tidePush = Math.min(150, state.tidePush + amount);
}

/** Dawn: the tide drains, the night's threats are gone, the moor is quiet again. */
export function dawnReset(state) {
  state.tideY = TIDE.restY;
  state.tidePush = 0;
  for (const wisp of state.wisps) wisp.alive = false;
  for (const crawler of state.crawlers) crawler.alive = false;
  for (const flare of state.flares) flare.alive = false;
}
