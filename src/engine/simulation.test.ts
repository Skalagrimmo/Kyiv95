import { describe, expect, it } from 'vitest';
import {
  createInitialGameState,
  createWorldRuntimeFromMap,
  type GameState,
} from './gameState';
import { TileKind, type SectorMapData, type Vec2i } from './procGenMirror';
import { TILE_SIZE } from './worldConstants';
import {
  canStandAt,
  getNearbyInteraction,
  getNearbyPrompt,
  stepSimulation,
  type SimulationInput,
} from './simulation';

const HEALTH_PROMPT = 'HEALTH STATION READY · PRESS [E] TO HEAL (+25 HP)';
const ELEVATOR_PROMPT = 'FREIGHT ELEVATOR · PRESS [E] TO ADVANCE FLOOR';
const MAP_SIZE = 12;
const STEP_DT = 0.05;
const STEP_DISTANCE = 7.2 * STEP_DT;

interface MapOptions {
  walls?: Vec2i[];
  healthStations?: Vec2i[];
  exit?: Vec2i;
}

function makeMap(options: MapOptions = {}): SectorMapData {
  const width = MAP_SIZE;
  const height = MAP_SIZE;
  const tiles = new Uint8Array(width * height);
  tiles.fill(TileKind.FLOOR);
  for (const wall of options.walls ?? []) {
    tiles[wall.y * width + wall.x] = TileKind.WALL;
  }

  return {
    seed: 790195,
    floorNumber: 1,
    biome: 'SEWER_PIPES',
    width,
    height,
    tiles,
    rooms: [],
    doors: [],
    props: (options.healthStations ?? []).map((tile) => ({
      propType: 'health_station' as const,
      tile: { ...tile },
      roomId: 0,
    })),
    enemySpawns: [],
    entrySpawn: { x: 1, y: 1 },
    exitElevator: { ...(options.exit ?? { x: 10, y: 10 }) },
    connectivityOk: true,
  };
}

function makeState(options: MapOptions & { playerTile?: Vec2i } = {}): GameState {
  const map = makeMap(options);
  // Start from a fully populated GameState, then substitute the synthetic map.
  const state = createInitialGameState(790195, 1);
  state.map = map;
  state.world = createWorldRuntimeFromMap(map);
  const tile = options.playerTile ?? { x: 4, y: 4 };
  state.player.pos = { x: tile.x * TILE_SIZE, y: 1.65, z: tile.y * TILE_SIZE };
  state.player.yaw = 0;
  state.player.pitch = 0;
  state.ui.nearbyPrompt = null;
  return state;
}

function makeInput(overrides: Partial<SimulationInput> = {}): SimulationInput {
  return {
    viewMode: 'walkthrough',
    forward: 0,
    strafe: 0,
    turn: 0,
    lookDelta: { dx: 0, dy: 0 },
    refreshNearbyPrompt: false,
    ...overrides,
  };
}

function stepTimes(state: GameState, times: number, overrides: Partial<SimulationInput> = {}): void {
  for (let i = 0; i < times; i++) {
    stepSimulation(state, STEP_DT, makeInput(overrides));
  }
}

