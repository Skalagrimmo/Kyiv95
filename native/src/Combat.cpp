#include "kyiv95/Combat.hpp"

#include <algorithm>
#include <cmath>

namespace kyiv95 {

void CombatSystem::registerArchetype(EnemyArchetype arch) {
    archetypes_[arch.id] = std::move(arch);
}

Result<size_t> CombatSystem::loadArchetypesFromLua(const IScriptRuntime& lua) {
    LuaValue root = lua.getGlobal("ENEMIES");
    if (!root.isTable()) {
        return Result<size_t>::failure("Global Lua table ENEMIES not found");
    }

    size_t loaded = 0;
    for (const auto& val : root.asArray()) {
        EnemyArchetype arch;
        arch.id = val.getField("id").asString();
        arch.name = val.getField("name").asString();
        arch.maxHp = std::max(1, val.getField("maxHp").asInt(60));
        arch.armor = std::max(0, val.getField("armor").asInt(0));
        arch.baseDamage = static_cast<float>(val.getField("baseDamage").asNumber(12.0));
        arch.windupSeconds = static_cast<float>(val.getField("windupSeconds").asNumber(0.45));
        arch.attackRange = static_cast<float>(val.getField("attackRange").asNumber(12.0));
        arch.xpReward = val.getField("xpReward").asInt(50);
        arch.lootItemId = val.getField("lootItemId").asString();

        std::string dmgStr = val.getField("damageType").asString("KINETIC");
        if (dmgStr == "HIGH_VOLTAGE") arch.attackType = DamageType::HIGH_VOLTAGE;
        else if (dmgStr == "TOXIC_ACID") arch.attackType = DamageType::TOXIC_ACID;
        else if (dmgStr == "EXPLOSIVE") arch.attackType = DamageType::EXPLOSIVE;
        else arch.attackType = DamageType::KINETIC;

        if (!arch.id.empty()) {
            registerArchetype(std::move(arch));
            ++loaded;
        }
    }
    return Result<size_t>::success(loaded);
}

EnemyEntity CombatSystem::spawnEnemy(const std::string& archetypeId, Vec3f pos) {
    EnemyEntity entity;
    entity.entityId = nextEntityId_++;
    entity.archetypeId = archetypeId;
    entity.position = pos;
    auto it = archetypes_.find(archetypeId);
    if (it != archetypes_.end()) {
        entity.hp = it->second.maxHp;
        entity.armor = it->second.armor;
    }
    return entity;
}

DamageOutcome CombatSystem::resolvePlayerShot(
    const WeaponStats& weapon,
    const CharacterProgression& progression,
    EnemyEntity& target,
    bool isHeadshot,
    DeterministicRng& rng
) const {
    DamageOutcome outcome;
    if (target.aiState == EnemyAIState::DEAD || target.hp <= 0) {
        return outcome;
    }

    const DerivedStats stats = progression.computeDerivedStats();
    float raw = weapon.baseDamage * static_cast<float>(std::max(1, weapon.pellets)) * stats.damageMultiplier;

    const bool crit = isHeadshot || rng.chance(stats.critChance);
    if (crit) {
        raw *= isHeadshot ? 1.75f : 1.50f;
    }

    // High voltage bypasses half of enemy armor
    float effectiveArmor = static_cast<float>(target.armor);
    if (weapon.damageType == DamageType::HIGH_VOLTAGE) {
        effectiveArmor *= 0.40f;
    }

    const float armorReduction = effectiveArmor / (effectiveArmor + 40.0f);
    int32_t finalDamage = std::max(1, static_cast<int32_t>(std::round(raw * (1.0f - armorReduction))));

    target.hp = std::max(0, target.hp - finalDamage);
    if (target.armor > 0) {
        target.armor = std::max(0, target.armor - std::max(1, finalDamage / 4));
    }

    outcome.finalDamage = finalDamage;
    outcome.criticalHit = crit;

    if (target.hp == 0) {
        target.aiState = EnemyAIState::DEAD;
        outcome.targetKilled = true;
        auto it = archetypes_.find(target.archetypeId);
        outcome.xpAwarded = (it != archetypes_.end()) ? it->second.xpReward : 50;
    } else if (target.aiState == EnemyAIState::PATROL) {
        target.aiState = EnemyAIState::ALERT;
    }

    return outcome;
}

int32_t CombatSystem::applyDamageToPlayer(
    PlayerVitals& player,
    float rawDamage,
    DamageType type,
    const CharacterProgression& progression
) const {
    const DerivedStats stats = progression.computeDerivedStats();
    float dmg = std::max(0.0f, rawDamage);

    if (type == DamageType::TOXIC_ACID) {
        dmg *= (1.0f - stats.toxicMitigation);
    }

    // Armor absorbs 60% of non-toxic damage up to available armor points
    int32_t absorbed = 0;
    if (type != DamageType::TOXIC_ACID && player.armor > 0) {
        int32_t desiredAbsorb = static_cast<int32_t>(std::round(dmg * 0.60f));
        absorbed = std::min(player.armor, desiredAbsorb);
        player.armor -= absorbed;
        dmg -= static_cast<float>(absorbed);
    }

    const int32_t hpLoss = std::max(1, static_cast<int32_t>(std::round(dmg)));
    player.hp = std::max(0, player.hp - hpLoss);
    return hpLoss;
}

int32_t CombatSystem::stepEnemyAI(
    EnemyEntity& enemy,
    PlayerVitals& player,
    const CharacterProgression& progression,
    float dt
) const {
    if (enemy.aiState == EnemyAIState::DEAD || enemy.hp <= 0) return 0;

    auto it = archetypes_.find(enemy.archetypeId);
    if (it == archetypes_.end()) return 0;
    const EnemyArchetype& arch = it->second;

    const float dx = player.position.x - enemy.position.x;
    const float dz = player.position.z - enemy.position.z;
    const float dist = std::sqrt(dx * dx + dz * dz);

    if (enemy.aiState == EnemyAIState::PATROL) {
        if (dist <= arch.attackRange) {
            enemy.aiState = EnemyAIState::WINDUP;
            enemy.stateTimer = arch.windupSeconds;
        }
        return 0;
    }

    if (enemy.aiState == EnemyAIState::ALERT) {
        if (dist <= arch.attackRange) {
            enemy.aiState = EnemyAIState::WINDUP;
            enemy.stateTimer = arch.windupSeconds;
        }
        return 0;
    }

    if (enemy.aiState == EnemyAIState::WINDUP) {
        enemy.stateTimer -= dt;
        if (enemy.stateTimer <= 0.0f) {
            enemy.aiState = EnemyAIState::ATTACK;
            const int32_t dealt = applyDamageToPlayer(player, arch.baseDamage, arch.attackType, progression);
            enemy.aiState = EnemyAIState::WINDUP;
            enemy.stateTimer = arch.windupSeconds;
            return dealt;
        }
    }

    return 0;
}

int32_t CombatSystem::healPlayer(PlayerVitals& player, int32_t amount) const {
    if (amount <= 0 || player.hp >= player.maxHp) return 0;
    const int32_t before = player.hp;
    player.hp = std::min(player.maxHp, player.hp + amount);
    return player.hp - before;
}

} // namespace kyiv95
