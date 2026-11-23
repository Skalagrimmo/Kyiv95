#pragma once

/**
 * @file Combat.hpp
 * @brief FPS combat simulation: ballistics, armor mitigation, toxic hazards, and enemy AI telegraphs.
 */

#include "Inventory.hpp"
#include "LuaBridge.hpp"
#include "Skills.hpp"
#include "Types.hpp"

#include <map>
#include <string>
#include <vector>

namespace kyiv95 {

enum class EnemyAIState : uint8_t {
    PATROL = 0,
    ALERT = 1,
    WINDUP = 2,
    ATTACK = 3,
    STUNNED = 4,
    DEAD = 5
};

struct EnemyArchetype {
    std::string id;
    std::string name;
    int32_t maxHp{60};
    int32_t armor{0};
    float baseDamage{12.0f};
    DamageType attackType{DamageType::KINETIC};
    float windupSeconds{0.45f};
    float attackRange{12.0f};
    int32_t xpReward{50};
    std::string lootItemId{};
};

struct EnemyEntity {
    uint64_t entityId{0};
    std::string archetypeId;
    Vec3f position{};
    int32_t hp{60};
    int32_t armor{0};
    EnemyAIState aiState{EnemyAIState::PATROL};
    float stateTimer{0.0f};
};

struct PlayerVitals {
    int32_t hp{100};
    int32_t maxHp{100};
    int32_t armor{50};
    int32_t maxArmor{75};
    Vec3f position{};
    float hitstopTimer{0.0f};
};

struct DamageOutcome {
    int32_t finalDamage{0};
    bool criticalHit{false};
    bool targetKilled{false};
    int32_t xpAwarded{0};
};

class CombatSystem {
public:
    void registerArchetype(EnemyArchetype arch);
    Result<size_t> loadArchetypesFromLua(const IScriptRuntime& lua);

    EnemyEntity spawnEnemy(const std::string& archetypeId, Vec3f pos);

    /**
     * @brief Resolves player attack against an enemy using equipped weapon stats, mods, and Ballistics perks.
     */
    DamageOutcome resolvePlayerShot(
        const WeaponStats& weapon,
        const CharacterProgression& progression,
        EnemyEntity& target,
        bool isHeadshot,
        DeterministicRng& rng
    ) const;

    /**
     * @brief Applies incoming damage or environmental toxic hazard to the player with armor & BioResistance mitigation.
     */
    int32_t applyDamageToPlayer(
        PlayerVitals& player,
        float rawDamage,
        DamageType type,
        const CharacterProgression& progression
    ) const;

    /**
     * @brief Advances enemy AI windup/attack cycle toward player and returns damage dealt this tick.
     */
    int32_t stepEnemyAI(
        EnemyEntity& enemy,
        PlayerVitals& player,
        const CharacterProgression& progression,
        float dt
    ) const;

    /**
     * @brief Uses a Health Station or consumable medkit to restore vitals.
     */
    int32_t healPlayer(PlayerVitals& player, int32_t amount) const;

    const std::map<std::string, EnemyArchetype>& archetypes() const noexcept { return archetypes_; }

private:
    uint64_t nextEntityId_{1};
    std::map<std::string, EnemyArchetype> archetypes_;
};

} // namespace kyiv95
