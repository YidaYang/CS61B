import * as THREE from 'three';
import { WEAPONS } from '../config';
import { clamp } from '../utils/math';
import type { Damageable } from '../entities/Projectiles';

export interface LockState {
  target: Damageable | null;
  progress: number; // 0..1, reaching 1 = fully locked (missile will guide)
  locked: boolean;
  candidates: Damageable[];
}

/**
 * Player-facing lock-on logic: finds the closest valid target inside a forward cone,
 * builds lock progress over `WEAPONS.lockTime` seconds, and drops the lock the moment
 * the target leaves the cone/range or dies — mirroring the "hold reticle on target"
 * feel of arcade jet-combat HUDs.
 */
export class TargetingSystem {
  private currentTarget: Damageable | null = null;
  private progress = 0;

  findCandidates(playerPos: THREE.Vector3, playerForward: THREE.Vector3, pool: Damageable[]): Damageable[] {
    const coneCos = Math.cos(THREE.MathUtils.degToRad(WEAPONS.lockConeDeg));
    return pool.filter((entity) => {
      if (!entity.alive) return false;
      const toTarget = entity.position.clone().sub(playerPos);
      const distance = toTarget.length();
      if (distance > WEAPONS.lockRange || distance < 1) return false;
      toTarget.normalize();
      return toTarget.dot(playerForward) > coneCos;
    });
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerForward: THREE.Vector3,
    pool: Damageable[],
  ): LockState {
    const candidates = this.findCandidates(playerPos, playerForward, pool);

    if (this.currentTarget && (!this.currentTarget.alive || !candidates.includes(this.currentTarget))) {
      this.currentTarget = null;
      this.progress = 0;
    }

    if (!this.currentTarget && candidates.length > 0) {
      candidates.sort((a, b) => a.position.distanceTo(playerPos) - b.position.distanceTo(playerPos));
      this.currentTarget = candidates[0] ?? null;
      this.progress = 0;
    }

    if (this.currentTarget) {
      this.progress = clamp(this.progress + dt / WEAPONS.lockTime, 0, 1);
    } else {
      this.progress = 0;
    }

    return {
      target: this.currentTarget,
      progress: this.progress,
      locked: this.progress >= 1,
      candidates,
    };
  }

  clear(): void {
    this.currentTarget = null;
    this.progress = 0;
  }
}
