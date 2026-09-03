// Central tuning values for the whole game. Keeping every "magic number" here
// makes balancing (flight feel, weapon strength, mission size) a one-file job.

export const WORLD = {
  terrainSize: 6000,
  terrainSegments: 220,
  terrainMaxHeight: 260,
  seaLevel: 0,
  // Soft boundary: past this radius the player is pushed back toward the island.
  boundaryRadius: 3400,
  fogDensity: 0.00042,
} as const;

export const FLIGHT = {
  minSpeed: 46, // stall speed
  cruiseMaxSpeed: 230,
  boostMaxSpeed: 340,
  speedAccel: 70, // units/s^2 toward target speed
  pitchRate: 1.15, // rad/s
  rollRate: 2.6, // rad/s
  yawRate: 0.55, // rad/s
  bankTurnCoefficient: 1.35, // extra yaw induced by bank angle
  autoLevelStrength: 0.6, // roll auto-level assist when idle
  velocityFollowLambda: 4.2, // how fast actual velocity chases nose direction
  gravity: 15,
  stallSinkRate: 22,
  enemySpeed: 150,
  enemyTurnRate: 1.1,
} as const;

export const WEAPONS = {
  gunRange: 1300,
  gunCooldown: 0.075,
  gunDamage: 4,
  gunSpeed: 1700,
  gunSpread: 0.004,
  playerGunAmmo: 400,

  missileSpeed: 250,
  missileMaxSpeed: 430,
  missileAccel: 260,
  missileTurnRate: 2.1,
  missileLifetime: 9,
  missileDamage: 55,
  missileSplash: 40,
  playerMissileCount: 8,

  lockConeDeg: 20,
  lockRange: 1700,
  lockTime: 1.3,

  flareCount: 6,
  flareBreakRadius: 260,
} as const;

export const PLAYER = {
  health: 100,
} as const;

export const ENEMY = {
  count: 6,
  health: 60,
  detectRange: 1500,
  gunRange: 850,
  missileRange: 1300,
  missileCooldown: 6.5,
  gunCooldown: 0.12,
} as const;

export const GROUND = {
  targetHealth: 70,
  samRange: 1150,
  samCooldown: 5.5,
  gunTurretRange: 700,
} as const;

export const CAMERA = {
  chaseDistance: 24,
  chaseHeight: 6.5,
  positionLambda: 5.5,
  rotationLambda: 7.5,
  fov: 62,
} as const;

export const MISSION = {
  airTargets: ENEMY.count,
  groundTargets: 8,
} as const;
