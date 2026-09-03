import * as THREE from 'three';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent exponential approach (see three's MathUtils.damp). */
export function damp(x: number, y: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(x, y, lambda, dt);
}

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function randomOnCircle(radius: number): THREE.Vector2 {
  const angle = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * radius;
  return new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r);
}

/** Signed angle (radians) you'd need to rotate `from` by, around `axis`, to reach `to`. */
export function angleAround(from: THREE.Vector3, to: THREE.Vector3, axis: THREE.Vector3): number {
  const f = from.clone().normalize();
  const t = to.clone().normalize();
  const dot = clamp(f.dot(t), -1, 1);
  const angle = Math.acos(dot);
  const cross = new THREE.Vector3().crossVectors(f, t);
  return cross.dot(axis) < 0 ? -angle : angle;
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

/** Uniformly distributed random unit vector (for explosion/ember spray directions). */
export function randomDirection(): THREE.Vector3 {
  const z = Math.random() * 2 - 1;
  const theta = Math.random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return new THREE.Vector3(r * Math.cos(theta), z, r * Math.sin(theta));
}

/** Heading in degrees [0, 360) for a forward vector, matching a top-down compass (0 = -Z / "north"). */
export function headingFromForward(forward: THREE.Vector3): number {
  const deg = THREE.MathUtils.radToDeg(Math.atan2(forward.x, -forward.z));
  return (deg + 360) % 360;
}
