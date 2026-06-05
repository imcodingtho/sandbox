import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { BLOCKS } from './blocks.js';

const loader = new THREE.TextureLoader();

export const AssetManager = {
  textures: {},
  atlas: null,
  uvMap: {},
  texturePath: 'minecraft-assets-24w09a/minecraft-assets-24w09a/assets/minecraft/textures/block/',
  soundRoot: 'minecraft-assets-24w09a/minecraft-assets-24w09a/assets/minecraft/sounds/',

  async detectPaths() {
    const paths = [
      'minecraft-assets-24w09a/minecraft-assets-24w09a/assets/minecraft/',
      'minecraft-assets-24w09a/assets/minecraft/',
      'assets/minecraft/'
    ];
    for (const p of paths) {
      try {
        console.log(`AssetManager: Checking path ${p}...`);
        const resp = await fetch(`${p}textures/block/grass_block_top.png`);
        if (resp.ok) {
          this.texturePath = `${p}textures/block/`;
          this.soundRoot = `${p}sounds/`;
          console.log(`AssetManager: SUCCESS! Detected asset path at ${p}`);
          return true;
        } else {
          console.warn(`AssetManager: Path ${p} failed with status ${resp.status}`);
        }
      } catch (e) {
        console.warn(`AssetManager: Error checking path ${p}:`, e);
      }
    }
    console.error('AssetManager: Could not detect asset paths! Using defaults.');
    return false;
  },

  async loadTexture(name) {
    if (this.textures[name]) return this.textures[name];
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        console.warn(`AssetManager: Texture load timeout: ${name}`);
        resolve(null);
      }, 3000);

      loader.load(`${this.texturePath}${name}.png`, (tex) => {
        clearTimeout(timeout);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        this.textures[name] = tex;
        resolve(tex);
      }, undefined, (err) => {
        clearTimeout(timeout);
        // Silently fail, rendering.js will handle the null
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
    ctx.imageSmoothingEnabled = false;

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
      const x = (i % size) * tileSize;
      const y = Math.floor(i / size) * tileSize;

      if (tex && tex.image) {
        ctx.drawImage(tex.image, x, y, tileSize, tileSize);
        count++;
      } else {
        // Fallback: Fill with a representative color if texture is missing
        // We'll find a block that uses this texture to get its color
        let blockColor = 0x888888;
        for (const b in BLOCKS) {
          const bt = BLOCKS[b];
          if (bt.textures && Object.values(bt.textures).includes(name)) {
            blockColor = bt.color || blockColor;
            break;
          }
        }
        ctx.fillStyle = `#${blockColor.toString(16).padStart(6, '0')}`;
        ctx.fillRect(x, y, tileSize, tileSize);
      }
      
      const eps = 0.0001;
      this.uvMap[name] = {
        u: x / canvas.width + eps,
        v: 1 - ((y + tileSize) / canvas.height) + eps,
        su: tileSize / canvas.width - eps * 2,
        sv: tileSize / canvas.height - eps * 2
      };
    }

    this.atlas = new THREE.CanvasTexture(canvas);
    this.atlas.magFilter = THREE.NearestFilter;
    this.atlas.minFilter = THREE.NearestFilter;
    console.log(`AssetManager: Atlas ready (${count}/${uniqueNames.length} textures loaded)`);
    return this.atlas;
  },

  getTextureStyle(blockType) {
    const bt = BLOCKS[blockType];
    if (!bt || !bt.textures) return {};
    const texName = bt.textures.top || bt.textures.all || bt.textures.side;
    
    // Check if we have a UV mapping for this texture (indicates it loaded or has a fallback color in atlas)
    if (this.uvMap[texName]) {
      const isLeaves = blockType === 'leaves';
      const isGrass = blockType === 'grass';
      let bgColor = 'transparent';
      let blendMode = 'normal';

      if (isLeaves || isGrass) {
        const colorVal = isGrass ? bt.topColor : bt.color;
        bgColor = `#${colorVal.toString(16).padStart(6, '0')}`;
        blendMode = 'multiply';
      }

      return {
        backgroundImage: `url(${this.texturePath}${texName}.png)`,
        backgroundSize: 'cover',
        width: '32px',
        height: '32px',
        imageRendering: 'pixelated',
        backgroundColor: bgColor,
        backgroundBlendMode: blendMode
      };
    }

    // If no texture, return style with just the color
    return {
      backgroundColor: `#${(bt.topColor || bt.color || 0x888888).toString(16).padStart(6, '0')}`,
      width: '32px',
      height: '32px',
      border: '1px solid rgba(255,255,255,0.2)'
    };
  },

  async scanAudio() {
    // Aggressive scanning for _list.json in all subfolders causes 404s if missing.
    // Instead, just return an empty list or implement a known sound manifest.
    console.log('AssetManager: Audio scanning disabled to prevent 404 errors.');
    return [];
  }
};
