# KYIV-95 Lua 5.4 Scripting & Modding Reference

KYIV-95 exposes declarative tables and host callbacks so narrative designers and modders can add quests, branching NPC/terminal conversations, crafting blueprints, enemy archetypes, and sector biome definitions without recompiling C++ code.

## Script Load Order

`GameEngine::loadGameData(scriptsRootDir)` loads scripts in the following sequence:
1. `crafting/recipes.lua` -> Populates `CraftingSystem` from global `RECIPES`
2. `entities/enemies.lua` -> Populates `CombatSystem` from global `ENEMIES`
3. `quests/kyiv_main.lua` -> Populates `QuestSystem` from globals `QUESTS` and `DIALOGUES`
4. `world/sectors.lua` -> Optional biome lighting & hazard overrides from `SECTORS`

---

## 1. Quests & Branching Dialogues (`quests/kyiv_main.lua`)

### `QUESTS` Schema
```lua
QUESTS = {
    {
        id = "server_7_breach",          -- Unique quest identifier
        title = "Breach Server_7 Core",  -- Display title
        faction = "kyiv_resistance",     -- Faction receiving reputation on completion
        completionXp = 220,              -- XP awarded on completeQuest()
        stages = {
            { stage = 1, description = "Infiltrate CorpSec Checkpoint on FLR 03." },
            { stage = 2, description = "Decrypt SERVER_7 // ERROR terminal." }
        }
    }
}
```

### `DIALOGUES` Schema
Each key in `DIALOGUES` is a `treeId` containing an array of `DialogueNode` tables:
```lua
DIALOGUES = {
    corpsec_terminal = {
        {
            id = "root",
            speaker = "SERVER_7 // CORPSEC TERMINAL",
            text = "DANGER // HIGH VOLTAGE. Enter override sequence.",
            choices = {
                {
                    label = "[Netrunning 3] Inject Resistance rootkit",
                    next = "override_success", -- "" ends conversation
                    requires = { skill = "Netrunning", rank = 3 },
                    grantQuest = "server_7_breach",
                    advanceStage = 2,
                    giveItem = "keycard_red",
                    factionDelta = 15,
                    xp = 90
                }
            }
        }
    }
}
```

### Supported `requires` Predicates
| Field | Type | Description |
| --- | --- | --- |
| `skill` | `string` | `"Ballistics"`, `"Engineering"`, `"BioResistance"`, `"Netrunning"`, or `"Mobility"` |
| `rank` | `number` | Minimum attribute rank required (`1..10`) |
| `item` | `string` | Item ID that must exist in player `Inventory` (`count >= 1`) |
| `quest` | `string` | Quest ID that must be active or completed |
| `stage` | `number` | Minimum quest stage required |

---

## 2. Crafting Blueprints (`crafting/recipes.lua`)

```lua
RECIPES = {
    {
        id = "craft_arc_coil",
        name = "High-Voltage Arc Capacitor",
        outputItemId = "mod_arc_coil",
        outputQuantity = 1,
        requiredEngineering = 2,
        ingredients = {
            { itemId = "mat_capacitor", quantity = 2 },
            { itemId = "mat_scrap", quantity = 2 }
        }
    }
}
```
Note: Material quantities are automatically discounted by `CharacterProgression::computeDerivedStats().craftingDiscount` (floored, minimum `1` unit per ingredient).

---

## 3. Enemy Archetypes (`entities/enemies.lua`)

```lua
ENEMIES = {
    {
        id = "heavy_mech",
        name = "CorpSec Heavy Minigun Mech",
        maxHp = 240,
        armor = 90,
        baseDamage = 28,
        damageType = "KINETIC", -- KINETIC | HIGH_VOLTAGE | TOXIC_ACID | EXPLOSIVE
        windupSeconds = 0.70,   -- Telegraph duration before shot fires
        attackRange = 22.0,
        xpReward = 210,
        lootItemId = "mat_capacitor"
    }
}
```

---

## 4. Registering C++ Host Callbacks

```cpp
engine.lua().registerFunction("grantBonusXp", [&](const std::vector<kyiv95::LuaValue>& args) {
    int32_t xp = args.empty() ? 0 : args[0].asInt();
    int32_t levels = engine.progression().addExperience(xp);
    return kyiv95::LuaValue(levels);
});
```
