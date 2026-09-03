import * as THREE from 'three';
import { WORLD, MISSION } from '../config';
import { Terrain } from './terrain';
import { createSkyDome, CloudField } from './sky';
import {
  createRadarStation,
  createDepotBuilding,
  createSamLauncher,
  createGunTurret,
  createRunwayMesh,
} from './models';
import { createRunwayTexture } from '../utils/canvasTexture';
import { GroundTarget, type GroundTargetKind } from '../entities/GroundTarget';
import { mulberry32 } from '../utils/random';

export interface SpawnPoint {
  position: THREE.Vector3;
  kind: GroundTargetKind;
}

/** Owns the static scene: terrain, sky, lighting, and placed ground objectives. */
export class World {
  readonly scene = new THREE.Scene();
  readonly terrain: Terrain;
  readonly clouds: CloudField;
  readonly groundTargets: GroundTarget[] = [];
  readonly runwayPosition = new THREE.Vector3(0, 0, 900);

  constructor(seed = 1337) {
    this.terrain = new Terrain(seed);
    this.scene.add(this.terrain.mesh, this.terrain.sea);

    this.scene.add(createSkyDome());
    this.clouds = new CloudField(28, WORLD.terrainSize * 0.45);
    this.scene.add(this.clouds.group);

    this.scene.fog = new THREE.FogExp2(0xbcdcf0, WORLD.fogDensity);

    this.setupLighting();
    this.placeRunway();
    this.placeGroundTargets(seed + 1);
  }

  private setupLighting(): void {
    const sun = new THREE.DirectionalLight(0xfff3d6, 2.4);
    sun.position.set(-800, 900, 400);
    sun.castShadow = false; // arcade scene at this scale: shadow maps add cost, not clarity
    this.scene.add(sun);

    const hemi = new THREE.HemisphereLight(0xbcdcf0, 0x33422c, 0.9);
    this.scene.add(hemi);

    const ambient = new THREE.AmbientLight(0xffffff, 0.15);
    this.scene.add(ambient);
  }

  private placeRunway(): void {
    const runway = createRunwayMesh(createRunwayTexture());
    runway.position.copy(this.runwayPosition);
    runway.position.y = this.terrain.sampleHeight(this.runwayPosition.x, this.runwayPosition.z) + 0.05;
    this.scene.add(runway);
  }

  private placeGroundTargets(seed: number): void {
    const rng = mulberry32(seed);
    const radius = WORLD.terrainSize * 0.3;
    const kinds: GroundTargetKind[] = [];
    kinds.push('radar', 'radar');
    while (kinds.length < MISSION.groundTargets) {
      const roll = rng();
      if (roll < 0.35) kinds.push('depot');
      else if (roll < 0.7) kinds.push('sam');
      else kinds.push('gun-turret');
    }

    let placed = 0;
    let attempts = 0;
    while (placed < kinds.length && attempts < 400) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const dist = 250 + rng() * radius;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Keep clear of the runway strip.
      if (Math.abs(x - this.runwayPosition.x) < 60 && Math.abs(z - this.runwayPosition.z) < 260) continue;

      const height = this.terrain.sampleHeight(x, z);
      if (height < 3 || height > 150) continue; // must be on dry, non-mountainous land

      const kind = kinds[placed] as GroundTargetKind;
      const model = this.createModelFor(kind);
      const target = new GroundTarget(kind, model, new THREE.Vector3(x, height, z));
      this.groundTargets.push(target);
      this.scene.add(model);
      placed++;
    }
  }

  private createModelFor(kind: GroundTargetKind): THREE.Object3D {
    switch (kind) {
      case 'radar':
        return createRadarStation();
      case 'depot':
        return createDepotBuilding();
      case 'sam':
        return createSamLauncher();
      case 'gun-turret':
        return createGunTurret();
    }
  }

  heightAt(x: number, z: number): number {
    return this.terrain.sampleHeight(x, z);
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    this.clouds.update(dt);
    for (const target of this.groundTargets) target.update(dt, playerPos);
  }
}
