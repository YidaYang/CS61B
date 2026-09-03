import * as THREE from 'three';
import { clamp, headingFromForward } from '../utils/math';
import type { Damageable } from '../entities/Projectiles';
import type { LockState } from './TargetingSystem';

export interface HudFrameData {
  camera: THREE.PerspectiveCamera;
  playerObject: THREE.Object3D;
  playerForward: THREE.Vector3;
  speed: number;
  minSpeed: number;
  maxSpeed: number;
  throttleLevel: number;
  altitude: number;
  health: number;
  maxHealth: number;
  ammo: number;
  maxAmmo: number;
  missiles: number;
  maxMissiles: number;
  flares: number;
  lock: LockState;
  incomingMissile: boolean;
  radarEntities: { entity: Damageable; kind: 'enemy' | 'ground-threat' | 'ground-target' }[];
  radarRange: number;
  missionTime: number;
  airKills: number;
  airTotal: number;
  groundKills: number;
  groundTotal: number;
  messages: { text: string; life: number; color: string }[];
}

/**
 * Draws the entire heads-up display on a full-screen 2D canvas overlaid on the WebGL
 * canvas. Using 2D canvas (rather than sprites in the 3D scene) keeps HUD elements
 * crisp regardless of camera distance and makes text/line rendering trivial.
 */
export class Hud {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable for HUD');
    this.ctx = ctx;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(data: HudFrameData): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.font = '13px Consolas, monospace';
    ctx.textBaseline = 'middle';

    this.drawCrosshair(data);
    this.drawSpeedTape(data);
    this.drawAltitudeTape(data);
    this.drawHealthBar(data);
    this.drawWeaponsPanel(data);
    this.drawCompass(data);
    this.drawRadar(data);
    this.drawLockReticles(data);
    this.drawMissionInfo(data);
    this.drawMessages(data);
    if (data.incomingMissile) this.drawMissileWarning();

