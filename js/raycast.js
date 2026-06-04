import { getBlock } from './world.js';

export function raycast(origin, dir, maxD) {
  let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
  const sx = dir.x > 0 ? 1 : -1, sy = dir.y > 0 ? 1 : -1, sz = dir.z > 0 ? 1 : -1;
  const tdx = dir.x ? Math.abs(1 / dir.x) : 1e30, tdy = dir.y ? Math.abs(1 / dir.y) : 1e30, tdz = dir.z ? Math.abs(1 / dir.z) : 1e30;
  let tx = dir.x === 0 ? 1e30 : dir.x > 0 ? (x + 1 - origin.x) * tdx : (origin.x - x) * tdx;
  let ty = dir.y === 0 ? 1e30 : dir.y > 0 ? (y + 1 - origin.y) * tdy : (origin.y - y) * tdy;
  let tz = dir.z === 0 ? 1e30 : dir.z > 0 ? (z + 1 - origin.z) * tdz : (origin.z - z) * tdz;
  let face = [0, 0, 0], t = 0;
  while (t < maxD) {
    const b = getBlock(x, y, z);
    if (b) return { x, y, z, type: b, face: [...face] };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; face = [-sx, 0, 0]; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; face = [0, -sy, 0]; }
    else { z += sz; t = tz; tz += tdz; face = [0, 0, -sz]; }
  }
  return null;
}
