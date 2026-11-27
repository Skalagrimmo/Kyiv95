# KYIV95 — Stage 1 Implementation Contract

Scope: integrate `GameState` as the single authoritative gameplay state in `RetroSectorViewport.tsx` without rewriting the Three.js renderer. No enemy AI, no new combat, no door/keycard gameplay, no persistence outside the viewport.

## 1. Authoritative `GameState`

`src/engine/gameState.ts` owns all gameplay truth and must remain free of Three.js, React, textures, `Object3D`, and `THREE.Vector3`.

| Domain | Owner | Notes |
| --- | --- | --- |
| `run.seed`, `run.floor` | `GameState.run` | UI reads from state; no duplicate React seed/floor state. |
| Generated map | `GameState.map` | One map object feeds geometry, minimap, collision, telemetry. |
| World runtime | `GameState.world` | Doors/props/keycards/enemies as plain records with stable IDs. |
| Player position/view | `GameState.player.pos/yaw/pitch` | Plain numbers; rendering caches derive from these. |
| Player stats | `GameState.player.health/armor/keys/skills/xp/...` | HUD is a view snapshot, not a second source of truth. |
| Weapon/ammo | `GameState.player.activeWeapon`, `ammoByWeapon` | All firing and switching reads/writes these fields. |
| Interaction prompt | `GameState.ui.nearbyPrompt` | Updated per frame; rendered by imperative DOM update, never React per-frame state. |
| Phase | `GameState.phase` | `playing` in Stage 1; no pause/victory/gameover logic. |

React state is limited to UI preferences/transient input: `viewMode`, `crtEnabled`, `muted`, `controlsOpen`, `webglLost`, `seedInput`, and a `uiVersion` counter used only to re-render after discrete state changes. Input key presses live in `engineRef.keys` because they are transient, not gameplay state.

## 2. `PlayerState` decisions

- Keep existing fields; add `healCap: number` (default `150`) so the prototype's current heal cap is authoritative instead of a viewport literal. HUD still displays only current health, so appearance is unchanged.
- `activeWeapon` and `ammoByWeapon` are authoritative. Weapon switching preserves the prototype behavior of refilling the selected weapon to `WEAPON_SPECS[slot].maxAmmo`; this is a compatibility decision, not persistent reserves. Stage 2 may replace it with magazine/reserve/reload logic.
- Firing preserves the current wrap-to-max behavior (`ammo > 0 ? ammo - 1 : maxAmmo`) for visual parity. No damage, cooldown, XP, kills, noise, or enemy state changes.
- Healing via a health station preserves `+25`, capped by `player.healCap`. Do not enforce `maxHealth` yet; that is an existing divergence to resolve in Stage 2.
- `R` remains turn-right. Do not implement the old game-over restart hint.

## 3. World runtime and IDs

Keep the existing deterministic IDs from `createWorldRuntimeFromMap`:

- `door_${tile.x}_${tile.y}`
- `prop_${propType}_${tile.x}_${tile.y}_${idx}`
- `enemy_${archetypeId}_${idx}`
- `keycard_${color}_${tile.x}_${tile.y}`

IDs are floor/seed scoped. `idx` is the source-array index, so renderer iteration order must remain unchanged in Stage 1.

Three.js objects are bindings, not state. `BuiltSectorScene.enemyMeshes`, `healthStations`, and `exitPosition` remain render-side views. Stage 1 does not add ID maps to `BuiltSectorScene`; Stage 2 should add `Map<EntityId, THREE.Object3D>` bindings populated during `buildSectorGeometry`, with raycast resolution walking parents to `userData.id`.

## 4. Rendering-independent constants

Create `src/engine/worldConstants.ts` containing only plain constants:

- `TILE_SIZE = 2.6`
- `WALL_HEIGHT = 3.2`

`sectorBuilder.ts` imports these and re-exports them for compatibility. `gameState.ts` and `RetroSectorViewport.tsx` import directly from `worldConstants.ts`. Values and tile-center math (`world = tile * TILE_SIZE`) must not change.

## 5. State transitions

