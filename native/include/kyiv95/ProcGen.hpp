#pragma once

/**
 * @file ProcGen.hpp
 * @brief Deterministic multi-floor procedural Neo-Kyiv sector generator.
 */

#include "Types.hpp"

#include <cstdint>
#include <string>
#include <vector>

namespace kyiv95 {

enum class TileKind : uint8_t {
    VOID = 0,
    FLOOR = 1,
    WALL = 2,
    CORRIDOR = 3,
    DOOR = 4,
    ELEVATOR_ENTRY = 5,
    ELEVATOR_EXIT = 6,
    TOXIC_POOL = 7,
    CATWALK = 8
};

enum class RoomRole : uint8_t {
    ELEVATOR_SHAFT = 0,
    CHECKPOINT = 1,
    SERVER_HALL = 2,
    TOXIC_VAT = 3,
    ARMORY_VAULT = 4,
    MAINTENANCE = 5,
    SKYBRIDGE = 6
};

struct SectorRoom {
    int32_t id{0};
    int32_t x{0};
    int32_t y{0};
    int32_t width{0};
    int32_t height{0};
    RoomRole role{RoomRole::MAINTENANCE};
    bool hasHealthStation{false};
    bool hasTerminal{false};
    KeycardColor requiredKeycard{KeycardColor::NONE};

    Vec2i center() const noexcept {
        return {x + width / 2, y + height / 2};
    }
};

struct DoorPlacement {
    Vec2i tile{};
    KeycardColor lockColor{KeycardColor::NONE};
    bool horizontal{true};
};

struct PropPlacement {
    std::string propType; ///< "health_station", "terminal", "ammo_crate", "medkit", "server_rack", "barrier"
    Vec2i tile{};
    int32_t roomId{0};
};

struct EnemySpawn {
    std::string archetypeId; ///< "toxic_worker", "corpsec_trooper", "heavy_mech", "sewer_rat"
    Vec2i tile{};
    int32_t roomId{0};
    int32_t level{1};
};

struct SectorConfig {
    uint64_t seed{790195};
    int32_t floorNumber{1}; ///< 1..4
    int32_t gridWidth{48};
    int32_t gridHeight{48};
    int32_t targetRoomCount{9};
    std::optional<SectorBiome> biomeOverride{};
};

struct SectorMap {
    uint64_t seed{0};
    int32_t floorNumber{1};
    SectorBiome biome{SectorBiome::SEWER_PIPES};
    int32_t width{0};
    int32_t height{0};
    std::vector<TileKind> tiles;
    std::vector<SectorRoom> rooms;
    std::vector<DoorPlacement> doors;
    std::vector<PropPlacement> props;
    std::vector<EnemySpawn> enemySpawns;
    Vec2i entrySpawn{};
    Vec2i exitElevator{};

    TileKind at(int32_t x, int32_t y) const noexcept;
    void set(int32_t x, int32_t y, TileKind kind) noexcept;
    bool isWalkable(int32_t x, int32_t y) const noexcept;

    /**
     * @brief Verifies via BFS that exitElevator is reachable from entrySpawn.
     */
    bool verifyConnectivity() const;

    /**
     * @brief Renders an ASCII tactical map useful for logs, tests, and CLI previews.
     */
    std::string toAscii() const;
};

class SectorGenerator {
public:
    static SectorBiome biomeForFloor(int32_t floorNumber) noexcept;
    Result<SectorMap> generate(const SectorConfig& config) const;
};

} // namespace kyiv95
