import {
  generateSectorMap,
  isWalkableTile,
  TileKind,
  type EnemySpawn,
  type KeycardColor,
  type SectorMapData,
  type Vec2i,
} from './procGenMirror';
import { TILE_SIZE } from './worldConstants';

export type GamePhase = 'playing' | 'paused' | 'victory' | 'gameover';
export type WeaponSlot = 'shotgun' | 'm16' | 'rg95';
export type SkillId = 'combat' | 'tech_hack' | 'stealth' | 'endurance';
export type KeycardType = Exclude<KeycardColor, 'NONE'>;
export type DoorState = 'locked' | 'unlocked' | 'open';
export type EnemyAIState = 'idle' | 'alert' | 'chase' | 'attack' | 'dead';

export interface WeaponSpec {
  key: string;
  name: string;
  maxAmmo: number;
  baseDamage: number;
  fireRateSec: number;
  noiseRadius: number;
}

export const WEAPON_SPECS: Record<WeaponSlot, WeaponSpec> = {
  shotgun: {
    key: '2',
    name: '79-ODSHBr',
    maxAmmo: 28,
    baseDamage: 48,
    fireRateSec: 0.65,
    noiseRadius: 18,
  },
  m16: {
    key: '3',
    name: 'M16 Carbine',
    maxAmmo: 90,
    baseDamage: 22,
    fireRateSec: 0.16,
    noiseRadius: 15,
  },
  rg95: {
    key: '4',
    name: 'RG-95 Rail',
    maxAmmo: 24,
    baseDamage: 95,
    fireRateSec: 0.95,
    noiseRadius: 12,
  },
};

export interface EnemyArchetypeSpec {
  baseHp: number;
  baseDamage: number;
  speed: number;
  attackRange: number;
  attackCooldownSec: number;
  xpReward: number;
}

export const ENEMY_SPECS: Record<EnemySpawn['archetypeId'], EnemyArchetypeSpec> = {
  sewer_rat: {
    baseHp: 35,
    baseDamage: 8,
    speed: 4.4,
    attackRange: 1.7,
    attackCooldownSec: 0.9,
    xpReward: 15,
  },
  toxic_worker: {
    baseHp: 75,
    baseDamage: 14,
    speed: 2.8,
    attackRange: 2.2,
    attackCooldownSec: 1.2,
    xpReward: 30,
  },
  corpsec_trooper: {
    baseHp: 95,
    baseDamage: 16,
    speed: 3.3,
    attackRange: 11.0,
    attackCooldownSec: 1.1,
    xpReward: 45,
  },
  heavy_mech: {
    baseHp: 220,
    baseDamage: 28,
    speed: 2.1,
    attackRange: 13.0,
    attackCooldownSec: 1.4,
    xpReward: 100,
  },
};

export interface PlayerState {
  pos: { x: number; y: number; z: number };
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  healCap: number;
  armor: number;
  maxArmor: number;
  activeWeapon: WeaponSlot;
  ammoByWeapon: Record<WeaponSlot, number>;
  keys: KeycardType[];
  skills: Record<SkillId, number>;
  skillPoints: number;
  xp: number;
  noiseLevel: number;
  toxicTickTimer: number;
}

export interface DoorRuntime {
  id: string;
  tile: Vec2i;
  lockColor: KeycardColor;
  state: DoorState;
  hacked: boolean;
}

export interface PropRuntime {
  id: string;
  propType: 'health_station' | 'terminal' | 'server_rack' | 'ammo_crate';
  tile: Vec2i;
  roomId: number;
  used: boolean;
  charges: number;
  hacked: boolean;
  grantsKeycard?: KeycardType;
}

export interface KeycardPickupRuntime {
  id: string;
  color: KeycardType;
  tile: Vec2i;
  collected: boolean;
}

export interface EnemyRuntime {
  id: string;
  archetypeId: EnemySpawn['archetypeId'];
  roomId: number;
  level: number;
  tile: Vec2i;
  pos: { x: number; z: number };
  yaw: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  aiState: EnemyAIState;
  hitFlashTimer: number;
}

export interface WorldRuntimeState {
  doors: Record<string, DoorRuntime>;
  props: Record<string, PropRuntime>;
  keycards: Record<string, KeycardPickupRuntime>;
  enemies: Record<string, EnemyRuntime>;
}

