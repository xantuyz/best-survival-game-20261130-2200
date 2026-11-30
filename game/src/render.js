// The renderer: everything the player sees, painted on one 1280x720 canvas. The world is
// drawn first (sky, moor, road, lighthouse, lamps, nodes, the lamplighter, the tide), then
// a darkness layer with a hole cut for every pool of light, then the HUD and the screens.
// No images, no fonts from the network: every shape is drawn, every letter is system type.
import { CYCLE, FIELD, LIGHT, LIGHTHOUSE_PEAT, NIGHTS_TO_WIN, PALETTE, FONT } from './config.js';
import { dayNightTint, lightPools, torchRadius } from './lighting.js';
import { tideHeightAt } from './darktide.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_DAWN = 'dawn';

/** Deterministic star field and grass tufts, so every run paints the same sky and moor. */
function seededPositions(count, seed, width, height) {
  const out = [];
  let a = seed | 0;
  for (let i = 0; i < count; i += 1) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const x = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    a = (a + 0x6d2b79f5) | 0;
    t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const y = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    out.push({ x: x * width, y: y * height });
  }
  return out;
}

const STARS = seededPositions(90, 1234567, 1280, 300);
const TUFTS = seededPositions(70, 7654321, 1280, 560);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBar(ctx, x, y, w, h, fraction, fill, label, valueText) {
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  roundRect(ctx, x - 6, y - 20, w + 12, h + 26, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x, y - 4);
  if (valueText) {
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w, y - 4);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#10151f';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  const fw = Math.max(0, Math.min(1, fraction)) * w;
  if (fw > 2) {
    roundRect(ctx, x, y, fw, h, 5);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(242, 234, 216, 0.5)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 5);
  ctx.stroke();
}

