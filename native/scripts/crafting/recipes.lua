-- KYIV-95 Workbench Crafting Blueprints (Lua 5.4)
-- Supports weapon customization mods, tactical stims, and RG-95 upgrades.

RECIPES = {
    {
        id = "craft_choke_barrel",
        name = "Reinforced Choke Barrel",
        outputItemId = "mod_choke_barrel",
        outputQuantity = 1,
        requiredEngineering = 1,
        ingredients = {
            { itemId = "mat_scrap", quantity = 3 },
            { itemId = "mat_polymer", quantity = 1 }
        }
    },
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
    },
    {
        id = "craft_holo_optic",
        name = "CorpSec Holo-Sight",
        outputItemId = "mod_holo_optic",
        outputQuantity = 1,
        requiredEngineering = 2,
        ingredients = {
            { itemId = "mat_polymer", quantity = 2 },
            { itemId = "mat_capacitor", quantity = 1 }
        }
    },
    {
        id = "craft_stimpack",
        name = "Field Tactical Stimpack",
        outputItemId = "consumable_stim",
        outputQuantity = 2,
        requiredEngineering = 1,
        ingredients = {
            { itemId = "mat_polymer", quantity = 1 },
            { itemId = "mat_scrap", quantity = 1 }
        }
    }
}
