#include "kyiv95/Skills.hpp"

#include <algorithm>

namespace kyiv95 {

CharacterProgression::CharacterProgression() {
    attributes_[SkillAttribute::BALLISTICS] = 1;
    attributes_[SkillAttribute::ENGINEERING] = 1;
    attributes_[SkillAttribute::BIO_RESISTANCE] = 1;
    attributes_[SkillAttribute::NETRUNNING] = 1;
    attributes_[SkillAttribute::MOBILITY] = 1;
    registerDefaultPerks();
}

void CharacterProgression::registerDefaultPerks() {
    registerPerk({
        "hollow_point_mastery",
        "Hollow-Point Mastery",
        "+15% kinetic and crit damage with ballistic firearms.",
        SkillAttribute::BALLISTICS, 2, "",
        0.15f, 0.05f, 0.0f, 0.0f, 0.0f, 0.0f
    });
    registerPerk({
        "overcharged_capacitors",
        "Overcharged Capacitors",
        "+20% weapon damage and -20% crafting material requirements.",
        SkillAttribute::ENGINEERING, 2, "",
        0.20f, 0.0f, 0.20f, 0.0f, 0.0f, 0.0f
    });
    registerPerk({
        "rg95_rail_tuning",
        "RG-95 Rail Tuning",
        "Mastery perk: +10% crit chance and +15% total damage.",
        SkillAttribute::ENGINEERING, 3, "overcharged_capacitors",
        0.15f, 0.10f, 0.10f, 0.0f, 0.0f, 0.0f
    });
    registerPerk({
        "rad_scrubber",
        "Rad & Acid Scrubber",
        "+35% mitigation against toxic vat and mutant acid attacks.",
        SkillAttribute::BIO_RESISTANCE, 2, "",
        0.0f, 0.0f, 0.0f, 0.35f, 0.0f, 0.0f
    });
    registerPerk({
        "corpsec_override",
        "CorpSec Override",
        "+25% terminal hack speed and unlocks high-security dialogue roots.",
        SkillAttribute::NETRUNNING, 2, "",
        0.0f, 0.0f, 0.0f, 0.0f, 0.25f, 0.0f
    });
    registerPerk({
        "parkour_rig",
        "Roof Skybridge Rig",
        "+15% sprint and strafe velocity.",
        SkillAttribute::MOBILITY, 2, "",
        0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.15f
    });
}

void CharacterProgression::registerPerk(PerkDefinition perk) {
    perkCatalog_[perk.id] = std::move(perk);
}

int32_t CharacterProgression::xpForNextLevel() const noexcept {
    return 100 * level_ * level_;
}

int32_t CharacterProgression::addExperience(int32_t xp) {
    if (xp <= 0) return 0;
    xp_ += xp;
    int32_t levelsGained = 0;
    while (xp_ >= xpForNextLevel()) {
        xp_ -= xpForNextLevel();
        ++level_;
        ++levelsGained;
        attrPoints_ += 2;
        perkPoints_ += 1;
    }
    return levelsGained;
}

Result<void> CharacterProgression::upgradeAttribute(SkillAttribute attr) {
    if (attrPoints_ <= 0) {
        return Result<void>::failure("No available attribute points");
    }
    auto& rank = attributes_[attr];
    if (rank >= 10) {
        return Result<void>::failure("Attribute already at maximum rank (10)");
    }
    ++rank;
    --attrPoints_;
    return Result<void>::success();
}

Result<void> CharacterProgression::unlockPerk(const std::string& perkId) {
    if (perkPoints_ <= 0) {
        return Result<void>::failure("No available perk points");
    }
    auto it = perkCatalog_.find(perkId);
    if (it == perkCatalog_.end()) {
        return Result<void>::failure("Unknown perk ID: " + perkId);
    }
    if (hasPerk(perkId)) {
        return Result<void>::failure("Perk already unlocked: " + perkId);
    }
    const PerkDefinition& def = it->second;
    if (!meetsSkillCheck(def.requiredAttribute, def.requiredRank)) {
        return Result<void>::failure("Attribute rank too low for perk: " + def.name);
    }
    if (!def.prerequisitePerkId.empty() && !hasPerk(def.prerequisitePerkId)) {
        return Result<void>::failure("Missing prerequisite perk: " + def.prerequisitePerkId);
    }
    unlockedPerks_.push_back(perkId);
    --perkPoints_;
    return Result<void>::success();
}

int32_t CharacterProgression::getAttribute(SkillAttribute attr) const noexcept {
    auto it = attributes_.find(attr);
    return it == attributes_.end() ? 0 : it->second;
}

bool CharacterProgression::hasPerk(const std::string& perkId) const {
    return std::find(unlockedPerks_.begin(), unlockedPerks_.end(), perkId) != unlockedPerks_.end();
}

bool CharacterProgression::meetsSkillCheck(SkillAttribute attr, int32_t minRank) const noexcept {
    return getAttribute(attr) >= minRank;
}

DerivedStats CharacterProgression::computeDerivedStats() const {
    DerivedStats stats;
    const int32_t ballistics = getAttribute(SkillAttribute::BALLISTICS);
    const int32_t engineering = getAttribute(SkillAttribute::ENGINEERING);
    const int32_t bio = getAttribute(SkillAttribute::BIO_RESISTANCE);
    const int32_t mobility = getAttribute(SkillAttribute::MOBILITY);

    stats.maxHealth = 100 + (bio - 1) * 15 + (level_ - 1) * 5;
    stats.maxArmor = 75 + (engineering - 1) * 10;
    stats.damageMultiplier = 1.0f + static_cast<float>(ballistics - 1) * 0.06f;
    stats.critChance = 0.05f + static_cast<float>(ballistics - 1) * 0.02f;
    stats.toxicMitigation = std::min(0.80f, static_cast<float>(bio - 1) * 0.07f);
    stats.moveSpeedMultiplier = 1.0f + static_cast<float>(mobility - 1) * 0.04f;
    stats.carryWeightBonus = (bio - 1) * 3 + (engineering - 1) * 2;

    for (const auto& pid : unlockedPerks_) {
        auto it = perkCatalog_.find(pid);
        if (it == perkCatalog_.end()) continue;
        const auto& perk = it->second;
        stats.damageMultiplier += perk.damageBonusPct;
        stats.critChance = std::min(0.75f, stats.critChance + perk.critChanceBonus);
        stats.craftingDiscount = std::min(0.50f, stats.craftingDiscount + perk.craftingCostReductionPct);
        stats.toxicMitigation = std::min(0.85f, stats.toxicMitigation + perk.toxicResistancePct);
        stats.moveSpeedMultiplier += perk.moveSpeedBonusPct;
    }

    return stats;
}

} // namespace kyiv95
