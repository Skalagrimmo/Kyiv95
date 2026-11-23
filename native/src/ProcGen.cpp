#include "kyiv95/ProcGen.hpp"

#include <algorithm>
#include <cmath>
#include <queue>
#include <sstream>

namespace kyiv95 {

TileKind SectorMap::at(int32_t x, int32_t y) const noexcept {
    if (x < 0 || y < 0 || x >= width || y >= height) return TileKind::VOID;
    return tiles[static_cast<size_t>(y) * static_cast<size_t>(width) + static_cast<size_t>(x)];
}

void SectorMap::set(int32_t x, int32_t y, TileKind kind) noexcept {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    tiles[static_cast<size_t>(y) * static_cast<size_t>(width) + static_cast<size_t>(x)] = kind;
}

bool SectorMap::isWalkable(int32_t x, int32_t y) const noexcept {
    const TileKind t = at(x, y);
    return t == TileKind::FLOOR || t == TileKind::CORRIDOR || t == TileKind::DOOR ||
           t == TileKind::ELEVATOR_ENTRY || t == TileKind::ELEVATOR_EXIT ||
           t == TileKind::TOXIC_POOL || t == TileKind::CATWALK;
}

bool SectorMap::verifyConnectivity() const {
    if (!isWalkable(entrySpawn.x, entrySpawn.y) || !isWalkable(exitElevator.x, exitElevator.y)) {
        return false;
    }
    std::vector<uint8_t> visited(static_cast<size_t>(width) * static_cast<size_t>(height), 0);
    std::queue<Vec2i> q;
    q.push(entrySpawn);
    visited[static_cast<size_t>(entrySpawn.y) * width + entrySpawn.x] = 1;

    static constexpr int32_t kDx[4] = {1, -1, 0, 0};
    static constexpr int32_t kDy[4] = {0, 0, 1, -1};

    while (!q.empty()) {
        Vec2i cur = q.front();
        q.pop();
        if (cur == exitElevator) return true;

        for (int i = 0; i < 4; ++i) {
            int32_t nx = cur.x + kDx[i];
            int32_t ny = cur.y + kDy[i];
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            size_t idx = static_cast<size_t>(ny) * width + nx;
            if (!visited[idx] && isWalkable(nx, ny)) {
                visited[idx] = 1;
                q.push({nx, ny});
            }
        }
    }
    return false;
}

std::string SectorMap::toAscii() const {
    std::ostringstream out;
    for (int32_t y = 0; y < height; ++y) {
        for (int32_t x = 0; x < width; ++x) {
            switch (at(x, y)) {
                case TileKind::VOID: out << ' '; break;
                case TileKind::WALL: out << '#'; break;
                case TileKind::FLOOR: out << '.'; break;
                case TileKind::CORRIDOR: out << ','; break;
                case TileKind::DOOR: out << '+'; break;
                case TileKind::ELEVATOR_ENTRY: out << 'E'; break;
                case TileKind::ELEVATOR_EXIT: out << 'X'; break;
                case TileKind::TOXIC_POOL: out << '~'; break;
                case TileKind::CATWALK: out << '='; break;
            }
        }
        out << '\n';
    }
    return out.str();
}

SectorBiome SectorGenerator::biomeForFloor(int32_t floorNumber) noexcept {
    switch (floorNumber) {
        case 1: return SectorBiome::SEWER_PIPES;
        case 2: return SectorBiome::TOXIC_REACTOR;
        case 3: return SectorBiome::CORPSEC_HUB;
        default: return SectorBiome::SKYBRIDGE_ROOF;
    }
}

namespace {

bool overlapsWithMargin(const SectorRoom& a, const SectorRoom& b, int32_t margin) {
    return !(a.x + a.width + margin <= b.x ||
             b.x + b.width + margin <= a.x ||
             a.y + a.height + margin <= b.y ||
             b.y + b.height + margin <= a.y);
}

RoomRole pickRole(SectorBiome biome, int32_t index, int32_t totalRooms, DeterministicRng& rng) {
    if (index == 0 || index == totalRooms - 1) return RoomRole::ELEVATOR_SHAFT;
    if (biome == SectorBiome::SEWER_PIPES) {
        return rng.chance(0.35) ? RoomRole::TOXIC_VAT : RoomRole::MAINTENANCE;
    }
    if (biome == SectorBiome::TOXIC_REACTOR) {
        return (index % 2 == 0) ? RoomRole::TOXIC_VAT : RoomRole::MAINTENANCE;
    }
    if (biome == SectorBiome::CORPSEC_HUB) {
        if (index == 1) return RoomRole::CHECKPOINT;
        return (index % 2 == 0) ? RoomRole::SERVER_HALL : RoomRole::ARMORY_VAULT;
    }
    return rng.chance(0.5) ? RoomRole::SKYBRIDGE : RoomRole::CHECKPOINT;
}

std::string pickEnemyForBiome(SectorBiome biome, DeterministicRng& rng) {
    switch (biome) {
        case SectorBiome::SEWER_PIPES:
            return rng.chance(0.55) ? "sewer_rat" : "toxic_worker";
        case SectorBiome::TOXIC_REACTOR:
            return rng.chance(0.70) ? "toxic_worker" : "corpsec_trooper";
        case SectorBiome::CORPSEC_HUB:
            return rng.chance(0.65) ? "corpsec_trooper" : "heavy_mech";
        case SectorBiome::SKYBRIDGE_ROOF:
            return rng.chance(0.50) ? "heavy_mech" : "corpsec_trooper";
    }
    return "corpsec_trooper";
}

} // namespace

Result<SectorMap> SectorGenerator::generate(const SectorConfig& config) const {
    if (config.gridWidth < 24 || config.gridHeight < 24) {
        return Result<SectorMap>::failure("Sector grid dimensions must be at least 24x24");
    }
    if (config.targetRoomCount < 3) {
        return Result<SectorMap>::failure("targetRoomCount must be at least 3");
    }

    SectorMap map;
    map.seed = config.seed;
    map.floorNumber = std::clamp(config.floorNumber, 1, 4);
    map.biome = config.biomeOverride.value_or(biomeForFloor(map.floorNumber));
    map.width = config.gridWidth;
    map.height = config.gridHeight;
    map.tiles.assign(static_cast<size_t>(map.width) * static_cast<size_t>(map.height), TileKind::VOID);

    DeterministicRng rng(config.seed ^ (static_cast<uint64_t>(map.floorNumber) * 0x9E3779B97F4A7C15ULL));

    // Place non-overlapping rooms
    const int32_t maxAttempts = config.targetRoomCount * 40;
    for (int32_t attempt = 0; attempt < maxAttempts && static_cast<int32_t>(map.rooms.size()) < config.targetRoomCount; ++attempt) {
        SectorRoom room;
        room.width = rng.rangeInt(6, 10);
        room.height = rng.rangeInt(6, 10);
        room.x = rng.rangeInt(2, map.width - room.width - 3);
        room.y = rng.rangeInt(2, map.height - room.height - 3);

        bool collides = false;
        for (const auto& existing : map.rooms) {
            if (overlapsWithMargin(room, existing, 2)) {
                collides = true;
                break;
            }
        }
        if (!collides) {
            room.id = static_cast<int32_t>(map.rooms.size());
            map.rooms.push_back(room);
        }
    }

    if (map.rooms.size() < 2) {
        return Result<SectorMap>::failure("Failed to place minimum connected rooms for sector");
    }

    // Sort rooms left-to-right to ensure clean progression from entry elevator to exit elevator
    std::sort(map.rooms.begin(), map.rooms.end(), [](const SectorRoom& a, const SectorRoom& b) {
        return (a.x + a.y) < (b.x + b.y);
    });

    const int32_t totalRooms = static_cast<int32_t>(map.rooms.size());
    for (int32_t i = 0; i < totalRooms; ++i) {
        auto& room = map.rooms[static_cast<size_t>(i)];
        room.id = i;
        room.role = pickRole(map.biome, i, totalRooms, rng);
        room.hasHealthStation = (i == 1) || (i > 1 && rng.chance(0.28));
        room.hasTerminal = (room.role == RoomRole::SERVER_HALL || room.role == RoomRole::CHECKPOINT);
        if (i == totalRooms - 1 && map.floorNumber >= 2) {
            room.requiredKeycard = (map.floorNumber == 2) ? KeycardColor::BLUE :
                                   (map.floorNumber == 3) ? KeycardColor::YELLOW : KeycardColor::RED;
        }

        // Carve room interior
        const TileKind floorTile = (room.role == RoomRole::SKYBRIDGE) ? TileKind::CATWALK : TileKind::FLOOR;
        for (int32_t ry = room.y; ry < room.y + room.height; ++ry) {
            for (int32_t rx = room.x; rx < room.x + room.width; ++rx) {
                map.set(rx, ry, floorTile);
            }
        }

        // Optional toxic vat hazard pool in center of TOXIC_VAT rooms
        if (room.role == RoomRole::TOXIC_VAT && room.width >= 7 && room.height >= 7) {
            Vec2i c = room.center();
            map.set(c.x, c.y, TileKind::TOXIC_POOL);
            map.set(c.x - 1, c.y, TileKind::TOXIC_POOL);
        }
    }

    // Carve L-shaped corridors between consecutive rooms
    for (size_t i = 1; i < map.rooms.size(); ++i) {
        Vec2i a = map.rooms[i - 1].center();
        Vec2i b = map.rooms[i].center();

        const int32_t stepX = (b.x >= a.x) ? 1 : -1;
        for (int32_t x = a.x; x != b.x; x += stepX) {
            if (map.at(x, a.y) == TileKind::VOID) map.set(x, a.y, TileKind::CORRIDOR);
        }
        const int32_t stepY = (b.y >= a.y) ? 1 : -1;
        for (int32_t y = a.y; y != b.y + stepY; y += stepY) {
            if (map.at(b.x, y) == TileKind::VOID) map.set(b.x, y, TileKind::CORRIDOR);
        }
    }

    // Surround walkable tiles with walls
    for (int32_t y = 1; y < map.height - 1; ++y) {
        for (int32_t x = 1; x < map.width - 1; ++x) {
            if (map.at(x, y) != TileKind::VOID) continue;
            bool nearWalkable = false;
            for (int32_t dy = -1; dy <= 1 && !nearWalkable; ++dy) {
                for (int32_t dx = -1; dx <= 1; ++dx) {
                    if (map.isWalkable(x + dx, y + dy)) {
                        nearWalkable = true;
                        break;
                    }
                }
            }
            if (nearWalkable) map.set(x, y, TileKind::WALL);
        }
    }

    // Entry & Exit Elevators
    map.entrySpawn = map.rooms.front().center();
    map.exitElevator = map.rooms.back().center();
    map.set(map.entrySpawn.x, map.entrySpawn.y, TileKind::ELEVATOR_ENTRY);
    map.set(map.exitElevator.x, map.exitElevator.y, TileKind::ELEVATOR_EXIT);

    // Place Doors, Interactive Props & Enemies
    for (size_t i = 1; i < map.rooms.size(); ++i) {
        const auto& room = map.rooms[i];
        Vec2i c = room.center();

        if (room.hasHealthStation) {
            map.props.push_back({"health_station", {room.x + 1, room.y + 1}, room.id});
        }
        if (room.hasTerminal) {
            map.props.push_back({"terminal", {room.x + room.width - 2, room.y + 1}, room.id});
        }
        if (room.role == RoomRole::SERVER_HALL) {
            map.props.push_back({"server_rack", {c.x, room.y + 1}, room.id});
        }
        if (room.role == RoomRole::ARMORY_VAULT) {
            map.props.push_back({"ammo_crate", {room.x + 1, room.y + room.height - 2}, room.id});
        }
        if (room.requiredKeycard != KeycardColor::NONE) {
            Vec2i doorPos{room.x, c.y};
            if (map.at(doorPos.x - 1, doorPos.y) == TileKind::CORRIDOR) {
                map.set(doorPos.x, doorPos.y, TileKind::DOOR);
                map.doors.push_back({doorPos, room.requiredKeycard, false});
            }
        }

        // Enemies in non-entry rooms
        if (i < map.rooms.size() - 1) {
            int32_t count = rng.rangeInt(1, 2);
            for (int32_t e = 0; e < count; ++e) {
                Vec2i spawn{
                    std::clamp(c.x + e, room.x + 1, room.x + room.width - 2),
                    std::clamp(c.y + (e == 0 ? 1 : -1), room.y + 1, room.y + room.height - 2)
                };
                map.enemySpawns.push_back({
                    pickEnemyForBiome(map.biome, rng),
                    spawn,
                    room.id,
                    map.floorNumber
                });
            }
        }
    }

    if (!map.verifyConnectivity()) {
        return Result<SectorMap>::failure("Connectivity check failed between entry and exit elevators");
    }

    return Result<SectorMap>::success(std::move(map));
}

} // namespace kyiv95
