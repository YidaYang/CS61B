import * as THREE from 'three';
import { CAMERA } from '../config';
import { damp } from '../utils/math';

/**
 * Third-person chase camera: follows a point behind+above the aircraft in its local
 * space, then damps toward it so quick rolls don't whip the camera instantly (which
 * reads as nauseating rather than fast).
 */
export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly desiredPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private shakeTime = 0;
  private shakeStrength = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, aspect, 0.5, 8000);
  }

  addShake(strength: number, duration: number): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(target: THREE.Object3D, dt: number): void {
    const offset = new THREE.Vector3(0, CAMERA.chaseHeight, CAMERA.chaseDistance);
    offset.applyQuaternion(target.quaternion);
    this.desiredPos.copy(target.position).add(offset);

    this.camera.position.x = damp(this.camera.position.x, this.desiredPos.x, CAMERA.positionLambda, dt);
    this.camera.position.y = damp(this.camera.position.y, this.desiredPos.y, CAMERA.positionLambda, dt);
    this.camera.position.z = damp(this.camera.position.z, this.desiredPos.z, CAMERA.positionLambda, dt);

    const lookAhead = new THREE.Vector3(0, 1.2, -20).applyQuaternion(target.quaternion).add(target.position);
    this.lookTarget.lerp(lookAhead, 1 - Math.exp(-CAMERA.rotationLambda * dt));

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const s = this.shakeStrength * (this.shakeTime > 0 ? 1 : 0);
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      if (this.shakeTime <= 0) this.shakeStrength = 0;
    }

    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.lookTarget);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
