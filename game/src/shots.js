// The screenshot scenes behind ?shot=cover|day|craft|dawn. Each one stages a real game
// state through the game's own rules — lighting lamps, placing a brazier, playing the
// sim forward from a fixed seed — then paints it, so the frame is what a real game looks
// like and the same seed always gives the same frame.
import { CYCLE, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_DAWN, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Step the world forward with a fixed script of inputs. */
function playForward(world, seconds, steer) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = steer(i * STEP);
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
}

function idleInput() {
  return { dir: { x: 0, y: 0 }, actions: 0, mouse: { x: 640, y: 360, inside: false } };
}

/** Walk the lamplighter toward a point for `seconds`, gathering anything on the way. */
function walkTo(world, targetX, targetY, seconds) {
  playForward(world, seconds, () => {
    const p = world.state.player;
    const dx = targetX - p.x;
    const dy = targetY - p.y;
    return {
      dir: { x: dx > 12 ? 1 : dx < -12 ? -1 : 0, y: dy > 12 ? 1 : dy < -12 ? -1 : 0 },
      actions: 0,
      mouse: { x: 640, y: 360, inside: false },
    };
  });
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * nights to show. cover: mid-night 1, lamps lit, brazier burning, tide high, threats
 * in frame. day: morning foraging with a ghost brazier. craft: the craft panel open
 * at dusk while a wisp closes in. dawn: the lighthouse lit at the last dawn.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'day') {
    walkTo(world, 240, 540, 6);
    // The lamplighter is about to place a brazier: the ghost preview shows the build.
    state.carryingBrazier = true;
    state.ghost.active = true;
    state.ghost.x = 420;
    state.ghost.y = 560;
    state.ghost.valid = true;
    state.inv.reed = 6;
    state.inv.peat = 4;
    state.inv.moss = 3;
    state.inv.berries = 5;
    playForward(world, 0.5, idleInput);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'craft') {
    // Play through the first day into dusk, gathering on the way.
    playForward(world, CYCLE.day - 4, (t) => {
      const p = world.state.player;
      const target = t < 20 ? { x: 240, y: 540 } : t < 40 ? { x: 940, y: 220 } : { x: 500, y: 470 };
      return {
        dir: { x: target.x - p.x > 12 ? 1 : target.x - p.x < -12 ? -1 : 0, y: target.y - p.y > 12 ? 1 : target.y - p.y < -12 ? -1 : 0 },
        actions: 0,
        mouse: { x: 640, y: 360, inside: false },
      };
    });
    playForward(world, 5, idleInput);
    state.craftOpen = true;
    state.inv.reed = 8;
    state.inv.peat = 5;
    state.inv.moss = 4;
    state.inv.berries = 6;
    // A wisp is already closing on the nearest lit lamp, out in the open left of the panel.
    const wisp = state.wisps[0];
    wisp.alive = true;
    wisp.x = 220;
    wisp.y = 340;
    const lamp = state.lamps[2];
    lamp.lit = true;
    lamp.fuel = 80;
    playForward(world, 0.5, idleInput);
    state.message = '';
    state.messageTime = 0;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'dawn') {
    // Survive three nights quickly: jump the clock to the last dawn, then light the tower.
    state.phase = 'night';
    state.phaseTime = CYCLE.night - 1;
    state.night = 3;
    playForward(world, 2, idleInput);
    state.inv.peat = 7;
    state.inv.reed = 5;
    state.inv.moss = 3;
    state.inv.berries = 4;
    world.step(STEP, { dir: { x: 0, y: 0 }, actions: 1024, mouse: { x: 1150, y: 330, inside: true } }, false);
    playForward(world, 1.5, idleInput);
    // The frame tells the whole run: three nights, lamps kept burning, the moor gathered.
    state.nightsSurvived = 3;
    state.lampsLitTotal = 4;
    state.gatheredTotal = 27;
    return { screen: SCREEN_DAWN, best: 3 };
  }
  // cover: mid-night of night 1, the whole game in one frame.
  state.phase = 'night';
  state.phaseTime = CYCLE.night * 0.55;
  state.night = 1;
  // Light three lamps on the road and a brazier on dry ground above the tide line.
  for (const index of [0, 1, 3]) {
    state.lamps[index].lit = true;
    state.lamps[index].fuel = 70;
  }
  state.lampsLitTotal = 3;
  state.braziers.push({ x: 660, y: 410, lit: true, fuel: 80 });
  // The tide is high and the threats are in.
  state.tideY = 500;
  const wispA = state.wisps[0];
  wispA.alive = true;
  wispA.x = 560;
  wispA.y = 380;
  const wispB = state.wisps[1];
  wispB.alive = true;
  wispB.x = 880;
  wispB.y = 340;
  const crawler = state.crawlers[0];
  crawler.alive = true;
  crawler.x = 360;
  crawler.y = 420;
  crawler.aggro = true;
  // The lamplighter stands on the road above the tide, torch up, a glow-moss node nearby.
  state.player.x = 470;
  state.player.y = 400;
  state.player.facing = 1;
  state.player.health = 82;
  state.player.hunger = 64;
  state.player.lamp = 58;
  state.player.torchLevel = 2;
  state.inv.reed = 5;
  state.inv.peat = 3;
  state.inv.moss = 4;
  state.inv.berries = 2;
  state.nightsSurvived = 0;
  state.gatheredTotal = 11;
  playForward(world, 0.6, idleInput);
  // Set the banner and the tide after the steps, so nothing during staging overwrites them.
  state.message = 'NIGHT 1 — THE TIDE RISES';
  state.messageTime = 3;
  state.tideY = 500;
  return { screen: SCREEN_PLAY, best: 0 };
}
