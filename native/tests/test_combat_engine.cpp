#include "TestFramework.hpp"
#include "kyiv95/Engine.hpp"

using namespace kyiv95;

TEST_CASE("Combat", "HighVoltageBypassesHeavyMechArmor") {
    GameEngine engine;
    ASSERT_TRUE(engine.loadGameData(kyiv95::test::resolveScriptsDir()).ok);

    DeterministicRng rng(9911);
    auto mechKineticTarget = engine.combat().spawnEnemy("heavy_mech", {5.0f, 0.0f, 5.0f});
    auto mechVoltTarget = engine.combat().spawnEnemy("heavy_mech", {5.0f, 0.0f, 5.0f});

    WeaponStats kinetic{50.0f, 4.0f, 1.0f, 1, 20, DamageType::KINETIC};
    WeaponStats volt{50.0f, 4.0f, 1.0f, 1, 20, DamageType::HIGH_VOLTAGE};

    auto kOut = engine.combat().resolvePlayerShot(kinetic, engine.progression(), mechKineticTarget, false, rng);
    auto vOut = engine.combat().resolvePlayerShot(volt, engine.progression(), mechVoltTarget, false, rng);

    // High voltage reduces effective armor to 40%, so it must deal strictly more damage
    ASSERT_TRUE(vOut.finalDamage > kOut.finalDamage);
}

TEST_CASE("Combat", "BioResistanceMitigatesToxicAcidAndEnemyAIWindups") {
    GameEngine engine;
    ASSERT_TRUE(engine.loadGameData(kyiv95::test::resolveScriptsDir()).ok);

    auto& prog = engine.progression();
    PlayerVitals pLow{100, 100, 50, 75, {0.0f, 0.0f, 0.0f}};
    int32_t rawLoss = engine.combat().applyDamageToPlayer(pLow, 20.0f, DamageType::TOXIC_ACID, prog);
    ASSERT_EQ(rawLoss, 20);

    // Upgrade BioResistance to 3 and unlock Rad Scrubber (14% + 35% = 49% mitigation)
    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::BIO_RESISTANCE).ok);
    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::BIO_RESISTANCE).ok);
    ASSERT_TRUE(prog.unlockPerk("rad_scrubber").ok);

    PlayerVitals pHigh{100, 100, 50, 75, {0.0f, 0.0f, 0.0f}};
    int32_t mitigatedLoss = engine.combat().applyDamageToPlayer(pHigh, 20.0f, DamageType::TOXIC_ACID, prog);
    ASSERT_TRUE(mitigatedLoss <= 11);

    // Enemy AI windup telegraph -> attack
    EnemyEntity worker = engine.combat().spawnEnemy("toxic_worker", {2.0f, 0.0f, 0.0f});
    int32_t tick1 = engine.combat().stepEnemyAI(worker, pHigh, prog, 0.1f); // PATROL -> WINDUP
    ASSERT_EQ(tick1, 0);
    ASSERT_EQ(worker.aiState, EnemyAIState::WINDUP);

    int32_t tick2 = engine.combat().stepEnemyAI(worker, pHigh, prog, 0.6f); // completes 0.55s windup
    ASSERT_TRUE(tick2 > 0);

    // Health station healing cap
    int32_t healed = engine.combat().healPlayer(pHigh, 50);
    ASSERT_TRUE(healed > 0);
    ASSERT_EQ(pHigh.hp, pHigh.maxHp);
}

TEST_CASE("EngineIntegration", "ElevatorTransitionSpawnsSectorAndEnemies") {
    GameEngine engine;
    ASSERT_TRUE(engine.loadGameData(kyiv95::test::resolveScriptsDir()).ok);

    auto floor3 = engine.enterFloor(790195, 3);
    ASSERT_TRUE(floor3.ok);
    ASSERT_EQ(floor3.value.biome, SectorBiome::CORPSEC_HUB);
    ASSERT_FALSE(engine.activeEnemies().empty());
    ASSERT_TRUE(floor3.value.verifyConnectivity());
}
