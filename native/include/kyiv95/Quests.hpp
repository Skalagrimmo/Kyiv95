#pragma once

/**
 * @file Quests.hpp
 * @brief Narrative-driven quest state machine and branching dialogue engine powered by Lua 5.4 scripts.
 */

#include "Inventory.hpp"
#include "LuaBridge.hpp"
#include "Skills.hpp"
#include "Types.hpp"

#include <map>
#include <optional>
#include <string>
#include <vector>

namespace kyiv95 {

enum class QuestStatus : uint8_t {
    NOT_STARTED = 0,
    ACTIVE = 1,
    COMPLETED = 2,
    FAILED = 3
};

struct DialogueCondition {
    std::optional<SkillAttribute> minAttribute{};
    int32_t minRank{0};
    std::string requiredItemId{};
    std::string requiredQuestId{};
    int32_t requiredQuestStage{-1};
};

struct DialogueChoice {
    std::string label;
    std::string nextNodeId; ///< Empty string terminates the conversation
    DialogueCondition condition{};
    std::string grantQuestId{};
    int32_t advanceQuestStage{-1};
    std::string giveItemId{};
    int32_t factionDelta{0};
    int32_t xpReward{0};
};

struct DialogueNode {
    std::string id;
    std::string speaker;
    std::string text;
    std::vector<DialogueChoice> choices;
};

struct QuestObjective {
    int32_t stage{0};
    std::string description;
};

struct QuestDefinition {
    std::string id;
    std::string title;
    std::string factionId;
    int32_t completionXp{150};
    std::vector<QuestObjective> stages;
};

struct QuestRuntimeState {
    QuestStatus status{QuestStatus::NOT_STARTED};
    int32_t currentStage{0};
};

class QuestSystem {
public:
    Result<size_t> loadQuestsFromLua(const IScriptRuntime& lua);
    Result<size_t> loadDialoguesFromLua(const IScriptRuntime& lua);

    void registerQuest(QuestDefinition def);
    void registerDialogueTree(const std::string& treeId, std::vector<DialogueNode> nodes);

    Result<void> startQuest(const std::string& questId);
    Result<void> advanceQuest(const std::string& questId, int32_t newStage, CharacterProgression& progression);
    Result<void> completeQuest(const std::string& questId, CharacterProgression& progression);

    QuestRuntimeState questState(const std::string& questId) const;
    int32_t factionReputation(const std::string& factionId) const;

    bool isChoiceAvailable(
        const DialogueChoice& choice,
        const CharacterProgression& progression,
        const Inventory& inventory
    ) const;

    const DialogueNode* getDialogueNode(const std::string& treeId, const std::string& nodeId) const;

    /**
     * @brief Selects a dialogue choice, validates conditions, applies quest/item/XP/faction effects, and returns the next node ID.
     */
    Result<std::string> selectDialogueChoice(
        const std::string& treeId,
        const std::string& nodeId,
        size_t choiceIndex,
        CharacterProgression& progression,
        Inventory& inventory
    );

    const std::map<std::string, QuestDefinition>& quests() const noexcept { return questDefs_; }

private:
    std::map<std::string, QuestDefinition> questDefs_;
    std::map<std::string, QuestRuntimeState> questStates_;
    std::map<std::string, std::map<std::string, DialogueNode>> dialogues_;
    std::map<std::string, int32_t> factionRep_;
};

} // namespace kyiv95
