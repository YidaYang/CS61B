import * as THREE from 'three';
import { World } from './world/World';
import { Player } from './entities/Player';
import { EnemyPlane } from './entities/EnemyPlane';
import type { Damageable } from './entities/Projectiles';
import { InputManager } from './systems/InputManager';
import { AudioManager } from './systems/AudioManager';
import { EffectsManager } from './systems/EffectsManager';
import { WeaponSystem } from './systems/WeaponSystem';
import { TargetingSystem } from './systems/TargetingSystem';
import { ChaseCamera } from './systems/ChaseCamera';
import { Hud, type HudFrameData } from './systems/Hud';
import { ENEMY, FLIGHT, MISSION, WEAPONS, WORLD } from './config';
import { mulberry32 } from './utils/random';

export type GameEvent =
  | { type: 'pause' }
  | { type: 'win'; airKills: number; groundKills: number; time: number }
  | { type: 'lose'; airKills: number; groundKills: number; time: number };

interface HudMessage {
  text: string;
  life: number;
  color: string;
}

/**
 * Top-level orchestrator: owns the renderer/scene/camera, ticks every gameplay system
 * in a fixed order each frame, and reports lifecycle events (pause/win/lose) to main.ts
 * which owns the DOM menu screens. Keeping DOM/menu logic out of Game keeps this class
 * focused purely on simulation + rendering.
 */
