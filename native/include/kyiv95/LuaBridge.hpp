#pragma once

/**
 * @file LuaBridge.hpp
 * @brief Cross-platform Lua 5.4 script runtime abstraction and embedded fallback VM.
 *
 * When compiled with KYIV95_USE_SYSTEM_LUA=1, binds directly to Lua 5.4 C API.
 * Otherwise, uses a deterministic C++20 embedded Lua table/script evaluator so
 * modding scripts and unit tests run natively with zero external dependencies.
 */

#include "Types.hpp"

#include <functional>
#include <map>
#include <memory>
#include <string>
#include <variant>
#include <vector>

namespace kyiv95 {

struct LuaValue;
using LuaTable = std::map<std::string, LuaValue>;

/**
 * @brief Dynamically-typed Lua value supporting nil, bool, number, string, and nested tables.
 */
struct LuaValue {
    using Storage = std::variant<std::monostate, bool, double, std::string, std::shared_ptr<LuaTable>>;
    Storage data{std::monostate{}};

    LuaValue() = default;
    LuaValue(bool b) : data(b) {}
    LuaValue(int i) : data(static_cast<double>(i)) {}
    LuaValue(double d) : data(d) {}
    LuaValue(const char* s) : data(std::string(s)) {}
    LuaValue(std::string s) : data(std::move(s)) {}
    LuaValue(LuaTable tbl) : data(std::make_shared<LuaTable>(std::move(tbl))) {}

    bool isNil() const noexcept { return std::holds_alternative<std::monostate>(data); }
    bool isBool() const noexcept { return std::holds_alternative<bool>(data); }
    bool isNumber() const noexcept { return std::holds_alternative<double>(data); }
    bool isString() const noexcept { return std::holds_alternative<std::string>(data); }
    bool isTable() const noexcept { return std::holds_alternative<std::shared_ptr<LuaTable>>(data); }

    bool asBool(bool fallback = false) const noexcept {
        if (auto* p = std::get_if<bool>(&data)) return *p;
        if (auto* n = std::get_if<double>(&data)) return *n != 0.0;
        return fallback;
    }

    double asNumber(double fallback = 0.0) const noexcept {
        if (auto* p = std::get_if<double>(&data)) return *p;
        return fallback;
    }

    int32_t asInt(int32_t fallback = 0) const noexcept {
        if (auto* p = std::get_if<double>(&data)) return static_cast<int32_t>(*p);
        return fallback;
    }

    std::string asString(const std::string& fallback = "") const {
        if (auto* p = std::get_if<std::string>(&data)) return *p;
        return fallback;
    }

    const LuaTable* asTable() const noexcept {
        if (auto* p = std::get_if<std::shared_ptr<LuaTable>>(&data)) return p->get();
        return nullptr;
    }

    LuaValue getField(const std::string& key) const {
        const auto* tbl = asTable();
        if (!tbl) return LuaValue{};
        auto it = tbl->find(key);
        return it == tbl->end() ? LuaValue{} : it->second;
    }

    std::vector<LuaValue> asArray() const {
        std::vector<LuaValue> out;
        const auto* tbl = asTable();
        if (!tbl) return out;
        for (size_t i = 1;; ++i) {
            auto it = tbl->find(std::to_string(i));
            if (it == tbl->end()) break;
            out.push_back(it->second);
        }
        return out;
    }
};

using HostCallback = std::function<LuaValue(const std::vector<LuaValue>&)>;

/**
 * @brief Interface for executing Lua scripts and exchanging structured tables/callbacks with C++.
 */
class IScriptRuntime {
public:
    virtual ~IScriptRuntime() = default;

    virtual Result<void> executeFile(const std::string& path) = 0;
    virtual Result<void> executeString(const std::string& source, const std::string& chunkName = "chunk") = 0;
    virtual void registerFunction(const std::string& name, HostCallback fn) = 0;
    virtual LuaValue getGlobal(const std::string& name) const = 0;
    virtual void setGlobal(const std::string& name, LuaValue value) = 0;
    virtual Result<LuaValue> callExpression(const std::string& expr) = 0;
    virtual std::string backendName() const = 0;
};

/**
 * @brief Concrete dual-mode Lua bridge (Lua 5.4 C API or built-in C++20 Lua VM).
 */
class LuaBridge final : public IScriptRuntime {
public:
    LuaBridge();
    ~LuaBridge() override;

    Result<void> executeFile(const std::string& path) override;
    Result<void> executeString(const std::string& source, const std::string& chunkName = "chunk") override;
    void registerFunction(const std::string& name, HostCallback fn) override;
    LuaValue getGlobal(const std::string& name) const override;
    void setGlobal(const std::string& name, LuaValue value) override;
    Result<LuaValue> callExpression(const std::string& expr) override;
    std::string backendName() const override;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

} // namespace kyiv95
