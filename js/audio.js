import { AssetManager } from './assets.js';
import { settings } from './ui.js';

class AudioSystem {
  constructor() {
    this.ctx = null;
    this.sounds = {}; // { 'grass_break': [urls], ... }
    this.cache = {};  // { url: AudioBuffer }
    this.loadingBuffers = {}; // { url: Promise }
    this.initPromise = null;
    this.initialized = false;
    this.musicSource = null;
    this.musicFiles = [];
  }

  async init() {
    if (this.initPromise) return this.initPromise;
    
    this.initPromise = (async () => {
      if (this.initialized) return;
      
      console.log('Audio System: Initializing...');
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      
      try {
        const files = await AssetManager.scanAudio();
        console.log(`Audio System: Scanned ${files.length} files`);
        this.register(files);
        this.initialized = true;
        console.log('Audio System: Initialized', Object.keys(this.sounds).length, 'sound keys');
        this.updateMusic();
      } catch (e) {
        console.error('Audio System: Init failed', e);
        this.initPromise = null;
      }
    })();
    
    return this.initPromise;
  }

  register(files) {
    this.musicFiles = [];
    for (const url of files) {
      if (url.includes('/music/')) {
        this.musicFiles.push(url);
        continue;
      }
      const parts = url.split('/');
      const fileName = parts[parts.length - 1].toLowerCase();
      const parentDir = parts[parts.length - 2].toLowerCase();
      const grandParentDir = parts[parts.length - 3] ? parts[parts.length - 3].toLowerCase() : '';

      let material = '';
      let action = '';

      if (parentDir === 'dig') {
        action = 'break';
        material = fileName.replace(/[0-9].*$/, '').replace(/\..*$/, '');
      } else if (parentDir === 'step') {
        action = 'place';
        material = fileName.replace(/[0-9].*$/, '').replace(/\..*$/, '');
      } else if (grandParentDir === 'block') {
        material = parentDir;
        if (fileName.includes('break')) action = 'break';
        else if (fileName.includes('place') || fileName.includes('step')) action = 'place';
      } else if (parentDir === 'random') {
        if (fileName.startsWith('glass')) {
          material = 'glass';
          action = 'break';
        }
      }

      if (action) {
        const key = `${material}_${action}`;
        if (!this.sounds[key]) this.sounds[key] = [];
        this.sounds[key].push(url);
        if (!this.sounds[action]) this.sounds[action] = [];
        this.sounds[action].push(url);
      }
    }
  }

  updateMusic() {
    if (settings.music && this.initialized) {
      if (!this.musicSource) this.startMusic();
    } else {
      if (this.musicSource) {
        this.musicSource.stop();
        this.musicSource = null;
      }
    }
  }

  async startMusic() {
    if (!this.musicFiles || this.musicFiles.length === 0) return;
    const url = this.musicFiles[Math.floor(Math.random() * this.musicFiles.length)];
    
    try {
      const buffer = await this.getBuffer(url);
      if (!settings.music) return;
      
      this.musicSource = this.ctx.createBufferSource();
      this.musicSource.buffer = buffer;
      const gainNode = this.ctx.createGain();
      gainNode.gain.value = 0.2; 
      this.musicSource.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      
      this.musicSource.onended = () => {
        this.musicSource = null;
        if (settings.music) this.startMusic();
      };
      
      this.musicSource.start(0);
    } catch (e) {
      console.error('Failed to start music:', e);
    }
  }

  async playSound(blockType, action) {
    if (!settings.sound) return;
    if (!this.initialized) await this.init();
    if (this.ctx.state === 'suspended') await this.ctx.resume();

    const mapping = {
      'grass': 'grass', 'dirt': 'grass', 'stone': 'stone',
      'wood': 'wood', 'leaves': 'grass', 'sand': 'sand',
      'planks': 'wood', 'glass': 'glass', 'cobblestone': 'stone'
    };

    const material = mapping[blockType] || 'stone';
    const key = `${material}_${action}`;
    let pool = this.sounds[key] || this.sounds[action];
    
    if ((!pool || pool.length === 0) && material !== 'stone') {
        pool = this.sounds[`stone_${action}`];
    }
    if (!pool || pool.length === 0) return;

    const url = pool[Math.floor(Math.random() * pool.length)];
    
    try {
      const buffer = await this.getBuffer(url);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.ctx.destination);
      source.start(0);
    } catch (e) {
      console.error('Failed to play sound:', url, e);
    }
  }

  async getBuffer(url) {
    if (this.cache[url]) return this.cache[url];
    if (this.loadingBuffers[url]) return this.loadingBuffers[url];

    this.loadingBuffers[url] = (async () => {
      try {
        const resp = await fetch(url);
        const arrayBuffer = await resp.arrayBuffer();
        const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
        this.cache[url] = audioBuffer;
        return audioBuffer;
      } finally {
        delete this.loadingBuffers[url];
      }
    })();
    return this.loadingBuffers[url];
  }
}

export const audioSystem = new AudioSystem();
