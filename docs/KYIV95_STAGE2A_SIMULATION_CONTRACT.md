# KYIV95 — Stage 2A Simulation Foundation Contract

Scope: extract the per-frame gameplay rules from `RetroSectorViewport.tsx` into a deterministic, renderer-independent `src/engine/simulation.ts`, backed by Vitest coverage. Stage 1's contract (`docs/KYIV95_STAGE1_CONTRACT.md`) remains the historical record of the GameState integration and is intentionally unchanged by this stage.

## 1. Simulation responsibilities

`src/engine/simulation.ts` owns exactly these per-frame gameplay rules:

- pointer look (yaw/pitch) and keyboard yaw in walkthrough mode
- walkthrough movement and four-corner tile collision
- nearby interaction classification (health station vs. exit elevator) from plain map data
- nearby-prompt text selection and the `nearbyPromptChanged` presentation event

It imports only `./gameState`, `./procGenMirror`, and `./worldConstants`. It contains no React, THREE, DOM, browser API, timer, random source, wall-clock read, or module-level mutable state. `GameState` remains the single authoritative store; the simulation mutates that object in place and returns only presentation events.

Rendering, input capture, discrete actions, and all existing visual behavior stay in the viewport. Weapons/ammo, healing, floor transitions, seed generation, audio, and HUD renders remain the Stage 1 helpers and handlers.

## 2. Public API and command types

```ts
type SimulationViewMode = 'walkthrough' | 'orbit';

interface SimulationInput {
  viewMode: SimulationViewMode;
  forward: number;
  strafe: number;
  turn: number;
  lookDelta: Readonly<{ dx: number; dy: number }>;
  refreshNearbyPrompt: boolean;
}

type SimulationEvent = { type: 'nearbyPromptChanged'; prompt: string | null };
type NearbyInteraction = 'health_station' | 'elevator' | null;
```

`SimulationInput` semantics:

| Field | Meaning |
| --- | --- |
| `forward` | `+1` = W / ArrowUp, `-1` = S / ArrowDown, `0` = neither. |
| `strafe` | `+1` = D, `-1` = A, `0` = neither. |
| `turn` | `+1` = Q / ArrowLeft, `-1` = R / ArrowRight, `0` = neither. Opposing keys cancel to `0`. |
| `lookDelta` | Accumulated CSS-pixel pointer delta since the previous step. The viewport zeroes it every tick, including in orbit. |
| `refreshNearbyPrompt` | Set only on the viewport's existing ~0.12 s minimap tick. |
| `viewMode` | `walkthrough` applies look/turn/movement; `orbit` ignores look and movement entirely. |

Functions:

- `getNearbyInteraction(state): NearbyInteraction` — plain-data proximity classification; health station wins over elevator.
- `getNearbyPrompt(state): string | null` — maps the interaction to the exact HUD string.
- `canStandAt(state, wx, wz): boolean` — four-corner walkability test; does **not** consider doors, props, or enemies.
- `stepSimulation(state, dt, input): SimulationEvent[]` — applies one deterministic frame.

## 3. `stepSimulation` behavior

1. Cap `dt` internally with `Math.min(Math.max(dt, 0), 0.05)`. The viewport still derives `dt` from its `THREE.Clock`; the simulation owns the cap so identical inputs always produce identical results. A negative `dt` becomes `0`.
2. Walkthrough only: apply pointer look before keyboard turn — `yaw -= dx * 0.0042`, `pitch = clamp(pitch - dy * 0.0032, -0.75, 0.75)`, then `yaw += turn * 2.1 * dt`.
3. Walkthrough only: compute `forward = (-sin(yaw), -cos(yaw))` and `right = (cos(yaw), -sin(yaw))`; `speed = 7.2 * dt`; `nx = x + (forward.x * input.forward + right.x * input.strafe) * speed`; `nz = z + (forward.z * input.forward + right.z * input.strafe) * speed`. Diagonals are **not** normalized. Resolve X with the old Z, then Z with the updated X. `pos.y` is never changed.
4. Prompt policy: in orbit, clear any non-null `state.ui.nearbyPrompt` immediately and emit one event. In walkthrough, only when `refreshNearbyPrompt` is true, recompute the prompt and emit only if it actually changed.
5. Return a `SimulationEvent[]`; movement never produces an event.

At `dt = 0.05` and yaw `0`, W+D moves exactly `+0.36` in X and `-0.36` in Z.

