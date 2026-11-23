#pragma once

/**
 * @file Skills.hpp
 * @brief Deep skill-based RPG progression system: attributes, XP scaling, and perk DAG.
 */

#include "Types.hpp"

#include <map>
#include <string>
#include <vector>

namespace kyiv95 {

struct PerkDefinition {
    std::string id;
    std::string name;
    std::string description;
    SkillAttribute requiredAttribute{SkillAttribute::BALLISTICS};
    int32_t requiredRank{2};
    std::string prerequisitePerkId{};
    float damageBonusPct{0.0f};
    float critChanceBonus{0.0f};
    float craftingCostReductionPct{0.0f};
    float toxicResistancePct{0.0f};
    float hackSpeedBonusPct{0.0f};
    float moveSpeedBonusPct{0.0f};
};

struct DerivedStats {
    int32_t maxHealth{100};
    int32_t maxArmor{75};
    float damageMultiplier{1.0f};
    float critChance{0.05f};
    float craftingDiscount{0.0f};
    float toxicMitigation{0.0f};
    float moveSpeedMultiplier{1.0f};
    int32_t carryWeightBonus{0};
};

/**
 * @brief Tracks player level, XP, core attributes, unlocked perks, and derived combat/crafting modifiers.
 */
class CharacterProgression {
public:
    CharacterProgression();

    void registerPerk(PerkDefinition perk);
    int32_t addExperience(int32_t xp);
    Result<void> upgradeAttribute(SkillAttribute attr);
    Result<void> unlockPerk(const std::string& perkId);

    int32_t level() const noexcept { return level_; }
    int32_t experience() const noexcept { return xp_; }
    int32_t xpForNextLevel() const noexcept;
    int32_t availableAttributePoints() const noexcept { return attrPoints_; }
    int32_t availablePerkPoints() const noexcept { return perkPoints_; }

    int32_t getAttribute(SkillAttribute attr) const noexcept;
    bool hasPerk(const std::string& perkId) const;
    bool meetsSkillCheck(SkillAttribute attr, int32_t minRank) const noexcept;
    DerivedStats computeDerivedStats() const;

    const std::map<std::string, PerkDefinition>& registeredPerks() const noexcept { return perkCatalog_; }
    const std::vector<std::string>& unlockedPerks() const noexcept { return unlockedPerks_; }

private:
    int32_t level_{1};
    int32_t xp_{0};
    int32_t attrPoints_{3};
    int32_t perkPoints_{1};
    std::map<SkillAttribute, int32_t> attributes_;
    std::map<std::string, PerkDefinition> perkCatalog_;
    std::vector<std::string> unlockedPerks_;

    void registerDefaultPerks();
};

} // namespace kyiv95
