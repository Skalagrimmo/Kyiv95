#include "TestFramework.hpp"
#include "kyiv95/Engine.hpp"

using namespace kyiv95;

TEST_CASE("LuaBridge", "ExecutesLuaScriptsAndHostCallbacks") {
    LuaBridge lua;
    int calls = 0;
    lua.registerFunction("addBonus", [&calls](const std::vector<LuaValue>& args) -> LuaValue {
        ++calls;
        return LuaValue(args.at(0).asNumber() + args.at(1).asNumber());
    });

    auto res = lua.executeString(R"(
        -- Validate math + host callback
        local base = 10 + 5 * 2
        CONFIG = { sector = "KYIV_95", hazard = addBonus(base, 22) }
    )", "inline_test");
    ASSERT_TRUE(res.ok);
    ASSERT_EQ(calls, 1);
    ASSERT_EQ(lua.getGlobal("CONFIG").getField("sector").asString(), "KYIV_95");
    ASSERT_EQ(lua.getGlobal("CONFIG").getField("hazard").asInt(), 42);
}

TEST_CASE("QuestsAndDialogue", "BranchingDialoguesRespectSkillAndItemGates") {
    GameEngine engine;
    ASSERT_TRUE(engine.loadGameData(kyiv95::test::resolveScriptsDir()).ok);

    auto& quests = engine.quests();
    auto& prog = engine.progression();
    auto& inv = engine.inventory();

    const DialogueNode* root = quests.getDialogueNode("corpsec_terminal", "root");
    ASSERT_TRUE(root != nullptr);
    ASSERT_EQ(root->choices.size(), 3u);

    // Choice 0 requires Netrunning 3 (currently 1) -> must be blocked
    ASSERT_FALSE(quests.isChoiceAvailable(root->choices[0], prog, inv));
    auto blocked = quests.selectDialogueChoice("corpsec_terminal", "root", 0, prog, inv);
    ASSERT_FALSE(blocked.ok);

    // Upgrade Netrunning to 3 -> choice 0 unlocks, grants quest + red keycard + XP
    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::NETRUNNING).ok);
    ASSERT_TRUE(prog.upgradeAttribute(SkillAttribute::NETRUNNING).ok);
    ASSERT_TRUE(quests.isChoiceAvailable(root->choices[0], prog, inv));

    auto nextNode = quests.selectDialogueChoice("corpsec_terminal", "root", 0, prog, inv);
    ASSERT_TRUE(nextNode.ok);
    ASSERT_EQ(nextNode.value, "override_success");
    ASSERT_TRUE(inv.hasKeycard(KeycardColor::RED));
    ASSERT_EQ(quests.questState("server_7_breach").status, QuestStatus::ACTIVE);
    ASSERT_EQ(quests.questState("server_7_breach").currentStage, 2);

    // Complete quest -> awards 220 XP + faction reputation
    ASSERT_TRUE(quests.completeQuest("server_7_breach", prog).ok);
    ASSERT_EQ(quests.questState("server_7_breach").status, QuestStatus::COMPLETED);
    ASSERT_TRUE(quests.factionReputation("kyiv_resistance") >= 30);
}