| Action | State effect | Render effect |
| --- | --- | --- |
| Initial mount | `createInitialGameState(790195, 3)` | Existing floor-3 scene; no visual/default change. |
| Generate / Random seed | **New run at current floor**: regenerate map/world; reset run stats, player vitals, weapon, ammo, keys, skills, xp, position, view angles, prompt; keep UI prefs and floor choice. | Rebuild scene once; reset camera position/orbit target as today; keep audio call. |
| Floor button / exit elevator | **Floor transition**: same seed, new floor; rebuild map/world; reset player position and prompt; preserve all player stats, weapon, ammo, keys and progression; preserve yaw/pitch. Floor wraps `4 -> 1`. | Rebuild scene once; keep camera mode/orbit settings; play elevator audio in the handler. |
| Weapon switch | `activeWeapon = slot`; selected weapon ammo set to max (compat behavior). | Swap viewmodel only; no renderer recreation. |
| Fire | Ammo consumed from `player.ammoByWeapon[activeWeapon]`; no other gameplay mutation. | Existing recoil/muzzle/raycast hit flash unchanged. |
| `[E]` at station | `player.health = min(player.healCap, health + 25)`. | Existing audio; HUD snapshot refresh. |
| `[E]` at exit | Advance floor per table above. | Existing audio; HUD snapshot refresh. |

## 6. Simulation vs rendering responsibilities

Authoritative/simulation (plain data, no THREE):

- movement resolution into `player.pos` using the existing 4-corner tile test and `isWalkableTile`
- yaw/pitch updates
- weapon/ammo/heal/floor/new-seed reducers
- nearby-prompt computation

Rendering-only (`engineRef`, closures, Three.js):

- `THREE.Vector3` caches, camera damping, bob/recoil, orbit angles, raycaster, lights, weapon model, built scene, textures, minimap canvas drawing, input key map
- `engineRef.playerPos` is a derived render cache; sync it from `player.pos` each frame and after movement. Do not let it become an independent source of truth.

Keep `drawMinimap` and `rebuildSceneSector` stable (`useCallback` with stable deps). Never put gameplay state in the renderer init effect dependency array.

## 7. Event and update flow

Discrete actions (keydown, click, form submit):

1. Validate input in the handler.
2. Call a pure helper from `gameState.ts` that mutates `gameRef.current`.
3. Trigger audio in the handler (never inside a React state updater).
4. Bump `uiVersion` so React re-reads the authoritative state and refreshes the HUD snapshot.

Per-frame loop:

1. Read `gameRef.current`; compute `dt` from the existing clock.
2. Resolve movement/yaw/pitch into `player.pos/yaw/pitch`; sync render cache.
3. Update camera, weapon, orbit, enemy bob and muzzle effects as today.
4. Compute `ui.nearbyPrompt` and update the prompt DOM node imperatively (equality guarded); no `setState` inside the loop.
5. Draw minimap from `state.map` and `player.pos` at the existing 0.12 s cadence.
6. Render and schedule the next frame exactly as today.

Do not add a second state store or mutating `useState` object. Do not add React state to the per-frame path.

## 8. Stage 1 file set

Expected modifications:

- `src/engine/worldConstants.ts` (new)
- `src/engine/gameState.ts` (constants import; add `healCap` and minimal transition/action helpers)
- `src/engine/sectorBuilder.ts` (use/re-export extracted constants only)
- `src/components/RetroSectorViewport.tsx` (wire GameState, remove duplicated gameplay state, imperative prompt)
- `docs/KYIV95_STAGE1_CONTRACT.md` (this contract)

Explicitly untouched: renderer setup, procedural generator behavior, texture factory, audio synthesis, CSS, App tab structure, native C++ code.

## 9. Verification and acceptance

Required commands: `npm ci`, `npm run lint`, `npm run build`.

Acceptance checks:

- First frame remains `FLR 03` / CorpSec Hub, health 100, armor 75, ammo 28/28.
- Walkthrough and Cutaway Orbit controls, WASD, drag look, collision, minimap, seed controls and floor buttons still work.
- Generate/Random refreshes the run; floor transitions preserve player progression.
- No React state update occurs inside `tick`.
- No enemy AI, damage, kills, XP, doors, keycards, pickups, reload or pause behavior is added.
