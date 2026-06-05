import { BLOCKS, HOTBAR } from './blocks.js';
import { AssetManager } from './assets.js';
import { genWorld } from './world.js';
import { rebuild } from './rendering.js';
import { audioSystem } from './audio.js';

import { player } from './player.js';
import { sendChatMessage, sendNameChange } from './network.js';

export let active = false;
export let slot = 0;
let hasStarted = false;

export const overlay  = document.getElementById('overlay');
export const xhair    = document.getElementById('crosshair');
export const hotbarEl = document.getElementById('hotbar');
export const selnameEl= document.getElementById('selname');
export const hudEl    = document.getElementById('hud');
export const chatLogEl = document.getElementById('chat-log');
export const chatContainer = document.getElementById('chat-input-container');
export const chatInput = document.getElementById('chat-input');

export let isChatting = false;

// Settings
export const settings = {
  music: false,
  sound: true,
  fog: true,
  invertMouse: false,
  showFPS: false,
  showBPS: false,
  renderDistance: 'FAR',
  sensitivity: 100,
  controls: {
    Forward: 'KeyW',
    Left: 'KeyA',
    Back: 'KeyS',
    Right: 'KeyD',
    Jump: 'Space',
    Sneak: 'ShiftLeft',
    Sprint: 'ControlLeft',
    Destroy: 'Mouse0',
    Build: 'Mouse2',
    Chat: 'KeyT',
    'Toggle fog': 'KeyF',
    'Save location': 'Enter',
    'Load location': 'KeyR'
  }
};

export function setActive(v, canvas, hlMesh) {
  active = v;
  overlay.style.display   = v ? 'none' : 'flex';
  xhair.style.display     = v ? 'block' : 'none';
  hotbarEl.style.display  = v ? 'flex'  : 'none';
  selnameEl.style.display = v ? 'block' : 'none';
  hudEl.style.display     = v ? 'block' : 'none';
  
  if (!v) { 
    if (hlMesh) hlMesh.visible = false; 
    showPage(hasStarted ? 'menu' : 'start', canvas);
  } else {
    hasStarted = true;
  }
}

