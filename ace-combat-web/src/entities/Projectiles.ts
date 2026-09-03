import * as THREE from 'three';
import { WEAPONS } from '../config';
import { createBulletMesh, createMissileModel } from '../world/models';
import { createGlowTexture } from '../utils/canvasTexture';
import { ObjectPool } from '../utils/objectPool';

export interface Damageable {
  readonly object: THREE.Object3D;
  readonly alive: boolean;
  readonly isEnemyAircraft?: boolean;
  readonly isGroundTarget?: boolean;
  takeDamage(amount: number): void;
  get position(): THREE.Vector3;
}

export class Bullet {
  readonly mesh: THREE.Mesh;
  velocity = new THREE.Vector3();
  life = 0;
  active = false;
  owner: 'player' | 'enemy' = 'player';

  constructor() {
    this.mesh = createBulletMesh();
    this.mesh.visible = false;
  }
}

export class BulletPool {
  readonly pool: ObjectPool<Bullet>;
  readonly group = new THREE.Group();

  constructor() {
    this.pool = new ObjectPool<Bullet>(
      () => {
        const bullet = new Bullet();
        this.group.add(bullet.mesh);
        return bullet;
      },
      (bullet) => {
        bullet.mesh.visible = false;
        bullet.active = false;
      },
    );
    this.group.name = 'bullets';
  }

  spawn(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    owner: 'player' | 'enemy',
    inheritedVelocity: THREE.Vector3,
  ): Bullet {
    const bullet = this.pool.acquire();
    bullet.mesh.position.copy(origin);
    bullet.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), direction);
    bullet.mesh.visible = true;
    bullet.active = true;
    bullet.life = 0;
    bullet.owner = owner;
    bullet.velocity.copy(direction).multiplyScalar(WEAPONS.gunSpeed).add(inheritedVelocity);
    return bullet;
  }

  update(dt: number): void {
    this.pool.forEachActive((bullet) => {
      if (!bullet.active) return;
      bullet.mesh.position.addScaledVector(bullet.velocity, dt);
      bullet.life += dt;
      if (bullet.life > WEAPONS.gunRange / WEAPONS.gunSpeed) {
        this.pool.release(bullet);
      }
    });
  }

  release(bullet: Bullet): void {
    this.pool.release(bullet);
  }
}

export class Missile {
  readonly object: THREE.Group;
  readonly exhaust: THREE.Sprite;
  velocity = new THREE.Vector3();
  speed: number = WEAPONS.missileSpeed;
  life = 0;
  active = false;
  owner: 'player' | 'enemy' = 'player';
  target: Damageable | null = null;
  isFlareDecoyed = false;

  constructor() {
    this.object = createMissileModel();
    this.object.visible = false;
    const exhaustTexture = createGlowTexture('rgba(255,220,150,1)', 'rgba(255,120,40,0)');
    const material = new THREE.SpriteMaterial({
      map: exhaustTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.exhaust = new THREE.Sprite(material);
    this.exhaust.scale.set(1.6, 1.6, 1);
    this.exhaust.position.z = 1.3;
    this.object.add(this.exhaust);
  }
}

export class MissilePool {
  readonly pool: ObjectPool<Missile>;
  readonly group = new THREE.Group();

  constructor() {
    this.pool = new ObjectPool<Missile>(
      () => {
        const missile = new Missile();
        this.group.add(missile.object);
        return missile;
      },
      (missile) => {
        missile.object.visible = false;
        missile.active = false;
        missile.target = null;
        missile.isFlareDecoyed = false;
      },
    );
    this.group.name = 'missiles';
  }

  spawn(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    owner: 'player' | 'enemy',
    target: Damageable | null,
    launchVelocity: THREE.Vector3,
  ): Missile {
    const missile = this.pool.acquire();
    missile.object.position.copy(origin);
    missile.object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), forward);
    missile.object.visible = true;
    missile.active = true;
    missile.life = 0;
    missile.owner = owner;
    missile.target = target;
    missile.speed = WEAPONS.missileSpeed;
    missile.velocity.copy(forward).multiplyScalar(missile.speed).add(launchVelocity.clone().multiplyScalar(0.3));
    return missile;
  }

  release(missile: Missile): void {
    this.pool.release(missile);
  }

  forEachActive(fn: (missile: Missile) => void): void {
    this.pool.forEachActive(fn);
  }
}
