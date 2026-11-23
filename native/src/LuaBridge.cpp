#include "kyiv95/LuaBridge.hpp"

#include <cctype>
#include <fstream>
#include <sstream>
#include <stdexcept>
#include <unordered_map>

#ifdef KYIV95_USE_SYSTEM_LUA
extern "C" {
#include <lauxlib.h>
#include <lua.h>
#include <lualib.h>
}
#endif

namespace kyiv95 {

#ifdef KYIV95_USE_SYSTEM_LUA

struct LuaBridge::Impl {
    lua_State* L{nullptr};
    std::unordered_map<std::string, HostCallback> callbacks;

    Impl() {
        L = luaL_newstate();
        luaL_openlibs(L);
    }

    ~Impl() {
        if (L) lua_close(L);
    }

    static LuaValue fromLuaStack(lua_State* state, int idx) {
        int type = lua_type(state, idx);
        if (type == LUA_TBOOLEAN) return LuaValue(static_cast<bool>(lua_toboolean(state, idx)));
        if (type == LUA_TNUMBER) return LuaValue(static_cast<double>(lua_tonumber(state, idx)));
        if (type == LUA_TSTRING) return LuaValue(std::string(lua_tostring(state, idx)));
        if (type == LUA_TTABLE) {
            LuaTable tbl;
            int absIdx = lua_absindex(state, idx);
            lua_pushnil(state);
            while (lua_next(state, absIdx) != 0) {
                std::string key;
                if (lua_type(state, -2) == LUA_TNUMBER) {
                    key = std::to_string(static_cast<long long>(lua_tointeger(state, -2)));
                } else {
                    key = lua_tostring(state, -2);
                }
                tbl[key] = fromLuaStack(state, -1);
                lua_pop(state, 1);
            }
            return LuaValue(std::move(tbl));
        }
        return LuaValue{};
    }
};

LuaBridge::LuaBridge() : impl_(std::make_unique<Impl>()) {}
LuaBridge::~LuaBridge() = default;

Result<void> LuaBridge::executeFile(const std::string& path) {
    if (luaL_dofile(impl_->L, path.c_str()) != LUA_OK) {
        std::string err = lua_tostring(impl_->L, -1);
        lua_pop(impl_->L, 1);
        return Result<void>::failure(err);
    }
    return Result<void>::success();
}

Result<void> LuaBridge::executeString(const std::string& source, const std::string& chunkName) {
    if (luaL_loadbuffer(impl_->L, source.data(), source.size(), chunkName.c_str()) != LUA_OK ||
        lua_pcall(impl_->L, 0, LUA_MULTRET, 0) != LUA_OK) {
        std::string err = lua_tostring(impl_->L, -1);
        lua_pop(impl_->L, 1);
        return Result<void>::failure(err);
    }
    return Result<void>::success();
}

void LuaBridge::registerFunction(const std::string& name, HostCallback fn) {
    impl_->callbacks[name] = std::move(fn);
    lua_pushlightuserdata(impl_->L, &impl_->callbacks[name]);
    lua_pushcclosure(impl_->L, [](lua_State* L) -> int {
        auto* cb = static_cast<HostCallback*>(lua_touserdata(L, lua_upvalueindex(1)));
        int n = lua_gettop(L);
        std::vector<LuaValue> args;
        args.reserve(static_cast<size_t>(n));
        for (int i = 1; i <= n; ++i) {
            args.push_back(Impl::fromLuaStack(L, i));
        }
        LuaValue res = (*cb)(args);
        if (res.isBool()) lua_pushboolean(L, res.asBool());
        else if (res.isNumber()) lua_pushnumber(L, res.asNumber());
        else if (res.isString()) lua_pushstring(L, res.asString().c_str());
        else lua_pushnil(L);
        return 1;
    }, 1);
    lua_setglobal(impl_->L, name.c_str());
}

LuaValue LuaBridge::getGlobal(const std::string& name) const {
    lua_getglobal(impl_->L, name.c_str());
    LuaValue val = Impl::fromLuaStack(impl_->L, -1);
    lua_pop(impl_->L, 1);
    return val;
}

void LuaBridge::setGlobal(const std::string& name, LuaValue value) {
    if (value.isBool()) lua_pushboolean(impl_->L, value.asBool());
    else if (value.isNumber()) lua_pushnumber(impl_->L, value.asNumber());
    else if (value.isString()) lua_pushstring(impl_->L, value.asString().c_str());
    else lua_pushnil(impl_->L);
    lua_setglobal(impl_->L, name.c_str());
}

Result<LuaValue> LuaBridge::callExpression(const std::string& expr) {
    std::string wrapped = "return " + expr;
    if (luaL_dostring(impl_->L, wrapped.c_str()) != LUA_OK) {
        std::string err = lua_tostring(impl_->L, -1);
        lua_pop(impl_->L, 1);
        return Result<LuaValue>::failure(err);
    }
    LuaValue res = Impl::fromLuaStack(impl_->L, -1);
    lua_pop(impl_->L, 1);
    return Result<LuaValue>::success(std::move(res));
}

std::string LuaBridge::backendName() const {
    return "Lua 5.4 C API";
}

#else

namespace {

enum class TokKind {
    END,
    IDENT,
    NUMBER,
    STRING,
    LBRACE,
    RBRACE,
    LPAREN,
    RPAREN,
    LBRACK,
    RBRACK,
    EQUALS,
    COMMA,
    SEMI,
    DOT,
    PLUS,
    MINUS,
    STAR,
    SLASH
};

struct Token {
    TokKind kind{TokKind::END};
    std::string text;
};

std::vector<Token> tokenize(const std::string& src) {
    std::vector<Token> tokens;
    size_t i = 0;
    const size_t n = src.size();

    while (i < n) {
        char c = src[i];
        if (std::isspace(static_cast<unsigned char>(c))) {
            ++i;
            continue;
        }
        if (c == '-' && i + 1 < n && src[i + 1] == '-') {
            i += 2;
            if (i + 1 < n && src[i] == '[' && src[i + 1] == '[') {
                i += 2;
                while (i + 1 < n && !(src[i] == ']' && src[i + 1] == ']')) ++i;
                i = std::min(n, i + 2);
            } else {
                while (i < n && src[i] != '\n') ++i;
            }
            continue;
        }
        if (c == '"' || c == '\'') {
            char quote = c;
            ++i;
            std::string val;
            while (i < n && src[i] != quote) {
                if (src[i] == '\\' && i + 1 < n) {
                    char next = src[i + 1];
                    if (next == 'n') val.push_back('\n');
                    else if (next == 't') val.push_back('\t');
                    else val.push_back(next);
                    i += 2;
                } else {
                    val.push_back(src[i++]);
                }
            }
            if (i >= n) throw std::runtime_error("Unterminated Lua string literal");
            ++i;
            tokens.push_back({TokKind::STRING, std::move(val)});
            continue;
        }
        if (std::isdigit(static_cast<unsigned char>(c)) ||
            (c == '.' && i + 1 < n && std::isdigit(static_cast<unsigned char>(src[i + 1])))) {
            size_t start = i;
            while (i < n && (std::isdigit(static_cast<unsigned char>(src[i])) || src[i] == '.')) ++i;
            tokens.push_back({TokKind::NUMBER, src.substr(start, i - start)});
            continue;
        }
        if (std::isalpha(static_cast<unsigned char>(c)) || c == '_') {
            size_t start = i;
            while (i < n && (std::isalnum(static_cast<unsigned char>(src[i])) || src[i] == '_')) ++i;
            tokens.push_back({TokKind::IDENT, src.substr(start, i - start)});
            continue;
        }
        switch (c) {
            case '{': tokens.push_back({TokKind::LBRACE, "{"}); break;
            case '}': tokens.push_back({TokKind::RBRACE, "}"}); break;
            case '(': tokens.push_back({TokKind::LPAREN, "("}); break;
            case ')': tokens.push_back({TokKind::RPAREN, ")"}); break;
            case '[': tokens.push_back({TokKind::LBRACK, "["}); break;
            case ']': tokens.push_back({TokKind::RBRACK, "]"}); break;
            case '=': tokens.push_back({TokKind::EQUALS, "="}); break;
            case ',': tokens.push_back({TokKind::COMMA, ","}); break;
            case ';': tokens.push_back({TokKind::SEMI, ";"}); break;
            case '.': tokens.push_back({TokKind::DOT, "."}); break;
            case '+': tokens.push_back({TokKind::PLUS, "+"}); break;
            case '-': tokens.push_back({TokKind::MINUS, "-"}); break;
            case '*': tokens.push_back({TokKind::STAR, "*"}); break;
            case '/': tokens.push_back({TokKind::SLASH, "/"}); break;
            default:
                throw std::runtime_error(std::string("Unexpected token in Lua script: ") + c);
        }
        ++i;
    }
    tokens.push_back({TokKind::END, ""});
    return tokens;
}

class MiniLuaParser {
public:
    MiniLuaParser(
        std::vector<Token> tokens,
        std::unordered_map<std::string, LuaValue>& globals,
        std::unordered_map<std::string, HostCallback>& callbacks
    ) : tokens_(std::move(tokens)), globals_(globals), callbacks_(callbacks) {}

