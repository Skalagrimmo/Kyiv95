# Build & Unit Testing Guide

## 1. Zero-Dependency Build (GNU Make + g++ C++20)

This repository includes a self-contained `Makefile` that compiles the core engine library and unit test runner using `g++ -std=c++20` with strict warnings (`-Wall -Wextra -Wpedantic`) and zero external package dependencies.

```bash
cd native
make test
```

For structured machine-readable JSON test results (used by CI and the KYIV-95 web workbench):
```bash
./build/kyiv95_tests --json
```

---

## 2. Cross-Platform CMake Build (Linux / macOS / Windows)

### Standard Build (Embedded Lua VM)
```bash
cmake -S native -B native/build -DCMAKE_BUILD_TYPE=Release
cmake --build native/build -j
ctest --test-dir native/build --output-on-failure
```

### Linking System Lua 5.4
When Lua 5.4 development headers (`liblua5.4-dev` / `lua` via vcpkg or Homebrew) are installed, enable `KYIV95_USE_SYSTEM_LUA`:
```bash
cmake -S native -B native/build -DKYIV95_USE_SYSTEM_LUA=ON
cmake --build native/build -j
ctest --test-dir native/build --output-on-failure
```

---

## 3. Unit Test Suite Coverage

| Suite | File | Verified Behaviors |
| --- | --- | --- |
| `ProcGen` | `tests/test_procgen.cpp` | Seed determinism, 4-floor biome assignment, BFS path reachability, invalid dimension rejection |
| `SkillProgression` | `tests/test_skills.cpp` | Quadratic XP leveling, multi-level gains, attribute rank & perk prerequisite enforcement, derived multipliers |
| `Inventory` | `tests/test_inventory_crafting.cpp` | Item stacking, weight & slot capacity errors, Red/Yellow/Blue keycard detection |
| `Crafting` | `tests/test_inventory_crafting.cpp` | Lua recipe ingestion, Engineering perk material discounts, mod socket attach/detach, dismantling |
| `LuaBridge` | `tests/test_quests_lua.cpp` | Lua chunk execution, expression math, C++ host function callbacks |
| `QuestsAndDialogue` | `tests/test_quests_lua.cpp` | Skill-gated & item-gated dialogue branches, quest stage transitions, faction reputation & XP awards |
| `Combat` & `EngineIntegration` | `tests/test_combat_engine.cpp` | High-Voltage armor bypass vs Heavy Mech, BioResistance toxic mitigation, AI windup timing, floor transitions |
