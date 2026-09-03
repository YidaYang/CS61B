import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { WORLD } from '../config';
import { mulberry32 } from '../utils/random';

export interface TerrainSample {
  height: number;
  isLand: boolean;
}

/**
 * Procedural island generated from layered simplex noise. Height is exposed via
 * `sampleHeight` so gameplay code (ground collision, target placement) shares the
 * exact same surface the mesh renders, instead of drifting from a baked heightmap.
 */
export class Terrain {
  readonly mesh: THREE.Mesh;
  readonly sea: THREE.Mesh;
  private readonly noise2D: (x: number, y: number) => number;
  private readonly detailNoise2D: (x: number, y: number) => number;
  private readonly size = WORLD.terrainSize;
  private readonly maxHeight = WORLD.terrainMaxHeight;

  constructor(seed = 1337) {
    const rng = mulberry32(seed);
    this.noise2D = createNoise2D(rng);
    this.detailNoise2D = createNoise2D(rng);

    const geometry = this.buildGeometry();
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      flatShading: false,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'terrain';

    const seaGeometry = new THREE.PlaneGeometry(this.size * 3, this.size * 3, 1, 1);
    seaGeometry.rotateX(-Math.PI / 2);
    const seaMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x0c4f6e),
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    this.sea = new THREE.Mesh(seaGeometry, seaMaterial);
    this.sea.position.y = WORLD.seaLevel;
    this.sea.name = 'sea';
  }

  /** Raw height field (before the shoreline falloff mask), used to sculpt the island. */
  private rawHeight(x: number, z: number): number {
    const n1 = this.noise2D(x * 0.0009, z * 0.0009);
    const n2 = this.noise2D(x * 0.0025, z * 0.0025) * 0.5;
    const n3 = this.detailNoise2D(x * 0.008, z * 0.008) * 0.22;
    return n1 + n2 + n3;
  }

  /** Radial falloff so terrain forms one island surrounded by sea, fading to 0 at the edge. */
  private islandMask(x: number, z: number): number {
    const dist = Math.sqrt(x * x + z * z);
    const islandRadius = this.size * 0.38;
    const falloffStart = islandRadius * 0.55;
    if (dist < falloffStart) return 1;
    const t = 1 - (dist - falloffStart) / (islandRadius - falloffStart);
    return THREE.MathUtils.clamp(t, 0, 1) ** 1.6;
  }

  sampleHeight(x: number, z: number): number {
    const mask = this.islandMask(x, z);
    if (mask <= 0) return -6;
    const h = this.rawHeight(x, z);
    const shaped = Math.pow(Math.max(h, 0), 1.4) * Math.sign(h || 1);
    return shaped * this.maxHeight * mask - 4 * (1 - mask);
  }

  private buildGeometry(): THREE.BufferGeometry {
    const segments = WORLD.terrainSegments;
    const geometry = new THREE.PlaneGeometry(this.size, this.size, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const position = geometry.attributes['position'] as THREE.BufferAttribute;
    const colors = new Float32Array(position.count * 3);

    const rock = new THREE.Color(0x6b6459);
    const grass = new THREE.Color(0x3f7a3a);
    const highland = new THREE.Color(0x8a8f74);
    const sand = new THREE.Color(0xcbb27a);
    const snow = new THREE.Color(0xf1f4f0);

    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const y = this.sampleHeight(x, z);
      position.setY(i, y);

      const color = new THREE.Color();
      if (y < 2) {
        color.copy(sand);
      } else if (y < 20) {
        color.copy(grass).lerp(sand, THREE.MathUtils.clamp((2 - (y - 2)) / 2, 0, 0.4));
      } else if (y < 120) {
        color.copy(grass).lerp(highland, (y - 20) / 100);
      } else if (y < 200) {
        color.copy(highland).lerp(rock, (y - 120) / 80);
      } else {
        color.copy(rock).lerp(snow, THREE.MathUtils.clamp((y - 200) / 60, 0, 1));
      }

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}