    ctx.restore();
  }

  private project(worldPos: THREE.Vector3, camera: THREE.PerspectiveCamera): { x: number; y: number; behind: boolean } {
    const p = worldPos.clone().project(camera);
    return {
      x: (p.x * 0.5 + 0.5) * this.width,
      y: (-p.y * 0.5 + 0.5) * this.height,
      behind: p.z > 1,
    };
  }

  private drawCrosshair(data: HudFrameData): void {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;
    ctx.strokeStyle = 'rgba(89,255,176,0.85)';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(cx - 22, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(cx + 22, cy);
    ctx.moveTo(cx, cy - 22);
    ctx.lineTo(cx, cy - 8);
    ctx.moveTo(cx, cy + 8);
    ctx.lineTo(cx, cy + 22);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.stroke();

    // Velocity vector marker (where the plane is actually heading vs. nose pointing).
    const flightPathPoint = data.playerObject.position.clone().addScaledVector(data.playerForward, 200);
    const proj = this.project(flightPathPoint, data.camera);
    if (!proj.behind) {
      ctx.strokeStyle = 'rgba(111,227,255,0.7)';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, 6, 0, Math.PI * 2);
      ctx.moveTo(proj.x - 10, proj.y);
      ctx.lineTo(proj.x - 6, proj.y);
      ctx.moveTo(proj.x + 6, proj.y);
      ctx.lineTo(proj.x + 10, proj.y);
      ctx.moveTo(proj.x, proj.y - 10);
      ctx.lineTo(proj.x, proj.y - 6);
      ctx.stroke();
    }
  }

  private drawSpeedTape(data: HudFrameData): void {
    const ctx = this.ctx;
    const x = this.width * 0.5 - 220;
    const y = this.height * 0.5;
    ctx.fillStyle = 'rgba(6,14,18,0.55)';
    ctx.fillRect(x - 50, y - 60, 60, 120);
    ctx.strokeStyle = 'rgba(89,255,176,0.6)';
    ctx.strokeRect(x - 50, y - 60, 60, 120);

    ctx.fillStyle = '#59ffb0';
    ctx.font = 'bold 20px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(data.speed).toString(), x - 20, y);
    ctx.font = '10px Consolas, monospace';
    ctx.fillStyle = '#9fd8cf';
    ctx.fillText('SPD', x - 20, y + 18);

    const barH = 100;
    const barX = x - 44;
    const ratio = clamp((data.speed - data.minSpeed) / (data.maxSpeed - data.minSpeed), 0, 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(barX, y - barH / 2, 6, barH);
    ctx.fillStyle = data.speed <= data.minSpeed * 1.05 ? '#ff5c5c' : '#59ffb0';
    ctx.fillRect(barX, y + barH / 2 - ratio * barH, 6, ratio * barH);
    ctx.textAlign = 'left';
  }

  private drawAltitudeTape(data: HudFrameData): void {
    const ctx = this.ctx;
    const x = this.width * 0.5 + 220;
    const y = this.height * 0.5;
    ctx.fillStyle = 'rgba(6,14,18,0.55)';
    ctx.fillRect(x - 10, y - 60, 60, 120);
    ctx.strokeStyle = 'rgba(89,255,176,0.6)';
    ctx.strokeRect(x - 10, y - 60, 60, 120);

    ctx.fillStyle = data.altitude < 60 ? '#ff5c5c' : '#59ffb0';
    ctx.font = 'bold 20px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(data.altitude).toString(), x + 20, y);
    ctx.font = '10px Consolas, monospace';
    ctx.fillStyle = '#9fd8cf';
    ctx.fillText('ALT', x + 20, y + 18);
    ctx.textAlign = 'left';
  }

  private drawHealthBar(data: HudFrameData): void {
    const ctx = this.ctx;
    const x = 24;
    const y = this.height - 56;
    const w = 220;
    const h = 16;
    const ratio = clamp(data.health / data.maxHealth, 0, 1);
    ctx.fillStyle = 'rgba(6,14,18,0.6)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ratio > 0.5 ? '#59ffb0' : ratio > 0.25 ? '#ffcf5c' : '#ff5c5c';
    ctx.fillRect(x, y, w * ratio, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#eafff5';
    ctx.font = '11px Consolas, monospace';
    ctx.fillText('AIRFRAME', x, y - 8);
  }

  private drawWeaponsPanel(data: HudFrameData): void {
    const ctx = this.ctx;
    const x = this.width - 220;
    const y = this.height - 90;
    ctx.fillStyle = 'rgba(6,14,18,0.55)';
    ctx.fillRect(x, y, 196, 74);
    ctx.strokeStyle = 'rgba(89,255,176,0.4)';
    ctx.strokeRect(x, y, 196, 74);

    ctx.fillStyle = '#eafff5';
    ctx.font = '12px Consolas, monospace';
    ctx.fillText(`GUN  ${data.ammo.toString().padStart(3, ' ')} / ${data.maxAmmo}`, x + 12, y + 20);
    ctx.fillText(`MSL  ${'▮'.repeat(data.missiles)}${'▯'.repeat(data.maxMissiles - data.missiles)}`, x + 12, y + 40);
    ctx.fillStyle = '#ffcf5c';
    ctx.fillText(`FLARE  ${'●'.repeat(data.flares)}`, x + 12, y + 60);
  }

  private drawCompass(data: HudFrameData): void {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const y = 34;
    const heading = headingFromForward(data.playerForward);

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 180, y - 14, 360, 28);
    ctx.clip();
    ctx.fillStyle = 'rgba(6,14,18,0.5)';
    ctx.fillRect(cx - 180, y - 14, 360, 28);

    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.fillStyle = '#9fd8cf';
    ctx.font = '11px Consolas, monospace';
    ctx.textAlign = 'center';
    const pxPerDeg = 4;
    for (let d = -180; d <= 180; d += 15) {
      const deg = ((Math.round(heading) + d) % 360 + 360) % 360;
      const px = cx + d * pxPerDeg;
      ctx.beginPath();
      ctx.moveTo(px, y - 8);
      ctx.lineTo(px, y + (deg % 45 === 0 ? 8 : 3));
      ctx.stroke();
      if (deg % 45 === 0) {
        const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : deg.toString();
        ctx.fillText(label, px, y + 18);
      }
    }
    ctx.restore();

    ctx.strokeStyle = '#59ffb0';
    ctx.beginPath();
    ctx.moveTo(cx, y - 16);
    ctx.lineTo(cx - 5, y - 22);
    ctx.lineTo(cx + 5, y - 22);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'left';
  }

  private drawRadar(data: HudFrameData): void {
    const ctx = this.ctx;
    const cx = 100;
    const cy = this.height - 100;
    const r = 76;

    ctx.fillStyle = 'rgba(6,14,18,0.6)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(89,255,176,0.5)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    const heading = THREE.MathUtils.degToRad(headingFromForward(data.playerForward));
    const cosH = Math.cos(-heading);
    const sinH = Math.sin(-heading);

    for (const { entity, kind } of data.radarEntities) {
      const rel = entity.position.clone().sub(data.playerObject.position);
      const rx = rel.x * cosH - rel.z * sinH;
      const rz = rel.x * sinH + rel.z * cosH;
      const dist = Math.sqrt(rx * rx + rz * rz);
      if (dist > data.radarRange) continue;
      const px = cx + (rx / data.radarRange) * r;
      const py = cy + (rz / data.radarRange) * r;
      ctx.fillStyle = kind === 'enemy' ? '#ff5c5c' : kind === 'ground-threat' ? '#ffcf5c' : '#6fe3ff';
      ctx.beginPath();
      ctx.arc(px, py, kind === 'enemy' ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#59ffb0';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.closePath();
    ctx.fill();
  }

  private drawLockReticles(data: HudFrameData): void {
    const ctx = this.ctx;
    for (const candidate of data.lock.candidates) {
      const isCurrent = candidate === data.lock.target;
      const proj = this.project(candidate.position, data.camera);
      if (proj.behind) continue;
      if (proj.x < -50 || proj.x > this.width + 50 || proj.y < -50 || proj.y > this.height + 50) continue;

      const size = isCurrent ? 30 : 20;
      ctx.strokeStyle = isCurrent ? (data.lock.locked ? '#ff5c5c' : '#ffcf5c') : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = isCurrent ? 2 : 1;
      const half = size / 2;
      const corner = size * 0.28;

      const drawCorner = (sx: number, sy: number, dx: number, dy: number): void => {
        ctx.beginPath();
        ctx.moveTo(proj.x + sx, proj.y + sy + dy * corner);
        ctx.lineTo(proj.x + sx, proj.y + sy);
        ctx.lineTo(proj.x + sx + dx * corner, proj.y + sy);
        ctx.stroke();
      };
      drawCorner(-half, -half, 1, 1);
      drawCorner(half, -half, -1, 1);
      drawCorner(-half, half, 1, -1);
      drawCorner(half, half, -1, -1);

      if (isCurrent) {
        ctx.fillStyle = 'rgba(255,92,92,0.85)';
        ctx.fillRect(proj.x - half, proj.y + half + 6, size * data.lock.progress, 3);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.strokeRect(proj.x - half, proj.y + half + 6, size, 3);
      }
    }
  }

  private drawMissionInfo(data: HudFrameData): void {
    const ctx = this.ctx;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eafff5';
    ctx.font = '13px Consolas, monospace';
    const m = Math.floor(data.missionTime / 60);
    const s = Math.floor(data.missionTime % 60);
    ctx.fillText(`TIME  ${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`, 20, 24);
    ctx.fillStyle = '#ff5c5c';
    ctx.fillText(`AIR  ${data.airKills}/${data.airTotal}`, 180, 24);
    ctx.fillStyle = '#ffcf5c';
    ctx.fillText(`GROUND  ${data.groundKills}/${data.groundTotal}`, 280, 24);
  }

  private drawMessages(data: HudFrameData): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    let y = this.height * 0.28;
    for (const msg of data.messages) {
      ctx.globalAlpha = clamp(msg.life, 0, 1);
      ctx.fillStyle = msg.color;
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.fillText(msg.text, this.width / 2, y);
      y += 30;
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  private drawMissileWarning(): void {
    const ctx = this.ctx;
    const t = performance.now() / 1000;
    const flash = Math.sin(t * 10) > 0;
    if (!flash) return;
    ctx.fillStyle = '#ff5c5c';
    ctx.font = 'bold 26px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('! MISSILE WARNING !', this.width / 2, this.height * 0.16);
    ctx.textAlign = 'left';
  }
}
