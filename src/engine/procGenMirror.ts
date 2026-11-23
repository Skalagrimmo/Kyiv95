/**
 * Deterministic SplitMix64 procedural sector generator mirroring native/src/ProcGen.cpp.
 */

export type SectorBiome = 'SEWER_PIPES' | 'TOXIC_REACTOR' | 'CORPSEC_HUB' | 'SKYBRIDGE_ROOF';

export enum TileKind {
  VOID = 0,
  FLOOR = 1,
  WALL = 2,
  CORRIDOR = 3,
  DOOR = 4,
  ELEVATOR_ENTRY = 5,
  ELEVATOR_EXIT = 6,
  TOXIC_POOL = 7,
  CATWALK = 8,
}

export type RoomRole =
  | 'ELEVATOR_SHAFT'
  | 'CHECKPOINT'
  | 'SERVER_HALL'
  | 'TOXIC_VAT'
  | 'ARMORY_VAULT'
  | 'MAINTENANCE'
  | 'SKYBRIDGE';

export type KeycardColor = 'NONE' | 'BLUE' | 'YELLOW' | 'RED';

export interface Vec2i {
  x: number;
  y: number;
}

export interface SectorRoom {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  role: RoomRole;
  hasHealthStation: boolean;
  hasTerminal: boolean;
  requiredKeycard: KeycardColor;
  center: Vec2i;
}

export interface PropPlacement {
  propType: 'health_station' | 'terminal' | 'server_rack' | 'ammo_crate';
  tile: Vec2i;
  roomId: number;
}

export interface EnemySpawn {
  archetypeId: 'sewer_rat' | 'toxic_worker' | 'corpsec_trooper' | 'heavy_mech';
  tile: Vec2i;
  roomId: number;
  level: number;
}

export interface DoorPlacement {
  tile: Vec2i;
  lockColor: KeycardColor;
}

export interface SectorMapData {
  seed: number;
  floorNumber: number;
  biome: SectorBiome;
  width: number;
  height: number;
  tiles: Uint8Array;
  rooms: SectorRoom[];
  doors: DoorPlacement[];
  props: PropPlacement[];
  enemySpawns: EnemySpawn[];
  entrySpawn: Vec2i;
  exitElevator: Vec2i;
  connectivityOk: boolean;
}

export interface BiomeVisualConfig {
  biome: SectorBiome;
  floorCode: string;
  title: string;
  subtitle: string;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  keyLightHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  accentHex: string;
}

export const BIOME_CONFIGS: Record<number, BiomeVisualConfig> = {
  1: {
    biome: 'SEWER_PIPES',
    floorCode: 'FLR 01',
    title: 'Dnipro Drainage & Sewer Tunnels',
    subtitle: 'Sub-level concrete conduits, toxic runoff, mutant stalkers',
    skyHex: 0x0b1110,
    fogHex: 0x0b1110,
    fogDensity: 0.036,
    keyLightHex: 0xd9c29c,
    hemiSkyHex: 0x3f5e56,
    hemiGroundHex: 0x181c19,
    accentHex: '#10B981',
  },
  2: {
    biome: 'TOXIC_REACTOR',
    floorCode: 'FLR 02',
    title: 'Chemical Vat & Steam Reactor',
    subtitle: 'Pressurized acid basins, hard-hat mutants, Blue clearance gate',
    skyHex: 0x0e140b,
    fogHex: 0x0e140b,
    fogDensity: 0.034,
    keyLightHex: 0xcbe39a,
    hemiSkyHex: 0x526b3d,
    hemiGroundHex: 0x1a1e14,
    accentHex: '#84CC16',
  },
  3: {
    biome: 'CORPSEC_HUB',
    floorCode: 'FLR 03',
    title: 'CorpSec Checkpoint & Server_7 Hall',
    subtitle: 'Armored blast doors, amber CRT telemetry racks, Yellow gate',
    skyHex: 0x0c0f14,
    fogHex: 0x0c0f14,
    fogDensity: 0.03,
    keyLightHex: 0xf0d6b2,
    hemiSkyHex: 0x546a82,
    hemiGroundHex: 0x15181f,
    accentHex: '#F59E0B',
  },
  4: {
    biome: 'SKYBRIDGE_ROOF',
    floorCode: 'FLR 04',
    title: 'Kyiv Neon Skyline & Extraction Roof',
    subtitle: 'Brutalist panel towers, elevated catwalks, Heavy Mech defense',
    skyHex: 0x0b0c18,
    fogHex: 0x0b0c18,
    fogDensity: 0.022,
    keyLightHex: 0xe2d8ff,
    hemiSkyHex: 0x454c7a,
    hemiGroundHex: 0x14141d,
    accentHex: '#EF4444',
  },
};

const MASK_64 = (1n << 64n) - 1n;

class SplitMix64 {
  private state: bigint;

