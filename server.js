const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Serve static files from the current directory
app.use(express.static(__dirname));

console.log(`Server: Serving static files from ${__dirname}`);
console.log(`Server: Initializing WebSocket server...`);

const players = new Map();
const world = new Map();
let lastResetDate = new Date().toDateString();

// Helper: Seeded random
function seededRandom(seed) {
  return function() {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

let seed = Math.floor(Math.random() * 10000);
let rand = seededRandom(seed);

// Generate initial world
function genServerWorld() {
  world.clear();
  seed = Math.floor(Math.random() * 10000);
  rand = seededRandom(seed);
  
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
  console.log(`Server: World regenerated (Seed: ${seed})`);
}

function checkDailyReset() {
  const now = new Date().toDateString();
  if (now !== lastResetDate) {
    console.log(`Server: New day detected (${now}). Resetting world...`);
    lastResetDate = now;
    genServerWorld();
    
    // Notify all connected clients to reload their world
    broadcast({
      type: 'reset',
      world: Array.from(world.entries())
    });
  }
}

// Check for reset every hour
setInterval(checkDailyReset, 1000 * 60 * 60);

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

wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress;
  console.log(`Server: New WebSocket connection from ${ip}`);
  const id = nextId++;
  // Initialize with a placeholder name that won't conflict with real players yet
  players.set(id, { id, name: `Connecting_${id}`, pos: { x: 0, y: 10, z: 0 }, rot: { pitch: 0, yaw: 0 } });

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
      
      const isNameTaken = (name, excludeId) => {
        const normalized = name.trim().toLowerCase();
        for (const otherP of players.values()) {
          if (otherP.id !== excludeId && otherP.name && otherP.name.trim().toLowerCase() === normalized) {
            return true;
          }
        }
        return false;
      };

      const getUniqueName = (requestedName, excludeId) => {
        let finalName = requestedName.trim() || `Player_${excludeId}`;
        let counter = 1;
        let baseName = finalName;
        while (isNameTaken(finalName, excludeId)) {
          finalName = `${baseName}${counter++}`;
        }
        return finalName;
      };

      if (data.type === 'join') {
        const p = players.get(id);
        if (p) {
          const finalName = getUniqueName(data.name || `Player_${id}`, id);
          p.name = finalName;
          
          console.log(`Server: Player ${id} joined as "${finalName}"`);
          
          ws.send(JSON.stringify({ type: 'nameConfirm', name: finalName }));
          broadcast({ type: 'join', player: p }, ws);
        }
      } else if (data.type === 'move') {
        // ... (rest of the message handlers)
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
          const finalName = getUniqueName(data.name, id);
          const oldName = p.name;
          p.name = finalName;
          
          ws.send(JSON.stringify({ type: 'nameConfirm', name: finalName }));
          broadcast({ type: 'nameChange', id: id, name: p.name, oldName: oldName });
        }
      }
    } catch (e) {
      console.error(e);
    }
  });

  ws.on('close', () => {
    console.log(`Server: WebSocket connection closed for player ${id}`);
    players.delete(id);
    broadcast({ type: 'leave', id: id });
  });
});

const PORT = process.env.PORT || 8080;

server.listen(PORT, '0.0.0.0', () => {
  console.log('---------------------------------------------------------');
  console.log(`Server: Running at http://localhost:${PORT}`);
  console.log(`Server: WebSocket server is ready.`);
  console.log('Server: If multiplayer fails, ensure NO OTHER SERVERS are on 8080.');
  console.log('---------------------------------------------------------');
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`!!! ERROR: Port ${PORT} is already in use by another process !!!`);
    console.error('Please close any other servers (Live Server, other node processes) and try again.');
    process.exit(1);
  }
});