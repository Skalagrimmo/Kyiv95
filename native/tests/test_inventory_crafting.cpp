#include "TestFramework.hpp"
#include "kyiv95/Engine.hpp"

using namespace kyiv95;

TEST_CASE("Inventory", "StackingWeightLimitsAndKeycards") {
    Inventory inv(4, 5.0f);
    inv.registerItem({"mat_scrap", "Scrap", ItemCategory::MATERIAL, 0.5f, 5});
    inv.registerItem({"keycard_red", "Red Card", ItemCategory::KEYCARD, 0.1f, 1, 0, 0, KeycardColor::RED});

    auto r1 = inv.addItem("mat_scrap", 7); // 2 slots (5 + 2), 3.5kg
    ASSERT_TRUE(r1.ok);
    ASSERT_EQ(inv.usedSlots(), 2);
    ASSERT_EQ(inv.countItem("mat_scrap"), 7);
    ASSERT_NEAR(inv.currentWeightKg(), 3.5f, 0.01f);

    // Adding 4kg more exceeds 5.0kg limit
    auto over = inv.addItem("mat_scrap", 8);
    ASSERT_FALSE(over.ok);

    ASSERT_FALSE(inv.hasKeycard(KeycardColor::RED));
    ASSERT_TRUE(inv.addItem("keycard_red", 1).ok);
    ASSERT_TRUE(inv.hasKeycard(KeycardColor::RED));
}

TEST_CASE("Crafting", "WeaponModAttachmentDismantlingAndEngineeringDiscount") {
    GameEngine engine;
    ASSERT_TRUE(engine.loadGameData(kyiv95::test::resolveScriptsDir()).ok);

    auto& prog = engine.progression();
    auto& inv = engine.inventory();
    auto& craft = engine.crafting();

    // Upgrade Engineering to 2 and unlock Overcharged Capacitors (20% discount)
    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::ENGINEERING).ok);
    ASSERT_TRUE(prog.unlockPerk("overcharged_capacitors").ok);

    ASSERT_TRUE(inv.addItem("weapon_m16", 1).ok);
    const std::string m16Id = inv.equippedWeapon()->instanceId;

    // craft_arc_coil base cost: 2 capacitors, 2 scrap -> with 20% discount floor(1.6)=1 each
    ASSERT_TRUE(inv.addItem("mat_capacitor", 1).ok);
    ASSERT_TRUE(inv.addItem("mat_scrap", 1).ok);
    auto crafted = craft.craft("craft_arc_coil", inv, prog);
    ASSERT_TRUE(crafted.ok);

    ASSERT_TRUE(craft.attachMod(m16Id, "mod_arc_coil", inv).ok);
    auto modStats = inv.effectiveWeaponStats(m16Id);
    ASSERT_TRUE(modStats.ok);
    // Base M16 dmg 22 + 12 = 34 * 1.25 = 42.5, damageType -> HIGH_VOLTAGE
    ASSERT_NEAR(modStats.value.baseDamage, 42.5f, 0.01f);
    ASSERT_EQ(modStats.value.damageType, DamageType::HIGH_VOLTAGE);

    // Detach returns mod to inventory
    ASSERT_TRUE(craft.detachMod(m16Id, ModSlot::ENERGY_CORE, inv).ok);
    ASSERT_EQ(inv.countItem("mod_arc_coil"), 1);

    // Dismantle test
    craft.registerDismantleTable("mod_arc_coil", {{"mat_capacitor", 1}, {"mat_scrap", 1}});
    const std::string modInstId = inv.entries().back().instanceId;
    auto dismantled = craft.dismantle(modInstId, inv, prog);
    ASSERT_TRUE(dismantled.ok);
    ASSERT_EQ(inv.countItem("mat_capacitor"), 1);
}