  constructor(seed: number) {
    const s = BigInt(Math.abs(Math.floor(seed)) >>> 0);
    this.state = s === 0n ? 0x9e3779b97f4a7c15n : s;
  }

  nextU64(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & MASK_64;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
    return (z ^ (z >> 31n)) & MASK_64;
  }

  rangeInt(minInclusive: number, maxInclusive: number): number {
    if (minInclusive >= maxInclusive) return minInclusive;
    const span = BigInt(maxInclusive - minInclusive + 1);
    return minInclusive + Number(this.nextU64() % span);
  }

  nextUnit(): number {
    const shifted = this.nextU64() >> 11n;
    return Number(shifted) / 9007199254740992;
  }

  chance(prob: number): boolean {
    return this.nextUnit() < prob;
  }
}

export function isWalkableTile(tile: TileKind): boolean {
  return (
    tile === TileKind.FLOOR ||
    tile === TileKind.CORRIDOR ||
    tile === TileKind.DOOR ||
    tile === TileKind.ELEVATOR_ENTRY ||
    tile === TileKind.ELEVATOR_EXIT ||
    tile === TileKind.TOXIC_POOL ||
    tile === TileKind.CATWALK
  );
}

function overlapsWithMargin(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  margin: number,
): boolean {
  return !(
    a.x + a.width + margin <= b.x ||
    b.x + b.width + margin <= a.x ||
    a.y + a.height + margin <= b.y ||
    b.y + b.height + margin <= a.y
  );
}

function pickRole(biome: SectorBiome, index: number, totalRooms: number, rng: SplitMix64): RoomRole {
  if (index === 0 || index === totalRooms - 1) return 'ELEVATOR_SHAFT';
  if (biome === 'SEWER_PIPES') return rng.chance(0.35) ? 'TOXIC_VAT' : 'MAINTENANCE';
  if (biome === 'TOXIC_REACTOR') return index % 2 === 0 ? 'TOXIC_VAT' : 'MAINTENANCE';
  if (biome === 'CORPSEC_HUB') {
    if (index === 1) return 'CHECKPOINT';
    return index % 2 === 0 ? 'SERVER_HALL' : 'ARMORY_VAULT';
  }
  return rng.chance(0.5) ? 'SKYBRIDGE' : 'CHECKPOINT';
}

function pickEnemy(biome: SectorBiome, rng: SplitMix64): EnemySpawn['archetypeId'] {
  switch (biome) {
    case 'SEWER_PIPES':
      return rng.chance(0.55) ? 'sewer_rat' : 'toxic_worker';
    case 'TOXIC_REACTOR':
      return rng.chance(0.7) ? 'toxic_worker' : 'corpsec_trooper';
    case 'CORPSEC_HUB':
      return rng.chance(0.65) ? 'corpsec_trooper' : 'heavy_mech';
    case 'SKYBRIDGE_ROOF':
      return rng.chance(0.5) ? 'heavy_mech' : 'corpsec_trooper';
  }
}

