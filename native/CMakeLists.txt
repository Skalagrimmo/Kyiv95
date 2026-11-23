cmake_minimum_required(VERSION 3.20)
project(KYIV95_Engine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(KYIV95_USE_SYSTEM_LUA "Link against system Lua 5.4 library instead of built-in VM" OFF)
option(KYIV95_BUILD_TESTS "Build unit test suite" ON)

add_library(kyiv95_core STATIC
    src/LuaBridge.cpp
    src/ProcGen.cpp
    src/Skills.cpp
    src/Inventory.cpp
    src/Crafting.cpp
    src/Quests.cpp
    src/Combat.cpp
    src/Engine.cpp
)

target_include_directories(kyiv95_core
    PUBLIC
        $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>
)

target_compile_options(kyiv95_core PRIVATE
    $<$<CXX_COMPILER_ID:GNU,Clang>:-Wall -Wextra -Wpedantic>
    $<$<CXX_COMPILER_ID:MSVC>:/W4>
)

if(KYIV95_USE_SYSTEM_LUA)
    find_package(Lua 5.4 REQUIRED)
    target_include_directories(kyiv95_core PUBLIC ${LUA_INCLUDE_DIR})
    target_link_libraries(kyiv95_core PUBLIC ${LUA_LIBRARIES})
    target_compile_definitions(kyiv95_core PUBLIC KYIV95_USE_SYSTEM_LUA=1)
endif()

if(KYIV95_BUILD_TESTS)
    enable_testing()
    add_executable(kyiv95_tests
        tests/test_main.cpp
        tests/test_procgen.cpp
        tests/test_skills.cpp
        tests/test_inventory_crafting.cpp
        tests/test_quests_lua.cpp
        tests/test_combat_engine.cpp
    )
    target_link_libraries(kyiv95_tests PRIVATE kyiv95_core)
    add_test(NAME KYIV95_UnitTests COMMAND kyiv95_tests)
endif()