describe('stepSimulation: movement axes', () => {
  it('1. moves forward along -Z when yaw is 0', () => {
    const state = makeState();
    const startZ = state.player.pos.z;
    stepSimulation(state, STEP_DT, makeInput({ forward: 1 }));

    expect(state.player.pos.x).toBeCloseTo(4 * TILE_SIZE, 10);
    expect(state.player.pos.z).toBeCloseTo(startZ - STEP_DISTANCE, 10);
    expect(state.player.pos.y).toBe(1.65);
  });

  it('2. moves backward along +Z when yaw is 0', () => {
    const state = makeState();
    const startZ = state.player.pos.z;
    stepSimulation(state, STEP_DT, makeInput({ forward: -1 }));

    expect(state.player.pos.x).toBeCloseTo(4 * TILE_SIZE, 10);
    expect(state.player.pos.z).toBeCloseTo(startZ + STEP_DISTANCE, 10);
  });

  it('3. strafes right with D and left with A', () => {
    const right = makeState();
    stepSimulation(right, STEP_DT, makeInput({ strafe: 1 }));
    expect(right.player.pos.x).toBeCloseTo(4 * TILE_SIZE + STEP_DISTANCE, 10);
    expect(right.player.pos.z).toBeCloseTo(4 * TILE_SIZE, 10);

    const left = makeState();
    stepSimulation(left, STEP_DT, makeInput({ strafe: -1 }));
    expect(left.player.pos.x).toBeCloseTo(4 * TILE_SIZE - STEP_DISTANCE, 10);
    expect(left.player.pos.z).toBeCloseTo(4 * TILE_SIZE, 10);
  });

  it('4. turns left with +1 and right with -1 using the signed turn axis', () => {
    const left = makeState();
    stepSimulation(left, STEP_DT, makeInput({ turn: 1 }));
    expect(left.player.yaw).toBeCloseTo(2.1 * STEP_DT, 10);

    const right = makeState();
    stepSimulation(right, STEP_DT, makeInput({ turn: -1 }));
    expect(right.player.yaw).toBeCloseTo(-2.1 * STEP_DT, 10);
  });

  it('5. applies pointer yaw/pitch and clamps pitch at both limits', () => {
    const state = makeState();
    stepSimulation(state, STEP_DT, makeInput({ lookDelta: { dx: 10, dy: -10 } }));
    expect(state.player.yaw).toBeCloseTo(-10 * 0.0042, 10);
    expect(state.player.pitch).toBeCloseTo(10 * 0.0032, 10);

    stepSimulation(state, STEP_DT, makeInput({ lookDelta: { dx: 0, dy: -1000 } }));
    expect(state.player.pitch).toBe(0.75);

    stepSimulation(state, STEP_DT, makeInput({ lookDelta: { dx: 0, dy: 1000 } }));
    expect(state.player.pitch).toBe(-0.75);
  });

  it('8. preserves unnormalized diagonal movement (W+D moves +0.36 x, -0.36 z)', () => {
    const state = makeState();
    stepSimulation(state, STEP_DT, makeInput({ forward: 1, strafe: 1 }));

    expect(state.player.pos.x).toBeCloseTo(4 * TILE_SIZE + 0.36, 10);
    expect(state.player.pos.z).toBeCloseTo(4 * TILE_SIZE - 0.36, 10);
  });
});

describe('stepSimulation: collision', () => {
  it('6. blocks movement into walls and outside map bounds', () => {
    const walled = makeState({ walls: [{ x: 4, y: 3 }] });
    stepTimes(walled, 4, { forward: 1 });
    expect(walled.player.pos.z).toBeCloseTo(4 * TILE_SIZE - 2 * STEP_DISTANCE, 10);
    expect(canStandAt(walled, walled.player.pos.x, walled.player.pos.z)).toBe(true);

    const bounded = makeState({ playerTile: { x: 0, y: 4 } });
    stepTimes(bounded, 4, { strafe: -1 });
    expect(bounded.player.pos.x).toBeCloseTo(-2 * STEP_DISTANCE, 10);
    expect(canStandAt(bounded, -1, 4 * TILE_SIZE)).toBe(false);
    expect(canStandAt(bounded, 4 * TILE_SIZE, -1)).toBe(false);
  });

  it('7. resolves X first, then Z, so diagonal movement slides along a wall', () => {
    const state = makeState({ walls: [{ x: 5, y: 4 }] });
    stepTimes(state, 4, { forward: 1, strafe: 1 });

    // X is blocked after two steps by the wall at tile (5,4); Z keeps advancing.
    expect(state.player.pos.x).toBeCloseTo(4 * TILE_SIZE + 2 * STEP_DISTANCE, 10);
    expect(state.player.pos.z).toBeCloseTo(4 * TILE_SIZE - 4 * STEP_DISTANCE, 10);
    expect(canStandAt(state, state.player.pos.x, state.player.pos.z)).toBe(true);
  });
});

