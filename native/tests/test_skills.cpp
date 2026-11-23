#include "TestFramework.hpp"
#include "kyiv95/Skills.hpp"

using namespace kyiv95;

TEST_CASE("SkillProgression", "ExperienceScalingGrantsAttributeAndPerkPoints") {
    CharacterProgression prog;
    ASSERT_EQ(prog.level(), 1);
    ASSERT_EQ(prog.availableAttributePoints(), 3);

    int32_t gained = prog.addExperience(550); // Lv1->2 (100), Lv2->3 (400) -> 50 left
    ASSERT_EQ(gained, 2);
    ASSERT_EQ(prog.level(), 3);
    ASSERT_EQ(prog.experience(), 50);
    ASSERT_EQ(prog.availableAttributePoints(), 7);
    ASSERT_EQ(prog.availablePerkPoints(), 3);
}

TEST_CASE("SkillProgression", "PerkPrerequisitesAndRankChecksEnforced") {
    CharacterProgression prog;
    // rg95_rail_tuning requires Engineering 3 + overcharged_capacitors
    auto tooSoon = prog.unlockPerk("rg95_rail_tuning");
    ASSERT_FALSE(tooSoon.ok);

    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::ENGINEERING).ok); // Rank 2
    ASSERT_TRUE(prog.unlockPerk("overcharged_capacitors").ok);

    // Still needs Engineering 3
    ASSERT_FALSE(prog.unlockPerk("rg95_rail_tuning").ok);

    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::ENGINEERING).ok); // Rank 3
    prog.addExperience(150); // Gain 1 perk point
    ASSERT_TRUE(prog.unlockPerk("rg95_rail_tuning").ok);

    DerivedStats stats = prog.computeDerivedStats();
    ASSERT_NEAR(stats.damageMultiplier, 1.35f, 0.01f);
    ASSERT_NEAR(stats.craftingDiscount, 0.30f, 0.01f);
}
