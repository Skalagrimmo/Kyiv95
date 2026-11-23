#pragma once

/**
 * @file Inventory.hpp
 * @brief Grid-slot and weight-bounded inventory management for weapons, mods, consumables, and keycards.
 */

#include "Types.hpp"

#include <map>
#include <optional>
#include <string>
#include <vector>

namespace kyiv95 {

enum class ItemCategory : uint8_t {
    WEAPON = 0,
    WEAPON_MOD = 1,
    CONSUMABLE = 2,
    MATERIAL = 3,
    KEYCARD = 4,
    ARMOR_RIG = 5
};

enum class ModSlot : uint8_t {
    BARREL = 0,
    RECEIVER = 1,
    OPTIC = 2,
    ENERGY_CORE = 3
};

struct WeaponStats {
    float baseDamage{20.0f};
    float fireRatePerSec{4.0f};
    float spreadDegrees{2.5f};
    int32_t pellets{1};
    int32_t magazineSize{12};
    DamageType damageType{DamageType::KINETIC};
};

struct WeaponMod {
    std::string id;
    std::string name;
    ModSlot slot{ModSlot::BARREL};
    float damageBonusFlat{0.0f};
    float damageMultiplier{1.0f};
    float spreadMultiplier{1.0f};
    float fireRateMultiplier{1.0f};
    std::optional<DamageType> overrideDamageType{};
};

struct ItemDefinition {
    std::string id;
    std::string name;
    ItemCategory category{ItemCategory::MATERIAL};
    float unitWeightKg{0.5f};
    int32_t maxStack{20};
    int32_t healAmount{0};
    int32_t armorAmount{0};
    KeycardColor keycardColor{KeycardColor::NONE};
    std::optional<WeaponStats> weaponStats{};
    std::optional<WeaponMod> modSpec{};
};

struct InventoryEntry {
    std::string instanceId;
    std::string itemId;
    int32_t quantity{1};
    std::map<ModSlot, WeaponMod> attachedMods;
};

class Inventory {
public:
    explicit Inventory(int32_t maxSlots = 24, float maxWeightKg = 35.0f);

    void registerItem(ItemDefinition def);
    const ItemDefinition* findDefinition(const std::string& itemId) const;

    Result<std::string> addItem(const std::string& itemId, int32_t quantity = 1);
    Result<void> removeItem(const std::string& itemId, int32_t quantity = 1);
    Result<void> removeInstance(const std::string& instanceId);

    int32_t countItem(const std::string& itemId) const;
    bool hasKeycard(KeycardColor color) const;
    Result<void> equipWeapon(const std::string& instanceId);
    const InventoryEntry* equippedWeapon() const;
    InventoryEntry* findInstanceMutable(const std::string& instanceId);
    const InventoryEntry* findInstance(const std::string& instanceId) const;

    /**
     * @brief Computes effective weapon stats after applying all attached WeaponMods.
     */
    Result<WeaponStats> effectiveWeaponStats(const std::string& instanceId) const;

    float currentWeightKg() const;
    float maxWeightKg() const noexcept { return maxWeightKg_; }
    void setBonusWeightKg(float bonusKg) noexcept { bonusWeightKg_ = bonusKg; }
    int32_t usedSlots() const noexcept { return static_cast<int32_t>(entries_.size()); }
    int32_t maxSlots() const noexcept { return maxSlots_; }
    const std::vector<InventoryEntry>& entries() const noexcept { return entries_; }

private:
    int32_t maxSlots_;
    float maxWeightKg_;
    float bonusWeightKg_{0.0f};
    uint64_t nextInstanceSeq_{1};
    std::map<std::string, ItemDefinition> catalog_;
    std::vector<InventoryEntry> entries_;
    std::string equippedWeaponInstanceId_;
};

} // namespace kyiv95
