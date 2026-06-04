import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { BLOCKS } from './blocks.js';

const loader = new THREE.TextureLoader();

export const AssetManager = {
  textures: {},
  atlas: null,
  uvMap: {},
  texturePath: 'minecraft-assets-24w09a/minecraft-assets-24w09a/assets/minecraft/textures/block/',
  soundRoot: 'minecraft-assets-24w09a/minecraft-assets-24w09a/assets/minecraft/sounds',

  async detectPaths() {
    const paths = [
      'minecraft-assets-24w09a/minecraft-assets-24w09a/assets/minecraft/',
      'minecraft-assets-24w09a/assets/minecraft/',
      'assets/minecraft/'
    ];
    for (const p of paths) {
      try {
        const resp = await fetch(`${p}textures/block/_list.json`);
        if (resp.ok) {
          this.texturePath = `${p}textures/block/`;
          this.soundRoot = `${p}sounds`;
          console.log(`AssetManager: Detected asset path at ${p}`);
          return true;
        }
      } catch (e) {}
    }
    console.error('AssetManager: Could not detect asset paths! Falling back to defaults.');
    return false;
  },

  async loadTexture(name) {
    if (this.textures[name]) return this.textures[name];
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        console.warn(`AssetManager: Texture load timeout: ${name}`);
        resolve(null);
      }, 5000);

      loader.load(`${this.texturePath}${name}.png`, (tex) => {
        clearTimeout(timeout);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        this.textures[name] = tex;
        resolve(tex);
      }, undefined, (err) => {
        clearTimeout(timeout);
        console.warn(`AssetManager: Failed to load texture: ${name}`);
        resolve(null);
      });
    });
  },

  async initAtlas(textureNames) {
    await this.detectPaths();
    const uniqueNames = [...new Set(textureNames)].filter(n => n);
    console.log(`AssetManager: Building atlas for ${uniqueNames.length} textures...`);
    
    const size = Math.ceil(Math.sqrt(uniqueNames.length)) || 1;
    const tileSize = 16;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size * tileSize;
    const ctx = canvas.getContext('2d');

    const loadPromises = uniqueNames.map(name => this.loadTexture(name));
    const loadedTexturesList = await Promise.all(loadPromises);
    
    const loadedTextures = {};
    uniqueNames.forEach((name, i) => {
      loadedTextures[name] = loadedTexturesList[i];
    });

    let count = 0;
    for (let i = 0; i < uniqueNames.length; i++) {
      const name = uniqueNames[i];
      const tex = loadedTextures[name];
      if (tex && tex.image) {
        const x = (i % size) * tileSize;
        const y = Math.floor(i / size) * tileSize;
        ctx.drawImage(tex.image, x, y, tileSize, tileSize);
        
        const eps = 0.0001;
        this.uvMap[name] = {
          u: x / canvas.width + eps,
          v: 1 - ((y + tileSize) / canvas.height) + eps,
          su: tileSize / canvas.width - eps * 2,
          sv: tileSize / canvas.height - eps * 2
        };
        count++;
      }
    }

    this.atlas = new THREE.CanvasTexture(canvas);
    this.atlas.magFilter = THREE.NearestFilter;
    this.atlas.minFilter = THREE.NearestFilter;
    console.log(`AssetManager: Atlas ready (${count}/${uniqueNames.length} textures)`);
    return this.atlas;
  },

  getTextureStyle(blockType) {
    const bt = BLOCKS[blockType];
    if (!bt || !bt.textures) return {};
    const texName = bt.textures.all || bt.textures.side || bt.textures.top;
    
    return {
      backgroundImage: `url(${this.texturePath}${texName}.png)`,
      backgroundSize: 'cover',
      width: '32px',
      height: '32px',
      imageRendering: 'pixelated',
      backgroundColor: blockType === 'leaves' ? `#${bt.color.toString(16).padStart(6, '0')}` : 'transparent',
      backgroundBlendMode: blockType === 'leaves' ? 'multiply' : 'normal'
    };
  },

  async scanAudio() {
    const audioFiles = [];
    const supported = ['.ogg', '.wav', '.mp3'];
    const targetFolders = ['dig', 'step', 'block', 'random'];
    
    async function walk(dir) {
      try {
        const resp = await fetch(`${dir}/_list.json`);
        if (!resp.ok) return;
        const { directories, files } = await resp.json();
        for (const file of files) {
          if (supported.some(ext => file.endsWith(ext))) {
            audioFiles.push(`${dir}/${file}`);
          }
        }
        for (const subdir of directories) {
          await walk(`${dir}/${subdir}`);
        }
      } catch (e) {}
    }
    
    try {
        const rootResp = await fetch(`${this.soundRoot}/_list.json`);
        if (rootResp.ok) {
            const { directories } = await rootResp.json();
            for (const dir of directories) {
                if (targetFolders.includes(dir)) {
                    await walk(`${this.soundRoot}/${dir}`);
                }
            }
        }
    } catch (e) {}
    
    return audioFiles;
  }
};