    std::optional<LuaValue> executeProgram() {
        while (!check(TokKind::END)) {
            if (checkIdent("local")) {
                advance();
            }
            if (checkIdent("return")) {
                advance();
                return parseExpr();
            }
            if (check(TokKind::IDENT)) {
                std::string name = advance().text;
                if (match(TokKind::EQUALS)) {
                    globals_[name] = parseExpr();
                    match(TokKind::SEMI);
                } else if (match(TokKind::LPAREN)) {
                    invokeCall(name);
                    match(TokKind::SEMI);
                } else {
                    throw std::runtime_error("Expected '=' or '(' after identifier: " + name);
                }
            } else if (match(TokKind::SEMI)) {
                continue;
            } else {
                throw std::runtime_error("Unexpected token in Lua chunk: " + peek().text);
            }
        }
        return std::nullopt;
    }

    LuaValue parseExpr() {
        LuaValue lhs = parseTerm();
        while (check(TokKind::PLUS) || check(TokKind::MINUS)) {
            TokKind op = advance().kind;
            LuaValue rhs = parseTerm();
            const double a = lhs.asNumber();
            const double b = rhs.asNumber();
            const double result = (op == TokKind::PLUS) ? (a + b) : (a - b);
            lhs = LuaValue(result);
        }
        return lhs;
    }

private:
    std::vector<Token> tokens_;
    size_t pos_{0};
    std::unordered_map<std::string, LuaValue>& globals_;
    std::unordered_map<std::string, HostCallback>& callbacks_;

