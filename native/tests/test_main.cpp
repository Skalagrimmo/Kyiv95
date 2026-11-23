#include "TestFramework.hpp"

#include <string>

int main(int argc, char** argv) {
    bool jsonOutput = false;
    for (int i = 1; i < argc; ++i) {
        if (std::string(argv[i]) == "--json") {
            jsonOutput = true;
        }
    }
    return kyiv95::test::TestRegistry::instance().runAll(jsonOutput);
}
