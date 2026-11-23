CXX      := g++
CXXFLAGS := -std=c++20 -O2 -Wall -Wextra -Wpedantic -Iinclude
BUILD_DIR := build

CORE_SRCS := \
	src/LuaBridge.cpp \
	src/ProcGen.cpp \
	src/Skills.cpp \
	src/Inventory.cpp \
	src/Crafting.cpp \
	src/Quests.cpp \
	src/Combat.cpp \
	src/Engine.cpp

TEST_SRCS := \
	tests/test_main.cpp \
	tests/test_procgen.cpp \
	tests/test_skills.cpp \
	tests/test_inventory_crafting.cpp \
	tests/test_quests_lua.cpp \
	tests/test_combat_engine.cpp

CORE_OBJS := $(patsubst src/%.cpp,$(BUILD_DIR)/src/%.o,$(CORE_SRCS))
TEST_OBJS := $(patsubst tests/%.cpp,$(BUILD_DIR)/tests/%.o,$(TEST_SRCS))
TEST_BIN  := $(BUILD_DIR)/kyiv95_tests

.PHONY: all build test test-json clean

all: build

build: $(TEST_BIN)

$(BUILD_DIR)/src/%.o: src/%.cpp
	@mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BUILD_DIR)/tests/%.o: tests/%.cpp
	@mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(TEST_BIN): $(CORE_OBJS) $(TEST_OBJS)
	$(CXX) $(CXXFLAGS) $^ -o $@

test: $(TEST_BIN)
	./$(TEST_BIN)

test-json: $(TEST_BIN)
	./$(TEST_BIN) --json

clean:
	rm -rf $(BUILD_DIR)