### Collision rule (exact port of the Stage 1 viewport rule)

Radius `0.45`; corners are checked in this order: `(x-r,z-r)`, `(x+r,z-r)`, `(x-r,z+r)`, `(x+r,z+r)`. For each corner, `tx = Math.round(cx / TILE_SIZE)`, `ty = Math.round(cz / TILE_SIZE)` with `TILE_SIZE = 2.6`. A corner outside `[0,width) × [0,height)` rejects the position; otherwise `isWalkableTile(map.tiles[ty * map.width + tx])` must be true. Closed doors are deliberately **not** checked: `isTilePassable` would change Stage 1 behavior and is not used here.

### Prompt rule (exact port of the Stage 1 Vector3 behavior)

Interaction anchors come from plain map data only: health stations at `prop.tile * TILE_SIZE`, elevator at `map.exitElevator * TILE_SIZE`, player at `player.pos`. Each candidate is accepted when `dx² + dy² + dz² < 3.6²`, where `dy = player.pos.y - 0` (the usual player y of `1.65` is included, as in the old 3D distance check). Health stations are checked first, then the elevator.

Exact strings:

- `HEALTH STATION READY · PRESS [E] TO HEAL (+25 HP)`
- `FREIGHT ELEVATOR · PRESS [E] TO ADVANCE FLOOR`

## 4. State ownership and mutation policy

| Field | Owner | Notes |
| --- | --- | --- |
| `player.pos`, `player.yaw`, `player.pitch` | Simulation (per frame) | Plain numbers; discrete floor/seed handlers may reset `pos`. |
| `ui.nearbyPrompt` | Simulation (per frame) | Written via the existing `setNearbyPrompt` helper only on change. |
| `player.health/armor/ammo/keys/xp/...` | Existing `gameState.ts` reducers | Simulation never touches them. |
| `run`, `map`, `world` | Existing reducers / generator | Simulation reads `map` only; it never regenerates a floor. |
| `engineRef.*` | Viewport | Render-only caches; `playerPos` is synced from `player.pos` after each step and never used for gameplay decisions. |

The simulation has no event bus, no queue, and no hidden state. Events are immutable notifications consumed immediately by the caller. Tests construct fresh `GameState` instances per case; no global fixtures are mutated.

## 5. Viewport vs. simulation split

Viewport-only: camera damping/transforms, `THREE.Vector3` caches, Orbit angles and zoom, weapon viewmodel and recoil, muzzle flash, enemy bobbing/rotation, minimap canvas drawing, audio, WebGL lifecycle/context loss, frame scheduling, keyboard/pointer capture, discrete Space/E/2–4/floor/seed handlers, React HUD, and the imperative prompt DOM node. The renderer init effect dependency array remains `[drawMinimap, rebuildSceneSector, selectWeapon]`.

Simulation-only: the rules enumerated in section 1. The viewport builds a typed `SimulationInput` from `engineRef.keys` and accumulated pointer deltas, calls `stepSimulation`, syncs `engineRef.playerPos`, consumes prompt events to update `promptRef`, and keeps the existing `minimapTick += dt; if (minimapTick > 0.12) { minimapTick = 0; drawMinimap(...); }` cadence unchanged. No React state is set in the frame loop.

`interactNearby` keeps its `eng`/`current`/`eng.builtSector` guard but decides health vs. elevator via `getNearbyInteraction(current)` instead of renderer-object distances. All existing side effects (heal/floor rebuild/audio/HUD bump and return behavior) are preserved.

## 6. Verification

Deterministic Vitest 5.1.2 tests live in `src/engine/simulation.test.ts` and are type-checked by `tsc --noEmit`. `vitest.config.ts` uses the Node environment, `globals: false`, explicit vitest imports, sequential/no-shuffle execution, and includes only `src/**/*.test.ts`. Required commands: `npm ci`, `npm run lint`, `npm run build`, `npm test`.

## 7. Explicitly deferred to later stages

- enemy AI, enemy movement, enemy attacks, and entity ID bindings
- combat damage from hitscan, kills, hit-point mutations, and death handling
- XP awards, leveling, skills, and progression rewards
- door opening, keycards, and lock-state gameplay
- hacking and terminal/server-rack interactions
- pickups and inventory
- magazine/reserve ammunition, reload timing, and fire-rate cooldowns
- pause, victory, and game-over flows
- persistence/save files
- changes to procedural generation
- renderer, texture, audio, CSS, native C++ code, or Stage 1 contract changes
