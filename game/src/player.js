// The lamplighter: movement, facing, and the three vitals (health, hunger, lamp fuel).
import { FIELD, PLAYER } from './config.js';
import { lightPools } from './lighting.js';

/** Move the player by the steering direction; returns true when the player moved. */
export function movePlayer(state, dt, dir, harmless) {
  const player = state.player;
  let dx = dir.x;
  let dy = dir.y;
  if (dx !== 0 && dy !== 0) {
    dx *= 0.7071;
    dy *= 0.7071;
  }
  const nx = player.x + dx * PLAYER.speed * dt;
  const ny = player.y + dy * PLAYER.speed * dt;
  const moved = nx !== player.x || ny !== player.y;
  player.x = Math.min(FIELD.width - 24, Math.max(24, nx));
  player.y = Math.min(FIELD.height - 24, Math.max(110, ny));
  // The lighthouse base is solid.
  const hx = 1150;
  const hy = 396;
  const ddx = player.x - hx;
  const ddy = player.y - hy;
  const dist = Math.sqrt(ddx * ddx + ddy * ddy);
  if (dist < 58 + PLAYER.radius && dist > 0) {
    player.x = hx + (ddx / dist) * (58 + PLAYER.radius);
    player.y = hy + (ddy / dist) * (58 + PLAYER.radius);
  }
  if (dx > 0) player.facing = 1;
  else if (dx < 0) player.facing = -1;
  return moved;
}

/** True when the player stands inside any pool of light. */
export function playerInLight(state) {
  const pools = lightPools(state);
  for (const pool of pools) {
    const dx = state.player.x - pool.x;
    const dy = state.player.y - pool.y;
    if (dx * dx + dy * dy < pool.r * pool.r) return true;
  }
  return false;
}

/** Drain hunger always; drain or heal health by light and dark at night. */
export function drainVitals(state, dt, inLight) {
  const player = state.player;
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
  if (state.phase === 'night') {
    player.lamp = Math.max(0, player.lamp - PLAYER.lampDrain * dt);
    if (inLight) player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.lightHeal * dt);
    else player.health = Math.max(0, player.health - PLAYER.darkDrain * dt);
  } else if (state.phase === 'dusk') {
    player.lamp = Math.max(0, player.lamp - PLAYER.lampDrain * 0.4 * dt);
    if (!inLight) player.health = Math.max(0, player.health - PLAYER.darkDrain * 0.4 * dt);
  }
  if (player.hunger <= 0) player.health = Math.max(0, player.health - 3 * dt);
}

/** Q: burn one glow-moss to refill the lantern. Returns false when there is none. */
export function refillLamp(state) {
  if (state.inv.moss < 1) return false;
  if (state.player.lamp >= PLAYER.maxLamp) return false;
  state.inv.moss -= 1;
  state.player.lamp = Math.min(PLAYER.maxLamp, state.player.lamp + PLAYER.lampRefill);
  return true;
}

/** E: eat one berry to restore hunger. Returns false when there are no berries. */
export function eatBerries(state) {
  if (state.inv.berries < 1) return false;
  if (state.player.hunger >= PLAYER.maxHunger) return false;
  state.inv.berries -= 1;
  state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + PLAYER.berryHeal);
  return true;
}