function drawSky(ctx, tint, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, 460);
  grad.addColorStop(0, tint.top);
  grad.addColorStop(1, tint.bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, 470);
  if (state.phase === 'night' || state.phase === 'dusk') {
    for (const star of STARS) {
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(state.elapsed * 1.5 + star.x));
      ctx.fillStyle = `rgba(230, 238, 255, ${state.phase === 'night' ? twinkle : twinkle * 0.4})`;
      ctx.fillRect(star.x, star.y, 2, 2);
    }
  }
  // Sun by day and dawn, a low ember at dusk, the moon at night.
  if (state.phase === 'day') {
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(1080, 110, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 233, 168, 0.25)';
    ctx.beginPath();
    ctx.arc(1080, 110, 70, 0, Math.PI * 2);
    ctx.fill();
  } else if (state.phase === 'dusk') {
    ctx.fillStyle = '#ff9a4d';
    ctx.beginPath();
    ctx.arc(240, 300, 34, 0, Math.PI * 2);
    ctx.fill();
  } else if (state.phase === 'night') {
    ctx.fillStyle = 'rgba(226, 234, 250, 0.16)';
    ctx.beginPath();
    ctx.arc(1020, 100, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2eafa';
    ctx.beginPath();
    ctx.arc(1020, 100, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9c4d8';
    ctx.beginPath();
    ctx.arc(1008, 92, 7, 0, Math.PI * 2);
    ctx.arc(1032, 110, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(640, 150, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 243, 196, 0.3)';
    ctx.beginPath();
    ctx.arc(640, 150, 78, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far hills.
  ctx.fillStyle = tint.dark > 0.5 ? '#0c1420' : 'rgba(40, 60, 50, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  ctx.quadraticCurveTo(220, 380, 460, 452);
  ctx.quadraticCurveTo(760, 400, 1000, 458);
  ctx.quadraticCurveTo(1160, 420, 1280, 452);
  ctx.lineTo(1280, 470);
  ctx.closePath();
  ctx.fill();
}

function drawMoor(ctx, tint, state) {
  ctx.fillStyle = tint.moor;
  ctx.fillRect(0, 460, FIELD.width, 260);
  // Ponds catch the sky.
  const ponds = [
    { x: 180, y: 600, rx: 130, ry: 26 },
    { x: 620, y: 640, rx: 170, ry: 24 },
    { x: 1040, y: 620, rx: 120, ry: 22 },
  ];
  for (const pond of ponds) {
    ctx.fillStyle = state.phase === 'night' ? '#0e1c30' : '#7fa8b8';
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 234, 216, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx - 14, pond.ry - 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Grass tufts.
  ctx.strokeStyle = 'rgba(20, 32, 22, 0.5)';
  ctx.lineWidth = 2;
  for (const tuft of TUFTS) {
    const y = 480 + tuft.y;
    const sway = Math.sin(state.elapsed * 1.2 + tuft.x * 0.1) * 2;
    ctx.beginPath();
    ctx.moveTo(tuft.x, y);
    ctx.lineTo(tuft.x - 4 + sway, y - 12);
    ctx.moveTo(tuft.x + 3, y);
    ctx.lineTo(tuft.x + 6 + sway, y - 14);
    ctx.moveTo(tuft.x, y);
    ctx.lineTo(tuft.x + sway, y - 16);
    ctx.stroke();
  }
  // The lamp road: a dirt track from the left edge to the lighthouse.
  ctx.fillStyle = PALETTE.path;
  ctx.beginPath();
  ctx.moveTo(150, 500);
  ctx.quadraticCurveTo(500, 440, 830, 478);
  ctx.quadraticCurveTo(1000, 496, 1150, 452);
  ctx.lineTo(1150, 500);
  ctx.quadraticCurveTo(1000, 540, 830, 522);
  ctx.quadraticCurveTo(500, 486, 150, 546);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.pathEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = 'rgba(60, 44, 28, 0.6)';
  for (let i = 0; i < 14; i += 1) {
    const t = i / 13;
    const x = 200 + t * 900 + ((i * 37) % 40) - 20;
    const y = 500 - Math.sin(t * Math.PI) * 12 + ((i * 53) % 18) - 9;
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighthouse(ctx, state) {
  const x = 1150;
  const baseY = 460;
  const flicker = state.lighthouseLit ? 0.85 + 0.15 * Math.sin(state.elapsed * 6) : 1;
  // Rotating beam once lit.
  if (state.lighthouseLit) {
    const angle = state.elapsed * 0.5;
    ctx.save();
    ctx.translate(x, 300);
    ctx.rotate(Math.sin(angle) * 0.9);
    const beam = ctx.createLinearGradient(0, 0, -420, 0);
    beam.addColorStop(0, `rgba(255, 220, 130, ${0.62 * flicker})`);
    beam.addColorStop(1, 'rgba(255, 220, 130, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-420, -70);
    ctx.lineTo(-420, 70);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Tower.
  ctx.fillStyle = '#cfc4ae';
  ctx.beginPath();
  ctx.moveTo(x - 34, baseY);
  ctx.lineTo(x - 20, 306);
  ctx.lineTo(x + 20, 306);
  ctx.lineTo(x + 34, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a4a3a';
  ctx.fillRect(x - 27, 380, 54, 14);
  ctx.fillRect(x - 23, 340, 46, 12);
  // Lamp room.
  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(x - 24, 282, 48, 26);
  ctx.fillStyle = state.lighthouseLit ? `rgba(255, 214, 110, ${flicker})` : '#3d4a5e';
  ctx.fillRect(x - 18, 286, 36, 18);
  ctx.fillStyle = '#1c2029';
  ctx.beginPath();
  ctx.moveTo(x - 28, 282);
  ctx.lineTo(x, 262);
  ctx.lineTo(x + 28, 282);
  ctx.closePath();
  ctx.fill();
  // Door.
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x - 10, baseY - 34, 20, 34);
  if (state.lighthouseLit) {
    ctx.fillStyle = `rgba(255, 214, 110, ${0.35 * flicker})`;
    ctx.beginPath();
    ctx.arc(x, 295, 60, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLampPost(ctx, lamp, state) {
  const flicker = lamp.lit ? 0.85 + 0.15 * Math.sin(state.elapsed * 7 + lamp.x) : 1;
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(lamp.x, lamp.y);
  ctx.lineTo(lamp.x, lamp.y - 64);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lamp.x, lamp.y - 64);
  ctx.lineTo(lamp.x + 14, lamp.y - 64);
  ctx.stroke();
  if (lamp.lit) {
    ctx.fillStyle = `rgba(255, 217, 138, ${0.3 * flicker})`;
    ctx.beginPath();
    ctx.arc(lamp.x + 14, lamp.y - 52, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = lamp.lit ? `rgba(255, 205, 100, ${flicker})` : '#5a6068';
  ctx.beginPath();
  ctx.arc(lamp.x + 14, lamp.y - 52, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#241a10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(lamp.x + 14, lamp.y - 52, 9, 0, Math.PI * 2);
  ctx.stroke();
}

function drawNode(ctx, node, state) {
  const bob = Math.sin(state.elapsed * 2 + node.x * 0.07) * 2;
  const x = node.x;
  const y = node.y + bob;
  if (node.kind === 'reed') {
    ctx.strokeStyle = PALETTE.reed;
    ctx.lineWidth = 3;
    for (const off of [-8, -2, 4, 9]) {
      ctx.beginPath();
      ctx.moveTo(x + off, y);
      ctx.quadraticCurveTo(x + off - 3, y - 18, x + off + (off % 5), y - 30);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8d98a';
    ctx.beginPath();
    ctx.arc(x + 4, y - 32, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'peat') {
    ctx.fillStyle = PALETTE.peat;
    ctx.beginPath();
    ctx.ellipse(x, y, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c1c10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 6);
    ctx.lineTo(x - 12, y - 16);
    ctx.moveTo(x + 2, y - 10);
    ctx.lineTo(x + 4, y - 20);
    ctx.moveTo(x + 12, y - 6);
    ctx.lineTo(x + 14, y - 14);
    ctx.stroke();
  } else if (node.kind === 'moss') {
    ctx.fillStyle = '#3d5a52';
    ctx.beginPath();
    ctx.ellipse(x, y, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    const glow = 0.7 + 0.3 * Math.sin(state.elapsed * 3 + node.x);
    ctx.fillStyle = `rgba(95, 232, 192, ${glow})`;
    for (const off of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.arc(x + off, y - 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#3d5a2e';
    ctx.beginPath();
    ctx.arc(x, y - 8, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.berry;
    for (const off of [[-8, -12], [4, -16], [10, -6], [-2, -4]]) {
      ctx.beginPath();
      ctx.arc(x + off[0], y + off[1], 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBrazier(ctx, brazier, state) {
  const flicker = brazier.lit ? 0.85 + 0.15 * Math.sin(state.elapsed * 9 + brazier.x) : 1;
  ctx.fillStyle = '#5a5a60';
  ctx.beginPath();
  ctx.moveTo(brazier.x - 22, brazier.y - 8);
  ctx.lineTo(brazier.x + 22, brazier.y - 8);
  ctx.lineTo(brazier.x + 12, brazier.y + 8);
  ctx.lineTo(brazier.x - 12, brazier.y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a3a40';
  ctx.fillRect(brazier.x - 4, brazier.y + 8, 8, 12);
  if (brazier.lit) {
    ctx.fillStyle = `rgba(255, 170, 60, ${0.3 * flicker})`;
    ctx.beginPath();
    ctx.arc(brazier.x, brazier.y - 16, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.moveTo(brazier.x - 10, brazier.y - 8);
    ctx.quadraticCurveTo(brazier.x - 4, brazier.y - 30, brazier.x, brazier.y - 22 - 6 * flicker);
    ctx.quadraticCurveTo(brazier.x + 4, brazier.y - 30, brazier.x + 10, brazier.y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(brazier.x - 5, brazier.y - 8);
    ctx.quadraticCurveTo(brazier.x, brazier.y - 22, brazier.x + 5, brazier.y - 8);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#2c2c30';
    ctx.beginPath();
    ctx.ellipse(brazier.x, brazier.y - 8, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const blink = p.invulnerable > 0 && Math.floor(state.elapsed * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 16, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#b06a28';
  ctx.beginPath();
  ctx.moveTo(p.x - 14, p.y + 14);
  ctx.quadraticCurveTo(p.x - 18, p.y - 12, p.x, p.y - 16);
  ctx.quadraticCurveTo(p.x + 18, p.y - 12, p.x + 14, p.y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6b3d14';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#8a4d1c';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 20, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1210';
  ctx.beginPath();
  ctx.arc(p.x + p.facing * 3, p.y - 20, 6, 0, Math.PI * 2);
  ctx.fill();
  // Torch flame over the shoulder.
  if (p.torchLevel > 0) {
    const fl = 0.8 + 0.2 * Math.sin(state.elapsed * 11);
    ctx.fillStyle = `rgba(255, 150, 50, ${fl})`;
    ctx.beginPath();
    ctx.moveTo(p.x - p.facing * 12, p.y - 26);
    ctx.quadraticCurveTo(p.x - p.facing * 18, p.y - 40, p.x - p.facing * 12, p.y - 44);
    ctx.quadraticCurveTo(p.x - p.facing * 6, p.y - 40, p.x - p.facing * 12, p.y - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Lantern in the facing hand.
  const lx = p.x + p.facing * 18;
  const glow = p.lamp > 0 ? 0.35 + 0.15 * Math.sin(state.elapsed * 5) : 0.1;
  ctx.fillStyle = `rgba(255, 210, 110, ${glow})`;
  ctx.beginPath();
  ctx.arc(lx, p.y - 6, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(lx - 5, p.y - 12, 10, 12);
  ctx.fillStyle = p.lamp > 0 ? '#ffd23e' : '#5a6068';
  ctx.fillRect(lx - 3, p.y - 9, 6, 6);
  // Torch swing arc.
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255, 220, 140, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 10, 46, p.facing > 0 ? -1.2 : Math.PI - 1.2, p.facing > 0 ? 1.2 : Math.PI + 1.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWisp(ctx, wisp, state) {
  const pulse = 0.7 + 0.3 * Math.sin(state.elapsed * 6 + wisp.y);
  ctx.fillStyle = `rgba(159, 216, 255, ${0.25 * pulse})`;
  ctx.beginPath();
  ctx.arc(wisp.x, wisp.y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(210, 238, 255, ${pulse})`;
  ctx.beginPath();
  ctx.arc(wisp.x, wisp.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(wisp.x - 2, wisp.y - 2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(159, 216, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wisp.x, wisp.y + 8);
  ctx.quadraticCurveTo(wisp.x - 8, wisp.y + 22, wisp.x - 4, wisp.y + 34);
  ctx.stroke();
}

function drawCrawler(ctx, crawler, state) {
  const bob = Math.sin(state.elapsed * 8 + crawler.x) * 2;
  ctx.strokeStyle = '#0a0806';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    for (const leg of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(crawler.x + leg, crawler.y + bob);
      ctx.lineTo(crawler.x + leg + side * 12, crawler.y + 10 + bob);
      ctx.stroke();
    }
  }
  ctx.fillStyle = PALETTE.crawler;
  ctx.beginPath();
  ctx.ellipse(crawler.x, crawler.y + bob, 20, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = crawler.aggro ? '#ff3b30' : '#c22a2a';
  ctx.beginPath();
  ctx.arc(crawler.x - 6, crawler.y - 4 + bob, 3, 0, Math.PI * 2);
  ctx.arc(crawler.x + 6, crawler.y - 4 + bob, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawSparkle(ctx, sparkle, state) {
  const t = sparkle.life / 0.7;
  const size = 4 + (1 - t) * 10;
  const alpha = Math.min(1, t * 2);
  ctx.save();
  ctx.translate(sparkle.x, sparkle.y - 10 - (1 - t) * 18);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(2, -2, size, 0);
  ctx.quadraticCurveTo(2, 2, 0, size);
  ctx.quadraticCurveTo(-2, 2, -size, 0);
  ctx.quadraticCurveTo(-2, -2, 0, -size);
  ctx.fill();
  ctx.restore();
}

function drawTide(ctx, state) {
  if (state.tideY >= FIELD.height - 2 && state.phase !== 'night') return;
  const grad = ctx.createLinearGradient(0, state.tideY - 60, 0, FIELD.height);
  grad.addColorStop(0, '#12233d');
  grad.addColorStop(1, '#050a16');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, FIELD.height);
  ctx.lineTo(0, tideHeightAt(state, 0));
  for (let x = 0; x <= FIELD.width; x += 16) {
    ctx.lineTo(x, tideHeightAt(state, x) + Math.sin(x * 0.05 + state.elapsed * 2) * 4);
  }
  ctx.lineTo(FIELD.width, FIELD.height);
  ctx.closePath();
  ctx.fill();
  // Foam edge.
  ctx.strokeStyle = PALETTE.waterEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= FIELD.width; x += 16) {
    const y = tideHeightAt(state, x) + Math.sin(x * 0.05 + state.elapsed * 2) * 4;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Whitecaps where the tide meets the light.
  ctx.fillStyle = 'rgba(190, 220, 240, 0.5)';
  for (let x = 40; x < FIELD.width; x += 120) {
    const y = tideHeightAt(state, x) + Math.sin(x * 0.05 + state.elapsed * 2) * 4;
    ctx.beginPath();
    ctx.ellipse(x + Math.sin(state.elapsed + x) * 8, y + 6, 10, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDarkness(ctx, lightCtx, state, tint) {
  if (tint.dark <= 0.01) return;
  lightCtx.clearRect(0, 0, FIELD.width, FIELD.height);
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.fillStyle = `rgba(4, 7, 18, ${tint.dark})`;
  lightCtx.fillRect(0, 0, FIELD.width, FIELD.height);
  lightCtx.globalCompositeOperation = 'destination-out';
  for (const pool of lightPools(state)) {
    // A wide, soft halo lifts the ground around the light; the core cuts it clear.
    const halo = lightCtx.createRadialGradient(pool.x, pool.y, pool.r * 0.4, pool.x, pool.y, pool.r * 1.9);
    halo.addColorStop(0, 'rgba(0, 0, 0, 0.32)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lightCtx.fillStyle = halo;
    lightCtx.beginPath();
    lightCtx.arc(pool.x, pool.y, pool.r * 1.9, 0, Math.PI * 2);
    lightCtx.fill();
    const grad = lightCtx.createRadialGradient(pool.x, pool.y, pool.r * 0.15, pool.x, pool.y, pool.r);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lightCtx.fillStyle = grad;
    lightCtx.beginPath();
    lightCtx.arc(pool.x, pool.y, pool.r, 0, Math.PI * 2);
    lightCtx.fill();
  }
  // The moon softens the whole night a little.
  if (state.phase === 'night') {
    const moon = lightCtx.createRadialGradient(1020, 100, 10, 1020, 100, 220);
    moon.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
    moon.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lightCtx.fillStyle = moon;
    lightCtx.beginPath();
    lightCtx.arc(1020, 100, 220, 0, Math.PI * 2);
    lightCtx.fill();
  }
  ctx.drawImage(lightCtx.canvas, 0, 0);
}

const INVENTORY = [
  { key: 'reed', name: 'REED', color: PALETTE.reed },
  { key: 'peat', name: 'PEAT', color: '#8a6a4a' },
  { key: 'moss', name: 'MOSS', color: PALETTE.moss },
  { key: 'berries', name: 'BERRY', color: PALETTE.berry },
];

function drawHealthBar(ctx, state) {
  const p = state.player;
  drawBar(ctx, 28, 44, 300, 20, p.health / 100, PALETTE.health, 'HEALTH', `${Math.ceil(p.health)}`);
  drawBar(ctx, 28, 84, 300, 20, p.hunger / 100, PALETTE.hunger, 'HUNGER', `${Math.ceil(p.hunger)}`);
  drawBar(ctx, 28, 124, 180, 12, p.lamp / 100, PALETTE.lamp, 'LAMP', `${Math.ceil(p.lamp)}`);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('TORCH Lv ' + p.torchLevel, 226, 122);
}

function drawPhaseBanner(ctx, state) {
  const phaseNames = {
    day: `DAY ${state.night} — GATHER`,
    dusk: 'DUSK — LIGHT THE LAMPS',
    night: `NIGHT ${state.night} — THE TIDE RISES`,
    dawn: state.night >= NIGHTS_TO_WIN ? 'DAWN OF THE LAST NIGHT' : `DAWN — NIGHT ${state.night} SURVIVED`,
  };
  const label = phaseNames[state.phase] ?? '';
  ctx.font = `bold 22px ${FONT}`;
  const w = ctx.measureText(label).width;
  const x = (FIELD.width - w) / 2;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  roundRect(ctx, x - 16, 12, w + 32, 34, 8);
  ctx.fill();
  ctx.fillStyle = state.phase === 'night' ? '#9fd8ff' : PALETTE.text;
  ctx.textAlign = 'center';
  ctx.fillText(label, FIELD.width / 2, 36);
  ctx.textAlign = 'left';
  // Countdown.
  let remaining = '';
  if (state.phase === 'day') remaining = `${Math.ceil(CYCLE.day - state.phaseTime)}s of daylight`;
  else if (state.phase === 'dusk') remaining = `${Math.ceil(CYCLE.dusk - state.phaseTime)}s to nightfall`;
  else if (state.phase === 'night') remaining = `${Math.ceil(CYCLE.night - state.phaseTime)}s until dawn`;
  if (remaining) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(remaining, FIELD.width / 2, 62);
    ctx.textAlign = 'left';
  }
}

function drawScore(ctx, state) {
  const lit = state.lamps.filter((lamp) => lamp.lit).length;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  roundRect(ctx, 1060, 12, 196, 76, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`NIGHTS ${state.nightsSurvived}/${NIGHTS_TO_WIN}`, 1074, 34);
  ctx.fillText(`LAMPS ${lit}/${state.lamps.length}`, 1074, 56);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`GATHERED ${state.gatheredTotal}`, 1074, 78);
}

function drawInventory(ctx, state) {
  const y = FIELD.height - 78;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  roundRect(ctx, 16, y - 8, 300, 70, 8);
  ctx.fill();
  INVENTORY.forEach((slot, i) => {
    const x = 28 + i * 72;
    ctx.fillStyle = '#1a2233';
    roundRect(ctx, x, y, 60, 54, 6);
    ctx.fill();
    ctx.strokeStyle = '#4a5468';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, 60, 54, 6);
    ctx.stroke();
    ctx.fillStyle = slot.color;
    ctx.beginPath();
    ctx.arc(x + 16, y + 18, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(String(state.inv[slot.key] ?? 0), x + 30, y + 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText(slot.name, x + 6, y + 46);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText('[1] Torch  [2] Brazier  [3] Flare  [Q] Lamp  [E] Eat  [C] Craft', 336, y + 40);
  ctx.fillText('WASD move · Click gather / light · Space swing · P pause', 336, y + 58);
}

function drawCraftPanel(ctx, state) {
  if (!state.craftOpen) return;
  const recipes = [
    { key: '1', name: 'TORCH', desc: 'Brighter light, wider safe ground', cost: '1 reed + 1 glow-moss', ok: (state.inv.reed ?? 0) >= 1 && (state.inv.moss ?? 0) >= 1 },
    { key: '2', name: 'BRAZIER', desc: 'A pool of safety — click to place it', cost: '2 peat + 1 reed', ok: (state.inv.peat ?? 0) >= 2 && (state.inv.reed ?? 0) >= 1 },
    { key: '3', name: 'FLARE', desc: 'Bursts light: kills threats, pushes the tide', cost: '1 glow-moss', ok: (state.inv.moss ?? 0) >= 1 },
    { key: 'E', name: 'EAT BERRIES', desc: 'Restore 30 hunger', cost: '1 berry', ok: (state.inv.berries ?? 0) >= 1 },
  ];
  ctx.fillStyle = 'rgba(4, 6, 14, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const w = 560;
  const h = 330;
  const x = (FIELD.width - w) / 2;
  const y = 150;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CRAFT — THE LAMPLIGHTER’S PACK', FIELD.width / 2, y + 42);
  ctx.textAlign = 'left';
  recipes.forEach((recipe, i) => {
    const ry = y + 66 + i * 58;
    ctx.fillStyle = recipe.ok ? 'rgba(255, 210, 110, 0.12)' : 'rgba(255, 255, 255, 0.04)';
    roundRect(ctx, x + 18, ry, w - 36, 48, 8);
    ctx.fill();
    ctx.fillStyle = recipe.ok ? PALETTE.lamp : PALETTE.muted;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`[${recipe.key}]`, x + 34, ry + 31);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(recipe.name, x + 88, ry + 24);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(`${recipe.desc} — ${recipe.cost}`, x + 88, ry + 42);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Press C to close — the night does not wait.', FIELD.width / 2, y + h - 16);
  ctx.textAlign = 'left';
}

function drawMessage(ctx, state) {
  if (state.messageTime <= 0 || !state.message) return;
  const alpha = Math.min(1, state.messageTime);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `bold 24px ${FONT}`;
  const w = ctx.measureText(state.message).width;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.8)';
  roundRect(ctx, (FIELD.width - w) / 2 - 18, 78, w + 36, 38, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.lamp;
  ctx.textAlign = 'center';
  ctx.fillText(state.message, FIELD.width / 2, 104);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawGhost(ctx, state) {
  if (!state.carryingBrazier || !state.ghost.active) return;
  const g = state.ghost;
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = g.valid ? '#7ed957' : '#ff5a4e';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.ellipse(g.x, g.y, 26, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = g.valid ? 'rgba(126, 217, 87, 0.25)' : 'rgba(255, 90, 78, 0.25)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y, 26, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTitle(ctx, state, best) {
  ctx.fillStyle = 'rgba(4, 6, 14, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.lamp;
  ctx.font = `bold 96px ${FONT}`;
  ctx.fillText('EMBERWICK', FIELD.width / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `28px ${FONT}`;
  ctx.fillText('— THE LAST LAMPLIGHTER —', FIELD.width / 2, 256);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `18px ${FONT}`;
  ctx.fillText('The moor drowns a little more every night. Gather by day, light the lamps at dusk,', FIELD.width / 2, 310);
  ctx.fillText('and hold the dark tide back until the lighthouse burns again.', FIELD.width / 2, 336);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `17px ${FONT}`;
  ctx.fillText('WASD / Arrows — move      Click — gather, light lamps, place braziers', FIELD.width / 2, 400);
  ctx.fillText('1 Torch · 2 Brazier · 3 Flare · Q refill lamp · E eat berries · Space swing torch', FIELD.width / 2, 428);
  ctx.fillText('Survive 3 nights, then light the lighthouse with 5 peat.', FIELD.width / 2, 456);
  const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 3);
  ctx.fillStyle = `rgba(255, 210, 110, ${pulse})`;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('PRESS ENTER TO BEGIN THE FIRST NIGHT', FIELD.width / 2, 530);
  if (best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Best run: ${best} night${best === 1 ? '' : 's'} survived`, FIELD.width / 2, 570);
  }
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 6, 14, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 56px ${FONT}`;
  ctx.fillText('PAUSED', FIELD.width / 2, 330);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `20px ${FONT}`;
  ctx.fillText('P or Enter to carry on — the tide waits for no one.', FIELD.width / 2, 380);
  ctx.textAlign = 'left';
}

function drawOver(ctx, state) {
  ctx.fillStyle = 'rgba(4, 6, 14, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a4e';
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText(state.overReason || 'THE DARK TOOK EMBERWICK', FIELD.width / 2, 300);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `22px ${FONT}`;
  ctx.fillText(`Nights survived: ${state.nightsSurvived}  ·  Lamps lit: ${state.lampsLitTotal}  ·  Gathered: ${state.gatheredTotal}`, FIELD.width / 2, 360);
  const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 3);
  ctx.fillStyle = `rgba(255, 210, 110, ${pulse})`;
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText('PRESS ENTER TO LIGHT THE LAMPS AGAIN', FIELD.width / 2, 430);
  ctx.textAlign = 'left';
}

function drawDawn(ctx, state) {
  ctx.fillStyle = 'rgba(20, 16, 6, 0.16)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // A dark panel keeps the dawn text readable against the pale sky.
  ctx.fillStyle = 'rgba(6, 10, 20, 0.55)';
  roundRect(ctx, 170, 185, 940, 270, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.lamp;
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('DAWN', FIELD.width / 2, 240);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 30px ${FONT}`;
  if (state.lighthouseLit) {
    ctx.fillText('NIGHT 3 SURVIVED — THE LIGHTHOUSE BURNS AGAIN', FIELD.width / 2, 300);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Lamps lit: ${state.lampsLitTotal}  ·  Gathered: ${state.gatheredTotal}  ·  The moor is yours, Lamplighter.`, FIELD.width / 2, 350);
    const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 3);
    ctx.fillStyle = `rgba(255, 210, 110, ${pulse})`;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('PRESS ENTER TO PLAY AGAIN', FIELD.width / 2, 420);
  } else {
    ctx.fillText('THE LAST DAWN — LIGHT THE LIGHTHOUSE', FIELD.width / 2, 300);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Click the lighthouse with ${LIGHTHOUSE_PEAT} peat in your pack (you carry ${state.inv.peat}).`, FIELD.width / 2, 350);
  }
  ctx.textAlign = 'left';
}

export function createRenderer(canvas) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = FIELD.width;
  lightCanvas.height = FIELD.height;
  const lightCtx = lightCanvas.getContext('2d');

  function draw(state, screen, best) {
    const tint = dayNightTint(state);
    drawSky(ctx, tint, state);
    drawMoor(ctx, tint, state);
    drawLighthouse(ctx, state);
    for (const lamp of state.lamps) drawLampPost(ctx, lamp, state);
    for (const node of state.nodes) if (node.alive) drawNode(ctx, node, state);
    for (const brazier of state.braziers) drawBrazier(ctx, brazier, state);
    drawGhost(ctx, state);
    if (screen !== SCREEN_TITLE) drawPlayer(ctx, state);
    for (const wisp of state.wisps) if (wisp.alive) drawWisp(ctx, wisp, state);
    for (const crawler of state.crawlers) if (crawler.alive) drawCrawler(ctx, crawler, state);
    for (const sparkle of state.sparkles) if (sparkle.alive) drawSparkle(ctx, sparkle, state);
    drawTide(ctx, state);
    drawDarkness(ctx, lightCtx, state, tint);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHealthBar(ctx, state);
      drawPhaseBanner(ctx, state);
      drawScore(ctx, state);
      drawInventory(ctx, state);
      drawMessage(ctx, state);
      drawCraftPanel(ctx, state);
    }
    if (screen === SCREEN_TITLE) drawTitle(ctx, state, best);
    else if (screen === SCREEN_PAUSED) drawPaused(ctx);
    else if (screen === SCREEN_OVER) drawOver(ctx, state);
    else if (screen === SCREEN_DAWN) {
      drawHealthBar(ctx, state);
      drawPhaseBanner(ctx, state);
      drawScore(ctx, state);
      drawInventory(ctx, state);
      drawDawn(ctx, state);
    }
  }

  return { draw };
}
