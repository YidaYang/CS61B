import * as THREE from 'three';
import { Aircraft, type FlightControls } from './Aircraft';
import { PLAYER } from '../config';
import { createJetModel, PLAYER_PALETTE } from '../world/models';
import { InputManager } from '../systems/InputManager';
import type { Damageable } from './Projectiles';

/** Wraps the shared Aircraft flight model with keyboard-driven controls for the player jet. */
export class Player implements Damageable {
  readonly aircraft: Aircraft;
  readonly object: THREE.Object3D;
  readonly isPlayer = true as const;

  constructor(input: InputManager) {
    this.aircraft = new Aircraft(PLAYER.health);
    this.object = this.aircraft.object;
    this.object.add(createJetModel(PLAYER_PALETTE));
    this.input = input;
  }

  private readonly input: InputManager;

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
  }

  readControls(): FlightControls {
    const pitch = this.input.axis('KeyS', 'KeyW');
    const roll = this.input.axis('KeyA', 'KeyD');
    const yaw = this.input.axis('KeyQ', 'KeyE');
    const boost = this.input.isHeld('ShiftLeft') || this.input.isHeld('ShiftRight');
    let throttle = 0;
    if (boost) throttle = 1;
    if (this.input.isHeld('ControlLeft') || this.input.isHeld('ControlRight')) throttle = -1;

    return { pitch, roll, yaw, throttle, boost };
  }

  update(dt: number): void {
    if (!this.aircraft.alive) return;
    const controls = this.readControls();
    this.aircraft.applyControls(controls, dt);
  }
}