describe('nearby prompt computation', () => {
  it('9. reports the health station prompt from plain map data', () => {
    const state = makeState({
      healthStations: [{ x: 6, y: 6 }],
      exit: { x: 1, y: 1 },
      playerTile: { x: 6, y: 6 },
    });

    expect(getNearbyInteraction(state)).toBe('health_station');
    expect(getNearbyPrompt(state)).toBe(HEALTH_PROMPT);

    const events = stepSimulation(state, STEP_DT, makeInput({ refreshNearbyPrompt: true }));
    expect(events).toEqual([{ type: 'nearbyPromptChanged', prompt: HEALTH_PROMPT }]);
    expect(state.ui.nearbyPrompt).toBe(HEALTH_PROMPT);
  });

  it('10. reports the elevator prompt from plain map data', () => {
    const state = makeState({ exit: { x: 8, y: 8 }, playerTile: { x: 8, y: 8 } });

    expect(getNearbyInteraction(state)).toBe('elevator');
    expect(getNearbyPrompt(state)).toBe(ELEVATOR_PROMPT);

    const events = stepSimulation(state, STEP_DT, makeInput({ refreshNearbyPrompt: true }));
    expect(events).toEqual([{ type: 'nearbyPromptChanged', prompt: ELEVATOR_PROMPT }]);
    expect(state.ui.nearbyPrompt).toBe(ELEVATOR_PROMPT);
  });

  it('11. gives health stations priority over the elevator', () => {
    const state = makeState({
      healthStations: [{ x: 6, y: 6 }],
      exit: { x: 6, y: 6 },
      playerTile: { x: 6, y: 6 },
    });

    expect(getNearbyInteraction(state)).toBe('health_station');
    expect(getNearbyPrompt(state)).toBe(HEALTH_PROMPT);
  });

  it('12. clears the prompt outside range and immediately in orbit', () => {
    const state = makeState({
      healthStations: [{ x: 6, y: 6 }],
      playerTile: { x: 6, y: 6 },
    });
    expect(stepSimulation(state, STEP_DT, makeInput({ refreshNearbyPrompt: true }))).toEqual([
      { type: 'nearbyPromptChanged', prompt: HEALTH_PROMPT },
    ]);

    state.player.pos = { x: 1 * TILE_SIZE, y: 1.65, z: 1 * TILE_SIZE };
    expect(getNearbyInteraction(state)).toBeNull();
    expect(stepSimulation(state, STEP_DT, makeInput({ refreshNearbyPrompt: true }))).toEqual([
      { type: 'nearbyPromptChanged', prompt: null },
    ]);
    expect(state.ui.nearbyPrompt).toBeNull();

    state.ui.nearbyPrompt = HEALTH_PROMPT;
    const yawBefore = state.player.yaw;
    const pitchBefore = state.player.pitch;
    const xBefore = state.player.pos.x;
    const zBefore = state.player.pos.z;
    const orbitEvents = stepSimulation(
      state,
      STEP_DT,
      makeInput({
        viewMode: 'orbit',
        forward: 1,
        strafe: 1,
        turn: 1,
        lookDelta: { dx: 100, dy: 100 },
        refreshNearbyPrompt: true,
      }),
    );
    expect(orbitEvents).toEqual([{ type: 'nearbyPromptChanged', prompt: null }]);
    expect(state.ui.nearbyPrompt).toBeNull();
    expect(state.player.yaw).toBe(yawBefore);
    expect(state.player.pitch).toBe(pitchBefore);
    expect(state.player.pos.x).toBe(xBefore);
    expect(state.player.pos.z).toBe(zBefore);
  });
});

describe('stepSimulation: determinism', () => {
  it('13. produces identical state and events for identical inputs', () => {
    const inputs: SimulationInput[] = [
      makeInput({ forward: 1, lookDelta: { dx: 12, dy: -4 } }),
      makeInput({ strafe: 1, turn: 1, lookDelta: { dx: -8, dy: 9 } }),
      makeInput({ forward: -1, strafe: -1, refreshNearbyPrompt: true }),
    ];
    const first = makeState({ healthStations: [{ x: 4, y: 4 }] });
    const second = makeState({ healthStations: [{ x: 4, y: 4 }] });
    const eventsFirst = inputs.map((input) => stepSimulation(first, STEP_DT, input));
    const eventsSecond = inputs.map((input) => stepSimulation(second, STEP_DT, input));

    expect(eventsFirst).toEqual(eventsSecond);
    expect(first.player.pos).toEqual(second.player.pos);
    expect(first.player.yaw).toBe(second.player.yaw);
    expect(first.player.pitch).toBe(second.player.pitch);
    expect(first.ui.nearbyPrompt).toBe(second.ui.nearbyPrompt);

    // The simulation owns the dt cap: an oversized dt behaves exactly like 0.05.
    const capped = makeState();
    const reference = makeState();
    stepSimulation(capped, 10, makeInput({ forward: 1 }));
    stepSimulation(reference, STEP_DT, makeInput({ forward: 1 }));
    expect(capped.player.pos).toEqual(reference.player.pos);
  });
});
