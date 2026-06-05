import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { BLOCKS } from './blocks.js';
import { world, getBlock, setNeedsRebuild, dirtyChunks, CHUNK_SIZE } from './world.js';
import { AssetManager } from './assets.js';
import { active, buildHotbar, settings } from './ui.js';

export const canvas = document.getElementById('c');

export function toggleFog() {
  settings.fog = !settings.fog;
  updateSettings();
}

export function updateSettings() {
  const d = settings.renderDistance;
  let far;
  if (d === 'FAR')    far = 100;
  else if (d === 'NORMAL') far = 70;
  else if (d === 'SHORT')  far = 40;
  else if (d === 'TINY')   far = 20;
  
  camera.far = far;
  camera.updateProjectionMatrix();
  
  if (settings.fog) {
    scene.fog.near = far * 0.3;
    scene.fog.far = far * 0.8;
  } else {
    scene.fog.near = far + 1000;
    scene.fog.far = far + 2000;
  }
}

export const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

export const scene = new THREE.Scene();
const skyColor = 0x87CEEB;
scene.background = new THREE.Color(skyColor);
scene.fog = new THREE.Fog(skyColor, 10, 100);

export const camera = new THREE.PerspectiveCamera(75, 1, .1, 100);
camera.rotation.order = 'YXZ';
camera.position.set(0, 10, 0);

scene.add(new THREE.AmbientLight(0xffffff, .65));
const sun = new THREE.DirectionalLight(0xfff5e0, .9);
sun.position.set(60, 100, 40); scene.add(sun);

export function onResize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize); onResize();

// Standard Minecraft face UVs: TL, BL, BR, TR
const faceUVs = [
  [0, 1], [0, 0], [1, 0], [1, 1]
];

const FACES = [
  {dir:[1,0,0],  corners:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]], br:.80, type:'side'}, // Right
  {dir:[-1,0,0], corners:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]], br:.80, type:'side'}, // Left
  {dir:[0,1,0],  corners:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]], br:1.0, type:'top'},  // Top
  {dir:[0,-1,0], corners:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]], br:.50, type:'bottom'}, // Bottom
  {dir:[0,0,1],  corners:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]], br:.70, type:'side'}, // Front
  {dir:[0,0,-1], corners:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]], br:.70, type:'side'}, // Back
];

const chunkMeshes = new Map(); // key -> { solid: Mesh, trans: Mesh }

function buildChunkGeo(cx, cy, cz, transparent) {
  const pos=[], col=[], uv=[], idx=[]; let vi=0;
  const x0 = cx * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE;
  const y0 = cy * CHUNK_SIZE, y1 = y0 + CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;

  for (let x = x0; x < x1; x++) {
    for (let y = y0; y < y1; y++) {
      for (let z = z0; z < z1; z++) {
        const type = getBlock(x, y, z);
        if (!type) continue;
        const bt = BLOCKS[type];
        if (!bt || !!bt.transparent !== transparent) continue;

        for (const f of FACES) {
          const nb = getBlock(x+f.dir[0], y+f.dir[1], z+f.dir[2]);
          if (nb && BLOCKS[nb]) {
            if (!BLOCKS[nb].transparent) continue;
            if (transparent && nb === type) continue;
          }
          
          let texName = bt.textures[f.type] || bt.textures.all || bt.textures.side;
          const uvs = AssetManager.uvMap[texName];

          const isTop = type==='grass' && f.type==='top';
          const isSide = type==='grass' && f.type==='side';
          const isLeaves = type==='leaves';
          
          let useColor = 0xffffff;
          if (isTop || isLeaves) {
            useColor = isTop ? bt.topColor : bt.color;
          } else if (isSide) {
            // Very subtle green tint to blend with the top
            useColor = 0xb0d0b0; 
          }
          
          const c3 = new THREE.Color(useColor);
          const r=c3.r*f.br, g=c3.g*f.br, b=c3.b*f.br;

          for (let i=0; i<4; i++) {
            const cr = f.corners[i];
            pos.push(x+cr[0],y+cr[1],z+cr[2]);
            col.push(r,g,b);
            if (uvs && uvs.u !== undefined && AssetManager.atlas) {
              uv.push(uvs.u + faceUVs[i][0] * uvs.su, uvs.v + faceUVs[i][1] * uvs.sv);
            } else {
              uv.push(0.5, 0.5);
            }
          }
          idx.push(vi,vi+1,vi+2, vi,vi+2,vi+3); vi+=4;
        }
      }
    }
  }

  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color',    new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv',       new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
let isRebuilding = false;
export async function rebuild() {
  if (isRebuilding) return;
  isRebuilding = true;
  setNeedsRebuild(false);

  try {
    if (!AssetManager.atlas) {
      const allTex = [];
      for (const b in BLOCKS) {
        if (BLOCKS[b].textures) {
          for (const t in BLOCKS[b].textures) allTex.push(BLOCKS[b].textures[t]);
        }
      }
      await AssetManager.initAtlas(allTex);
      // Update hotbar after atlas is ready
      buildHotbar();
    }

    const matParams = {
      vertexColors: true,
      map: AssetManager.atlas,
      side: THREE.FrontSide,
      alphaTest: 0.1
    };

    const transMatParams = {
      ...matParams,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide
    };

    const chunksToRebuild = Array.from(dirtyChunks);
    dirtyChunks.clear();

    for (const key of chunksToRebuild) {
      const [cx, cy, cz] = key.split(',').map(Number);
      
      let meshes = chunkMeshes.get(key);
      if (meshes) {
        if (meshes.solid) { scene.remove(meshes.solid); meshes.solid.geometry.dispose(); }
        if (meshes.trans) { scene.remove(meshes.trans); meshes.trans.geometry.dispose(); }
      } else {
        meshes = { solid: null, trans: null };
        chunkMeshes.set(key, meshes);
      }

      const go = buildChunkGeo(cx, cy, cz, false);
      meshes.solid = go ? new THREE.Mesh(go, new THREE.MeshLambertMaterial(matParams)) : null;
      if (meshes.solid) scene.add(meshes.solid);

      const gt = buildChunkGeo(cx, cy, cz, true);
      meshes.trans = gt ? new THREE.Mesh(gt, new THREE.MeshLambertMaterial(transMatParams)) : null;
      if (meshes.trans) scene.add(meshes.trans);
    }
  } catch (e) {
    console.error('Rebuild failed:', e);
  } finally {
    isRebuilding = false;
  }
}

const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006));
const hlMat = new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 2 });
export const hlMesh = new THREE.LineSegments(hlGeo, hlMat);
hlMesh.visible = false; scene.add(hlMesh);