export function showPage(page, canvas) {
  overlay.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'menu-page';
  container.onclick = (e) => e.stopPropagation();

  if (page === 'start') {
    const title = document.createElement('h1');
    title.textContent = '⛏ VoxelCraft';
    title.style.color = '#6fcf3d';
    title.style.textShadow = '4px 4px 0 #1a3a10';
    title.style.fontSize = '60px';
    title.style.marginBottom = '10px';
    
    const subtitle = document.createElement('p');
    subtitle.textContent = 'Welcome to the voxel world!';
    subtitle.style.color = '#fff';
    subtitle.style.marginBottom = '30px';
    subtitle.style.fontFamily = 'monospace';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.placeholder = 'Enter your username...';
    nameInput.className = 'mc-input';
    nameInput.maxLength = 16;
    nameInput.style.width = '300px';
    nameInput.style.marginBottom = '20px';
    nameInput.style.textAlign = 'center';
    
    // Load previously saved name if available
    const savedName = localStorage.getItem('voxelcraft_name');
    if (savedName) {
      nameInput.value = savedName;
      player.name = savedName;
    }

    const btnRow = document.createElement('div');
    btnRow.className = 'btn-row';
    btnRow.style.flexDirection = 'column';
    btnRow.style.width = '320px';
    btnRow.style.gap = '10px';

    const singleBtn = document.createElement('button');
    singleBtn.className = 'mc-btn';
    singleBtn.innerHTML = 'Play Solo <br><span style="font-size: 12px; opacity: 0.8;">Your own private world</span>';
    singleBtn.style.height = '60px';
    
    const multiBtn = document.createElement('button');
    multiBtn.className = 'mc-btn';
    multiBtn.innerHTML = 'Multiplayer <br><span style="font-size: 12px; opacity: 0.8; color: #ffeb3b;">Resets every day!</span>';
    multiBtn.style.height = '60px';
    
    const updateBtnsState = () => {
      const hasName = nameInput.value.trim().length > 0;
      [singleBtn, multiBtn].forEach(btn => {
        btn.style.opacity = hasName ? '1' : '0.5';
        btn.style.cursor = hasName ? 'pointer' : 'not-allowed';
        btn.disabled = !hasName;
      });
    };
    
    nameInput.addEventListener('input', updateBtnsState);
    updateBtnsState(); 
    
    singleBtn.onclick = (e) => { 
      e.stopPropagation(); 
      if (nameInput.value.trim().length > 0) {
        player.name = nameInput.value.trim();
        localStorage.setItem('voxelcraft_name', player.name);
        canvas.requestPointerLock(); 
      }
    };

    multiBtn.onclick = (e) => { 
      e.stopPropagation(); 
      if (nameInput.value.trim().length > 0) {
        player.name = nameInput.value.trim();
        localStorage.setItem('voxelcraft_name', player.name);
        
        // Trigger network connection
        import('./main.js').then(m => {
          m.connectMultiplayer();
        });

        canvas.requestPointerLock(); 
      }
    };
    
    container.appendChild(title);
    container.appendChild(subtitle);
    container.appendChild(nameInput);
    btnRow.appendChild(singleBtn);
    btnRow.appendChild(multiBtn);
    container.appendChild(btnRow);
    
    setTimeout(() => nameInput.focus(), 100);
  } else if (page === 'menu') {
    const title = document.createElement('h2');
    title.textContent = 'Game menu';
    
    const optionsBtn = document.createElement('button');
    optionsBtn.className = 'mc-btn';
    optionsBtn.textContent = 'Options...';
    optionsBtn.onclick = (e) => { e.stopPropagation(); showPage('options', canvas); };
    
    const genBtn = document.createElement('button');
    genBtn.className = 'mc-btn';
    genBtn.textContent = 'Generate new level...';
    genBtn.onclick = (e) => { 
      e.stopPropagation();
      genWorld();
      rebuild();
      canvas.requestPointerLock();
    };

    const quitBtn = document.createElement('button');
    quitBtn.className = 'mc-btn';
    quitBtn.textContent = 'Quit to Title';
    quitBtn.onclick = (e) => {
      e.stopPropagation();
      hasStarted = false;
      import('./network.js').then(m => m.disconnect());
      setActive(false, canvas);
    };
    
    const backBtn = document.createElement('button');
    backBtn.className = 'mc-btn';
    backBtn.style.marginTop = '40px';
    backBtn.textContent = 'Back to game';
    backBtn.onclick = (e) => {
      e.stopPropagation();
      canvas.requestPointerLock();
    };
    
    container.appendChild(title);
    container.appendChild(optionsBtn);
    container.appendChild(genBtn);
    container.appendChild(quitBtn);
    container.appendChild(backBtn);
  } else if (page === 'options') {
    const title = document.createElement('h2');
    title.textContent = 'Options';
    
    const grid = document.createElement('div');
    grid.className = 'options-grid';
    
    const toggleBtn = (key, label) => {
      const btn = document.createElement('button');
      btn.className = 'mc-btn';
      const update = () => {
        const val = settings[key];
        btn.textContent = `${label}: ${typeof val === 'boolean' ? (val ? 'ON' : 'OFF') : val}`;
      };
      btn.onclick = (e) => {
        e.stopPropagation();
        if (typeof settings[key] === 'boolean') {
          settings[key] = !settings[key];
          if (key === 'music') audioSystem.updateMusic();
        } else if (key === 'renderDistance') {
            const dists = ['TINY', 'SHORT', 'NORMAL', 'FAR'];
            settings[key] = dists[(dists.indexOf(settings[key]) + 1) % dists.length];
        }
        update();
      };
      update();
      return btn;
    };
    
    grid.appendChild(toggleBtn('music', 'Music'));
    grid.appendChild(toggleBtn('sound', 'Sound'));
    grid.appendChild(toggleBtn('fog', 'Fog'));
    grid.appendChild(toggleBtn('invertMouse', 'Invert mouse'));
    grid.appendChild(toggleBtn('showFPS', 'Show FPS'));
    grid.appendChild(toggleBtn('showBPS', 'Show BPS'));
    grid.appendChild(toggleBtn('renderDistance', 'Render distance'));

    // Name Change
    const nameRow = document.createElement('div');
    nameRow.style.gridColumn = '1 / -1';
    nameRow.style.display = 'flex';
    nameRow.style.gap = '10px';
    
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'mc-input';
    nameInput.value = player.name;
    nameInput.style.flex = '1';
    nameInput.placeholder = 'Your name...';
    nameInput.maxLength = 16;
    
    const nameBtn = document.createElement('button');
    nameBtn.className = 'mc-btn';
    nameBtn.style.width = '120px';
    nameBtn.textContent = 'Change Name';
    nameBtn.onclick = (e) => {
      e.stopPropagation();
      const newName = nameInput.value.trim();
      if (newName && newName !== player.name) {
        player.name = newName;
        localStorage.setItem('voxelcraft_name', newName);
        sendNameChange(newName);
        addChatMessage('System', `Name changed to ${newName}`);
      }
    };
    
    nameRow.appendChild(nameInput);
    nameRow.appendChild(nameBtn);
    grid.appendChild(nameRow);

    // Sensitivity Slider
    const sensContainer = document.createElement('div');
    sensContainer.className = 'mc-slider-container';
    sensContainer.style.gridColumn = '1 / -1';
    sensContainer.style.display = 'flex';
    sensContainer.style.alignItems = 'center';
    sensContainer.style.justifyContent = 'space-between';
    sensContainer.style.background = 'rgba(0,0,0,0.5)';
    sensContainer.style.padding = '10px';
    sensContainer.style.border = '2px solid #555';
    
    const sensLabel = document.createElement('span');
    sensLabel.textContent = `Sensitivity: ${settings.sensitivity}%`;
    sensLabel.style.color = 'white';
    sensLabel.style.fontFamily = 'monospace';
    sensLabel.style.width = '150px';
    
    const sensSlider = document.createElement('input');
    sensSlider.type = 'range';
    sensSlider.min = '10';
    sensSlider.max = '200';
    sensSlider.value = settings.sensitivity;
    sensSlider.style.flexGrow = '1';
    sensSlider.style.marginLeft = '20px';
    
    sensSlider.oninput = (e) => {
      e.stopPropagation();
      settings.sensitivity = parseInt(e.target.value);
      sensLabel.textContent = `Sensitivity: ${settings.sensitivity}%`;
    };
    
    sensContainer.appendChild(sensLabel);
    sensContainer.appendChild(sensSlider);
    grid.appendChild(sensContainer);
    
    const controlsBtn = document.createElement('button');
    controlsBtn.className = 'mc-btn';
    controlsBtn.textContent = 'Controls...';
    controlsBtn.onclick = (e) => { e.stopPropagation(); showPage('controls', canvas); };
    
    const doneBtn = document.createElement('button');
    doneBtn.className = 'mc-btn';
    doneBtn.style.marginTop = '20px';
    doneBtn.textContent = 'Done';
    doneBtn.onclick = (e) => { e.stopPropagation(); showPage('menu', canvas); };
    
    container.appendChild(title);
    container.appendChild(grid);
    container.appendChild(controlsBtn);
    container.appendChild(doneBtn);
  } else if (page === 'controls') {
    const title = document.createElement('h2');
    title.textContent = 'Controls';
    container.style.maxWidth = '600px';
    
    const grid = document.createElement('div');
    grid.className = 'controls-grid';
    
    const getKeyName = (code) => {
      if (code === 'Space') return 'SPACE';
      if (code === 'Enter') return 'ENTER';
      if (code === 'Mouse0') return 'L-CLICK';
      if (code === 'Mouse1') return 'M-CLICK';
      if (code === 'Mouse2') return 'R-CLICK';
      return code.replace('Key', '').toUpperCase();
    };

    let rebinding = null;

    Object.keys(settings.controls).forEach(label => {
      const item = document.createElement('div');
      item.className = 'control-item';
      
      const labelSpan = document.createElement('span');
      labelSpan.textContent = label;
      
      const keyBtn = document.createElement('button');
      keyBtn.className = 'mc-btn control-key-btn';
      keyBtn.textContent = getKeyName(settings.controls[label]);
      
      keyBtn.onclick = (e) => {
        e.stopPropagation();
        if (rebinding) return;
        rebinding = label;
        keyBtn.textContent = '> ??? <';
        keyBtn.classList.add('active');
        
        const onKey = (ev) => {
          ev.preventDefault();
          settings.controls[label] = ev.code;
          keyBtn.textContent = getKeyName(ev.code);
          keyBtn.classList.remove('active');
          rebinding = null;
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('mousedown', onMouse);
        };
        
        const onMouse = (ev) => {
          ev.preventDefault();
          const code = `Mouse${ev.button}`;
          settings.controls[label] = code;
          keyBtn.textContent = getKeyName(code);
          keyBtn.classList.remove('active');
          rebinding = null;
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('mousedown', onMouse);
        };

        window.addEventListener('keydown', onKey);
        window.addEventListener('mousedown', onMouse);
      };
      
      item.appendChild(labelSpan);
      item.appendChild(keyBtn);
      grid.appendChild(item);
    });
    
    const doneBtn = document.createElement('button');
    doneBtn.className = 'mc-btn';
    doneBtn.textContent = 'Done';
    doneBtn.onclick = (e) => { e.stopPropagation(); showPage('options', canvas); };
    
    container.appendChild(title);
    container.appendChild(grid);
    container.appendChild(doneBtn);
  }

  overlay.appendChild(container);
}

