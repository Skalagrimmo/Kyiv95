/**
 * Deterministic, renderer-independent gameplay simulation for KYIV95 Stage 2A.
 *
 * This module is plain data in / plain data out: it never touches React, THREE,
 * the DOM, timers, randomness, or the wall clock. `GameState` remains the sole
 * authoritative gameplay store; every function here mutates only that state.
 */

import { setNearbyPrompt, type GameState } from './gameState';
import { isWalkableTile, type TileKind } from './procGenMirror';
import { TILE_SIZE } from './worldConstants';

export type SimulationViewMode = 'walkthrough' | 'orbit';

/**
 * One frame of intent, supplied by the viewport (keyboard/pointer is still an
 * input concern; the simulation only consumes the resolved axes).
 *
 * - `forward`: +1 = W / ArrowUp, -1 = S / ArrowDown, 0 = neither.
 * - `strafe`: +1 = D, -1 = A, 0 = neither.
 * - `turn`: +1 = Q / ArrowLeft, -1 = R / ArrowRight, 0 = neither.
 * - `lookDelta`: accumulated CSS-pixel pointer movement since the last step;
 *   the viewport resets it to zero after building each `SimulationInput`.
 * - `refreshNearbyPrompt`: set by the viewport on its existing ~0.12 s tick.
 * - `viewMode`: walkthrough applies look/turn/movement; orbit ignores them.
 */
export interface SimulationInput {
  viewMode: SimulationViewMode;
  forward: number;
  strafe: number;
  turn: number;
  lookDelta: Readonly<{ dx: number; dy: number }>;
  refreshNearbyPrompt: boolean;
}

/** Events are presentation notifications only; movement produces no events. */
export type SimulationEvent = { type: 'nearbyPromptChanged'; prompt: string | null };

export type NearbyInteraction = 'health_station' | 'elevator' | null;

const MAX_DT = 0.05;
const MOVE_SPEED = 7.2;
const TURN_RATE = 2.1;
const LOOK_YAW_SCALE = 0.0042;
const LOOK_PITCH_SCALE = 0.0032;
const PITCH_MIN = -0.75;
const PITCH_MAX = 0.75;
const PLAYER_RADIUS = 0.45;
const PROMPT_RADIUS = 3.6;
const PROMPT_RADIUS_SQ = PROMPT_RADIUS * PROMPT_RADIUS;

const HEALTH_PROMPT = 'HEALTH STATION READY · PRESS [E] TO HEAL (+25 HP)';
const ELEVATOR_PROMPT = 'FREIGHT ELEVATOR · PRESS [E] TO ADVANCE FLOOR';

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** True when all four player corners occupy walkable, in-bounds map tiles. */
export function canStandAt(state: GameState, wx: number, wz: number): boolean {
  const radius = PLAYER_RADIUS;
  const checks = [
    [wx - radius, wz - radius],
    [wx + radius, wz - radius],
    [wx - radius, wz + radius],
    [wx + radius, wz + radius],
  ];
  for (const [cx, cz] of checks) {
    const tx = Math.round(cx / TILE_SIZE);
    const ty = Math.round(cz / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= state.map.width || ty >= state.map.height) {
      return false;
    }
    const tile = state.map.tiles[ty * state.map.width + tx] as TileKind;
    if (!isWalkableTile(tile)) return false;
  }
  return true;
}

/**
 * Proximity check over plain map data only. Interaction anchors sit at world
 * y = 0, so the player's y (normally 1.65) contributes to the 3D distance.
 * Health stations take priority over the exit elevator.
 */
export function getNearbyInteraction(state: GameState): NearbyInteraction {
  const { pos } = state.player;
  const dy = pos.y - 0;

  for (const prop of state.map.props) {
    if (prop.propType !== 'health_station') continue;
    const dx = pos.x - prop.tile.x * TILE_SIZE;
    const dz = pos.z - prop.tile.y * TILE_SIZE;
    if (dx * dx + dy * dy + dz * dz < PROMPT_RADIUS_SQ) {
      return 'health_station';
    }
  }

  const dx = pos.x - state.map.exitElevator.x * TILE_SIZE;
  const dz = pos.z - state.map.exitElevator.y * TILE_SIZE;
  if (dx * dx + dy * dy + dz * dz < PROMPT_RADIUS_SQ) {
    return 'elevator';
  }

  return null;
}

export function getNearbyPrompt(state: GameState): string | null {
  switch (getNearbyInteraction(state)) {
    case 'health_station':
      return HEALTH_PROMPT;
    case 'elevator':
      return ELEVATOR_PROMPT;
    default:
      return null;
  }
}

/**
 * Advance gameplay by one frame. `dt` is capped here (not in the viewport) so
 * identical inputs always produce identical state transitions.
 */
export function stepSimulation(
  state: GameState,
  dt: number,
  input: SimulationInput,
): SimulationEvent[] {
  const stepDt = Math.min(Math.max(dt, 0), MAX_DT);
  const events: SimulationEvent[] = [];

  if (input.viewMode === 'walkthrough') {
    const { player } = state;

    // Pointer look is applied before keyboard turn, matching the old ordering
    // where pointermove mutated angles ahead of the per-frame turn step.
    player.yaw -= input.lookDelta.dx * LOOK_YAW_SCALE;
    player.pitch = clamp(
      player.pitch - input.lookDelta.dy * LOOK_PITCH_SCALE,
      PITCH_MIN,
      PITCH_MAX,
    );
    player.yaw += input.turn * TURN_RATE * stepDt;

    const forwardX = -Math.sin(player.yaw);
    const forwardZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);
    const speed = MOVE_SPEED * stepDt;
    const nx = player.pos.x + (forwardX * input.forward + rightX * input.strafe) * speed;
    const nz = player.pos.z + (forwardZ * input.forward + rightZ * input.strafe) * speed;

    // Axis-separated resolution: X with the old Z, then Z with the updated X.
    if (canStandAt(state, nx, player.pos.z)) player.pos.x = nx;
    if (canStandAt(state, player.pos.x, nz)) player.pos.z = nz;
  }

  if (input.viewMode === 'orbit') {
    // Orbit is a camera-only mode; clear any lingering walkthrough hint now.
    if (state.ui.nearbyPrompt !== null) {
      setNearbyPrompt(state, null);
      events.push({ type: 'nearbyPromptChanged', prompt: null });
    }
  } else if (input.refreshNearbyPrompt) {
    const prompt = getNearbyPrompt(state);
    if (prompt !== state.ui.nearbyPrompt) {
      setNearbyPrompt(state, prompt);
      events.push({ type: 'nearbyPromptChanged', prompt });
    }
  }

  return events;
}
