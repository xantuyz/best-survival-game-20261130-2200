// The night's threats: bog-wisps that steal light, and sump-crawlers that hunt the still.
import { FLARE, PLAYER, THREATS } from './config.js';
import { flarePushesTide } from './darktide.js';

export const EVENT_SNUFF = 16;
export const EVENT_HIT = 8;

function freeThreat(pool) {
  for (let i = 0; i < pool.length; i += 1) if (!pool[i].alive) return pool[i];
  return null;
}

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Spawn a wisp from the tide, drifting up toward the nearest light it can steal. */
export function spawnWisp(state, random) {
  const wisp = freeThreat(state.wisps);
  if (wisp === null) return;
  wisp.alive = true;
  wisp.x = 80 + random() * 1120;
  wisp.y = 700;
  wisp.vx = 0;
  wisp.vy = 0;
}

/** Spawn a crawler at the moor's edge, already looking for the lamplighter. */
export function spawnCrawler(state, random) {
  const crawler = freeThreat(state.crawlers);
  if (crawler === null) return;
  crawler.alive = true;
  crawler.aggro = false;
  if (random() < 0.5) {
    crawler.x = 40;
    crawler.y = 200 + random() * 440;
  } else {
    crawler.x = 1240;
    crawler.y = 200 + random() * 440;
  }
}

/** Night spawning: wisps first, crawlers once the night is under way. */
export function spawnThreats(state, dt, random) {
  state.wispTimer -= dt;
  if (state.wispTimer <= 0) {
    spawnWisp(state, random);
    state.wispTimer = THREATS.wispSpawnInterval;
  }
  state.crawlerTimer -= dt;
  if (state.crawlerTimer <= 0 && state.phaseTime > 20) {
    spawnCrawler(state, random);
    state.crawlerTimer = THREATS.crawlerSpawnInterval;
  }
}

/** The nearest lit lamp or brazier a wisp can steal — or the lamplighter's own lantern. */
export function wispSeekLight(state, wisp) {
  let tx = state.player.x;
  let ty = state.player.y;
  let bestD = distance(wisp.x, wisp.y, tx, ty);
  for (const lamp of state.lamps) {
    if (!lamp.lit) continue;
    const d = distance(wisp.x, wisp.y, lamp.x, lamp.y - 30);
    if (d < bestD) {
      bestD = d;
      tx = lamp.x;
      ty = lamp.y - 30;
    }
  }
  for (const brazier of state.braziers) {
    if (!brazier.lit) continue;
    const d = distance(wisp.x, wisp.y, brazier.x, brazier.y - 16);
    if (d < bestD) {
      bestD = d;
      tx = brazier.x;
      ty = brazier.y - 16;
    }
  }
  return { x: tx, y: ty };
}

/** A wisp that reaches a lit lamp snuffs it: the light dies and the wisp with it. */
export function snuffLamp(state, wisp) {
  for (const lamp of state.lamps) {
    if (lamp.lit && distance(wisp.x, wisp.y, lamp.x, lamp.y - 30) < THREATS.wispSnuffRange) {
      lamp.lit = false;
      lamp.fuel = 0;
      wisp.alive = false;
      return true;
    }
  }
  for (const brazier of state.braziers) {
    if (brazier.lit && distance(wisp.x, wisp.y, brazier.x, brazier.y - 16) < THREATS.wispSnuffRange) {
      brazier.lit = false;
      brazier.fuel = 0;
      wisp.alive = false;
      return true;
    }
  }
  return false;
}

/** A crawler stalks the lamplighter; it quickens when its prey stands still too long. */
export function crawlerStalk(state, crawler, dt) {
  const player = state.player;
  const idle = player.idleTime > PLAYER.idleAggro;
  const speed = idle ? THREATS.crawlerAggroSpeed : THREATS.crawlerSpeed;
  const dx = player.x - crawler.x;
  const dy = player.y - crawler.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  crawler.x += (dx / d) * speed * dt;
  crawler.y += (dy / d) * speed * dt;
  crawler.aggro = idle;
  if (d < PLAYER.radius + 18 && player.invulnerable === 0) {
    player.health = Math.max(0, player.health - THREATS.crawlerTouchDamage);
    player.invulnerable = PLAYER.invulnerable;
    // The hit knocks the lamplighter away from the crawler, and the crawler recoils too.
    player.x = Math.min(1256, Math.max(24, player.x + (dx / d) * 46));
    player.y = Math.min(696, Math.max(110, player.y + (dy / d) * 46));
    crawler.x = Math.min(1256, Math.max(24, crawler.x - (dx / d) * 60));
    crawler.y = Math.min(696, Math.max(110, crawler.y - (dy / d) * 60));
    return true;
  }
  return false;
}

/** Move every threat one step; returns EVENT_SNUFF / EVENT_HIT flags. */
export function updateThreats(state, dt, random) {
  let events = 0;
  for (const wisp of state.wisps) {
    if (!wisp.alive) continue;
    const target = wispSeekLight(state, wisp);
    const dx = target.x - wisp.x;
    const dy = target.y - wisp.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const wobble = Math.sin(state.elapsed * 3 + wisp.x * 0.05) * 18;
    wisp.x += (dx / d) * THREATS.wispSpeed * dt + wobble * dt;
    wisp.y += (dy / d) * THREATS.wispSpeed * dt;
    if (snuffLamp(state, wisp)) events |= EVENT_SNUFF;
  }
  for (const crawler of state.crawlers) {
    if (!crawler.alive) continue;
    if (crawlerStalk(state, crawler, dt)) events |= EVENT_HIT;
  }
  return events;
}

/** A flare bursts: wisps and crawlers in its radius die, the tide is shoved back. */
export function flareScaresThreats(state) {
  for (const wisp of state.wisps) {
    if (wisp.alive && distance(state.player.x, state.player.y, wisp.x, wisp.y) < FLARE.killRadius) wisp.alive = false;
  }
  for (const crawler of state.crawlers) {
    if (crawler.alive && distance(state.player.x, state.player.y, crawler.x, crawler.y) < FLARE.killRadius) crawler.alive = false;
  }
  flarePushesTide(state, FLARE.pushBack);
}