export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly world: World;
  private readonly player: Player;
  private readonly enemies: EnemyPlane[] = [];
  private readonly input: InputManager;
  private readonly audio = new AudioManager();
  private readonly effects = new EffectsManager();
  private readonly weapons: WeaponSystem;
  private readonly targeting = new TargetingSystem();
  private readonly chaseCamera: ChaseCamera;
  private readonly hud: Hud;

  private missiles = WEAPONS.playerMissileCount;
  private ammo = WEAPONS.playerGunAmmo;
  private flares = WEAPONS.flareCount;
  private missionTime = 0;
  private airKills = 0;
  private groundKills = 0;
  private running = false;
  private paused = false;
  private rafHandle = 0;
  private lastTime = 0;
  private readonly messages: HudMessage[] = [];
  private incomingMissileWarning = false;
  private readonly listeners = new Set<(event: GameEvent) => void>();
  private readonly playerRng = mulberry32(Date.now() & 0xffffffff);

  constructor(canvas: HTMLCanvasElement, hudCanvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.world = new World(2024);
    this.input = new InputManager();
    this.chaseCamera = new ChaseCamera(window.innerWidth / window.innerHeight);
    this.hud = new Hud(hudCanvas);

    this.player = new Player(this.input);
    this.player.aircraft.object.position.set(0, 260, 300);
    this.player.aircraft.object.quaternion.identity();
    this.world.scene.add(this.player.object);

    this.weapons = new WeaponSystem(this.effects, this.audio, (entity) => this.factionOf(entity));
    for (const group of this.weapons.group) this.world.scene.add(group);
    this.world.scene.add(this.effects.group);

    this.spawnEnemies();

    window.addEventListener('resize', this.onResize);
  }

  on(listener: (event: GameEvent) => void): void {
    this.listeners.add(listener);
  }

  private emit(event: GameEvent): void {
    this.listeners.forEach((l) => l(event));
  }

  private factionOf(entity: Damageable): 'player' | 'enemy' {
    return entity === this.player ? 'player' : 'enemy';
  }

  private spawnEnemies(): void {
    for (let i = 0; i < ENEMY.count; i++) {
      const angle = (i / ENEMY.count) * Math.PI * 2;
      const dist = 700 + this.playerRng() * 900;
      const pos = new THREE.Vector3(Math.cos(angle) * dist, 220 + this.playerRng() * 140, Math.sin(angle) * dist);
      const enemy = new EnemyPlane(pos, 300 + this.playerRng() * 200);
      this.enemies.push(enemy);
      this.world.scene.add(enemy.object);
    }
  }

  private onResize = (): void => {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.chaseCamera.setAspect(window.innerWidth / window.innerHeight);
    this.hud.resize();
  };

  start(): void {
    this.audio.unlock();
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  resume(): void {
    this.paused = false;
    this.lastTime = performance.now();
  }

  pause(): void {
    this.paused = true;
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafHandle);
  }

  dispose(): void {
    this.stop();
    this.input.dispose();
    window.removeEventListener('resize', this.onResize);
    this.audio.stopMissileWarning();
    this.renderer.dispose();
  }

  private allTargets(): Damageable[] {
    const targets: Damageable[] = [this.player];
    for (const enemy of this.enemies) targets.push(enemy);
    for (const ground of this.world.groundTargets) targets.push(ground);
    return targets;
  }

  private loop = (time: number): void => {
    if (!this.running) return;
    this.rafHandle = requestAnimationFrame(this.loop);
    const dt = Math.min((time - this.lastTime) / 1000, 1 / 20);
    this.lastTime = time;
    if (this.paused) return;

    if (this.input.wasPressed('Escape')) {
      this.pause();
      this.emit({ type: 'pause' });
      return;
    }

    this.update(dt);
    this.render();
    this.input.endFrame();
  };

  private update(dt: number): void {
    this.missionTime += dt;
    this.player.update(dt);
    this.enforceWorldBoundary();
    this.enforceGroundCollision();

    for (const enemy of this.enemies) enemy.update(dt, this.player.position);

    this.world.update(dt, this.player.position);

    this.handlePlayerWeapons(dt);
    this.handleEnemyWeapons();
    this.handleGroundThreats();

    const activeFlarePositions = this.recentFlarePositions;
    this.weapons.update(dt, this.allTargets(), activeFlarePositions);
    this.pruneFlarePositions(dt);

    this.effects.update(dt);
    this.chaseCamera.update(this.player.object, dt);
    this.audio.updateEngine(this.player.aircraft.throttleLevel);

    this.updateMessages(dt);
    this.checkMissionEnd();
  }

  // Flare decoy positions persist briefly so missiles launched moments earlier can still be seduced.
  private readonly recentFlarePositions: THREE.Vector3[] = [];
  private readonly flareTimers: number[] = [];

  private pruneFlarePositions(dt: number): void {
    for (let i = this.flareTimers.length - 1; i >= 0; i--) {
      this.flareTimers[i] = (this.flareTimers[i] ?? 0) - dt;
      if ((this.flareTimers[i] ?? 0) <= 0) {
        this.flareTimers.splice(i, 1);
        this.recentFlarePositions.splice(i, 1);
      }
    }
  }

  private handlePlayerWeapons(dt: number): void {
    if (!this.player.alive) return;

    if (this.input.isHeld('Space') && this.ammo > 0 && this.weapons.canFirePlayerGun()) {
      this.ammo--;
      const origin = this.player.position.clone().addScaledVector(this.player.aircraft.forward, 4.5);
      this.weapons.fireGun('player', origin, this.player.aircraft.forward, this.player.aircraft.velocity);
    }

    const targetableEnemies: Damageable[] = [
      ...this.enemies.filter((e) => e.alive),
      ...this.world.groundTargets.filter((g) => g.alive),
    ];
    const lock = this.targeting.update(dt, this.player.position, this.player.aircraft.forward, targetableEnemies);
    this.lastLock = lock;

    if ((this.input.wasPressed('KeyF') || this.input.wasPressed('Enter')) && this.missiles > 0) {
      this.missiles--;
      const origin = this.player.position.clone().addScaledVector(this.player.aircraft.forward, 3);
      this.weapons.fireMissile(
        'player',
        origin,
        this.player.aircraft.forward,
        this.player.aircraft.velocity,
        lock.locked ? lock.target : null,
      );
      this.pushMessage(lock.locked ? 'FOX 2 — LOCKED' : 'FOX 2 — UNGUIDED', '#ffcf5c');
    }

    if (this.input.wasPressed('KeyC') && this.flares > 0) {
      this.flares--;
      this.weapons.deployFlare(this.player.position, this.player.aircraft.velocity);
      this.recentFlarePositions.push(this.player.position.clone());
      this.flareTimers.push(3);
    }
  }

  private lastLock: ReturnType<TargetingSystem['update']> | null = null;

  private handleEnemyWeapons(): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.state !== 'engage') continue;
      const toPlayer = this.player.position.clone().sub(enemy.position);
      const distance = toPlayer.length();
      const angleDeg = THREE.MathUtils.radToDeg(toPlayer.normalize().angleTo(enemy.aircraft.forward));

      if (enemy.canFireGun(distance, angleDeg)) {
        enemy.resetGunCooldown();
        this.weapons.fireGun('enemy', enemy.position.clone(), enemy.aircraft.forward, enemy.aircraft.velocity);
      }
      if (enemy.canFireMissile(distance, angleDeg) && this.player.alive) {
        enemy.resetMissileCooldown();
        this.weapons.fireMissile('enemy', enemy.position.clone(), enemy.aircraft.forward, enemy.aircraft.velocity, this.player);
        this.pushMessage('MISSILE LAUNCH DETECTED', '#ff5c5c');
      }
    }
  }

  private handleGroundThreats(): void {
    for (const ground of this.world.groundTargets) {
      if (!ground.canFire(this.player.position)) continue;
      ground.resetFireCooldown();
      if (ground.kind === 'sam') {
        this.weapons.fireMissile('enemy', ground.muzzlePosition, ground.muzzleDirection, new THREE.Vector3(), this.player);
        this.pushMessage('SAM LAUNCH DETECTED', '#ff5c5c');
      } else {
        this.weapons.fireGun('enemy', ground.muzzlePosition, ground.muzzleDirection, new THREE.Vector3());
      }
    }
  }

  private enforceGroundCollision(): void {
    const terrainHeight = this.world.heightAt(this.player.position.x, this.player.position.z);
    if (this.player.position.y < terrainHeight + 2.5) {
      if (this.player.alive) {
        this.effects.explode(this.player.position, 2);
        this.audio.explosion(true);
        this.player.aircraft.takeDamage(this.player.aircraft.maxHealth);
        this.pushMessage('CRASHED INTO TERRAIN', '#ff5c5c');
      }
    }
  }

  private enforceWorldBoundary(): void {
    const pos = this.player.position;
    const dist = Math.sqrt(pos.x * pos.x + pos.z * pos.z);
    if (dist > WORLD.boundaryRadius) {
      const pushBack = new THREE.Vector3(-pos.x, 0, -pos.z).normalize().multiplyScalar(40);
      this.player.aircraft.velocity.addScaledVector(pushBack, 0.02);
      if (dist > WORLD.boundaryRadius + 200 && Math.floor(this.missionTime * 2) % 4 === 0) {
        this.pushMessage('RETURN TO COMBAT AREA', '#ffcf5c');
      }
    }
    if (pos.y > 1800) {
      this.player.aircraft.object.position.y = 1800;
      this.player.aircraft.velocity.y = Math.min(this.player.aircraft.velocity.y, 0);
    }
  }

  private pushMessage(text: string, color: string): void {
    const last = this.messages[this.messages.length - 1];
    if (last && last.text === text && last.life > 0.5) return;
    this.messages.push({ text, life: 2.4, color });
    if (this.messages.length > 3) this.messages.shift();
  }

  private updateMessages(dt: number): void {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const msg = this.messages[i];
      if (!msg) continue;
      msg.life -= dt;
      if (msg.life <= 0) this.messages.splice(i, 1);
    }

    let anyIncoming = false;
    this.weapons.missiles.forEachActive((missile) => {
      if (missile.owner === 'enemy' && missile.active) {
        const dist = missile.object.position.distanceTo(this.player.position);
        if (dist < 500) anyIncoming = true;
      }
    });
    if (anyIncoming && !this.incomingMissileWarning) this.audio.startMissileWarning();
    if (!anyIncoming && this.incomingMissileWarning) this.audio.stopMissileWarning();
    this.incomingMissileWarning = anyIncoming;
  }

  private endedAlready = false;

  private checkMissionEnd(): void {
    if (this.endedAlready) return;
    if (!this.player.alive) {
      this.endedAlready = true;
      this.stop();
      this.emit({ type: 'lose', airKills: this.airKills, groundKills: this.groundKills, time: this.missionTime });
      return;
    }

    const airKillsNow = this.enemies.filter((e) => !e.alive).length;
    const groundKillsNow = this.world.groundTargets.filter((g) => !g.alive).length;
    if (airKillsNow > this.airKills) this.pushMessage('ENEMY PLANE DESTROYED', '#59ffb0');
    if (groundKillsNow > this.groundKills) this.pushMessage('TARGET DESTROYED', '#59ffb0');
    this.airKills = airKillsNow;
    this.groundKills = groundKillsNow;

    if (this.airKills >= MISSION.airTargets && this.groundKills >= MISSION.groundTargets) {
      this.endedAlready = true;
      this.stop();
      this.emit({ type: 'win', airKills: this.airKills, groundKills: this.groundKills, time: this.missionTime });
    }
  }

  private render(): void {
    this.renderer.render(this.world.scene, this.chaseCamera.camera);
    this.drawHud();
  }

  private drawHud(): void {
    const lock = this.lastLock ?? { target: null, progress: 0, locked: false, candidates: [] };
    const radarEntities: HudFrameData['radarEntities'] = [];
    for (const enemy of this.enemies) {
      if (enemy.alive) radarEntities.push({ entity: enemy, kind: 'enemy' });
    }
    for (const ground of this.world.groundTargets) {
      if (ground.alive) radarEntities.push({ entity: ground, kind: ground.isThreat ? 'ground-threat' : 'ground-target' });
    }

    const data: HudFrameData = {
      camera: this.chaseCamera.camera,
      playerObject: this.player.object,
      playerForward: this.player.aircraft.forward,
      speed: this.player.aircraft.speed,
      minSpeed: FLIGHT.minSpeed,
      maxSpeed: FLIGHT.boostMaxSpeed,
      throttleLevel: this.player.aircraft.throttleLevel,
      altitude: Math.max(0, this.player.position.y - this.world.heightAt(this.player.position.x, this.player.position.z)),
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      ammo: this.ammo,
      maxAmmo: WEAPONS.playerGunAmmo,
      missiles: this.missiles,
      maxMissiles: WEAPONS.playerMissileCount,
      flares: this.flares,
      lock,
      incomingMissile: this.incomingMissileWarning,
      radarEntities,
      radarRange: 2200,
      missionTime: this.missionTime,
      airKills: this.airKills,
      airTotal: MISSION.airTargets,
      groundKills: this.groundKills,
      groundTotal: MISSION.groundTargets,
      messages: this.messages,
    };
    this.hud.draw(data);
  }
}
