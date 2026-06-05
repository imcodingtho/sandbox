import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { BLOCKS } from './blocks.js';
import { needsRebuild, genWorld } from './world.js';
import { renderer, scene, camera, hlMesh, rebuild, updateSettings } from './rendering.js';
import { player, rotation, updatePlayer } from './player.js';
import { raycast } from './raycast.js';
import { keys, initInput, handleContinuousInput } from './input.js';
import { active, buildHotbar, hudEl, settings, setActive } from './ui.js';
import { particleSystem } from './particles.js';
import { initNetwork, sendMove, updateNetworkPlayers, sendJoin } from './network.js';

let last = performance.now();
let fpsCount = 0, fpsTime = 0, lastFps = 0;
let bpsCount = 0, bpsTime = 0, lastBps = 0, lastBpsPos = new THREE.Vector3();
let lastRenderDist = settings.renderDistance;
let lastFog = settings.fog;
let lastSendTime = 0;

let isRebuildingMain = false;
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now(), dt = Math.min((now - last) / 1000, .05);
  last = now;

  if (lastRenderDist !== settings.renderDistance || lastFog !== settings.fog) {
    lastRenderDist = settings.renderDistance;
    lastFog = settings.fog;
    updateSettings();
  }

  if (settings.showFPS) {
    fpsCount++;
    fpsTime += dt;
    if (fpsTime >= 1) {
      lastFps = fpsCount;
      fpsCount = 0;
      fpsTime = 0;
    }
  }

  if (settings.showBPS) {
    if (lastBpsPos.lengthSq() === 0) lastBpsPos.copy(player.pos);
    const dx = player.pos.x - lastBpsPos.x;
    const dz = player.pos.z - lastBpsPos.z;
    bpsCount += Math.sqrt(dx * dx + dz * dz);
    lastBpsPos.copy(player.pos);
    
    bpsTime += dt;
    if (bpsTime >= 1) {
      lastBps = bpsCount.toFixed(1);
      bpsCount = 0;
      bpsTime = 0;
    }
  } else {
    lastBpsPos.set(0, 0, 0);
  }

  if (needsRebuild && !isRebuildingMain) {
    isRebuildingMain = true;
    rebuild().then(() => { isRebuildingMain = false; });
  }

  updateNetworkPlayers(dt);

  if (active) {
    updatePlayer(dt, keys, camera);
    handleContinuousInput();
    particleSystem.update(dt);
    
    // Send network move roughly 20 times a second
    if (now - lastSendTime > 50) {
      sendMove(player.pos, rotation);
      lastSendTime = now;
    }

    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const hit = raycast(camera.position, dir, 5);
    
    let hudText = `XYZ: ${player.pos.x.toFixed(1)} / ${player.pos.y.toFixed(1)} / ${player.pos.z.toFixed(1)}`;
    if (settings.showFPS) hudText = `FPS: ${lastFps}<br>${hudText}`;
    if (settings.showBPS) hudText = `BPS: ${lastBps}<br>${hudText}`;

    if (hit) {
      hlMesh.position.set(hit.x + .5, hit.y + .5, hit.z + .5);
      hlMesh.visible = true;
      hudEl.innerHTML = `${hudText}<br>Block: ${BLOCKS[hit.type].label}`;
    } else {
      hlMesh.visible = false;
      hudEl.innerHTML = hudText;
    }
  }
  renderer.render(scene, camera);
}

export function connectMultiplayer() {
  initNetwork(async () => {
    try {
      await rebuild();
      console.log('Main: Initial world build complete');
      
      // The initNetwork callback fires when the 'init' message is received,
      // which means the socket is already open and ready.
      sendJoin(player.name);
    } catch (e) {
      console.error('Main: Initial rebuild failed', e);
    }
  });
}

// Init
async function init() {
  updateSettings();
  buildHotbar();
  initInput();
  
  // Show the start page
  setActive(false, renderer.domElement, hlMesh);

  // Generate a local world first so the screen isn't empty
  genWorld();
  await rebuild();

  // Start rendering immediately
  animate();
}

init();
