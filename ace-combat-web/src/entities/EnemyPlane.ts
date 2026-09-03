import * as THREE from 'three';
import { Aircraft, type FlightControls } from './Aircraft';
import { ENEMY, FLIGHT } from '../config';
import { createJetModel, ENEMY_PALETTE } from '../world/models';
import { clamp } from '../utils/math';
import type { Damageable } from './Projectiles';

export type EnemyState = 'patrol' | 'engage' | 'evade';

/**
 * Simple finite-state fighter AI: patrols a loose orbit, switches to engage when the
 * player enters detection range and has line-of-sight-ish proximity, and occasionally
 * breaks into an evade turn after taking damage. It reuses the same Aircraft flight
 * model as the player so it banks/turns with the same arcade physics.
 */
export class EnemyPlane implements Damageable {
  readonly aircraft: Aircraft;
  readonly object: THREE.Object3D;
  state: EnemyState = 'patrol';
  private readonly patrolCenter: THREE.Vector3;
  private readonly patrolRadius: number;
  private patrolAngle: number;
  private evadeTimer = 0;
  private evadeDir = 1;
  gunCooldown = 0.6 + Math.random() * 1.5;
  missileCooldown = ENEMY.missileCooldown * (0.4 + Math.random() * 0.6);
  readonly isEnemyAircraft = true as const;

  constructor(spawnPos: THREE.Vector3, patrolRadius = 260) {
    this.aircraft = new Aircraft(ENEMY.health);
    this.aircraft.speed = FLIGHT.enemySpeed;
    this.aircraft.targetSpeed = FLIGHT.enemySpeed;
    this.aircraft.object.position.copy(spawnPos);
    this.object = this.aircraft.object;
    this.object.add(createJetModel(ENEMY_PALETTE));
    this.patrolCenter = spawnPos.clone();
    this.patrolRadius = patrolRadius;
    this.patrolAngle = Math.random() * Math.PI * 2;
  }

  get alive(): boolean {
    return this.aircraft.alive;
  }

  get position(): THREE.Vector3 {
    return this.aircraft.position;
  }

  get health(): number {
    return this.aircraft.health;
  }

  get maxHealth(): number {
    return this.aircraft.maxHealth;
  }

  takeDamage(amount: number): void {
    this.aircraft.takeDamage(amount);
    if (this.aircraft.alive && this.state !== 'evade' && Math.random() < 0.5) {
      this.state = 'evade';
      this.evadeTimer = 1.4 + Math.random() * 1.2;
      this.evadeDir = Math.random() < 0.5 ? -1 : 1;
    }
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    if (!this.aircraft.alive) return;
    this.gunCooldown = Math.max(0, this.gunCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);

    const distToPlayer = this.position.distanceTo(playerPos);

    if (this.state === 'evade') {
      this.evadeTimer -= dt;
      if (this.evadeTimer <= 0) this.state = 'engage';
    } else if (distToPlayer < ENEMY.detectRange) {
      this.state = 'engage';
    } else {
      this.state = 'patrol';
    }

    const controls: FlightControls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, boost: false };

    if (this.state === 'patrol') {
      this.patrolAngle += (FLIGHT.enemyTurnRate * 0.25 * dt) / Math.max(this.patrolRadius / 200, 1);
      const targetPoint = new THREE.Vector3(
        this.patrolCenter.x + Math.cos(this.patrolAngle) * this.patrolRadius,
        this.patrolCenter.y + Math.sin(this.patrolAngle * 0.6) * 20,
        this.patrolCenter.z + Math.sin(this.patrolAngle) * this.patrolRadius,
      );
      this.steerToward(targetPoint, controls, 0.5);
      controls.throttle = 0.2;
    } else if (this.state === 'engage') {
      this.steerToward(playerPos, controls, 1);
      controls.throttle = distToPlayer > 500 ? 1 : 0.3;
    } else {
      // Evade: break hard to one side and climb.
      controls.roll = this.evadeDir;
      controls.pitch = 0.6;
      controls.throttle = 1;
    }

    this.aircraft.applyControls(controls, dt);
    this.enforceAltitude(dt);
  }

  private enforceAltitude(dt: number): void {
    if (this.position.y < 40) {
      this.aircraft.velocity.y += 30 * dt;
      this.object.position.y = Math.max(this.object.position.y, 35);
    }
  }

  private steerToward(target: THREE.Vector3, controls: FlightControls, aggressiveness: number): void {
    const toTarget = target.clone().sub(this.position).normalize();
    const localTarget = toTarget.clone().applyQuaternion(this.aircraft.quaternion.clone().invert());

    const yawError = Math.atan2(localTarget.x, -localTarget.z);
    const pitchError = Math.atan2(localTarget.y, -localTarget.z);

    controls.roll = clamp(yawError * 1.6, -1, 1) * aggressiveness;
    controls.pitch = clamp(pitchError * 1.8, -1, 1) * aggressiveness;
    controls.yaw = clamp(yawError * 0.4, -1, 1) * aggressiveness;
  }

  canFireGun(distance: number, angleToTargetDeg: number): boolean {
    return this.gunCooldown <= 0 && distance < ENEMY.gunRange && angleToTargetDeg < 8;
  }

  canFireMissile(distance: number, angleToTargetDeg: number): boolean {
    return this.missileCooldown <= 0 && distance < ENEMY.missileRange && angleToTargetDeg < 25;
  }

  resetGunCooldown(): void {
    this.gunCooldown = ENEMY.gunCooldown;
  }

  resetMissileCooldown(): void {
    this.missileCooldown = ENEMY.missileCooldown;
  }
}
