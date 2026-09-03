import * as THREE from 'three';
import { GROUND } from '../config';
import { clamp } from '../utils/math';
import type { Damageable } from './Projectiles';

export type GroundTargetKind = 'radar' | 'depot' | 'sam' | 'gun-turret';

/**
 * Static/semi-static ground objective. SAM and gun-turret kinds additionally track
 * and shoot at the player (their `turret` sub-object yaws to face the threat);
 * radar and depot are pure objectives with no offense.
 */
export class GroundTarget implements Damageable {
  readonly object: THREE.Object3D;
  readonly kind: GroundTargetKind;
  health: number;
  readonly maxHealth = GROUND.targetHealth;
  alive = true;
  private readonly turret: THREE.Object3D | null;
  fireCooldown: number;
  readonly isGroundTarget = true as const;

  constructor(kind: GroundTargetKind, model: THREE.Object3D, position: THREE.Vector3) {
    this.kind = kind;
    this.object = model;
    this.object.position.copy(position);
    this.health = GROUND.targetHealth;
    this.turret = (model.userData['turret'] as THREE.Object3D | undefined) ?? null;
    this.fireCooldown = (kind === 'sam' ? GROUND.samCooldown : GROUND.gunTurretRange > 0 ? 2 : 0) * Math.random();
  }

  get position(): THREE.Vector3 {
    return this.object.position;
  }

  takeDamage(amount: number): void {
    if (!this.alive) return;
    this.health = clamp(this.health - amount, 0, this.maxHealth);
    if (this.health <= 0) {
      this.alive = false;
      this.object.visible = false;
    }
  }

  get isThreat(): boolean {
    return this.kind === 'sam' || this.kind === 'gun-turret';
  }

  get range(): number {
    return this.kind === 'sam' ? GROUND.samRange : GROUND.gunTurretRange;
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    if (!this.alive) return;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    if (this.kind === 'radar') {
      const dish = this.object.userData['dishPivot'] as THREE.Object3D | undefined;
      if (dish) dish.rotation.y += dt * 0.6;
      return;
    }

    if (!this.turret) return;
    const toPlayer = playerPos.clone().sub(this.object.getWorldPosition(new THREE.Vector3()));
    const distance = toPlayer.length();
    if (distance > this.range * 1.4) return;

    const localDir = toPlayer.clone().applyQuaternion(this.object.quaternion.clone().invert()).normalize();
    const targetYaw = Math.atan2(localDir.x, localDir.z);
    this.turret.rotation.y = THREE.MathUtils.damp(this.turret.rotation.y, targetYaw, 4, dt);
  }

  canFire(playerPos: THREE.Vector3): boolean {
    if (!this.alive || !this.isThreat || this.fireCooldown > 0) return false;
    const distance = this.object.position.distanceTo(playerPos);
    if (distance > this.range) return false;
    if (playerPos.y < this.object.position.y - 5) return false;
    return true;
  }

  resetFireCooldown(): void {
    this.fireCooldown = this.kind === 'sam' ? GROUND.samCooldown : 1.6;
  }

  get muzzlePosition(): THREE.Vector3 {
    const pos = new THREE.Vector3();
    (this.turret ?? this.object).getWorldPosition(pos);
    pos.y += 1.5;
    return pos;
  }

  get muzzleDirection(): THREE.Vector3 {
    const q = new THREE.Quaternion();
    (this.turret ?? this.object).getWorldQuaternion(q);
    return new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  }
}
