import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { raycast } from './raycast.js';
import { setBlock } from './world.js';
import { player, rotation } from './player.js';
import { active, slot, setActive, setSlot, overlay, settings, isChatting, showChatInput, hideChatInput } from './ui.js';
import { HOTBAR } from './blocks.js';
import { canvas, camera, hlMesh, toggleFog } from './rendering.js';
import { audioSystem } from './audio.js';
import { particleSystem } from './particles.js';
import { sendBlockChange, otherPlayers } from './network.js';

export const keys = new Map();
export const mouseDelta = { x: 0, y: 0 };
let locked = false;
let ignoreNextMove = false;

let savedPos = null;
let savedRot = null;

function clearKeys() {
  keys.clear();
}

export function initInput() {
  clearKeys();

  overlay.addEventListener('click', () => {
    const promise = canvas.requestPointerLock({ unadjustedMovement: true });
    if (promise && promise.catch) {
      promise.catch(() => canvas.requestPointerLock());
    }
  });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    clearKeys();
    if (locked) {
      setActive(true, canvas, hlMesh);
      audioSystem.init();
      ignoreNextMove = true;
    } else {
      if (active && !isChatting) setActive(false, canvas, hlMesh);
    }
  });

  window.addEventListener('blur', clearKeys);
  window.addEventListener('focus', clearKeys);

  document.addEventListener('mousemove', e => {
    if (!active || !locked || isChatting) return;
    if (ignoreNextMove) {
      ignoreNextMove = false;
      return;
    }
    mouseDelta.x += e.movementX;
    mouseDelta.y += e.movementY;
  });

  document.addEventListener('keydown', e => {
    if (isChatting) return;
    
    if (e.code === settings.controls.Chat) {
      e.preventDefault();
      showChatInput();
      return;
    }

    if (Object.values(settings.controls).includes(e.code) || ['ShiftLeft', 'ShiftRight', 'Space', 'ControlLeft', 'ControlRight'].includes(e.code)) {
      e.preventDefault();
    }
    keys.set(e.code, true);
    
    if (e.code.startsWith('Digit')) {
      const d = parseInt(e.code.replace('Digit', ''));
      if (d >= 1 && d <= 9) { setSlot(d - 1); }
    }
    
    if (e.code === settings.controls['Toggle fog']) toggleFog();
    if (e.code === settings.controls['Save location']) {
      savedPos = player.pos.clone();
      savedRot = { pitch: rotation.pitch, yaw: rotation.yaw };
    }
    if (e.code === settings.controls['Load location'] && savedPos) {
      player.pos.copy(savedPos);
      player.prevPos.copy(savedPos);
      rotation.pitch = savedRot.pitch;
      rotation.yaw = savedRot.yaw;
    }
  });

  document.addEventListener('keyup', e => { 
    if (Object.values(settings.controls).includes(e.code) || ['ShiftLeft', 'ShiftRight', 'Space', 'ControlLeft', 'ControlRight'].includes(e.code)) {
      e.preventDefault();
    }
    keys.set(e.code, false);
  });

  document.addEventListener('mousedown', e => { 
    if (active && locked) {
      const code = `Mouse${e.button}`;
      keys.set(code, true);
      
      const left = settings.controls.Destroy;
      const right = settings.controls.Build;
      
      if (code === left || code === right) {
        const isBoth = (keys.get(left) === true && keys.get(right) === true);
        performAction(isBoth ? 'both' : (code === left ? 'left' : 'right'), true);
      }
    }
  });

  document.addEventListener('mouseup', e => { 
    keys.set(`Mouse${e.button}`, false);
  });

  document.addEventListener('wheel', e => {
    if (!active) return;
    e.preventDefault();
    const newSlot = (slot + (e.deltaY > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;
    setSlot(newSlot);
  }, { passive: false });

  document.addEventListener('contextmenu', e => e.preventDefault());
}

let lastBreak = 0;
let lastPlace = 0;

function performAction(type, ignoreCooldown = false) {
  const now = performance.now();
  const left = type === 'left' || type === 'both';
  const right = type === 'right' || type === 'both';

  if (!ignoreCooldown) {
    if (left && right && now - Math.max(lastBreak, lastPlace) < 100) return;
    if (left && !right && now - lastBreak < 100) return;
    if (right && !left && now - lastPlace < 200) return;
  }

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const hit = raycast(camera.position, dir, 5);
  if (!hit) return;

  if (left && right) {
    audioSystem.playSound(hit.type, 'break');
    particleSystem.spawnBlockBreak(hit.x, hit.y, hit.z, hit.type);
    audioSystem.playSound(HOTBAR[slot], 'place');
    setBlock(hit.x, hit.y, hit.z, HOTBAR[slot]);
    sendBlockChange(hit.x, hit.y, hit.z, HOTBAR[slot]);
    lastBreak = lastPlace = now;
  } else if (left) {
    audioSystem.playSound(hit.type, 'break');
    particleSystem.spawnBlockBreak(hit.x, hit.y, hit.z, hit.type);
    setBlock(hit.x, hit.y, hit.z, null);
    sendBlockChange(hit.x, hit.y, hit.z, null);
    lastBreak = now;
  } else if (right) {
    const px = hit.x + hit.face[0], py = hit.y + hit.face[1], pz = hit.z + hit.face[2];
    
    // Check local player collision
    const W = 0.3, H = player.isCrouching ? 1.5 : 1.8, p = player.pos;
    if (px < p.x + W && px + 1 > p.x - W && py < p.y + H && py + 1 > p.y && pz < p.z + W && pz + 1 > p.z - W) return;
    
    // Check other players collision
    let otherCollision = false;
    otherPlayers.forEach(op => {
      const opPos = op.mesh.position;
      if (px < opPos.x + W && px + 1 > opPos.x - W && py < opPos.y + 1.8 && py + 1 > opPos.y && pz < opPos.z + W && pz + 1 > opPos.z - W) {
        otherCollision = true;
      }
    });
    if (otherCollision) return;

    audioSystem.playSound(HOTBAR[slot], 'place');
    setBlock(px, py, pz, HOTBAR[slot]);
    sendBlockChange(px, py, pz, HOTBAR[slot]);
    lastPlace = now;
  }
}

export function handleContinuousInput() {
  if (!active || !locked) return;
  
  const left = keys.get(settings.controls.Destroy) === true;
  const right = keys.get(settings.controls.Build) === true;

  if (left || right) {
    const type = (left && right) ? 'both' : (left ? 'left' : 'right');
    performAction(type, false);
  }
}