    const Token& peek(size_t offset = 0) const {
        if (pos_ + offset >= tokens_.size()) return tokens_.back();
        return tokens_[pos_ + offset];
    }
    bool check(TokKind kind) const { return peek().kind == kind; }
    bool checkIdent(const std::string& word) const {
        return peek().kind == TokKind::IDENT && peek().text == word;
    }
    const Token& advance() {
        const Token& cur = peek();
        if (pos_ + 1 < tokens_.size()) ++pos_;
        return cur;
    }
    bool match(TokKind kind) {
        if (!check(kind)) return false;
        advance();
        return true;
    }

    LuaValue parseTerm() {
        LuaValue lhs = parseUnary();
        while (check(TokKind::STAR) || check(TokKind::SLASH)) {
            TokKind op = advance().kind;
            LuaValue rhs = parseUnary();
            const double a = lhs.asNumber();
            const double b = rhs.asNumber();
            const double result = (op == TokKind::STAR) ? (a * b) : (b == 0.0 ? 0.0 : a / b);
            lhs = LuaValue(result);
        }
        return lhs;
    }

    LuaValue parseUnary() {
        if (match(TokKind::MINUS)) {
            return LuaValue(-parsePrimary().asNumber());
        }
        return parsePrimary();
    }

    LuaValue parsePrimary() {
        if (check(TokKind::NUMBER)) {
            return LuaValue(std::stod(advance().text));
        }
        if (check(TokKind::STRING)) {
            return LuaValue(advance().text);
        }
        if (check(TokKind::LBRACE)) {
            return parseTable();
        }
        if (match(TokKind::LPAREN)) {
            LuaValue v = parseExpr();
            if (!match(TokKind::RPAREN)) throw std::runtime_error("Expected ')'");
            return v;
        }
        if (check(TokKind::IDENT)) {
            std::string name = advance().text;
            if (name == "true") return LuaValue(true);
            if (name == "false") return LuaValue(false);
            if (name == "nil") return LuaValue{};
            if (match(TokKind::LPAREN)) {
                return invokeCall(name);
            }
            LuaValue cur = globals_.count(name) ? globals_.at(name) : LuaValue{};
            while (match(TokKind::DOT)) {
                if (!check(TokKind::IDENT)) throw std::runtime_error("Expected field name after '.'");
                cur = cur.getField(advance().text);
            }
            return cur;
        }
        throw std::runtime_error("Unexpected expression token: " + peek().text);
    }

