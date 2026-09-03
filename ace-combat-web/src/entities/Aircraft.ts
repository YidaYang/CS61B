import * as THREE from 'three';
import { FLIGHT } from '../config';
import { clamp, damp } from '../utils/math';

export interface FlightControls {
  pitch: number; // -1..1, positive = nose up
  roll: number; // -1..1, positive = roll right
  yaw: number; // -1..1, positive = yaw right
  throttle: number; // -1..1, target speed delta
  boost: boolean;
}

const FORWARD = new THREE.Vector3(0, 0, -1);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Arcade flight model (not a real aerodynamics sim): the plane's velocity vector
 * chases its nose direction with a damped lerp, which is what gives Ace-Combat-style
 * games their "always flies where you point it" arcade feel while still allowing a
 * bit of slip during hard maneuvers.
 */
export class Aircraft {
  readonly object = new THREE.Group();
  readonly velocity = new THREE.Vector3(0, 0, -FLIGHT.minSpeed);
  speed: number = FLIGHT.minSpeed;
  targetSpeed: number = FLIGHT.minSpeed;
  health: number;
  maxHealth: number;
  alive = true;
  throttleLevel = 0.5; // 0..1, used for HUD + gradual accel

  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();

  constructor(maxHealth: number) {
    this.maxHealth = maxHealth;
    this.health = maxHealth;
  }

  get forward(): THREE.Vector3 {
    return this.tmpVec.copy(FORWARD).applyQuaternion(this.object.quaternion);
  }

  get up(): THREE.Vector3 {
    return this.tmpVec2.copy(UP).applyQuaternion(this.object.quaternion);
  }

  get position(): THREE.Vector3 {
    return this.object.position;
  }

  get quaternion(): THREE.Quaternion {
    return this.object.quaternion;
  }

  /** Integrates one physics step from player/AI stick input. */
  applyControls(controls: FlightControls, dt: number): void {
    const speedRatio = clamp(
      (this.speed - FLIGHT.minSpeed) / (FLIGHT.cruiseMaxSpeed - FLIGHT.minSpeed),
      0,
      1,
    );
    // Low-speed authority penalty: near stall speed, controls feel mushy (arcade nod to realism).
    const authority = 0.35 + 0.65 * speedRatio;

    const pitchAmount = controls.pitch * FLIGHT.pitchRate * authority * dt;
    const rollAmount = controls.roll * FLIGHT.rollRate * dt;
    const yawAmount = controls.yaw * FLIGHT.yawRate * authority * dt;

    // Bank-to-turn: rolling induces yaw, like a real aircraft coordinating a turn.
    const bankAngle = this.currentBankAngle();
    const inducedYaw = -Math.sin(bankAngle) * FLIGHT.bankTurnCoefficient * authority * dt;

    this.tmpQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchAmount);
    this.object.quaternion.multiply(this.tmpQuat);

    this.tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -rollAmount);
    this.object.quaternion.multiply(this.tmpQuat);

    this.tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawAmount + inducedYaw);
    this.object.quaternion.premultiply(this.tmpQuat);

    if (Math.abs(controls.roll) < 0.05) {
      this.autoLevelRoll(dt);
    }

    const maxSpeed = controls.boost ? FLIGHT.boostMaxSpeed : FLIGHT.cruiseMaxSpeed;
    this.targetSpeed = clamp(
      this.targetSpeed + controls.throttle * FLIGHT.speedAccel * dt,
      FLIGHT.minSpeed,
      maxSpeed,
    );
    this.speed = damp(this.speed, this.targetSpeed, 1.4, dt);
    this.throttleLevel = clamp(
      (this.targetSpeed - FLIGHT.minSpeed) / (FLIGHT.boostMaxSpeed - FLIGHT.minSpeed),
      0,
      1,
    );

    this.integrateVelocity(dt);
  }

  /** Shared integration step so both player and AI aircraft fall/stall the same way. */
  protected integrateVelocity(dt: number): void {
    const desiredVelocity = this.forward.multiplyScalar(this.speed);

    const stallFactor = clamp(
      1 - (this.speed - FLIGHT.minSpeed) / (FLIGHT.minSpeed * 0.6),
      0,
      1,
    );
    desiredVelocity.y -= FLIGHT.stallSinkRate * stallFactor;

    this.velocity.lerp(desiredVelocity, 1 - Math.exp(-FLIGHT.velocityFollowLambda * dt));
    this.velocity.y -= FLIGHT.gravity * stallFactor * 0.5 * dt;

    this.object.position.addScaledVector(this.velocity, dt);
  }

  private currentBankAngle(): number {
    const localUp = UP.clone().applyQuaternion(this.object.quaternion.clone().invert());
    return Math.atan2(localUp.x, localUp.y);
  }

  private autoLevelRoll(dt: number): void {
    const bank = this.currentBankAngle();
    const correction = -bank * FLIGHT.autoLevelStrength * dt;
    this.tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -correction);
    this.object.quaternion.multiply(this.tmpQuat);
  }

  takeDamage(amount: number): void {
    if (!this.alive) return;
    this.health = clamp(this.health - amount, 0, this.maxHealth);
    if (this.health <= 0) this.alive = false;
  }
}
