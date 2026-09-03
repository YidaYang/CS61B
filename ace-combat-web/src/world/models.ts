import * as THREE from 'three';
import { createGlowTexture } from '../utils/canvasTexture';

/**
 * All meshes here are built from primitive geometry only (no external model files),
 * keeping the game a single self-contained bundle. Shapes favor a low-poly military
 * jet silhouette (delta-ish wings, twin tails) rather than any real aircraft's exact lines.
 */

export interface JetPalette {
  body: number;
  accent: number;
  canopy: number;
  emissive: number;
}

export const PLAYER_PALETTE: JetPalette = {
  body: 0xd8dde2,
  accent: 0x2b6fb0,
  canopy: 0x1a2a33,
  emissive: 0x59ffb0,
};

export const ENEMY_PALETTE: JetPalette = {
  body: 0x8a6a4f,
  accent: 0x63301f,
  canopy: 0x1a1512,
  emissive: 0xff5c5c,
};

/** Builds a jet fighter mesh. Nose points toward -Z, matching the camera/flight forward axis. */
export function createJetModel(palette: JetPalette): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: palette.body, roughness: 0.55, metalness: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.5, metalness: 0.5 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: palette.canopy,
    roughness: 0.15,
    metalness: 0.7,
    envMapIntensity: 1.2,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c1c,
    roughness: 0.4,
    metalness: 0.8,
    emissive: palette.emissive,
    emissiveIntensity: 0.4,
  });

  // Fuselage: tapered box built from a lathe-like stack of extrude segments approximated
  // with a scaled cylinder for simplicity and cheap draw calls.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.15, 7.4, 8, 1), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.scale.set(1, 0.85, 1);
  fuselage.castShadow = true;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.6, 8), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.05, -4.4);
  nose.scale.set(1, 0.85, 1);
  group.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), canopyMat);
  canopy.scale.set(0.85, 0.8, 1.7);
  canopy.position.set(0, 0.42, -0.9);
  group.add(canopy);

  // Main delta wings.
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(3.4, -1.9);
  wingShape.lineTo(2.6, -2.5);
  wingShape.lineTo(0.2, -1.1);
  wingShape.lineTo(-1.4, -0.2);
  wingShape.lineTo(0, 0);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.12, bevelEnabled: false });
  wingGeo.translate(0, -0.06, 0.6);

  const wingR = new THREE.Mesh(wingGeo, accentMat);
  wingR.rotation.x = Math.PI / 2;
  wingR.position.set(0.5, -0.05, 0.4);
  wingR.castShadow = true;
  group.add(wingR);

  const wingL = wingR.clone();
  wingL.scale.x = -1;
  group.add(wingL);

  // Twin vertical stabilizers (canted outward).
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.9, 0);
  finShape.lineTo(0.55, 1.35);
  finShape.lineTo(0, 1.3);
  finShape.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: false });
  finGeo.translate(-0.45, 0, 0);

  const finR = new THREE.Mesh(finGeo, accentMat);
  finR.position.set(0.55, 0.25, 2.7);
  finR.rotation.z = THREE.MathUtils.degToRad(-14);
  finR.rotation.x = THREE.MathUtils.degToRad(-4);
  group.add(finR);

  const finL = finR.clone();
  finL.position.x = -0.55;
  finL.rotation.z = THREE.MathUtils.degToRad(14);
  group.add(finL);

  // Horizontal tail planes.
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(1.5, -0.6);
  tailShape.lineTo(1.1, -1.0);
  tailShape.lineTo(0, -0.35);
  tailShape.lineTo(0, 0);
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.08, bevelEnabled: false });
  tailGeo.translate(0, -0.04, 2.9);
  const tailR = new THREE.Mesh(tailGeo, accentMat);
  tailR.rotation.x = Math.PI / 2;
  tailR.position.set(0.3, 0, 0);
  group.add(tailR);
  const tailL = tailR.clone();
  tailL.scale.x = -1;
  group.add(tailL);

  // Twin engine nozzles, each with an additive glow sprite standing in for afterburner flame.
  const glowTexture = createGlowTexture(`#${palette.emissive.toString(16).padStart(6, '0')}`, 'rgba(0,0,0,0)');
  const glowSprites: THREE.Sprite[] = [];
  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.9, 8), engineMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.35, -0.05, 3.7);
    group.add(nozzle);

    const glowMat = new THREE.SpriteMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(0.9, 0.9, 1);
    glow.position.set(side * 0.35, -0.05, 4.3);
    glow.name = 'engine-glow';
    group.add(glow);
    glowSprites.push(glow);
  }
  group.userData['engineGlows'] = glowSprites;

  // Underbelly intakes for visual detail.
  const intakeGeo = new THREE.BoxGeometry(0.5, 0.35, 1.4);
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(intakeGeo, accentMat);
    intake.position.set(side * 0.6, -0.35, 0.4);
    group.add(intake);
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true;
  });

  return group;
}

