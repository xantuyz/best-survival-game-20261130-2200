// The game's rules and state, with no drawing and no browser in it: the lamplighter, the
// lamp road, the nodes, the dark tide, the wisps and crawlers, the day-night cycle and the
// win/lose conditions. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import { CYCLE, FIELD, HARVEST, LIGHTHOUSE_PEAT, NIGHTS_TO_WIN, PLAYER, STEP, THREATS, TIDE } from './config.js';
import { randomInt, randomRange } from './random.js';
import { movePlayer, drainVitals, playerInLight, refillLamp, eatBerries } from './player.js';
import { harvestNode, tryGatherAt } from './gather.js';
import { craftTorch, craftBrazier, craftFlare, lightLampPost, lightLighthouse, relightBrazier } from './crafting.js';
import { raiseDarkTide, tideHeightAt, dawnReset } from './darktide.js';
import { spawnThreats, updateThreats, flareScaresThreats } from './threats.js';
import { ACTION_BRAZIER, ACTION_CLICK, ACTION_CRAFT, ACTION_EAT, ACTION_FLARE, ACTION_MUTE, ACTION_REFILL, ACTION_SWING, ACTION_TORCH } from './input.js';

export const EVENT_PICKUP = 1;
export const EVENT_CRAFT = 2;
export const EVENT_FLARE = 4;
export const EVENT_HIT = 8;
export const EVENT_SNUFF = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_BELL = 128;
export const EVENT_EAT = 256;
export const EVENT_LIGHT = 512;

