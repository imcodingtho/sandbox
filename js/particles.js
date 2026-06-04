import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { scene } from './rendering.js';
import { BLOCKS } from './blocks.js';
import { getBlock } from './world.js';

class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  spawnBlockBreak(x, y, z, blockType) {
    const bt = BLOCKS[blockType];
    if (!bt) return;
    const count = 16;
    const baseColor = new THREE.Color(bt.color || 0xffffff);

    for (let i = 0; i < count; i++) {
      const color = baseColor.clone();
      const v = Math.random() * 0.2 - 0.1;
      color.r = Math.max(0, Math.min(1, color.r + v));
      color.g = Math.max(0, Math.min(1, color.g + v));
      color.b = Math.max(0, Math.min(1, color.b + v));

      this.spawn(
        x + 0.5 + (Math.random() - 0.5) * 0.5,
        y + 0.5 + (Math.random() - 0.5) * 0.5,
        z + 0.5 + (Math.random() - 0.5) * 0.5,
        color,
        0.1 + Math.random() * 0.1,
        new THREE.Vector3(
          (Math.random() - 0.5) * 3,
          Math.random() * 4 + 2,
          (Math.random() - 0.5) * 3
        ),
        0.6 + Math.random() * 0.4
      );
    }
  }

  spawnLand(pos) {
    // Get block below player for color
    const bx = Math.floor(pos.x);
    const by = Math.floor(pos.y - 0.1);
    const bz = Math.floor(pos.z);
    const bt = getBlock(bx, by, bz);
    const color = bt ? new THREE.Color(BLOCKS[bt].color) : new THREE.Color(0xffffff);
    
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      this.spawn(
        pos.x + Math.cos(angle) * 0.3,
        pos.y,
        pos.z + Math.sin(angle) * 0.3,
        color,
        0.08,
        new THREE.Vector3(Math.cos(angle) * 2, 1.5, Math.sin(angle) * 2),
        0.4
      );
    }
  }

  spawn(x, y, z, color, size, velocity, life) {
    const material = new THREE.SpriteMaterial({ 
        color: color, 
        transparent: true,
        fog: true
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(size, size, 1);
    sprite.position.set(x, y, z);

    this.particles.push({
      sprite,
      velocity,
      life,
      maxLife: life
    });
    scene.add(sprite);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }

      p.velocity.y -= 15 * dt; // gravity
      p.sprite.position.addScaledVector(p.velocity, dt);
      p.sprite.material.opacity = Math.min(1, p.life / (p.maxLife * 0.5));
      
      // Scale down as they die
      const s = (p.life / p.maxLife) * p.sprite.scale.x;
      // Wait, that's not right, scale is absolute.
      // Let's store base scale
      if (!p.baseScale) p.baseScale = p.sprite.scale.x;
      const currentScale = (p.life / p.maxLife) * p.baseScale;
      p.sprite.scale.set(currentScale, currentScale, 1);
    }
  }
}

export const particleSystem = new ParticleSystem();
