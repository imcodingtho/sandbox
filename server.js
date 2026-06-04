const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static(__dirname));

const players = new Map();
const world = new Map();

// Helper: Seeded random
function seededRandom(seed) {
  return function() {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

const seed = Math.floor(Math.random() * 10000);
const rand = seededRandom(seed);

// Generate initial world
function genServerWorld() {
  const S = 16;
  const hAtRandom = (x, z) => {
    return Math.round(
      Math.sin(seed + x * .28) * 2.5 + 
      Math.cos(seed + z * .32) * 2 + 
      Math.sin(seed + (x + z) * .15) * 1.5
    );
  };

  for (let x=-S; x<=S; x++) {
    for (let z=-S; z<=S; z++) {
      const top = hAtRandom(x,z), edge = Math.abs(x)>S-2||Math.abs(z)>S-2;
      world.set(`${x},${top},${z}`, edge?'sand':'grass');
      world.set(`${x},${top-1},${z}`, 'dirt');
      world.set(`${x},${top-2},${z}`, 'dirt');
      for (let y=top-3; y>=-5; y--) world.set(`${x},${y},${z}`, 'stone');
    }
  }
  
  // Trees
  const treeCount = 10 + Math.floor(rand() * 10);
  for (let i = 0; i < treeCount; i++) {
    const tx = Math.floor((rand() - 0.5) * (S * 2 - 6));
    const tz = Math.floor((rand() - 0.5) * (S * 2 - 6));
    const ty = hAtRandom(tx, tz) + 1;
    const h = 4 + Math.floor(rand() * 2);
    for (let j = 0; j < h; j++) world.set(`${tx},${ty + j},${tz}`, 'wood');
    const cap = ty + h;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = 0; dy <= 2; dy++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy < 2) continue;
          if (dx === 0 && dz === 0 && dy < 2) continue;
          if (!world.has(`${tx + dx},${cap + dy},${tz + dz}`)) {
            world.set(`${tx + dx},${cap + dy},${tz + dz}`, 'leaves');
          }
        }
      }
    }
    world.set(`${tx},${cap + 3},${tz}`, 'leaves');
  }
}

genServerWorld();

function broadcast(message, sender = null) {
  const data = JSON.stringify(message);
  wss.clients.forEach(client => {
    if (client !== sender && client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

let nextId = 1;

wss.on('connection', ws => {
  const id = nextId++;
  players.set(id, { id, pos: { x: 0, y: 10, z: 0 }, rot: { pitch: 0, yaw: 0 } });

  // Send the current world state and player ID
  ws.send(JSON.stringify({
    type: 'init',
    id: id,
    players: Array.from(players.values()),
    world: Array.from(world.entries())
  }));

  ws.on('message', message => {
    try {
      const data = JSON.parse(message);
      if (data.type === 'join') {
        const p = players.get(id);
        if (p) {
          p.name = data.name || `Player ${id}`;
          broadcast({ type: 'join', player: p }, ws);
        }
      } else if (data.type === 'move') {
        const p = players.get(id);
        if (p) {
          p.pos = data.pos;
          p.rot = data.rot;
          broadcast({ type: 'move', id: id, pos: p.pos, rot: p.rot }, ws);
        }
      } else if (data.type === 'block') {
        const key = `${data.x},${data.y},${data.z}`;
        if (data.blockType) {
          world.set(key, data.blockType);
        } else {
          world.delete(key);
        }
        broadcast({ type: 'block', x: data.x, y: data.y, z: data.z, blockType: data.blockType }, ws);
      } else if (data.type === 'chat') {
        const p = players.get(id);
        broadcast({ type: 'chat', id: id, name: data.name || `Player ${id}`, text: data.text });
      } else if (data.type === 'nameChange') {
        const p = players.get(id);
        if (p) {
          const oldName = p.name;
          p.name = data.name;
          broadcast({ type: 'nameChange', id: id, name: p.name, oldName: oldName });
        }
      }
    } catch (e) {
      console.error(e);
    }
  });

  ws.on('close', () => {
    players.delete(id);
    broadcast({ type: 'leave', id: id });
  });
});

const PORT = 8080;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});