/** Small unguided-looking cannon shell (actually the visible tracer for player/enemy guns). */
export function createBulletMesh(): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(0.05, 0.05, 1.4, 5);
  geometry.rotateX(Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0xfff2b0 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Slim missile body with tail fins, plus an attached exhaust sprite the caller can toggle. */
export function createMissileModel(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.4, metalness: 0.3 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 8), bodyMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 8), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.27;
  group.add(nose);

  const finGeo = new THREE.BoxGeometry(0.5, 0.02, 0.3);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, bodyMat);
    fin.position.z = 0.9;
    fin.rotation.z = (Math.PI / 2) * i;
    group.add(fin);
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.frustumCulled = false;
  });

  return group;
}

/** Ground radar dish on a small tower — primary "destroy the radar base" objective prop. */
export function createRadarStation(): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.8 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 2, 10), baseMat);
  base.position.y = 1;
  group.add(base);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 6, 8), baseMat);
  tower.position.y = 5;
  group.add(tower);

  const dishPivot = new THREE.Group();
  dishPivot.position.y = 8.2;
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), dishMat);
  dish.rotation.x = Math.PI * 0.65;
  dishPivot.add(dish);
  dishPivot.name = 'radar-dish';
  group.add(dishPivot);

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  group.userData['dishPivot'] = dishPivot;
  return group;
}

/** Boxy hangar / fuel-depot building used as a generic destructible ground target. */
export function createDepotBuilding(): THREE.Group {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a7f6d, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4d4438, roughness: 0.8 });

  const main = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 16), wallMat);
  main.position.y = 3;
  group.add(main);

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 16, 10, 1, false, 0, Math.PI), roofMat);
  roof.rotation.z = Math.PI / 2;
  roof.position.y = 6;
  group.add(roof);

  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4, 10), wallMat);
    tank.position.set(8 + i * 4, 2, -4);
    group.add(tank);
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

/** Surface-to-air missile launcher: rotating turret base that tracks the player. */
export function createSamLauncher(): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x445544, roughness: 0.85 });
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0x2e332e, roughness: 0.5, metalness: 0.4 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 1.2, 8), baseMat);
  base.position.y = 0.6;
  group.add(base);

  const turret = new THREE.Group();
  turret.position.y = 1.2;
  turret.name = 'sam-turret';
  const turretBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 2.6), baseMat);
  turret.add(turretBase);

  for (const side of [-1, 1]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.2, 8), tubeMat);
    tube.rotation.x = Math.PI / 2.6;
    tube.position.set(side * 0.5, 0.6, -0.6);
    turret.add(tube);
  }

  group.add(turret);
  group.userData['turret'] = turret;

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

/** Simple anti-air gun turret (weaker than a SAM, only fires at close range). */
export function createGunTurret(): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x4b4f45, roughness: 0.8 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x25281f, roughness: 0.4, metalness: 0.6 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 1, 8), baseMat);
  base.position.y = 0.5;
  group.add(base);

  const turret = new THREE.Group();
  turret.position.y = 1;
  turret.name = 'gun-turret-head';
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), baseMat);
  turret.add(head);
  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 0.2, 0, -1);
    turret.add(barrel);
  }
  group.add(turret);
  group.userData['turret'] = turret;

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

/** Flat runway strip mesh using a procedurally painted asphalt texture. */
export function createRunwayMesh(texture: THREE.Texture): THREE.Mesh {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  const geometry = new THREE.PlaneGeometry(60, 400);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
