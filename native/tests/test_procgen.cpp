#include "TestFramework.hpp"
#include "kyiv95/ProcGen.hpp"

using namespace kyiv95;

TEST_CASE("ProcGen", "DeterministicSeedProducesIdenticalMaps") {
    SectorGenerator gen;
    SectorConfig cfg{790195, 3, 44, 44, 8, std::nullopt};
    auto resA = gen.generate(cfg);
    auto resB = gen.generate(cfg);

    ASSERT_TRUE(resA.ok);
    ASSERT_TRUE(resB.ok);
    ASSERT_EQ(resA.value.rooms.size(), resB.value.rooms.size());
    ASSERT_EQ(resA.value.entrySpawn.x, resB.value.entrySpawn.x);
    ASSERT_EQ(resA.value.exitElevator.y, resB.value.exitElevator.y);
    ASSERT_EQ(resA.value.toAscii(), resB.value.toAscii());
}

TEST_CASE("ProcGen", "AllFourFloorsGenerateConnectedPlayableSectors") {
    SectorGenerator gen;
    for (int32_t floor = 1; floor <= 4; ++floor) {
        SectorConfig cfg{19910824ULL, floor, 48, 48, 9, std::nullopt};
        auto res = gen.generate(cfg);
        ASSERT_TRUE(res.ok);
        ASSERT_TRUE(res.value.verifyConnectivity());
        ASSERT_TRUE(res.value.rooms.size() >= 4);
        ASSERT_FALSE(res.value.enemySpawns.empty());
        ASSERT_EQ(res.value.biome, SectorGenerator::biomeForFloor(floor));
    }
}

TEST_CASE("ProcGen", "DistinctSeedsVarySectorLayouts") {
    SectorGenerator gen;
    auto a = gen.generate({101, 2, 48, 48, 8, std::nullopt});
    auto b = gen.generate({202, 2, 48, 48, 8, std::nullopt});
    ASSERT_TRUE(a.ok && b.ok);
    ASSERT_TRUE(a.value.toAscii() != b.value.toAscii());
}

TEST_CASE("ProcGen", "RejectsInvalidGridDimensions") {
    SectorGenerator gen;
    auto bad = gen.generate({42, 1, 10, 10, 5, std::nullopt});
    ASSERT_FALSE(bad.ok);
}