const NODE_KINDS = ['reed', 'reed', 'reed', 'peat', 'peat', 'moss', 'moss', 'berries', 'berries'];
const LAMP_X = [330, 500, 670, 840, 1010];
const LIGHTHOUSE = { x: 1150, y: 396, radius: 58 };

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const player = {
    x: 300, y: 470, facing: 1, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    lamp: PLAYER.maxLamp, torchLevel: 1, invulnerable: 0, idleTime: 0, swing: 0,
  };
  const state = {
    seed: 0,
    phase: 'day', phaseTime: 0, night: 1, elapsed: 0,
    player, inv: { reed: 2, peat: 1, moss: 1, berries: 2 },
    nodes: [], lamps: [], braziers: [], wisps: [], crawlers: [], flares: [], sparkles: [],
    tideY: TIDE.restY, tidePush: 0,
    ghost: { x: 0, y: 0, active: false, valid: false },
    craftOpen: false, lighthouseLit: false,
    over: false, won: false, overReason: '',
    nightsSurvived: 0, lampsLitTotal: 0, gatheredTotal: 0,
    message: '', messageTime: 0,
    wispTimer: THREATS.wispSpawnInterval, crawlerTimer: THREATS.crawlerSpawnInterval,
    muted: false, carryingBrazier: false,
  };

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTime = seconds;
  }

  function addSparkle(x, y, kind) {
    for (let i = 0; i < state.sparkles.length; i += 1) {
      if (!state.sparkles[i].alive) {
        state.sparkles[i] = { x, y, life: 0.7, kind, alive: true };
        return;
      }
    }
  }

  function spawnNode(kind, x, y) {
    for (let i = 0; i < state.nodes.length; i += 1) {
      if (!state.nodes[i].alive) {
        state.nodes[i] = { kind, x, y, alive: true };
        return;
      }
    }
  }

  function scatterNodes() {
    const kinds = [...NODE_KINDS];
    for (let i = 0; i < kinds.length; i += 1) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = randomRange(random, 90, 1120);
        y = randomRange(random, 150, 640);
        tries += 1;
      } while (tries < 20 && (distance(x, y, LIGHTHOUSE.x, LIGHTHOUSE.y) < 130 || (y > 420 && y < 520 && x > 280 && x < 1060)));
      spawnNode(kinds[i], x, y);
    }
    // A few extra reeds along the road so the first minute always has something to pick.
    spawnNode('reed', 240, 540);
    spawnNode('reed', 760, 560);
    spawnNode('berries', 180, 300);
    spawnNode('moss', 940, 220);
  }

  function reset() {
    state.phase = 'day';
    state.phaseTime = 0;
    state.night = 1;
    state.elapsed = 0;
    player.x = 300;
    player.y = 470;
    player.facing = 1;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.lamp = PLAYER.maxLamp;
    player.torchLevel = 1;
    player.invulnerable = 0;
    player.idleTime = 0;
    player.swing = 0;
    state.inv = { reed: 2, peat: 1, moss: 1, berries: 2 };
    for (const node of state.nodes) node.alive = false;
    for (const wisp of state.wisps) wisp.alive = false;
    for (const crawler of state.crawlers) crawler.alive = false;
    for (const flare of state.flares) flare.alive = false;
    for (const sparkle of state.sparkles) sparkle.alive = false;
    state.braziers.length = 0;
    state.lamps.length = 0;
    for (const x of LAMP_X) state.lamps.push({ x, y: 468 + randomRange(random, -14, 14), lit: false, fuel: 100 });
    scatterNodes();
    state.tideY = TIDE.restY;
    state.tidePush = 0;
    state.ghost.active = false;
    state.carryingBrazier = false;
    state.craftOpen = false;
    state.lighthouseLit = false;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.nightsSurvived = 0;
    state.lampsLitTotal = 0;
    state.gatheredTotal = 0;
    state.message = '';
    state.messageTime = 0;
    state.wispTimer = THREATS.wispSpawnInterval;
    state.crawlerTimer = THREATS.crawlerSpawnInterval;
  }

  // Pre-allocate the threat and sparkle pools once, at boot.
  for (let i = 0; i < 40; i += 1) state.nodes.push({ kind: 'reed', x: 0, y: 0, alive: false });
  for (let i = 0; i < THREATS.maxWisps; i += 1) state.wisps.push({ x: 0, y: 0, vx: 0, vy: 0, alive: false });
  for (let i = 0; i < THREATS.maxCrawlers; i += 1) state.crawlers.push({ x: 0, y: 0, alive: false, aggro: false });
  for (let i = 0; i < 4; i += 1) state.flares.push({ x: 0, y: 0, r: 0, life: 0, alive: false });
  for (let i = 0; i < 24; i += 1) state.sparkles.push({ x: 0, y: 0, life: 0, kind: 'reed', alive: false });

  function nearestLamp(x, y, litOnly) {
    let best = null;
    let bestD = Infinity;
    for (const lamp of state.lamps) {
      if (litOnly && !lamp.lit) continue;
      const d = distance(x, y, lamp.x, lamp.y);
      if (d < bestD) {
        bestD = d;
        best = lamp;
      }
    }
    return best === null ? null : { lamp: best, d: bestD };
  }

  function nearestNode(x, y, maxD) {
    let best = null;
    let bestD = maxD;
    for (const node of state.nodes) {
      if (!node.alive) continue;
      const d = distance(x, y, node.x, node.y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  function handleClick(mx, my) {
    let events = 0;
    // The lighthouse, at dawn after the third night, ends the game.
    if (state.phase === 'dawn' && state.night >= NIGHTS_TO_WIN && distance(mx, my, LIGHTHOUSE.x, LIGHTHOUSE.y - 60) < 130) {
      if (lightLighthouse(state)) {
        events |= EVENT_WIN;
        state.won = true;
        showMessage('THE LIGHTHOUSE BURNS AGAIN', 6);
      } else {
        showMessage(`THE LIGHTHOUSE NEEDS ${LIGHTHOUSE_PEAT} PEAT`, 2.5);
      }
      return events;
    }
    // Placing a carried brazier.
    if (state.carryingBrazier) {
      if (state.ghost.valid) {
        state.braziers.push({ x: state.ghost.x, y: state.ghost.y, lit: true, fuel: 100 });
        state.carryingBrazier = false;
        state.ghost.active = false;
        addSparkle(state.ghost.x, state.ghost.y, 'peat');
        showMessage('BRAZIER LIT — A POOL OF SAFETY', 2);
        events |= EVENT_CRAFT;
      } else {
        showMessage('TOO CLOSE TO THE ROAD OR THE LIGHTHOUSE', 2);
      }
      return events;
    }
    // Lighting a lamp post (costs 1 reed) or relighting a spent brazier (1 peat).
    const lampHit = nearestLamp(mx, my, false);
    if (lampHit !== null && lampHit.d < 60 && distance(player.x, player.y, lampHit.lamp.x, lampHit.lamp.y) < 150) {
      if (!lampHit.lamp.lit) {
        if (lightLampPost(state, lampHit.lamp)) {
          state.lampsLitTotal += 1;
          addSparkle(lampHit.lamp.x, lampHit.lamp.y - 30, 'moss');
          events |= EVENT_LIGHT;
        } else {
          showMessage('A LAMP NEEDS 1 REED', 2);
        }
      }
      return events;
    }
    for (const brazier of state.braziers) {
      if (!brazier.lit && distance(mx, my, brazier.x, brazier.y) < 40 && distance(player.x, player.y, brazier.x, brazier.y) < 150) {
        if (relightBrazier(state, brazier)) {
          addSparkle(brazier.x, brazier.y - 20, 'peat');
          events |= EVENT_LIGHT;
        } else {
          showMessage('RELIGHTING NEEDS 1 PEAT', 2);
        }
        return events;
      }
    }
    // Gathering a node by clicking it.
    const taken = tryGatherAt(state, mx, my, player.x, player.y);
    if (taken !== null) {
      state.gatheredTotal += HARVEST[taken.kind] ?? 1;
      addSparkle(taken.x, taken.y, taken.kind);
      events |= EVENT_PICKUP;
    }
    return events;
  }

  function startDawn() {
    dawnReset(state, random);
    state.phase = 'dawn';
    state.phaseTime = 0;
    if (state.night >= NIGHTS_TO_WIN) {
      showMessage('DAWN OF THE LAST NIGHT — LIGHT THE LIGHTHOUSE', 6);
    } else {
      showMessage(`DAWN — NIGHT ${state.night} SURVIVED`, 4);
    }
  }

  function startDay() {
    state.night += 1;
    state.phase = 'day';
    state.phaseTime = 0;
    // Nodes regrow each morning.
    for (const kind of Object.keys(HARVEST.respawn)) {
      for (let i = 0; i < HARVEST.respawn[kind]; i += 1) {
        let x = 0;
        let y = 0;
        let tries = 0;
        do {
          x = randomRange(random, 90, 1120);
          y = randomRange(random, 150, 640);
          tries += 1;
        } while (tries < 20 && distance(x, y, LIGHTHOUSE.x, LIGHTHOUSE.y) < 130);
        spawnNode(kind, x, y);
      }
    }
    showMessage(`DAY ${state.night} — GATHER BEFORE DUSK`, 4);
  }

  /**
   * One fixed step. `input` is { dir: {x, y}, actions, mouse: {x, y, inside} }.
   * With `harmless` set (the title screen's backdrop) the world idles: no threats,
   * no vitals drain, nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.phaseTime += dt;
    if (state.messageTime > 0) state.messageTime = Math.max(0, state.messageTime - dt);

    // --- phase changes ---
    if (state.phase === 'day' && state.phaseTime >= CYCLE.day) {
      state.phase = 'dusk';
      state.phaseTime = 0;
      showMessage('DUSK — LIGHT THE LAMPS', 5);
      events |= EVENT_BELL;
    } else if (state.phase === 'dusk' && state.phaseTime >= CYCLE.dusk) {
      state.phase = 'night';
      state.phaseTime = 0;
      state.wispTimer = 6;
      state.crawlerTimer = 10;
      showMessage(`NIGHT ${state.night} — THE TIDE RISES`, 5);
      events |= EVENT_BELL;
    } else if (state.phase === 'night' && state.phaseTime >= CYCLE.night) {
      state.nightsSurvived += 1;
      startDawn();
      events |= EVENT_BELL;
    } else if (state.phase === 'dawn' && state.night < NIGHTS_TO_WIN && state.phaseTime >= 8) {
      startDay();
    }

    // --- player ---
    const moving = movePlayer(state, dt, input.dir, harmless);
    if (moving) player.idleTime = 0;
    else player.idleTime += dt;
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // --- one-shot actions ---
    const actions = input.actions;
    if (actions & ACTION_CRAFT) state.craftOpen = !state.craftOpen;
    if (actions & ACTION_MUTE) state.muted = !state.muted;
    if (!harmless && !state.over && !state.won) {
      if (actions & ACTION_TORCH) {
        if (craftTorch(state)) {
          addSparkle(player.x, player.y - 30, 'moss');
          events |= EVENT_CRAFT;
        } else showMessage('TORCH NEEDS 1 REED + 1 GLOW-MOSS', 2);
      }
      if (actions & ACTION_BRAZIER) {
        if (state.carryingBrazier) {
          state.carryingBrazier = false;
          state.ghost.active = false;
        } else if (craftBrazier(state)) {
          state.carryingBrazier = true;
          state.ghost.active = true;
          showMessage('CARRYING A BRAZIER — CLICK TO PLACE IT', 3);
          events |= EVENT_CRAFT;
        } else showMessage('BRAZIER NEEDS 2 PEAT + 1 REED', 2);
      }
      if (actions & ACTION_FLARE) {
        if (craftFlare(state)) {
          flareScaresThreats(state);
          addSparkle(player.x, player.y - 20, 'moss');
          events |= EVENT_FLARE;
        } else showMessage('FLARE NEEDS 1 GLOW-MOSS', 2);
      }
      if (actions & ACTION_EAT) {
        if (eatBerries(state)) events |= EVENT_EAT;
        else showMessage('NO BERRIES TO EAT', 2);
      }
      if (actions & ACTION_REFILL) {
        if (refillLamp(state)) events |= EVENT_CRAFT;
        else showMessage('REFILL NEEDS 1 GLOW-MOSS', 2);
      }
      if (actions & ACTION_SWING) {
        player.swing = PLAYER.swingTime;
        for (const wisp of state.wisps) {
          if (wisp.alive && distance(player.x, player.y, wisp.x, wisp.y) < PLAYER.swingReach) {
            wisp.alive = false;
            addSparkle(wisp.x, wisp.y, 'moss');
            events |= EVENT_HIT;
          }
        }
        // A torch swing does not kill a crawler, but it knocks one back off the road.
        for (const crawler of state.crawlers) {
          if (crawler.alive && distance(player.x, player.y, crawler.x, crawler.y) < PLAYER.swingReach + 20) {
            const dx = crawler.x - player.x;
            const dy = crawler.y - player.y;
            const d = Math.sqrt(dx * dx + dy * dy) || 1;
            crawler.x = Math.min(FIELD.width - 24, Math.max(24, crawler.x + (dx / d) * 130));
            crawler.y = Math.min(FIELD.height - 24, Math.max(110, crawler.y + (dy / d) * 130));
          }
        }
      }
      if (actions & ACTION_CLICK) events |= handleClick(input.mouse.x, input.mouse.y);
    }

    // --- brazier ghost follows the mouse ---
    if (state.carryingBrazier) {
      state.ghost.x = Math.min(FIELD.width - 40, Math.max(40, input.mouse.x));
      state.ghost.y = Math.min(FIELD.height - 30, Math.max(90, input.mouse.y));
      const nearRoad = state.ghost.y > 420 && state.ghost.y < 520 && state.ghost.x > 280 && state.ghost.x < 1060;
      const nearHouse = distance(state.ghost.x, state.ghost.y, LIGHTHOUSE.x, LIGHTHOUSE.y) < 130;
      let nearOther = false;
      for (const b of state.braziers) if (distance(state.ghost.x, state.ghost.y, b.x, b.y) < 70) nearOther = true;
      state.ghost.valid = !nearRoad && !nearHouse && !nearOther;
    }

    // --- walk-in gathering ---
    if (!harmless) {
      const node = nearestNode(player.x, player.y, 36);
      if (node !== null) {
        const got = harvestNode(state, node);
        if (got > 0) {
          state.gatheredTotal += got;
          addSparkle(node.x, node.y, node.kind);
          events |= EVENT_PICKUP;
        }
      }
    }

    // --- tide ---
    raiseDarkTide(state, dt);

    // --- threats at night ---
    if (state.phase === 'night' && !harmless) {
      spawnThreats(state, dt, random);
      const threatEvents = updateThreats(state, dt, random);
      if (threatEvents & EVENT_SNUFF) events |= EVENT_SNUFF;
      if (threatEvents & EVENT_HIT) events |= EVENT_HIT;
    }

    // --- vitals ---
    if (!harmless && !state.over && !state.won) {
      const inLight = playerInLight(state);
      drainVitals(state, dt, inLight);
      // Standing in the tide at night is worse than the dark.
      if (state.phase === 'night' && player.y > tideHeightAt(state, player.x)) {
        player.health -= 4 * dt;
        if (random() < dt * 0.5) showMessage('THE TIDE BITES — GET TO THE LIGHT', 1.5);
      }
    }

    // --- flares and sparkles age ---
    for (const flare of state.flares) {
      if (!flare.alive) continue;
      flare.life -= dt;
      if (flare.life <= 0) flare.alive = false;
    }
    for (const sparkle of state.sparkles) {
      if (!sparkle.alive) continue;
      sparkle.life -= dt;
      if (sparkle.life <= 0) sparkle.alive = false;
    }
    if (state.tidePush > 0) state.tidePush = Math.max(0, state.tidePush - dt * 40);

    // --- lamp and brazier fuel burns at night ---
    if (state.phase === 'night') {
      for (const lamp of state.lamps) {
        if (lamp.lit) {
          lamp.fuel -= dt * 0.7;
          if (lamp.fuel <= 0) {
            lamp.lit = false;
            lamp.fuel = 0;
            showMessage('A LAMP WENT DARK', 2);
          }
        }
      }
      for (const brazier of state.braziers) {
        if (brazier.lit) {
          brazier.fuel -= dt * 0.35;
          if (brazier.fuel <= 0) {
            brazier.lit = false;
            brazier.fuel = 0;
          }
        }
      }
    }

    // --- lose conditions ---
    if (!harmless && !state.over && !state.won) {
      if (player.health <= 0) {
        player.health = 0;
        state.over = true;
        state.overReason = player.hunger <= 0 ? 'HUNGER TOOK THE LAMPLIGHTER' : 'THE DARK TOOK THE LAMPLIGHTER';
        events |= EVENT_OVER;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, LIGHTHOUSE, showMessage };
}
