// Crafting and building: turning what the moor gives into light. Every craft checks the
// inventory first and returns false when the lamplighter cannot afford it.
import { LIGHT, LIGHTHOUSE_PEAT, RECIPES } from './config.js';

function canAfford(inv, cost) {
  for (const key of Object.keys(cost)) {
    if ((inv[key] ?? 0) < cost[key]) return false;
  }
  return true;
}

function pay(inv, cost) {
  for (const key of Object.keys(cost)) inv[key] -= cost[key];
}

/** 1: reed + glow-moss — a brighter torch, a wider pool of portable light. */
export function craftTorch(state) {
  if (state.player.torchLevel >= LIGHT.maxTorchLevel) return false;
  if (!canAfford(state.inv, RECIPES.torch)) return false;
  pay(state.inv, RECIPES.torch);
  state.player.torchLevel += 1;
  return true;
}

/** 2: 2 peat + 1 reed — a brazier to carry, then click to place it. */
export function craftBrazier(state) {
  if (!canAfford(state.inv, RECIPES.brazier)) return false;
  pay(state.inv, RECIPES.brazier);
  return true;
}

/** 3: 1 glow-moss — a flare bursts at the lamplighter's feet. */
export function craftFlare(state) {
  if (!canAfford(state.inv, RECIPES.flare)) return false;
  pay(state.inv, RECIPES.flare);
  for (const flare of state.flares) {
    if (!flare.alive) {
      flare.alive = true;
      flare.x = state.player.x;
      flare.y = state.player.y;
      flare.r = 0;
      flare.life = 1.6;
      return true;
    }
  }
  return false;
}

/** Click a dark lamp post while close: 1 reed lights it. */
export function lightLampPost(state, lamp) {
  if (lamp.lit) return false;
  if (state.inv.reed < 1) return false;
  state.inv.reed -= 1;
  lamp.lit = true;
  lamp.fuel = 100;
  return true;
}

/** Click a spent brazier while close: 1 peat lights it again. */
export function relightBrazier(state, brazier) {
  if (brazier.lit) return false;
  if (state.inv.peat < 1) return false;
  state.inv.peat -= 1;
  brazier.lit = true;
  brazier.fuel = 100;
  return true;
}

/** Click the lighthouse at dawn after the third night: 5 peat lights it and wins the game. */
export function lightLighthouse(state) {
  if (state.lighthouseLit) return false;
  if (state.inv.peat < LIGHTHOUSE_PEAT) return false;
  state.inv.peat -= LIGHTHOUSE_PEAT;
  state.lighthouseLit = true;
  return true;
}