export interface GameState {
  phase: GamePhase;
  run: {
    seed: number;
    floor: number;
    elapsedSec: number;
    alarmLevel: number;
    score: number;
    kills: number;
  };
  map: SectorMapData;
  player: PlayerState;
  world: WorldRuntimeState;
  ui: {
    nearbyPrompt: string | null;
    lastEventLog: string | null;
  };
}

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function createWorldRuntimeFromMap(map: SectorMapData): WorldRuntimeState {
  const doors: Record<string, DoorRuntime> = {};
  for (const d of map.doors) {
    const id = `door_${d.tile.x}_${d.tile.y}`;
    doors[id] = {
      id,
      tile: { ...d.tile },
      lockColor: d.lockColor,
      state: d.lockColor === 'NONE' ? 'unlocked' : 'locked',
      hacked: false,
    };
  }

  const requiredColors: KeycardType[] = Array.from(
    new Set(
      map.doors
        .map((d) => d.lockColor)
        .filter((c): c is KeycardType => c !== 'NONE'),
    ),
  );

  const props: Record<string, PropRuntime> = {};
  let nextKeyIndex = 0;

  map.props.forEach((p, idx) => {
    const id = `prop_${p.propType}_${p.tile.x}_${p.tile.y}_${idx}`;
    const isTerminal = p.propType === 'terminal' || p.propType === 'server_rack';
    const grantsKeycard =
      isTerminal && nextKeyIndex < requiredColors.length
        ? requiredColors[nextKeyIndex++]
        : undefined;

    props[id] = {
      id,
      propType: p.propType,
      tile: { ...p.tile },
      roomId: p.roomId,
      used: false,
      charges: p.propType === 'health_station' ? 2 : 1,
      hacked: false,
      grantsKeycard,
    };
  });

  // Fallback physical keycard pickup if a floor has a locked door but no terminal spawned
  const keycards: Record<string, KeycardPickupRuntime> = {};
  while (nextKeyIndex < requiredColors.length) {
    const color = requiredColors[nextKeyIndex++];
    const fallbackRoom = map.rooms[Math.max(1, map.rooms.length - 2)] ?? map.rooms[0];
    const tile = fallbackRoom ? { ...fallbackRoom.center } : { ...map.entrySpawn };
    const id = `keycard_${color}_${tile.x}_${tile.y}`;
    keycards[id] = {
      id,
      color,
      tile,
      collected: false,
    };
  }

  const enemies: Record<string, EnemyRuntime> = {};
  map.enemySpawns.forEach((spawn, idx) => {
    const spec = ENEMY_SPECS[spawn.archetypeId];
    const scale = 1 + (spawn.level - 1) * 0.2;
    const maxHp = Math.round(spec.baseHp * scale);
    const id = `enemy_${spawn.archetypeId}_${idx}`;

    enemies[id] = {
      id,
      archetypeId: spawn.archetypeId,
      roomId: spawn.roomId,
      level: spawn.level,
      tile: { ...spawn.tile },
      pos: {
        x: spawn.tile.x * TILE_SIZE,
        z: spawn.tile.y * TILE_SIZE,
      },
      yaw: (idx * 1.37) % (Math.PI * 2),
      hp: maxHp,
      maxHp,
      damage: Math.round(spec.baseDamage * scale),
      speed: spec.speed,
      attackRange: spec.attackRange,
      attackCooldown: 0,
      aiState: 'idle',
      hitFlashTimer: 0,
    };
  });

  return { doors, props, keycards, enemies };
}

