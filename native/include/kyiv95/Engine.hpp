#pragma once

/**
 * @file Engine.hpp
 * @brief Top-level modular GameEngine facade coordinating C++ subsystems and Lua 5.4 scripts.
 */

#include "Combat.hpp"
#include "Crafting.hpp"
#include "Inventory.hpp"
#include "LuaBridge.hpp"
#include "ProcGen.hpp"
#include "Quests.hpp"
#include "Skills.hpp"

#include <memory>
#include <string>

namespace kyiv95 {

class GameEngine {
public:
    GameEngine();

    /**
     * @brief Initializes Lua scripts (quests, crafting, enemies) from a script directory.
     */
    Result<void> loadGameData(const std::string& scriptsRootDir);

    /**
     * @brief Generates or transitions via Freight Elevator to a specified Neo-Kyiv floor.
     */
    Result<SectorMap> enterFloor(uint64_t seed, int32_t floorNumber);

    /**
     * @brief Synchronizes derived stat bonuses (carry weight, max HP/armor) from CharacterProgression.
     */
    void syncDerivedStats();

    LuaBridge& lua() noexcept { return lua_; }
    const LuaBridge& lua() const noexcept { return lua_; }
    SectorGenerator& procGen() noexcept { return procGen_; }
    CharacterProgression& progression() noexcept { return progression_; }
    Inventory& inventory() noexcept { return inventory_; }
    CraftingSystem& crafting() noexcept { return crafting_; }
    QuestSystem& quests() noexcept { return quests_; }
    CombatSystem& combat() noexcept { return combat_; }
    PlayerVitals& player() noexcept { return player_; }
    const SectorMap& currentSector() const noexcept { return currentSector_; }
    const std::vector<EnemyEntity>& activeEnemies() const noexcept { return activeEnemies_; }

private:
    LuaBridge lua_;
    SectorGenerator procGen_;
    CharacterProgression progression_;
    Inventory inventory_;
    CraftingSystem crafting_;
    QuestSystem quests_;
    CombatSystem combat_;
    PlayerVitals player_;
    SectorMap currentSector_;
    std::vector<EnemyEntity> activeEnemies_;

    void registerCoreItems();
};

} // namespace kyiv95