export function setSlot(s) {
  slot = s;
  refreshSlot();
}

export function buildHotbar() {
  hotbarEl.innerHTML = '';
  HOTBAR.forEach((t, i) => {
    const d = document.createElement('div');
    d.className = `slot${i === slot ? ' active' : ''}`;
    
    const style = AssetManager.getTextureStyle ? AssetManager.getTextureStyle(t) : {};
    if (style.backgroundImage) {
      const icon = document.createElement('div');
      icon.className = 'icon';
      Object.assign(icon.style, style);
      d.appendChild(icon);
    } else {
      const emoji = document.createElement('span');
      emoji.className = 'e';
      emoji.textContent = BLOCKS[t].emoji;
      d.appendChild(emoji);
    }

    const num = document.createElement('span');
    num.className = 'n';
    num.textContent = i + 1;
    d.appendChild(num);

    d.onclick = () => { slot = i; refreshSlot(); };
    hotbarEl.appendChild(d);
  });
  selnameEl.textContent = BLOCKS[HOTBAR[slot]].label;
}

export function refreshSlot() {
  document.querySelectorAll('.slot').forEach((el, i) => {
    el.classList.toggle('active', i === slot);
  });
  selnameEl.textContent = BLOCKS[HOTBAR[slot]].label;
}

export function addChatMessage(name, text) {
  const msg = document.createElement('div');
  msg.className = 'chat-msg';
  msg.innerHTML = `<span class="name">${name}:</span> <span class="text">${text}</span>`;
  chatLogEl.appendChild(msg);
  chatLogEl.scrollTop = chatLogEl.scrollHeight;
  
  // Auto-hide message after 10 seconds
  setTimeout(() => {
    msg.style.opacity = '0';
    setTimeout(() => msg.remove(), 1000);
  }, 10000);
}

export function showChatInput() {
  isChatting = true;
  chatContainer.style.display = 'block';
  chatInput.focus();
  chatLogEl.classList.add('active');
  document.exitPointerLock();
}

export function hideChatInput() {
  isChatting = false;
  chatContainer.style.display = 'none';
  chatInput.value = '';
  chatLogEl.classList.remove('active');
}

chatInput.onkeydown = (e) => {
  if (e.code === 'Enter') {
    const text = chatInput.value.trim();
    if (text) {
      console.log("UI: Submitting chat message:", text);
      sendChatMessage(text);
    }
    hideChatInput();
    document.getElementById('c').requestPointerLock();
  } else if (e.code === 'Escape') {
    hideChatInput();
    document.getElementById('c').requestPointerLock();
  }
};
