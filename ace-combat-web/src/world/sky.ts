import * as THREE from 'three';
import { createCloudTexture } from '../utils/canvasTexture';
import { randRange } from '../utils/math';

/** Gradient sky dome rendered as a big inverted sphere with a vertical-gradient shader. */
export function createSkyDome(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(5000, 24, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1c5fb8) },
      bottomColor: { value: new THREE.Color(0xcfe9ff) },
      horizonColor: { value: new THREE.Color(0x8fc7f0) },
      offset: { value: 30 },
      exponent: { value: 0.6 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 horizonColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        float t = pow(max(h, 0.0), exponent);
        vec3 col = mix(horizonColor, topColor, t);
        float lowT = smoothstep(0.0, -0.08, h);
        col = mix(col, bottomColor, lowT * 0.4);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky-dome';
  return mesh;
}

/** Cluster of billboard cloud sprites scattered above the island, drifting slowly. */
export class CloudField {
  readonly group = new THREE.Group();
  private readonly sprites: { sprite: THREE.Sprite; speed: number }[] = [];

  constructor(count: number, spread: number) {
    const texture = createCloudTexture();
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: true,
    });

    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(material.clone());
      const scale = randRange(220, 520);
      sprite.scale.set(scale, scale * 0.55, 1);
      sprite.position.set(
        randRange(-spread, spread),
        randRange(220, 620),
        randRange(-spread, spread),
      );
      sprite.material.opacity = randRange(0.55, 0.9);
      this.group.add(sprite);
      this.sprites.push({ sprite, speed: randRange(1.5, 4.5) });
    }
    this.group.name = 'cloud-field';
  }

  update(dt: number): void {
    for (const { sprite, speed } of this.sprites) {
      sprite.position.x += speed * dt;
      if (sprite.position.x > 3600) sprite.position.x = -3600;
    }
  }
}
