import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { getBlock } from './world.js';
import { BLOCKS } from './blocks.js';
import { settings } from './ui.js';
import { mouseDelta } from './input.js';
import { particleSystem } from './particles.js';

export const player = { 
  name: "",
  pos: new THREE.Vector3(0, 10, 0), 
  prevPos: new THREE.Vector3(0, 10, 0),
  vel: new THREE.Vector3(), 
  onGround: false,
  isCrouching: false,
  isSprinting: false,
  eyeHeight: 1.62,
  coyoteTime: 0,
  jumpBuffer: 0,
  lastForwardPressed: false,
  lastForwardTime: 0,
  sprintToggleBuffer: 0,
  lastOnGround: false,
  walkDist: 0
};
export const rotation = { pitch: 0, yaw: 0 };
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

// Precise AABB collision
const PLAYER_WIDTH = 0.3;
const PLAYER_HEIGHT_NORMAL = 1.8;
const PLAYER_HEIGHT_CROUCH = 1.5;
const EPS = 0.001;

export function collides(p, height = PLAYER_HEIGHT_NORMAL) {
  const x0 = p.x - PLAYER_WIDTH + EPS, x1 = p.x + PLAYER_WIDTH - EPS;
  const y0 = p.y + EPS, y1 = p.y + height - EPS;
  const z0 = p.z - PLAYER_WIDTH + EPS, z1 = p.z + PLAYER_WIDTH - EPS;

  for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
    for (let y = Math.floor(y0); y <= Math.floor(y1); y++) {
      for (let z = Math.floor(z0); z <= Math.floor(z1); z++) {
        if (getBlock(x, y, z)) return true;
      }
    }
  }
  return false;
}

function isKeyDown(keys, code) {
  if (keys instanceof Map) return keys.get(code) === true;
  return keys[code] === true;
}

let accumulator = 0;
const STEP = 1 / 120;

export function updatePlayer(dt, keys, camera) {
  // Apply mouse movement every frame for maximum responsiveness
  const sens = settings.sensitivity / 100;
  rotation.yaw -= mouseDelta.x * 0.0015 * sens;
  const pitchMove = mouseDelta.y * 0.0015 * sens;
  rotation.pitch += settings.invertMouse ? pitchMove : -pitchMove;
  rotation.pitch = Math.max(-1.56, Math.min(1.56, rotation.pitch));
  
  if (rotation.yaw > Math.PI) rotation.yaw -= Math.PI * 2;
  if (rotation.yaw < -Math.PI) rotation.yaw += Math.PI * 2;
  
  mouseDelta.x = 0;
  mouseDelta.y = 0;

  accumulator += dt;
  while (accumulator >= STEP) {
    player.prevPos.copy(player.pos);
    simulate(STEP, keys);
    accumulator -= STEP;
  }
  
  const alpha = accumulator / STEP;
  const interpPos = new THREE.Vector3().lerpVectors(player.prevPos, player.pos, alpha);
  
  // Smoothly interpolate eye height
  const targetEyeHeight = player.isCrouching ? 1.27 : 1.62;
  player.eyeHeight += (targetEyeHeight - player.eyeHeight) * (1 - Math.exp(-dt * 20));

  // FOV interpolation
  const targetFov = player.isSprinting ? 85 : 75;
  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 10));
    camera.updateProjectionMatrix();
  }
  
  camera.position.copy(interpPos);
  camera.position.y += player.eyeHeight;
  
  euler.set(rotation.pitch, rotation.yaw, 0);
  camera.rotation.copy(euler);
}