export function createInitialGameState(
  seed = 790195,
  floor = 1,
  carryOverPlayer?: Partial<Pick<PlayerState, 'health' | 'armor' | 'ammoByWeapon' | 'skills' | 'skillPoints' | 'xp'>>,
): GameState {
  const map = generateSectorMap(seed, floor);
  const world = createWorldRuntimeFromMap(map);

  const skills: Record<SkillId, number> = carryOverPlayer?.skills ?? {
    combat: 1,
    tech_hack: 1,
    stealth: 1,
    endurance: 1,
  };

  const maxHealth = 100 + (skills.endurance - 1) * 15;
  const maxArmor = 100 + (skills.endurance - 1) * 10;

  return {
    phase: 'playing',
    run: {
      seed: map.seed,
      floor: map.floorNumber,
      elapsedSec: 0,
      alarmLevel: 0,
      score: 0,
      kills: 0,
    },
    map,
    player: {
      pos: {
        x: map.entrySpawn.x * TILE_SIZE,
        y: 1.65,
        z: map.entrySpawn.y * TILE_SIZE,
      },
      yaw: 0,
      pitch: -0.04,
      health: Math.min(maxHealth, carryOverPlayer?.health ?? 100),
      maxHealth,
      healCap: 150,
      armor: Math.min(maxArmor, carryOverPlayer?.armor ?? 75),
      maxArmor,
      activeWeapon: 'shotgun',
      ammoByWeapon: carryOverPlayer?.ammoByWeapon ?? {
        shotgun: WEAPON_SPECS.shotgun.maxAmmo,
        m16: WEAPON_SPECS.m16.maxAmmo,
        rg95: WEAPON_SPECS.rg95.maxAmmo,
      },
      keys: [],
      skills,
      skillPoints: carryOverPlayer?.skillPoints ?? 0,
      xp: carryOverPlayer?.xp ?? 0,
      noiseLevel: 0,
      toxicTickTimer: 0,
    },
    world,
    ui: {
      nearbyPrompt: null,
      lastEventLog: `${map.biome} · SECTOR READY`,
    },
  };
}

export function setActiveWeaponForSlot(state: GameState, slot: WeaponSlot): void {
  state.player.activeWeapon = slot;
  state.player.ammoByWeapon[slot] = WEAPON_SPECS[slot].maxAmmo;
}

export function consumeAmmoForShot(state: GameState): void {
  const slot = state.player.activeWeapon;
  const maxAmmo = WEAPON_SPECS[slot].maxAmmo;
  const ammo = state.player.ammoByWeapon[slot];
  state.player.ammoByWeapon[slot] = ammo > 0 ? ammo - 1 : maxAmmo;
}

export function healPlayerAtStation(state: GameState): void {
  state.player.health = Math.min(state.player.healCap, state.player.health + 25);
}

export function startNewRun(state: GameState, seed: number, floor: number): void {
  const fresh = createInitialGameState(seed, floor);
  state.phase = fresh.phase;
  state.run = fresh.run;
  state.map = fresh.map;
  state.player = fresh.player;
  state.world = fresh.world;
  state.ui = fresh.ui;
}

export function advanceFloor(state: GameState, explicitFloor?: number): void {
  const floor =
    explicitFloor === undefined
      ? state.run.floor >= 4
        ? 1
        : state.run.floor + 1
      : Math.max(1, Math.min(4, Math.floor(explicitFloor)));
  const map = generateSectorMap(state.run.seed, floor);
  state.run.floor = map.floorNumber;
  state.map = map;
  state.world = createWorldRuntimeFromMap(map);
  state.player.pos = {
    x: map.entrySpawn.x * TILE_SIZE,
    y: 1.65,
    z: map.entrySpawn.y * TILE_SIZE,
  };
  state.ui.nearbyPrompt = null;
}

export function setNearbyPrompt(state: GameState, prompt: string | null): void {
  state.ui.nearbyPrompt = prompt;
}

export function isTilePassable(state: GameState, tx: number, ty: number): boolean {
  const { map, world } = state;
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return false;
  }
  const tile = map.tiles[ty * map.width + tx] as TileKind;
  if (!isWalkableTile(tile)) {
    return false;
  }
  if (tile === TileKind.DOOR) {
    const door = world.doors[`door_${tx}_${ty}`];
    if (door && door.state !== 'open') {
      return false;
    }
  }
  return true;
}

export function applyDamageToPlayer(state: GameState, rawDamage: number): void {
  if (state.phase !== 'playing' || rawDamage <= 0) return;

  const enduranceMitigation = Math.max(0.75, 1 - (state.player.skills.endurance - 1) * 0.05);
  const dmg = Math.max(1, Math.round(rawDamage * enduranceMitigation));

  const absorbed = Math.min(state.player.armor, Math.ceil(dmg * 0.6));
  state.player.armor -= absorbed;
  state.player.health = Math.max(0, state.player.health - (dmg - absorbed));

  if (state.player.health <= 0) {
    state.phase = 'gameover';
    state.ui.nearbyPrompt = 'CRITICAL FAILURE · PRESS [R] OR GENERATE TO RESTART';
  }
}
