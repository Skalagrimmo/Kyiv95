#include "kyiv95/Crafting.hpp"

#include <algorithm>
#include <cmath>

namespace kyiv95 {

void CraftingSystem::registerRecipe(CraftingRecipe recipe) {
    recipes_[recipe.id] = std::move(recipe);
}

void CraftingSystem::registerDismantleTable(const std::string& itemId, std::vector<DismantleYield> yields) {
    dismantleTables_[itemId] = std::move(yields);
}

Result<size_t> CraftingSystem::loadRecipesFromLua(const IScriptRuntime& lua) {
    LuaValue root = lua.getGlobal("RECIPES");
    if (!root.isTable()) {
        return Result<size_t>::failure("Global Lua table RECIPES not found");
    }

    size_t loaded = 0;
    for (const auto& entry : root.asArray()) {
        CraftingRecipe recipe;
        recipe.id = entry.getField("id").asString();
        recipe.name = entry.getField("name").asString();
        recipe.outputItemId = entry.getField("outputItemId").asString();
        recipe.outputQuantity = std::max(1, entry.getField("outputQuantity").asInt(1));
        recipe.requiredEngineering = std::max(1, entry.getField("requiredEngineering").asInt(1));

        for (const auto& ing : entry.getField("ingredients").asArray()) {
            MaterialRequirement req;
            req.itemId = ing.getField("itemId").asString();
            req.quantity = std::max(1, ing.getField("quantity").asInt(1));
            if (!req.itemId.empty()) recipe.ingredients.push_back(std::move(req));
        }

        if (!recipe.id.empty() && !recipe.outputItemId.empty()) {
            registerRecipe(std::move(recipe));
            ++loaded;
        }
    }
    return Result<size_t>::success(loaded);
}

Result<std::string> CraftingSystem::craft(
    const std::string& recipeId,
    Inventory& inventory,
    const CharacterProgression& progression
) const {
    auto it = recipes_.find(recipeId);
    if (it == recipes_.end()) {
        return Result<std::string>::failure("Unknown recipe: " + recipeId);
    }
    const CraftingRecipe& recipe = it->second;

    if (!progression.meetsSkillCheck(SkillAttribute::ENGINEERING, recipe.requiredEngineering)) {
        return Result<std::string>::failure("Engineering rank too low to craft " + recipe.name);
    }

    const float discount = progression.computeDerivedStats().craftingDiscount;
    std::vector<MaterialRequirement> effectiveCosts;
    effectiveCosts.reserve(recipe.ingredients.size());

    for (const auto& req : recipe.ingredients) {
        int32_t cost = std::max(1, static_cast<int32_t>(std::floor(req.quantity * (1.0f - discount) + 0.001f)));
        if (inventory.countItem(req.itemId) < cost) {
            return Result<std::string>::failure("Insufficient crafting material: " + req.itemId);
        }
        effectiveCosts.push_back({req.itemId, cost});
    }

    for (const auto& cost : effectiveCosts) {
        auto rm = inventory.removeItem(cost.itemId, cost.quantity);
        if (!rm.ok) return Result<std::string>::failure(rm.error);
    }

    return inventory.addItem(recipe.outputItemId, recipe.outputQuantity);
}

Result<void> CraftingSystem::attachMod(
    const std::string& weaponInstanceId,
    const std::string& modItemId,
    Inventory& inventory
) const {
    InventoryEntry* weapon = inventory.findInstanceMutable(weaponInstanceId);
    if (!weapon) return Result<void>::failure("Target weapon instance not found");

    const ItemDefinition* weaponDef = inventory.findDefinition(weapon->itemId);
    if (!weaponDef || weaponDef->category != ItemCategory::WEAPON) {
        return Result<void>::failure("Target item is not a weapon");
    }

    const ItemDefinition* modDef = inventory.findDefinition(modItemId);
    if (!modDef || modDef->category != ItemCategory::WEAPON_MOD || !modDef->modSpec.has_value()) {
        return Result<void>::failure("Item is not a valid weapon mod: " + modItemId);
    }

    if (inventory.countItem(modItemId) < 1) {
        return Result<void>::failure("Mod item not present in inventory: " + modItemId);
    }

    const WeaponMod& mod = *modDef->modSpec;
    if (weapon->attachedMods.count(mod.slot)) {
        return Result<void>::failure("Weapon mod slot already occupied; detach existing mod first");
    }

    auto rm = inventory.removeItem(modItemId, 1);
    if (!rm.ok) return rm;

    weapon->attachedMods[mod.slot] = mod;
    return Result<void>::success();
}

Result<void> CraftingSystem::detachMod(
    const std::string& weaponInstanceId,
    ModSlot slot,
    Inventory& inventory
) const {
    InventoryEntry* weapon = inventory.findInstanceMutable(weaponInstanceId);
    if (!weapon) return Result<void>::failure("Weapon instance not found");

    auto it = weapon->attachedMods.find(slot);
    if (it == weapon->attachedMods.end()) {
        return Result<void>::failure("No mod attached in specified slot");
    }

    std::string modId = it->second.id;
    auto addRes = inventory.addItem(modId, 1);
    if (!addRes.ok) return Result<void>::failure(addRes.error);

    weapon->attachedMods.erase(it);
    return Result<void>::success();
}

Result<std::vector<DismantleYield>> CraftingSystem::dismantle(
    const std::string& instanceId,
    Inventory& inventory,
    const CharacterProgression& progression
) const {
    const InventoryEntry* entry = inventory.findInstance(instanceId);
    if (!entry) return Result<std::vector<DismantleYield>>::failure("Item instance not found");

    auto it = dismantleTables_.find(entry->itemId);
    if (it == dismantleTables_.end()) {
        return Result<std::vector<DismantleYield>>::failure("Item cannot be dismantled: " + entry->itemId);
    }

    const int32_t engRank = progression.getAttribute(SkillAttribute::ENGINEERING);
    const int32_t bonusQty = (engRank >= 3) ? 1 : 0;

    std::vector<DismantleYield> yields = it->second;
    auto rm = inventory.removeInstance(instanceId);
    if (!rm.ok) return Result<std::vector<DismantleYield>>::failure(rm.error);

    for (auto& y : yields) {
        y.quantity += bonusQty;
        auto addRes = inventory.addItem(y.itemId, y.quantity);
        if (!addRes.ok) return Result<std::vector<DismantleYield>>::failure(addRes.error);
    }
    return Result<std::vector<DismantleYield>>::success(std::move(yields));
}

} // namespace kyiv95