function simulate(dt, keys) {
  const ctrl = settings.controls;
  player.isCrouching = isKeyDown(keys, 'ShiftLeft') || isKeyDown(keys, 'ShiftRight') || isKeyDown(keys, ctrl.Sneak);
  
  // Sprinting logic
  const forwardDown = isKeyDown(keys, ctrl.Forward);
  const sprintDown = isKeyDown(keys, ctrl.Sprint);
  const movingForward = ((isKeyDown(keys, ctrl.Forward) ? 1 : 0) - (isKeyDown(keys, ctrl.Back) ? 1 : 0)) > 0;

  // Double tap logic
  if (forwardDown && !player.lastForwardPressed) {
    const now = performance.now();
    if (now - player.lastForwardTime < 300) {
      player.isSprinting = true;
    }
    player.lastForwardTime = now;
  }
  player.lastForwardPressed = forwardDown;

  if (sprintDown && movingForward && !player.isCrouching) {
    player.isSprinting = true;
  }

  if (!movingForward || player.isCrouching) {
    player.isSprinting = false;
  }

  const height = player.isCrouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_NORMAL;
  const speed = player.isCrouching ? 1.35 : (player.isSprinting ? 5.85 : 4.5);

  // Horizontal movement
  const mv = new THREE.Vector3(
    (isKeyDown(keys, ctrl.Right) ? 1 : 0) - (isKeyDown(keys, ctrl.Left) ? 1 : 0),
    0,
    (isKeyDown(keys, ctrl.Back) ? 1 : 0) - (isKeyDown(keys, ctrl.Forward) ? 1 : 0)
  );
  
  if (mv.lengthSq() > 0) {
    mv.normalize();
    mv.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation.yaw);
  }
  
  player.vel.x = mv.x * speed;
  player.vel.z = mv.z * speed;

  // Jump / Coyote time / Gravity
  if (player.onGround) player.coyoteTime = 0.15; else player.coyoteTime -= dt;
  if (isKeyDown(keys, ctrl.Jump) || isKeyDown(keys, 'Space')) player.jumpBuffer = 0.15; else player.jumpBuffer -= dt;

  if (player.jumpBuffer > 0 && player.coyoteTime > 0) {
    player.vel.y = 8.785;
    player.onGround = false;
    player.coyoteTime = 0;
    player.jumpBuffer = 0;
  }
  
  player.vel.y -= 30 * dt;

  // Apply velocities
  let dx = player.vel.x * dt;
  let dy = player.vel.y * dt;
  let dz = player.vel.z * dt;

  // Shift-walk (crouching) prevention
  if (player.isCrouching && player.onGround) {
    const wouldBeOnGround = (ox, oz) => collides({ x: player.pos.x + ox, y: player.pos.y - 0.1, z: player.pos.z + oz }, height);
    if (!wouldBeOnGround(dx, 0)) dx = 0;
    if (!wouldBeOnGround(0, dz)) dz = 0;
    if (!wouldBeOnGround(dx, dz)) { dx = 0; dz = 0; }
  }

  // Stepping and Horizontal collision
  const stepHeight = 0.5;
  
  // Try X
  if (collides({ x: player.pos.x + dx, y: player.pos.y, z: player.pos.z }, height)) {
    // Try stepping up
    let stepped = false;
    if (player.onGround) {
      for (let s = 0.1; s <= stepHeight; s += 0.1) {
        if (!collides({ x: player.pos.x + dx, y: player.pos.y + s, z: player.pos.z }, height)) {
          player.pos.y += s;
          stepped = true;
          break;
        }
      }
    }
    if (!stepped) dx = 0;
  }
  player.pos.x += dx;

  // Try Z
  if (collides({ x: player.pos.x, y: player.pos.y, z: player.pos.z + dz }, height)) {
    // Try stepping up
    let stepped = false;
    if (player.onGround) {
      for (let s = 0.1; s <= stepHeight; s += 0.1) {
        if (!collides({ x: player.pos.x, y: player.pos.y + s, z: player.pos.z + dz }, height)) {
          player.pos.y += s;
          stepped = true;
          break;
        }
      }
    }
    if (!stepped) dz = 0;
  }
  player.pos.z += dz;

  // Walk particles
  if (player.onGround && (dx !== 0 || dz !== 0)) {
    player.walkDist += Math.sqrt(dx * dx + dz * dz);
    if (player.walkDist > 1.5) {
      player.walkDist = 0;
      // Spawn small burst at feet
      const bx = Math.floor(player.pos.x), by = Math.floor(player.pos.y - 0.1), bz = Math.floor(player.pos.z);
      const bt = getBlock(bx, by, bz);
      if (bt) {
        particleSystem.spawn(
          player.pos.x + (Math.random() - 0.5) * 0.4,
          player.pos.y,
          player.pos.z + (Math.random() - 0.5) * 0.4,
          new THREE.Color(BLOCKS[bt].color),
          0.05 + Math.random() * 0.05,
          new THREE.Vector3((Math.random() - 0.5), 1 + Math.random(), (Math.random() - 0.5)),
          0.3 + Math.random() * 0.2
        );
      }
    }
  }

  // Vertical collision
  const ny = player.pos.y + dy;
  if (collides({ x: player.pos.x, y: ny, z: player.pos.z }, height)) {
    if (player.vel.y < 0) { // Hit floor
      player.onGround = true;
      if (!player.lastOnGround) {
        particleSystem.spawnLand(player.pos);
      }
      player.pos.y = Math.floor(ny + EPS) + 1; // Snap to top of block below
    } else if (player.vel.y > 0) { // Hit ceiling
      player.pos.y = Math.ceil(ny + height - EPS) - height; // Snap to bottom of block above
    }
    player.vel.y = 0;
  } else {
    player.pos.y = ny;
    // Check if we are now in the air
    player.onGround = collides({ x: player.pos.x, y: player.pos.y - 0.05, z: player.pos.z }, height);
    if (player.onGround && !player.lastOnGround) {
      particleSystem.spawnLand(player.pos);
    }
  }

  player.lastOnGround = player.onGround;

  if (player.pos.y < -32) { 
    player.pos.set(0, 10, 0); 
    player.vel.set(0, 0, 0); 
  }
}
