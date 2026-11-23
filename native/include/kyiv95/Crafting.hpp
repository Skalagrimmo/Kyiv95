#pragma once

/**
 * @file Crafting.hpp
 * @brief Complex workbench crafting, weapon mod attachment/detachment, and dismantling system.
 */

#include "Inventory.hpp"
#include "LuaBridge.hpp"
#include "Skills.hpp"
#include "Types.hpp"

#include <map>
#include <string>
#include <vector>

namespace kyiv95 {

struct MaterialRequirement {
    std::string itemId;
    int32_t quantity{1};
};

struct CraftingRecipe {
    std::string id;
    std::string name;
    std::string outputItemId;
    int32_t outputQuantity{1};
    int32_t requiredEngineering{1};
    std::vector<MaterialRequirement> ingredients;
};

struct DismantleYield {
    std::string itemId;
    int32_t quantity{1};
};

class CraftingSystem {
public:
    void registerRecipe(CraftingRecipe recipe);
    void registerDismantleTable(const std::string& itemId, std::vector<DismantleYield> yields);

    /**
     * @brief Loads crafting blueprints directly from a Lua script defining `RECIPES`.
     */
    Result<size_t> loadRecipesFromLua(const IScriptRuntime& lua);

    /**
     * @brief Crafts a recipe, applying Engineering discount perks to material costs (min 1 per material).
     */
    Result<std::string> craft(
        const std::string& recipeId,
        Inventory& inventory,
        const CharacterProgression& progression
    ) const;

    /**
     * @brief Attaches a mod item from inventory onto a target weapon instance.
     */
    Result<void> attachMod(
        const std::string& weaponInstanceId,
        const std::string& modItemId,
        Inventory& inventory
    ) const;

    /**
     * @brief Detaches an existing mod from a weapon slot and returns it to inventory.
     */
    Result<void> detachMod(
        const std::string& weaponInstanceId,
        ModSlot slot,
        Inventory& inventory
    ) const;

    /**
     * @brief Dismantles an item instance into raw salvage components.
     */
    Result<std::vector<DismantleYield>> dismantle(
        const std::string& instanceId,
        Inventory& inventory,
        const CharacterProgression& progression
    ) const;

    const std::map<std::string, CraftingRecipe>& recipes() const noexcept { return recipes_; }

private:
    std::map<std::string, CraftingRecipe> recipes_;
    std::map<std::string, std::vector<DismantleYield>> dismantleTables_;
};

} // namespace kyiv95
