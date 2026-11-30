// Gathering: what the moor gives, and what the lamplighter does with it.
import { HARVEST } from './config.js';

/** Take one node: it stops existing and its yield lands in the inventory. Returns the count. */
export function harvestNode(state, node) {
  if (!node.alive) return 0;
  node.alive = false;
  const got = HARVEST[node.kind] ?? 1;
  state.inv[node.kind] = (state.inv[node.kind] ?? 0) + got;
  return got;
}

/**
 * Click-gather: the nearest living node within reach of the click. The player must be
 * close enough to reach it too, so a click is not a teleport. Returns the node taken,
 * or null when nothing was in reach.
 */
export function tryGatherAt(state, clickX, clickY, playerX, playerY) {
  let best = null;
  let bestD = HARVEST.reach;
  for (const node of state.nodes) {
    if (!node.alive) continue;
    const dx = node.x - clickX;
    const dy = node.y - clickY;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  if (best === null) return null;
  const pdx = best.x - playerX;
  const pdy = best.y - playerY;
  if (Math.sqrt(pdx * pdx + pdy * pdy) > HARVEST.reach + 40) return null;
  harvestNode(state, best);
  return best;
}
