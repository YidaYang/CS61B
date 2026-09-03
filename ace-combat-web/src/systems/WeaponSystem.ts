import * as THREE from 'three';
import { WEAPONS } from '../config';
import { BulletPool, MissilePool, type Damageable, type Missile } from '../entities/Projectiles';
import { clamp, randRange } from '../utils/math';
import { AudioManager } from './AudioManager';
import { EffectsManager } from './EffectsManager';

export interface WeaponLoadout {
  ammo: number;
  missiles: number;
  flares: number;
}

export type FactionOf = (entity: Damageable) => 'player' | 'enemy';

/**
 * Fires and simulates bullets/missiles for both the player and enemies, and resolves
 * hits against arbitrary `Damageable` targets. Kept faction-agnostic (via `factionOf`)
 * so the same system drives player-vs-enemy and enemy-vs-player fire without duplicating
 * projectile code.
 */
export class WeaponSystem {
  readonly bullets = new BulletPool();
  readonly missiles = new MissilePool();
  private gunCooldownPlayer = 0;
  private readonly effects: EffectsManager;
  private readonly audio: AudioManager;
  private readonly factionOf: FactionOf;

  constructor(effects: EffectsManager, audio: AudioManager, factionOf: FactionOf) {
    this.effects = effects;
    this.audio = audio;
    this.factionOf = factionOf;
  }

  get group(): THREE.Group[] {
    return [this.bullets.group, this.missiles.group];
  }

  canFirePlayerGun(): boolean {
    return this.gunCooldownPlayer <= 0;
  }

  fireGun(
    owner: 'player' | 'enemy',
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    inheritedVelocity: THREE.Vector3,
  ): void {
    if (owner === 'player') {
      if (this.gunCooldownPlayer > 0) return;
      this.gunCooldownPlayer = WEAPONS.gunCooldown;
    }
    const spread = new THREE.Vector3(
      randRange(-WEAPONS.gunSpread, WEAPONS.gunSpread),
      randRange(-WEAPONS.gunSpread, WEAPONS.gunSpread),
      0,
    );
    const dir = forward.clone().add(spread).normalize();
    this.bullets.spawn(origin, dir, owner, inheritedVelocity);
    this.audio.gunShot();
  }

  fireMissile(
    owner: 'player' | 'enemy',
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    inheritedVelocity: THREE.Vector3,
    target: Damageable | null,
  ): Missile {
    const missile = this.missiles.spawn(origin, forward, owner, target, inheritedVelocity);
    this.audio.missileLaunch();
    return missile;
  }

  /** Deploys a flare visual; actual "does it break lock" logic lives in the caller (has AI state). */
  deployFlare(origin: THREE.Vector3, velocity: THREE.Vector3): void {
    this.effects.flare(origin, velocity.clone().multiplyScalar(0.4));
  }

  update(dt: number, targets: Damageable[], flarePositions: THREE.Vector3[]): void {
    this.gunCooldownPlayer = Math.max(0, this.gunCooldownPlayer - dt);

    this.bullets.update(dt);

    this.resolveBulletHits(targets);
    this.updateMissiles(dt, targets, flarePositions);
  }

  private resolveBulletHits(targets: Damageable[]): void {
    this.bullets.pool.forEachActive((bullet) => {
      if (!bullet.active) return;
      for (const target of targets) {
        if (!target.alive) continue;
        if (this.factionOf(target) === bullet.owner) continue;
        const dist = target.position.distanceTo(bullet.mesh.position);
        const hitRadius = target.isGroundTarget ? 6 : 3.2;
        if (dist < hitRadius) {
          target.takeDamage(WEAPONS.gunDamage);
          this.effects.explode(bullet.mesh.position, 0.35);
          this.bullets.release(bullet);
          break;
        }
      }
    });
  }

  private updateMissiles(dt: number, targets: Damageable[], flarePositions: THREE.Vector3[]): void {
    this.missiles.forEachActive((missile) => {
      if (!missile.active) return;
      missile.life += dt;

      if (missile.life > WEAPONS.missileLifetime) {
        this.missiles.release(missile);
        return;
      }

      // Flare seduction: if a decoy flare is closer to the seeker than the real target
      // and within a break radius, the missile permanently gives up guidance.
      if (missile.target && !missile.isFlareDecoyed && flarePositions.length > 0) {
        for (const flarePos of flarePositions) {
          if (missile.object.position.distanceTo(flarePos) < WEAPONS.flareBreakRadius * 0.35) {
            if (Math.random() < 0.6) {
              missile.isFlareDecoyed = true;
              missile.target = null;
            }
          }
        }
      }

      if (missile.target && missile.target.alive && !missile.isFlareDecoyed) {
        this.guideMissile(missile, dt);
      } else if (!missile.isFlareDecoyed) {
        missile.target = null;
      }

      missile.speed = clamp(missile.speed + WEAPONS.missileAccel * dt, WEAPONS.missileSpeed, WEAPONS.missileMaxSpeed);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(missile.object.quaternion);
      missile.velocity.lerp(forward.multiplyScalar(missile.speed), 1 - Math.exp(-6 * dt));
      missile.object.position.addScaledVector(missile.velocity, dt);

      if (missile.object.position.y < 0) {
        this.effects.explode(missile.object.position, 0.6);
        this.audio.explosion(false);
        this.missiles.release(missile);
        return;
      }

      for (const target of targets) {
        if (!target.alive) continue;
        if (this.factionOf(target) === missile.owner) continue;
        const dist = target.position.distanceTo(missile.object.position);
        const hitRadius = target.isGroundTarget ? 8 : 4.5;
        if (dist < hitRadius) {
          target.takeDamage(WEAPONS.missileDamage);
          this.splashDamage(missile.object.position, target, targets);
          this.effects.explode(missile.object.position, 1.2);
          this.audio.explosion(true);
          this.missiles.release(missile);
          return;
        }
      }
    });
  }

  private splashDamage(center: THREE.Vector3, primary: Damageable, targets: Damageable[]): void {
    for (const target of targets) {
      if (target === primary || !target.alive) continue;
      const dist = target.position.distanceTo(center);
      if (dist < WEAPONS.missileSplash) {
        target.takeDamage(WEAPONS.missileDamage * 0.3 * (1 - dist / WEAPONS.missileSplash));
      }
    }
  }

  private guideMissile(missile: Missile, dt: number): void {
    const target = missile.target;
    if (!target) return;
    const toTarget = target.position.clone().sub(missile.object.position).normalize();
    const currentForward = new THREE.Vector3(0, 0, -1).applyQuaternion(missile.object.quaternion);
    const maxTurn = WEAPONS.missileTurnRate * dt;

    const rotationAxis = new THREE.Vector3().crossVectors(currentForward, toTarget);
    const angle = Math.acos(clamp(currentForward.dot(toTarget), -1, 1));
    if (angle < 1e-4) return;

    const turnAngle = Math.min(angle, maxTurn);
    if (rotationAxis.lengthSq() < 1e-8) return;
    rotationAxis.normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(rotationAxis, turnAngle);
    missile.object.quaternion.premultiply(q);
  }
}
