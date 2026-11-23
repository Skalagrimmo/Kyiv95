#pragma once

/**
 * @file TestFramework.hpp
 * @brief Lightweight zero-dependency C++20 unit test harness with JSON & CLI reporters.
 */

#include <chrono>
#include <cmath>
#include <filesystem>
#include <functional>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace kyiv95::test {

inline std::string resolveScriptsDir() {
    if (std::filesystem::exists("scripts")) return "scripts";
    if (std::filesystem::exists("native/scripts")) return "native/scripts";
    return "../scripts";
}

struct TestCaseEntry {
    std::string suite;
    std::string name;
    std::function<void()> fn;
};

struct TestResultRecord {
    std::string suite;
    std::string name;
    bool passed{false};
    std::string message;
    double durationMs{0.0};
};

class TestRegistry {
public:
    static TestRegistry& instance() {
        static TestRegistry reg;
        return reg;
    }

    void add(std::string suite, std::string name, std::function<void()> fn) {
        cases_.push_back({std::move(suite), std::move(name), std::move(fn)});
    }

    int runAll(bool jsonOutput) const {
        std::vector<TestResultRecord> results;
        int passedCount = 0;
        int failedCount = 0;

        for (const auto& tc : cases_) {
            auto t0 = std::chrono::steady_clock::now();
            TestResultRecord rec{tc.suite, tc.name, true, "OK", 0.0};
            try {
                tc.fn();
                ++passedCount;
            } catch (const std::exception& ex) {
                rec.passed = false;
                rec.message = ex.what();
                ++failedCount;
            } catch (...) {
                rec.passed = false;
                rec.message = "Unknown non-std exception";
                ++failedCount;
            }
            auto t1 = std::chrono::steady_clock::now();
            rec.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
            results.push_back(std::move(rec));
        }

        if (jsonOutput) {
            std::cout << "{\n  \"total\": " << results.size()
                      << ",\n  \"passed\": " << passedCount
                      << ",\n  \"failed\": " << failedCount
                      << ",\n  \"cases\": [\n";
            for (size_t i = 0; i < results.size(); ++i) {
                const auto& r = results[i];
                std::cout << "    {\"suite\": \"" << escapeJson(r.suite)
                          << "\", \"name\": \"" << escapeJson(r.name)
                          << "\", \"passed\": " << (r.passed ? "true" : "false")
                          << ", \"durationMs\": " << r.durationMs
                          << ", \"message\": \"" << escapeJson(r.message) << "\"}";
                if (i + 1 < results.size()) std::cout << ",";
                std::cout << "\n";
            }
            std::cout << "  ]\n}\n";
        } else {
            for (const auto& r : results) {
                std::cout << (r.passed ? "[PASS] " : "[FAIL] ")
                          << r.suite << "::" << r.name
                          << " (" << r.durationMs << " ms)";
                if (!r.passed) std::cout << " -> " << r.message;
                std::cout << "\n";
            }
            std::cout << "\nSummary: " << passedCount << " passed, "
                      << failedCount << " failed, " << results.size() << " total.\n";
        }

        return failedCount == 0 ? 0 : 1;
    }

private:
    std::vector<TestCaseEntry> cases_;

    static std::string escapeJson(const std::string& s) {
        std::ostringstream out;
        for (char c : s) {
            if (c == '"') out << "\\\"";
            else if (c == '\\') out << "\\\\";
            else if (c == '\n') out << "\\n";
            else out << c;
        }
        return out.str();
    }
};

struct AutoRegister {
    AutoRegister(const char* suite, const char* name, std::function<void()> fn) {
        TestRegistry::instance().add(suite, name, std::move(fn));
    }
};

} // namespace kyiv95::test

#define KYIV_CONCAT_INNER(a, b) a##b
#define KYIV_CONCAT(a, b) KYIV_CONCAT_INNER(a, b)

#define TEST_CASE(suite, name) \
    static void KYIV_CONCAT(kyiv_test_fn_, __LINE__)(); \
    static ::kyiv95::test::AutoRegister KYIV_CONCAT(kyiv_test_reg_, __LINE__)( \
        suite, name, &KYIV_CONCAT(kyiv_test_fn_, __LINE__)); \
    static void KYIV_CONCAT(kyiv_test_fn_, __LINE__)()

#define ASSERT_TRUE(cond) \
    do { if (!(cond)) { throw std::runtime_error("ASSERT_TRUE failed: " #cond); } } while (false)

#define ASSERT_FALSE(cond) \
    do { if ((cond)) { throw std::runtime_error("ASSERT_FALSE failed: " #cond); } } while (false)

#define ASSERT_EQ(a, b) \
    do { \
        if (!((a) == (b))) { \
            std::ostringstream _ss; \
            _ss << "ASSERT_EQ failed: " #a " != " #b; \
            throw std::runtime_error(_ss.str()); \
        } \
    } while (false)

#define ASSERT_NEAR(a, b, eps) \
    do { \
        if (std::fabs(static_cast<double>(a) - static_cast<double>(b)) > static_cast<double>(eps)) { \
            std::ostringstream _ss; \
            _ss << "ASSERT_NEAR failed: |" << (a) << " - " << (b) << "| > " << (eps); \
            throw std::runtime_error(_ss.str()); \
        } \
    } while (false)