    LuaValue invokeCall(const std::string& name) {
        std::vector<LuaValue> args;
        if (!check(TokKind::RPAREN)) {
            do {
                args.push_back(parseExpr());
            } while (match(TokKind::COMMA));
        }
        if (!match(TokKind::RPAREN)) throw std::runtime_error("Expected ')' closing call to " + name);
        auto it = callbacks_.find(name);
        if (it == callbacks_.end()) {
            throw std::runtime_error("Undefined Lua host function: " + name);
        }
        return it->second(args);
    }

    LuaValue parseTable() {
        advance(); // '{'
        LuaTable tbl;
        size_t arrayIndex = 1;
        while (!check(TokKind::RBRACE)) {
            if (check(TokKind::END)) throw std::runtime_error("Unterminated Lua table");
            if (check(TokKind::IDENT) && peek(1).kind == TokKind::EQUALS) {
                std::string key = advance().text;
                advance(); // '='
                tbl[key] = parseExpr();
            } else if (match(TokKind::LBRACK)) {
                LuaValue keyVal = parseExpr();
                if (!match(TokKind::RBRACK) || !match(TokKind::EQUALS)) {
                    throw std::runtime_error("Malformed bracketed Lua table key");
                }
                std::string key = keyVal.isNumber()
                    ? std::to_string(keyVal.asInt())
                    : keyVal.asString();
                tbl[key] = parseExpr();
            } else {
                tbl[std::to_string(arrayIndex++)] = parseExpr();
            }
            if (!match(TokKind::COMMA) && !match(TokKind::SEMI)) {
                if (!check(TokKind::RBRACE)) {
                    throw std::runtime_error("Expected ',' or '}' in Lua table");
                }
            }
        }
        advance(); // '}'
        return LuaValue(std::move(tbl));
    }
};

} // namespace

struct LuaBridge::Impl {
    std::unordered_map<std::string, LuaValue> globals;
    std::unordered_map<std::string, HostCallback> callbacks;
};

LuaBridge::LuaBridge() : impl_(std::make_unique<Impl>()) {}
LuaBridge::~LuaBridge() = default;

Result<void> LuaBridge::executeFile(const std::string& path) {
    std::ifstream file(path);
    if (!file.is_open()) {
        return Result<void>::failure("Failed to open Lua script file: " + path);
    }
    std::ostringstream ss;
    ss << file.rdbuf();
    return executeString(ss.str(), path);
}

Result<void> LuaBridge::executeString(const std::string& source, const std::string& chunkName) {
    try {
        auto tokens = tokenize(source);
        MiniLuaParser parser(std::move(tokens), impl_->globals, impl_->callbacks);
        parser.executeProgram();
        return Result<void>::success();
    } catch (const std::exception& ex) {
        return Result<void>::failure("[" + chunkName + "] " + ex.what());
    }
}

void LuaBridge::registerFunction(const std::string& name, HostCallback fn) {
    impl_->callbacks[name] = std::move(fn);
}

LuaValue LuaBridge::getGlobal(const std::string& name) const {
    auto it = impl_->globals.find(name);
    return it == impl_->globals.end() ? LuaValue{} : it->second;
}

void LuaBridge::setGlobal(const std::string& name, LuaValue value) {
    impl_->globals[name] = std::move(value);
}

Result<LuaValue> LuaBridge::callExpression(const std::string& expr) {
    try {
        auto tokens = tokenize("return " + expr);
        MiniLuaParser parser(std::move(tokens), impl_->globals, impl_->callbacks);
        auto res = parser.executeProgram();
        return Result<LuaValue>::success(res.value_or(LuaValue{}));
    } catch (const std::exception& ex) {
        return Result<LuaValue>::failure(ex.what());
    }
}

std::string LuaBridge::backendName() const {
    return "KYIV-95 Embedded C++20 Lua VM";
}

#endif

} // namespace kyiv95
