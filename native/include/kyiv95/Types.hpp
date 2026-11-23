#pragma once

/**
 * @file Types.hpp
 * @brief Core value types, enumerations, deterministic PRNG, and result wrappers for KYIV-95.
 */

#include <cstdint>
#include <optional>
#include <string>
#include <variant>
#include <vector>

namespace kyiv95 {

/**
 * @brief Deterministic 64-bit SplitMix64 PRNG for cross-platform procedural generation.
 * Ensures identical seeds produce identical sectors on Linux, macOS, Windows, and Web.
 */
class DeterministicRng {
public:
    explicit constexpr DeterministicRng(uint64_t seed) noexcept : state_(seed == 0 ? 0x9E3779B97F4A7C15ULL : seed) {}

    constexpr uint64_t nextU64() noexcept {
        uint64_t z = (state_ += 0x9E3779B97F4A7C15ULL);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
        return z ^ (z >> 31);
    }

    constexpr int32_t rangeInt(int32_t minInclusive, int32_t maxInclusive) noexcept {
        if (minInclusive >= maxInclusive) return minInclusive;
        const uint64_t span = static_cast<uint64_t>(maxInclusive - minInclusive) + 1ULL;
        return minInclusive + static_cast<int32_t>(nextU64() % span);
    }

    constexpr double nextUnitDouble() noexcept {
        return static_cast<double>(nextU64() >> 11) * (1.0 / 9007199254740992.0);
    }

    constexpr bool chance(double probability) noexcept {
        return nextUnitDouble() < probability;
    }

private:
    uint64_t state_;
};

/**
 * @brief Generic outcome wrapper for gameplay operations and script execution.
 */
template <typename T>
struct Result {
    bool ok{false};
    T value{};
    std::string error{};

    static Result<T> success(T val) {
        return Result<T>{true, std::move(val), {}};
    }
    static Result<T> failure(std::string err) {
        return Result<T>{false, T{}, std::move(err)};
    }
};

template <>
struct Result<void> {
    bool ok{false};
    std::string error{};

    static Result<void> success() {
        return Result<void>{true, {}};
    }
    static Result<void> failure(std::string err) {
        return Result<void>{false, std::move(err)};
    }
};

/**
 * @brief Four vertical Neo-Kyiv industrial tiers matching the visual asset suite.
 */
enum class SectorBiome : uint8_t {
    SEWER_PIPES = 0,     ///< FLR 01: Concrete drainage tunnels, rusted pipes, rat & mutant hazards
    TOXIC_REACTOR = 1,   ///< FLR 02: Chemical vats, steam corridors, hard-hat mutant workers
    CORPSEC_HUB = 2,     ///< FLR 03: CorpSec checkpoints, server halls, armored troopers & mechs
    SKYBRIDGE_ROOF = 3   ///< FLR 04: Brutalist Kyiv rooftop catwalks, neon skyline, extraction
};

enum class SkillAttribute : uint8_t {
    BALLISTICS = 0,
    ENGINEERING = 1,
    BIO_RESISTANCE = 2,
    NETRUNNING = 3,
    MOBILITY = 4
};

enum class DamageType : uint8_t {
    KINETIC = 0,
    HIGH_VOLTAGE = 1,
    TOXIC_ACID = 2,
    EXPLOSIVE = 3
};

enum class KeycardColor : uint8_t {
    NONE = 0,
    BLUE = 1,
    YELLOW = 2,
    RED = 3
};

struct Vec2i {
    int32_t x{0};
    int32_t y{0};

    constexpr bool operator==(const Vec2i& other) const noexcept {
        return x == other.x && y == other.y;
    }
};

struct Vec3f {
    float x{0.0f};
    float y{0.0f};
    float z{0.0f};
};

inline std::string biomeToString(SectorBiome biome) {
    switch (biome) {
        case SectorBiome::SEWER_PIPES: return "SEWER_PIPES";
        case SectorBiome::TOXIC_REACTOR: return "TOXIC_REACTOR";
        case SectorBiome::CORPSEC_HUB: return "CORPSEC_HUB";
        case SectorBiome::SKYBRIDGE_ROOF: return "SKYBRIDGE_ROOF";
    }
    return "UNKNOWN";
}

inline std::string attributeToString(SkillAttribute attr) {
    switch (attr) {
        case SkillAttribute::BALLISTICS: return "Ballistics";
        case SkillAttribute::ENGINEERING: return "Engineering";
        case SkillAttribute::BIO_RESISTANCE: return "BioResistance";
        case SkillAttribute::NETRUNNING: return "Netrunning";
        case SkillAttribute::MOBILITY: return "Mobility";
    }
    return "Unknown";
}

} // namespace kyiv95
