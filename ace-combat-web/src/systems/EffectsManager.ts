import * as THREE from 'three';
import { createGlowTexture } from '../utils/canvasTexture';
import { randomDirection } from '../utils/math';
import { ObjectPool } from '../utils/objectPool';

interface Ember {
  sprite: THREE.Sprite;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface Ring {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  active: boolean;
}

/**
 * Owns every transient particle-ish visual: explosions (embers + shockwave ring),
 * flare countermeasures, and the persistent smoke trail on a mortally-wounded plane.
 * Everything is sprites/rings from pooled objects — no external particle library.
 */
export class EffectsManager {
  readonly group = new THREE.Group();
  private readonly embers: ObjectPool<Ember>;
  private readonly rings: ObjectPool<Ring>;
  private readonly emberTexture = createGlowTexture('rgba(255,220,150,1)', 'rgba(255,60,20,0)');
  private readonly flareTexture = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,180,60,0)');
  private readonly smokeTexture = createGlowTexture('rgba(210,210,210,0.9)', 'rgba(120,120,120,0)');

  constructor() {
    this.group.name = 'effects';
    this.embers = new ObjectPool<Ember>(
      () => {
        const material = new THREE.SpriteMaterial({
          map: this.emberTexture,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const sprite = new THREE.Sprite(material);
        this.group.add(sprite);
        return { sprite, velocity: new THREE.Vector3(), life: 0, maxLife: 1, active: false };
      },
      (ember) => {
        ember.sprite.visible = false;
        ember.active = false;
      },
    );

    this.rings = new ObjectPool<Ring>(
      () => {
        const geometry = new THREE.RingGeometry(1, 1.3, 24);
        const material = new THREE.MeshBasicMaterial({
          color: 0xffcf5c,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.x = Math.PI / 2;
        this.group.add(mesh);
        return { mesh, life: 0, maxLife: 1, active: false };
      },
      (ring) => {
        ring.mesh.visible = false;
        ring.active = false;
      },
    );
  }

  explode(position: THREE.Vector3, scale = 1): void {
    const count = Math.round(14 * scale);
    for (let i = 0; i < count; i++) {
      const ember = this.embers.acquire();
      ember.sprite.position.copy(position);
      ember.sprite.visible = true;
      ember.active = true;
      ember.life = 0;
      ember.maxLife = 0.5 + Math.random() * 0.6;
      ember.velocity.copy(randomDirection()).multiplyScalar((6 + Math.random() * 18) * scale);
      ember.velocity.y += 4 * scale;
      const size = (1.2 + Math.random() * 2.2) * scale;
      ember.sprite.scale.set(size, size, 1);
      ember.sprite.material.opacity = 1;
    }

    const ring = this.rings.acquire();
    ring.mesh.position.copy(position);
    ring.mesh.visible = true;
    ring.active = true;
    ring.life = 0;
    ring.maxLife = 0.5;
    ring.mesh.scale.setScalar(0.1);
    (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8;
  }

  flare(position: THREE.Vector3, velocity: THREE.Vector3): void {
    const ember = this.embers.acquire();
    ember.sprite.material.map = this.flareTexture;
    ember.sprite.position.copy(position);
    ember.sprite.visible = true;
    ember.active = true;
    ember.life = 0;
    ember.maxLife = 2.2;
    ember.velocity.copy(velocity).add(randomDirection().multiplyScalar(6));
    ember.velocity.y -= 8;
    ember.sprite.scale.set(1.4, 1.4, 1);
    ember.sprite.material.opacity = 1;
    ember.sprite.userData['isFlare'] = true;
  }

  smokePuff(position: THREE.Vector3, velocity: THREE.Vector3): void {
    const ember = this.embers.acquire();
    ember.sprite.material.map = this.smokeTexture;
    ember.sprite.position.copy(position);
    ember.sprite.visible = true;
    ember.active = true;
    ember.life = 0;
    ember.maxLife = 1.4;
    ember.velocity.copy(velocity).multiplyScalar(0.15);
    ember.velocity.y += 3;
    ember.sprite.scale.set(2, 2, 1);
    ember.sprite.material.opacity = 0.6;
    ember.sprite.userData['isFlare'] = false;
  }

  update(dt: number): void {
    this.embers.forEachActive((ember) => {
      if (!ember.active) return;
      ember.life += dt;
      if (ember.life >= ember.maxLife) {
        ember.sprite.material.map = this.emberTexture;
        this.embers.release(ember);
        return;
      }
      ember.sprite.position.addScaledVector(ember.velocity, dt);
      ember.velocity.multiplyScalar(1 - Math.min(1, dt * 1.5));
      const t = ember.life / ember.maxLife;
      ember.sprite.material.opacity = ember.sprite.userData['isFlare'] ? 1 - t * t : 1 - t;
    });

    this.rings.forEachActive((ring) => {
      if (!ring.active) return;
      ring.life += dt;
      if (ring.life >= ring.maxLife) {
        this.rings.release(ring);
        return;
      }
      const t = ring.life / ring.maxLife;
      ring.mesh.scale.setScalar(0.1 + t * 22);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
    });
  }
}
