# KYIV-95 Engine Architecture

## Overview

**KYIV-95** is a modular **C++20** and **Lua 5.4** retro first-person shooter RPG engine set inside a brutalist Neo-Kyiv industrial cyberpunk complex controlled by CorpSec. Every gameplay domain is isolated behind explicit value-type headers and clean interfaces so systems can be tested independently, extended by designers via Lua scripts, and compiled cross-platform across Linux, macOS, and Windows.

## System Topology

```text
┌──────────────────────────────────────────────────────────────────────┐
│                       GameEngine Facade (Engine.hpp)                 │
│     Coordinates initialization, floor transitions, & stat syncing    │
└───────┬───────────────┬──────────────┬───────────────┬───────────────┘
        │               │              │               │
        ▼               ▼              ▼               ▼
┌──────────────┐ ┌──────────────┐ ┌───────────┐ ┌──────────────────────┐
│ ProcGen      │ │ Skills       │ │ Quests    │ │ Crafting & Inventory │
│ (ProcGen.hpp)│ │ (Skills.hpp) │ │(Quests.h) │ │ (Crafting/Inventory) │
└──────┬───────┘ └──────┬───────┘ └─────┬─────┘ └──────────┬───────────┘
       │                │               │                  │
       └────────────────┴───────┬───────┴──────────────────┘
                                │
                                ▼
                     ┌─────────────────────┐
                     │ CombatSystem        │
                     │ (Combat.hpp)        │
                     └──────────┬──────────┘
                                │
                                ▼
                     ┌─────────────────────┐
                     │ LuaBridge           │
                     │ (IScriptRuntime)    │
                     └─────────────────────┘
```

## Core Modules

### 1. `LuaBridge` (`include/kyiv95/LuaBridge.hpp`, `src/LuaBridge.cpp`)
- Defines `IScriptRuntime` and `LuaValue` (a safe `std::variant` supporting `nil`, `bool`, `double`, `std::string`, and nested `LuaTable` maps).
- Supports two compilation modes:
  - **System Lua 5.4 C API (`-DKYIV95_USE_SYSTEM_LUA=1`)**: Full Lua 5.4 runtime with standard libraries and upvalue-bound C++ closures.
  - **Embedded C++20 Lua VM (Default Zero-Dep)**: Lightweight recursive-descent parser/evaluator for Lua tables, expressions, comments, and host callbacks so builds and unit tests run anywhere with only a C++20 compiler.

### 2. `ProcGen` (`include/kyiv95/ProcGen.hpp`, `src/ProcGen.cpp`)
- Generates deterministic, multi-floor industrial layouts from a 64-bit `SplitMix64` seed (`DeterministicRng`).
- Maps vertical floor numbers (`FLR 01`–`FLR 04`) to distinct Neo-Kyiv biomes:
  - `FLR 01` (`SEWER_PIPES`): Concrete drainage tunnels, mutant sewer stalkers, maintenance rooms.
  - `FLR 02` (`TOXIC_REACTOR`): Chemical vats (`TOXIC_POOL`), steam corridors, hard-hat mutant workers, Blue keycard gates.
  - `FLR 03` (`CORPSEC_HUB`): CorpSec blast-door checkpoints, `SERVER_7` terminal halls, armory vaults, Yellow keycard gates.
  - `FLR 04` (`SKYBRIDGE_ROOF`): Brutalist Kyiv rooftop catwalks (`CATWALK`), Heavy Security Mechs, Red keycard extraction elevator.
- Guarantees traversability via Breadth-First Search (`SectorMap::verifyConnectivity()`) from `entrySpawn` to `exitElevator`.

### 3. `Skills` (`include/kyiv95/Skills.hpp`, `src/Skills.cpp`)
- Tracks five core RPG attributes (`Ballistics`, `Engineering`, `BioResistance`, `Netrunning`, `Mobility`), quadratic XP scaling (`100 * level^2`), attribute points, and a dependency-checked Perk DAG.
- Computes derived gameplay modifiers (`DerivedStats`) including damage multiplier, crit chance, crafting material discount, toxic acid mitigation, carry weight bonus, and sprint velocity.

### 4. `Inventory` & `Crafting` (`Inventory.hpp`, `Crafting.hpp`)
- Slot-capped (`maxSlots`) and weight-capped (`maxWeightKg + bonusWeightKg`) container supporting stackable consumables/materials, unique weapon instances, and clearance keycards (`BLUE`, `YELLOW`, `RED`).
- Weapon customization uses 4 mod sockets (`BARREL`, `RECEIVER`, `OPTIC`, `ENERGY_CORE`). `Inventory::effectiveWeaponStats()` dynamically folds all attached `WeaponMod` modifiers into base damage, spread, fire rate, and damage type (e.g., converting an M16 to `HIGH_VOLTAGE` via an Arc Capacitor).
- `CraftingSystem` loads blueprints from Lua `RECIPES`, enforces Engineering rank gates, applies perk discounts, and supports item dismantling.

### 5. `Quests` (`include/kyiv95/Quests.hpp`, `src/Quests.cpp`)
- Loads `QUESTS` and branching `DIALOGUES` trees from Lua.
- Evaluates dialogue choice availability against player skill ranks, inventory items (e.g., Blue Keycard), and active quest stages, applying rewards atomically upon selection.

### 6. `Combat` (`include/kyiv95/Combat.hpp`, `src/Combat.cpp`)
- Loads `ENEMIES` from Lua and models armor absorption, `HIGH_VOLTAGE` 60% armor penetration against CorpSec Heavy Mechs, `TOXIC_ACID` mitigation via `BioResistance`, and frame-rate-independent enemy AI windup telegraphs (`PATROL -> WINDUP -> ATTACK`).
