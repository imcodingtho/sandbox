import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { scene } from './rendering.js';
import { setBlock, setWorld } from './world.js';
import { player as localPlayer } from './player.js';
import { addChatMessage } from './ui.js';

let ws;
export let myId = null;
export const otherPlayers = new Map();

// Helper to create a simple player mesh
function createPlayerMesh(name) {
  const group = new THREE.Group();
  
  // Body (simple capsule-like shape)
  const bodyGeo = new THREE.BoxGeometry(0.6, 1.2, 0.6);
  const bodyMat = new THREE.MeshLambertMaterial({ color: Math.random() * 0xffffff });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.6; // Raise half height so origin is at feet
  group.add(body);
  
  // Head
  const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const headMat = new THREE.MeshLambertMaterial({ color: 0xffccaa });
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 1.45;
  group.add(head);

  // Name Tag
  if (name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, 256, 64);
    ctx.font = '32px sans-serif';
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.position.y = 2.0; // Above head
    sprite.scale.set(1.5, 0.375, 1); // Maintain aspect ratio
    group.add(sprite);
  }
  
  scene.add(group);
  return group;
}

function updateNameTag(mesh, name) {
  const sprite = mesh.children.find(c => c instanceof THREE.Sprite);
  if (!sprite) return;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(0, 0, 256, 64);
  ctx.font = '32px sans-serif';
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  sprite.material.map = tex;
  sprite.material.needsUpdate = true;
}

export function initNetwork(onInitCallback) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${window.location.host}`);

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.type === 'init') {
      myId = data.id;
      setWorld(data.world);
      
      data.players.forEach(p => {
        if (p.id !== myId) {
          const mesh = createPlayerMesh(p.name || `Player ${p.id}`);
          mesh.position.set(p.pos.x, p.pos.y, p.pos.z);
          otherPlayers.set(p.id, { mesh, targetPos: p.pos, name: p.name });
        }
      });
      
      if (onInitCallback) onInitCallback();
    } 
    else if (data.type === 'join') {
      if (data.player.id !== myId) {
        const mesh = createPlayerMesh(data.player.name || `Player ${data.player.id}`);
        mesh.position.set(data.player.pos.x, data.player.pos.y, data.player.pos.z);
        otherPlayers.set(data.player.id, { mesh, targetPos: data.player.pos, name: data.player.name });
        addChatMessage('Server', `${data.player.name || data.player.id} joined the game`);
      }
    } 
    else if (data.type === 'leave') {
      const p = otherPlayers.get(data.id);
      if (p) {
        scene.remove(p.mesh);
        addChatMessage('Server', `${p.name || data.id} left the game`);
        otherPlayers.delete(data.id);
      }
    } 
    else if (data.type === 'move') {
      const p = otherPlayers.get(data.id);
      if (p) {
        p.targetPos = data.pos;
      }
    } 
    else if (data.type === 'block') {
      setBlock(data.x, data.y, data.z, data.blockType);
    }
    else if (data.type === 'chat') {
      addChatMessage(data.name, data.text);
    }
    else if (data.type === 'nameChange') {
      const p = otherPlayers.get(data.id);
      if (p) {
        const oldName = p.name || `Player ${data.id}`;
        p.name = data.name;
        updateNameTag(p.mesh, data.name);
        addChatMessage('Server', `${oldName} is now known as ${data.name}`);
      }
    }
  };

  ws.onclose = () => {
    console.log("Disconnected from server");
  };
}

export function sendMove(pos, rot) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'move',
      pos: { x: pos.x, y: pos.y, z: pos.z },
      rot: { pitch: rot.pitch, yaw: rot.yaw }
    }));
  }
}

export function sendJoin(name) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'join',
      name: name
    }));
  }
}

export function sendBlockChange(x, y, z, blockType) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'block',
      x, y, z, blockType
    }));
  }
}

export function sendChatMessage(text) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'chat',
      name: localPlayer.name,
      text: text
    }));
  }
}

export function sendNameChange(newName) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'nameChange',
      name: newName
    }));
  }
}

export function updateNetworkPlayers(dt) {
  otherPlayers.forEach(p => {
    p.mesh.position.lerp(new THREE.Vector3(p.targetPos.x, p.targetPos.y, p.targetPos.z), 10 * dt);
  });
}
