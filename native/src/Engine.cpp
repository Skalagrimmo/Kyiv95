#include "kyiv95/Engine.hpp"

namespace kyiv95 {

GameEngine::GameEngine() {
    registerCoreItems();
    syncDerivedStats();
}

void GameEngine::registerCoreItems() {
    inventory_.registerItem({
        "weapon_shotgun_79", "79-ODSHBr Double-Barrel Shotgun",
        ItemCategory::WEAPON, 3.8f, 1, 0, 0, KeycardColor::NONE,
        WeaponStats{14.0f, 1.3f, 7.5f, 6, 2, DamageType::KINETIC}, std::nullopt
    });
    inventory_.registerItem({
        "weapon_m16", "M16 Tactical Carbine",
        ItemCategory::WEAPON, 3.4f, 1, 0, 0, KeycardColor::NONE,
        WeaponStats{22.0f, 8.5f, 2.2f, 1, 30, DamageType::KINETIC}, std::nullopt
    });
    inventory_.registerItem({
        "weapon_rg95", "RG-95 High-Voltage Railgun",
        ItemCategory::WEAPON, 5.5f, 1, 0, 0, KeycardColor::NONE,
        WeaponStats{78.0f, 0.85f, 0.4f, 1, 8, DamageType::HIGH_VOLTAGE}, std::nullopt
    });

    inventory_.registerItem({
        "mod_choke_barrel", "Reinforced Choke Barrel",
        ItemCategory::WEAPON_MOD, 0.4f, 5, 0, 0, KeycardColor::NONE,
        std::nullopt, WeaponMod{"mod_choke_barrel", "Reinforced Choke Barrel", ModSlot::BARREL, 4.0f, 1.12f, 0.70f, 1.0f, std::nullopt}
    });
    inventory_.registerItem({
        "mod_arc_coil", "High-Voltage Arc Capacitor",
        ItemCategory::WEAPON_MOD, 0.6f, 5, 0, 0, KeycardColor::NONE,
        std::nullopt, WeaponMod{"mod_arc_coil", "High-Voltage Arc Capacitor", ModSlot::ENERGY_CORE, 12.0f, 1.25f, 0.90f, 1.0f, DamageType::HIGH_VOLTAGE}
    });
    inventory_.registerItem({
        "mod_holo_optic", "CorpSec Holo-Sight",
        ItemCategory::WEAPON_MOD, 0.25f, 5, 0, 0, KeycardColor::NONE,
        std::nullopt, WeaponMod{"mod_holo_optic", "CorpSec Holo-Sight", ModSlot::OPTIC, 0.0f, 1.05f, 0.65f, 1.0f, std::nullopt}
    });

    inventory_.registerItem({"mat_scrap", "Industrial Scrap Metal", ItemCategory::MATERIAL, 0.2f, 99});
    inventory_.registerItem({"mat_capacitor", "High-Voltage Capacitor", ItemCategory::MATERIAL, 0.3f, 50});
    inventory_.registerItem({"mat_polymer", "CorpSec Polymer Plate", ItemCategory::MATERIAL, 0.25f, 50});
    inventory_.registerItem({"consumable_stim", "Tactical Stimpack", ItemCategory::CONSUMABLE, 0.2f, 10, 35, 0});
    inventory_.registerItem({"keycard_blue", "CorpSec Blue Clearance Card", ItemCategory::KEYCARD, 0.05f, 1, 0, 0, KeycardColor::BLUE});
    inventory_.registerItem({"keycard_yellow", "Server_7 Yellow Clearance Card", ItemCategory::KEYCARD, 0.05f, 1, 0, 0, KeycardColor::YELLOW});
    inventory_.registerItem({"keycard_red", "Skybridge Red Clearance Card", ItemCategory::KEYCARD, 0.05f, 1, 0, 0, KeycardColor::RED});
}

Result<void> GameEngine::loadGameData(const std::string& scriptsRootDir) {
    auto r1 = lua_.executeFile(scriptsRootDir + "/crafting/recipes.lua");
    if (!r1.ok) return r1;
    auto c1 = crafting_.loadRecipesFromLua(lua_);
    if (!c1.ok) return Result<void>::failure(c1.error);

    auto r2 = lua_.executeFile(scriptsRootDir + "/entities/enemies.lua");
    if (!r2.ok) return r2;
    auto c2 = combat_.loadArchetypesFromLua(lua_);
    if (!c2.ok) return Result<void>::failure(c2.error);

    auto r3 = lua_.executeFile(scriptsRootDir + "/quests/kyiv_main.lua");
    if (!r3.ok) return r3;
    auto c3 = quests_.loadQuestsFromLua(lua_);
    if (!c3.ok) return Result<void>::failure(c3.error);
    auto c4 = quests_.loadDialoguesFromLua(lua_);
    if (!c4.ok) return Result<void>::failure(c4.error);

    return Result<void>::success();
}

Result<SectorMap> GameEngine::enterFloor(uint64_t seed, int32_t floorNumber) {
    SectorConfig cfg;
    cfg.seed = seed;
    cfg.floorNumber = floorNumber;
    auto mapRes = procGen_.generate(cfg);
    if (!mapRes.ok) return mapRes;

    currentSector_ = mapRes.value;
    activeEnemies_.clear();
    for (const auto& sp : currentSector_.enemySpawns) {
        activeEnemies_.push_back(combat_.spawnEnemy(
            sp.archetypeId,
            Vec3f{static_cast<float>(sp.tile.x), 0.0f, static_cast<float>(sp.tile.y)}
        ));
    }
    player_.position = Vec3f{
        static_cast<float>(currentSector_.entrySpawn.x),
        0.0f,
        static_cast<float>(currentSector_.entrySpawn.y)
    };
    return Result<SectorMap>::success(currentSector_);
}

void GameEngine::syncDerivedStats() {
    DerivedStats ds = progression_.computeDerivedStats();
    player_.maxHp = ds.maxHealth;
    player_.maxArmor = ds.maxArmor;
    player_.hp = std::min(player_.hp, player_.maxHp);
    player_.armor = std::min(player_.armor, player_.maxArmor);
    inventory_.setBonusWeightKg(static_cast<float>(ds.carryWeightBonus));
}

} // namespace kyiv95
