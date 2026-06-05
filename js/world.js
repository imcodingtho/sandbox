import { BLOCKS } from './blocks.js';

export const world = new Map();
export let needsRebuild = false;
export const dirtyChunks = new Set();
export const CHUNK_SIZE = 16;

export function setNeedsRebuild(v) {
  needsRebuild = v;
}

export const getBlock = (x,y,z) => world.get(`${x},${y},${z}`) || null;

export function setBlock(x,y,z,t) {
  const k = `${x},${y},${z}`;
  const old = world.get(k);
  if (old === t) return;

  t == null ? world.delete(k) : world.set(k, t);

  const cx = Math.floor(x / CHUNK_SIZE);
  const cy = Math.floor(y / CHUNK_SIZE);
  const cz = Math.floor(z / CHUNK_SIZE);
  dirtyChunks.add(`${cx},${cy},${cz}`);

  // Also mark neighbors dirty if on edge (for culling)
  if (x % CHUNK_SIZE === 0) dirtyChunks.add(`${cx-1},${cy},${cz}`);
  if (x % CHUNK_SIZE === CHUNK_SIZE - 1) dirtyChunks.add(`${cx+1},${cy},${cz}`);
  if (y % CHUNK_SIZE === 0) dirtyChunks.add(`${cx},${cy-1},${cz}`);
  if (y % CHUNK_SIZE === CHUNK_SIZE - 1) dirtyChunks.add(`${cx},${cy+1},${cz}`);
  if (z % CHUNK_SIZE === 0) dirtyChunks.add(`${cx},${cy},${cz-1}`);
  if (z % CHUNK_SIZE === CHUNK_SIZE - 1) dirtyChunks.add(`${cx},${cy},${cz+1}`);

  needsRebuild = true;
}

export function hAt(x,z) {
  return Math.round(Math.sin(x*.28)*2.5 + Math.cos(z*.32)*2 + Math.sin((x+z)*.15)*1.5);
}

let seed = Math.random() * 10000;

export function setWorld(entries) {
  world.clear();
  dirtyChunks.clear();
  for (const [key, type] of entries) {
    const [x, y, z] = key.split(',').map(Number);
    setBlockDirect(x, y, z, type);
  }
  needsRebuild = true;
}

export function genWorld() {
  seed = Math.random() * 10000;
  world.clear();
  dirtyChunks.clear();
  const S = 48;

  const hAtRandom = (x, z) => {
    return Math.round(
      Math.sin(seed + x * .28) * 2.5 + 
      Math.cos(seed + z * .32) * 2 + 
      Math.sin(seed + (x + z) * .15) * 1.5
    );
  };

  for (let x=-S; x<=S; x++) for (let z=-S; z<=S; z++) {
    const top = hAtRandom(x,z), edge = Math.abs(x)>S-2||Math.abs(z)>S-2;
    setBlockDirect(x, top, z, edge?'sand':'grass');
    setBlockDirect(x, top-1, z, 'dirt');
    setBlockDirect(x, top-2, z, 'dirt');
    for (let y=top-3; y>=-5; y--) setBlockDirect(x, y, z, 'stone');
  }
  // Trees
  const treeCount = 10 + Math.floor(Math.random() * 10);
  for (let i = 0; i < treeCount; i++) {
    const tx = Math.floor((Math.random() - 0.5) * (S * 2 - 6));
    const tz = Math.floor((Math.random() - 0.5) * (S * 2 - 6));
    const ty = hAtRandom(tx, tz) + 1;
    const h = 4 + Math.floor(Math.random() * 2);
    for (let j = 0; j < h; j++) setBlockDirect(tx, ty + j, tz, 'wood');
    const cap = ty + h;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy <= 2; dy++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy < 2) continue;
      if (dx === 0 && dz === 0 && dy < 2) continue;
      if (!world.has(`${tx + dx},${cap + dy},${tz + dz}`)) {
        setBlockDirect(tx + dx, cap + dy, tz + dz, 'leaves');
      }
    }
    setBlockDirect(tx, cap + 3, tz, 'leaves');
  }
}

function setBlockDirect(x, y, z, t) {
  world.set(`${x},${y},${z}`, t);
  dirtyChunks.add(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(y / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`);
}
