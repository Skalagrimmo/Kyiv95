#include "kyiv95/Inventory.hpp"

#include <algorithm>

namespace kyiv95 {

Inventory::Inventory(int32_t maxSlots, float maxWeightKg)
    : maxSlots_(maxSlots), maxWeightKg_(maxWeightKg) {}

void Inventory::registerItem(ItemDefinition def) {
    catalog_[def.id] = std::move(def);
}

const ItemDefinition* Inventory::findDefinition(const std::string& itemId) const {
    auto it = catalog_.find(itemId);
    return it == catalog_.end() ? nullptr : &it->second;
}

float Inventory::currentWeightKg() const {
    float total = 0.0f;
    for (const auto& entry : entries_) {
        const auto* def = findDefinition(entry.itemId);
        if (def) {
            total += def->unitWeightKg * static_cast<float>(entry.quantity);
        }
    }
    return total;
}

Result<std::string> Inventory::addItem(const std::string& itemId, int32_t quantity) {
    if (quantity <= 0) {
        return Result<std::string>::failure("Quantity must be positive");
    }
    const auto* def = findDefinition(itemId);
    if (!def) {
        return Result<std::string>::failure("Unknown item ID: " + itemId);
    }

    const float addedWeight = def->unitWeightKg * static_cast<float>(quantity);
    if (currentWeightKg() + addedWeight > (maxWeightKg_ + bonusWeightKg_) + 1e-4f) {
        return Result<std::string>::failure("Inventory carry weight limit exceeded");
    }

    int32_t remaining = quantity;
    std::string lastInstanceId;

    // Fill existing stacks first for stackable items
    if (def->maxStack > 1) {
        for (auto& entry : entries_) {
            if (entry.itemId == itemId && entry.quantity < def->maxStack) {
                int32_t space = def->maxStack - entry.quantity;
                int32_t add = std::min(space, remaining);
                entry.quantity += add;
                remaining -= add;
                lastInstanceId = entry.instanceId;
                if (remaining == 0) break;
            }
        }
    }

    // Create new stacks/instances for remainder
    while (remaining > 0) {
        if (static_cast<int32_t>(entries_.size()) >= maxSlots_) {
            return Result<std::string>::failure("Inventory slot capacity reached");
        }
        int32_t stackCount = std::min(def->maxStack, remaining);
        InventoryEntry entry;
        entry.instanceId = "inst_" + std::to_string(nextInstanceSeq_++);
        entry.itemId = itemId;
        entry.quantity = stackCount;
        lastInstanceId = entry.instanceId;
        entries_.push_back(std::move(entry));
        remaining -= stackCount;
    }

    if (def->category == ItemCategory::WEAPON && equippedWeaponInstanceId_.empty()) {
        equippedWeaponInstanceId_ = lastInstanceId;
    }

    return Result<std::string>::success(lastInstanceId);
}

Result<void> Inventory::removeItem(const std::string& itemId, int32_t quantity) {
    if (quantity <= 0) return Result<void>::failure("Quantity must be positive");
    if (countItem(itemId) < quantity) {
        return Result<void>::failure("Insufficient quantity of item: " + itemId);
    }

    int32_t remaining = quantity;
    for (auto it = entries_.begin(); it != entries_.end() && remaining > 0;) {
        if (it->itemId == itemId) {
            int32_t take = std::min(it->quantity, remaining);
            it->quantity -= take;
            remaining -= take;
            if (it->quantity == 0) {
                if (it->instanceId == equippedWeaponInstanceId_) {
                    equippedWeaponInstanceId_.clear();
                }
                it = entries_.erase(it);
                continue;
            }
        }
        ++it;
    }
    return Result<void>::success();
}

Result<void> Inventory::removeInstance(const std::string& instanceId) {
    for (auto it = entries_.begin(); it != entries_.end(); ++it) {
        if (it->instanceId == instanceId) {
            if (equippedWeaponInstanceId_ == instanceId) {
                equippedWeaponInstanceId_.clear();
            }
            entries_.erase(it);
            return Result<void>::success();
        }
    }
    return Result<void>::failure("Instance not found: " + instanceId);
}

int32_t Inventory::countItem(const std::string& itemId) const {
    int32_t total = 0;
    for (const auto& entry : entries_) {
        if (entry.itemId == itemId) total += entry.quantity;
    }
    return total;
}

bool Inventory::hasKeycard(KeycardColor color) const {
    if (color == KeycardColor::NONE) return true;
    for (const auto& entry : entries_) {
        const auto* def = findDefinition(entry.itemId);
        if (def && def->category == ItemCategory::KEYCARD && def->keycardColor == color) {
            return true;
        }
    }
    return false;
}

Result<void> Inventory::equipWeapon(const std::string& instanceId) {
    const auto* entry = findInstance(instanceId);
    if (!entry) return Result<void>::failure("Weapon instance not found");
    const auto* def = findDefinition(entry->itemId);
    if (!def || def->category != ItemCategory::WEAPON) {
        return Result<void>::failure("Item is not an equippable weapon");
    }
    equippedWeaponInstanceId_ = instanceId;
    return Result<void>::success();
}

const InventoryEntry* Inventory::equippedWeapon() const {
    return findInstance(equippedWeaponInstanceId_);
}

InventoryEntry* Inventory::findInstanceMutable(const std::string& instanceId) {
    for (auto& entry : entries_) {
        if (entry.instanceId == instanceId) return &entry;
    }
    return nullptr;
}

const InventoryEntry* Inventory::findInstance(const std::string& instanceId) const {
    for (const auto& entry : entries_) {
        if (entry.instanceId == instanceId) return &entry;
    }
    return nullptr;
}

Result<WeaponStats> Inventory::effectiveWeaponStats(const std::string& instanceId) const {
    const auto* entry = findInstance(instanceId);
    if (!entry) return Result<WeaponStats>::failure("Weapon instance not found");
    const auto* def = findDefinition(entry->itemId);
    if (!def || !def->weaponStats.has_value()) {
        return Result<WeaponStats>::failure("Item has no weapon stats");
    }

    WeaponStats stats = *def->weaponStats;
    for (const auto& [slot, mod] : entry->attachedMods) {
        (void)slot;
        stats.baseDamage = (stats.baseDamage + mod.damageBonusFlat) * mod.damageMultiplier;
        stats.spreadDegrees *= mod.spreadMultiplier;
        stats.fireRatePerSec *= mod.fireRateMultiplier;
        if (mod.overrideDamageType.has_value()) {
            stats.damageType = *mod.overrideDamageType;
        }
    }
    return Result<WeaponStats>::success(stats);
}

} // namespace kyiv95
