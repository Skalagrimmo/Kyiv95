#include "kyiv95/Quests.hpp"

#include <algorithm>

namespace kyiv95 {

namespace {

std::optional<SkillAttribute> parseSkillAttr(const std::string& s) {
    if (s == "Ballistics") return SkillAttribute::BALLISTICS;
    if (s == "Engineering") return SkillAttribute::ENGINEERING;
    if (s == "BioResistance") return SkillAttribute::BIO_RESISTANCE;
    if (s == "Netrunning") return SkillAttribute::NETRUNNING;
    if (s == "Mobility") return SkillAttribute::MOBILITY;
    return std::nullopt;
}

} // namespace

void QuestSystem::registerQuest(QuestDefinition def) {
    questStates_.try_emplace(def.id, QuestRuntimeState{});
    questDefs_[def.id] = std::move(def);
}

void QuestSystem::registerDialogueTree(const std::string& treeId, std::vector<DialogueNode> nodes) {
    auto& treeMap = dialogues_[treeId];
    treeMap.clear();
    for (auto& node : nodes) {
        std::string id = node.id;
        treeMap[id] = std::move(node);
    }
}

Result<size_t> QuestSystem::loadQuestsFromLua(const IScriptRuntime& lua) {
    LuaValue root = lua.getGlobal("QUESTS");
    if (!root.isTable()) {
        return Result<size_t>::failure("Global Lua table QUESTS not found");
    }

    size_t loaded = 0;
    for (const auto& qVal : root.asArray()) {
        QuestDefinition q;
        q.id = qVal.getField("id").asString();
        q.title = qVal.getField("title").asString();
        q.factionId = qVal.getField("faction").asString("resistance");
        q.completionXp = qVal.getField("completionXp").asInt(150);

        for (const auto& stVal : qVal.getField("stages").asArray()) {
            QuestObjective obj;
            obj.stage = stVal.getField("stage").asInt(0);
            obj.description = stVal.getField("description").asString();
            q.stages.push_back(std::move(obj));
        }

        if (!q.id.empty()) {
            registerQuest(std::move(q));
            ++loaded;
        }
    }
    return Result<size_t>::success(loaded);
}

Result<size_t> QuestSystem::loadDialoguesFromLua(const IScriptRuntime& lua) {
    LuaValue root = lua.getGlobal("DIALOGUES");
    if (!root.isTable()) {
        return Result<size_t>::failure("Global Lua table DIALOGUES not found");
    }

    const LuaTable* treeMap = root.asTable();
    if (!treeMap) return Result<size_t>::failure("DIALOGUES is not a table");

    size_t loadedTrees = 0;
    for (const auto& [treeId, nodesVal] : *treeMap) {
        std::vector<DialogueNode> nodes;
        for (const auto& nVal : nodesVal.asArray()) {
            DialogueNode node;
            node.id = nVal.getField("id").asString();
            node.speaker = nVal.getField("speaker").asString();
            node.text = nVal.getField("text").asString();

            for (const auto& cVal : nVal.getField("choices").asArray()) {
                DialogueChoice ch;
                ch.label = cVal.getField("label").asString();
                ch.nextNodeId = cVal.getField("next").asString();
                ch.grantQuestId = cVal.getField("grantQuest").asString();
                ch.advanceQuestStage = cVal.getField("advanceStage").asInt(-1);
                ch.giveItemId = cVal.getField("giveItem").asString();
                ch.factionDelta = cVal.getField("factionDelta").asInt(0);
                ch.xpReward = cVal.getField("xp").asInt(0);

                LuaValue cond = cVal.getField("requires");
                if (cond.isTable()) {
                    ch.condition.minAttribute = parseSkillAttr(cond.getField("skill").asString());
                    ch.condition.minRank = cond.getField("rank").asInt(0);
                    ch.condition.requiredItemId = cond.getField("item").asString();
                    ch.condition.requiredQuestId = cond.getField("quest").asString();
                    ch.condition.requiredQuestStage = cond.getField("stage").asInt(-1);
                }
                node.choices.push_back(std::move(ch));
            }
            if (!node.id.empty()) nodes.push_back(std::move(node));
        }
        registerDialogueTree(treeId, std::move(nodes));
        ++loadedTrees;
    }
    return Result<size_t>::success(loadedTrees);
}

Result<void> QuestSystem::startQuest(const std::string& questId) {
    if (!questDefs_.count(questId)) return Result<void>::failure("Unknown quest: " + questId);
    auto& st = questStates_[questId];
    if (st.status != QuestStatus::NOT_STARTED) {
        return Result<void>::failure("Quest already started: " + questId);
    }
    st.status = QuestStatus::ACTIVE;
    st.currentStage = 1;
    return Result<void>::success();
}

Result<void> QuestSystem::advanceQuest(const std::string& questId, int32_t newStage, CharacterProgression& progression) {
    if (!questDefs_.count(questId)) return Result<void>::failure("Unknown quest: " + questId);
    auto& st = questStates_[questId];
    if (st.status == QuestStatus::NOT_STARTED) st.status = QuestStatus::ACTIVE;
    if (st.status != QuestStatus::ACTIVE) {
        return Result<void>::failure("Quest is not active: " + questId);
    }
    st.currentStage = std::max(st.currentStage, newStage);
    progression.addExperience(50);
    return Result<void>::success();
}

Result<void> QuestSystem::completeQuest(const std::string& questId, CharacterProgression& progression) {
    auto it = questDefs_.find(questId);
    if (it == questDefs_.end()) return Result<void>::failure("Unknown quest: " + questId);
    auto& st = questStates_[questId];
    if (st.status == QuestStatus::COMPLETED) {
        return Result<void>::failure("Quest already completed: " + questId);
    }
    st.status = QuestStatus::COMPLETED;
    factionRep_[it->second.factionId] += 15;
    progression.addExperience(it->second.completionXp);
    return Result<void>::success();
}

QuestRuntimeState QuestSystem::questState(const std::string& questId) const {
    auto it = questStates_.find(questId);
    return it == questStates_.end() ? QuestRuntimeState{} : it->second;
}

int32_t QuestSystem::factionReputation(const std::string& factionId) const {
    auto it = factionRep_.find(factionId);
    return it == factionRep_.end() ? 0 : it->second;
}

bool QuestSystem::isChoiceAvailable(
    const DialogueChoice& choice,
    const CharacterProgression& progression,
    const Inventory& inventory
) const {
    const auto& cond = choice.condition;
    if (cond.minAttribute.has_value() && !progression.meetsSkillCheck(*cond.minAttribute, cond.minRank)) {
        return false;
    }
    if (!cond.requiredItemId.empty() && inventory.countItem(cond.requiredItemId) < 1) {
        return false;
    }
    if (!cond.requiredQuestId.empty()) {
        auto st = questState(cond.requiredQuestId);
        if (st.status == QuestStatus::NOT_STARTED) return false;
        if (cond.requiredQuestStage >= 0 && st.currentStage < cond.requiredQuestStage) return false;
    }
    return true;
}

const DialogueNode* QuestSystem::getDialogueNode(const std::string& treeId, const std::string& nodeId) const {
    auto tIt = dialogues_.find(treeId);
    if (tIt == dialogues_.end()) return nullptr;
    auto nIt = tIt->second.find(nodeId);
    return nIt == tIt->second.end() ? nullptr : &nIt->second;
}

Result<std::string> QuestSystem::selectDialogueChoice(
    const std::string& treeId,
    const std::string& nodeId,
    size_t choiceIndex,
    CharacterProgression& progression,
    Inventory& inventory
) {
    const DialogueNode* node = getDialogueNode(treeId, nodeId);
    if (!node) return Result<std::string>::failure("Dialogue node not found");
    if (choiceIndex >= node->choices.size()) {
        return Result<std::string>::failure("Dialogue choice index out of range");
    }

    const DialogueChoice& choice = node->choices[choiceIndex];
    if (!isChoiceAvailable(choice, progression, inventory)) {
        return Result<std::string>::failure("Dialogue choice requirements not met");
    }

    if (!choice.grantQuestId.empty()) {
        if (questState(choice.grantQuestId).status == QuestStatus::NOT_STARTED) {
            startQuest(choice.grantQuestId);
        }
        if (choice.advanceQuestStage > 0) {
            advanceQuest(choice.grantQuestId, choice.advanceQuestStage, progression);
        }
    }
    if (!choice.giveItemId.empty()) {
        inventory.addItem(choice.giveItemId, 1);
    }
    if (choice.factionDelta != 0 && !choice.grantQuestId.empty()) {
        auto qIt = questDefs_.find(choice.grantQuestId);
        if (qIt != questDefs_.end()) {
            factionRep_[qIt->second.factionId] += choice.factionDelta;
        }
    }
    if (choice.xpReward > 0) {
        progression.addExperience(choice.xpReward);
    }

    return Result<std::string>::success(choice.nextNodeId);
}

} // namespace kyiv95
