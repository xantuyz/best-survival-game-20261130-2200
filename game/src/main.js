// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and dawn.
//
// ?seed=N fixes the moor's layout. ?shot=cover|day|craft|dawn (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BELL, EVENT_CRAFT, EVENT_EAT, EVENT_FLARE, EVENT_HIT, EVENT_LIGHT, EVENT_OVER, EVENT_PICKUP, EVENT_SNUFF, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_DAWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, light the lamps at dusk, survive the night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.nightsSurvived > best) {
      best = world.state.nightsSurvived;
      saveBest(best);
    }
    announce(`Game over. ${world.state.overReason}. ${world.state.nightsSurvived} nights survived.`);
  }

  function winGame() {
    screen = SCREEN_DAWN;
    if (world.state.nightsSurvived > best) {
      best = world.state.nightsSurvived;
      saveBest(best);
    }
    announce('Dawn. The lighthouse burns again. You survived all three nights.');
  }

  function handleEvents(events) {
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_LIGHT) audio.light();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_SNUFF) audio.snuff();
    if (events & EVENT_BELL) {
      audio.bell();
      if (world.state.phase === 'dusk' || world.state.phase === 'night') audio.startDrone();
      else audio.stopDrone();
    }
    if (events & EVENT_OVER) endGame();
    if (events & EVENT_WIN) winGame();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      world.state.muted = !world.state.muted;
      audio.setMuted(world.state.muted);
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_DAWN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dir: { x: 0, y: 0 }, actions: 0, mouse: input.mouse() }, true);
      return;
    }
    const events = world.step(STEP, { dir: input.direction(), actions, mouse: input.mouse() }, false);
    handleEvents(events);
    // Reaching dawn after the third night shows the dawn screen even before the tower burns.
    if (world.state.phase === 'dawn' && world.state.night >= 3 && screen === SCREEN_PLAY && !world.state.won) {
      screen = SCREEN_DAWN;
      announce('Dawn of the last night. Light the lighthouse.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot presses belong to the first step of the frame only: later catch-up
      // steps in the same frame must not craft, eat or swing again.
      let pendingActions = actions;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(pendingActions);
        pendingActions = 0;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the tide rise unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwick, the last lamplighter. Press Enter to begin the first night.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