export function generateSectorMap(seedInput: number, floorInput: number): SectorMapData {
  const floorNumber = Math.max(1, Math.min(4, Math.floor(floorInput)));
  const seed = Math.abs(Math.floor(seedInput)) || 790195;
  const width = 44;
  const height = 44;
  const targetRoomCount = 9;
  const biome = BIOME_CONFIGS[floorNumber].biome;

  const tiles = new Uint8Array(width * height);
  const at = (x: number, y: number): TileKind =>
    x < 0 || y < 0 || x >= width || y >= height ? TileKind.VOID : (tiles[y * width + x] as TileKind);
  const set = (x: number, y: number, k: TileKind) => {
    if (x >= 0 && y >= 0 && x < width && y < height) {
      tiles[y * width + x] = k;
    }
  };

  const mixedSeed = seed ^ (floorNumber * 2654435761);
  const rng = new SplitMix64(mixedSeed);

  const rawRooms: Array<{ x: number; y: number; width: number; height: number }> = [];
  for (let attempt = 0; attempt < targetRoomCount * 40 && rawRooms.length < targetRoomCount; attempt++) {
    const rw = rng.rangeInt(6, 9);
    const rh = rng.rangeInt(6, 9);
    const rx = rng.rangeInt(2, width - rw - 3);
    const ry = rng.rangeInt(2, height - rh - 3);
    if (!rawRooms.some((r) => overlapsWithMargin({ x: rx, y: ry, width: rw, height: rh }, r, 2))) {
      rawRooms.push({ x: rx, y: ry, width: rw, height: rh });
    }
  }

  rawRooms.sort((a, b) => a.x + a.y - (b.x + b.y));
  const totalRooms = rawRooms.length;
  const rooms: SectorRoom[] = rawRooms.map((r, i) => {
    const role = pickRole(biome, i, totalRooms, rng);
    const requiredKeycard: KeycardColor =
      i === totalRooms - 1 && floorNumber >= 2
        ? floorNumber === 2
          ? 'BLUE'
          : floorNumber === 3
            ? 'YELLOW'
            : 'RED'
        : 'NONE';

    const room: SectorRoom = {
      id: i,
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      role,
      hasHealthStation: i === 1 || (i > 1 && rng.chance(0.28)),
      hasTerminal: role === 'SERVER_HALL' || role === 'CHECKPOINT',
      requiredKeycard,
      center: { x: r.x + Math.floor(r.width / 2), y: r.y + Math.floor(r.height / 2) },
    };

    const floorTile = role === 'SKYBRIDGE' ? TileKind.CATWALK : TileKind.FLOOR;
    for (let y = room.y; y < room.y + room.height; y++) {
      for (let x = room.x; x < room.x + room.width; x++) {
        set(x, y, floorTile);
      }
    }

    if (role === 'TOXIC_VAT' && room.width >= 7 && room.height >= 7) {
      set(room.center.x, room.center.y, TileKind.TOXIC_POOL);
      set(room.center.x - 1, room.center.y, TileKind.TOXIC_POOL);
    }

    return room;
  });

  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1].center;
    const b = rooms[i].center;
    const stepX = b.x >= a.x ? 1 : -1;
    for (let x = a.x; x !== b.x; x += stepX) {
      if (at(x, a.y) === TileKind.VOID) set(x, a.y, TileKind.CORRIDOR);
    }
    const stepY = b.y >= a.y ? 1 : -1;
    for (let y = a.y; y !== b.y + stepY; y += stepY) {
      if (at(b.x, y) === TileKind.VOID) set(b.x, y, TileKind.CORRIDOR);
    }
  }

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (at(x, y) !== TileKind.VOID) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (isWalkableTile(at(x + dx, y + dy))) {
            near = true;
            break;
          }
        }
      }
      if (near) set(x, y, TileKind.WALL);
    }
  }

  const entrySpawn = rooms[0]?.center ?? { x: 4, y: 4 };
  const exitElevator = rooms[rooms.length - 1]?.center ?? { x: width - 5, y: height - 5 };
  set(entrySpawn.x, entrySpawn.y, TileKind.ELEVATOR_ENTRY);
  set(exitElevator.x, exitElevator.y, TileKind.ELEVATOR_EXIT);

  const doors: DoorPlacement[] = [];
  const props: PropPlacement[] = [];
  const enemySpawns: EnemySpawn[] = [];

  for (let i = 1; i < rooms.length; i++) {
    const room = rooms[i];
    if (room.hasHealthStation) {
      props.push({ propType: 'health_station', tile: { x: room.x + 1, y: room.y + 1 }, roomId: room.id });
    }
    if (room.hasTerminal) {
      props.push({
        propType: 'terminal',
        tile: { x: room.x + room.width - 2, y: room.y + 1 },
        roomId: room.id,
      });
    }
    if (room.role === 'SERVER_HALL') {
      props.push({ propType: 'server_rack', tile: { x: room.center.x, y: room.y + 1 }, roomId: room.id });
    }
    if (room.role === 'ARMORY_VAULT') {
      props.push({
        propType: 'ammo_crate',
        tile: { x: room.x + 1, y: room.y + room.height - 2 },
        roomId: room.id,
      });
    }
    if (room.requiredKeycard !== 'NONE') {
      const doorPos = { x: room.x, y: room.center.y };
      if (at(doorPos.x - 1, doorPos.y) === TileKind.CORRIDOR) {
        set(doorPos.x, doorPos.y, TileKind.DOOR);
        doors.push({ tile: doorPos, lockColor: room.requiredKeycard });
      }
    }
    if (i < rooms.length - 1) {
      const count = rng.rangeInt(1, 2);
      for (let e = 0; e < count; e++) {
        const ex = Math.max(room.x + 1, Math.min(room.x + room.width - 2, room.center.x + e));
        const ey = Math.max(
          room.y + 1,
          Math.min(room.y + room.height - 2, room.center.y + (e === 0 ? 1 : -1)),
        );
        enemySpawns.push({
          archetypeId: pickEnemy(biome, rng),
          tile: { x: ex, y: ey },
          roomId: room.id,
          level: floorNumber,
        });
      }
    }
  }

  // BFS reachability verification
  const visited = new Uint8Array(width * height);
  const queue: Vec2i[] = [entrySpawn];
  visited[entrySpawn.y * width + entrySpawn.x] = 1;
  let connectivityOk = false;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.x === exitElevator.x && cur.y === exitElevator.y) {
      connectivityOk = true;
      break;
    }
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const idx = ny * width + nx;
      if (!visited[idx] && isWalkableTile(at(nx, ny))) {
        visited[idx] = 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }

  return {
    seed,
    floorNumber,
    biome,
    width,
    height,
    tiles,
    rooms,
    doors,
    props,
    enemySpawns,
    entrySpawn,
    exitElevator,
    connectivityOk,
  };
}
