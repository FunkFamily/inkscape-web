// SPDX-License-Identifier: GPL-3.0-or-later
#include "engine.h"

#include <cmath>
#include <iostream>
#include <string>

static int fail(const std::string &msg)
{
    std::cerr << "FAIL: " << msg << "\n";
    return 1;
}

int main()
{
    void *e = ink_engine_create();
    std::string id1 = ink_engine_add_rect(e, 0, 0, 10, 10);
    std::string id2 = ink_engine_add_rect(e, 5, 5, 10, 10);
    std::string state = ink_engine_state_json(e);
    if (state.find(id1) == std::string::npos || state.find(id2) == std::string::npos) {
        return fail("rectangles missing from state");
    }
    ink_engine_select(e, (id1 + "," + id2).c_str(), 0);
    if (!ink_engine_boolean(e, "union")) {
        return fail(std::string("union failed: ") + ink_engine_last_error(e));
    }
    std::string svg = ink_engine_save_svg(e);
    if (svg.find("<path") == std::string::npos) {
        return fail("union did not produce a path");
    }
    if (svg.find("inkscape:groupmode=\"layer\"") == std::string::npos) {
        return fail("saved SVG is missing an Inkscape layer");
    }
    if (!ink_engine_undo(e)) {
        return fail("undo failed");
    }
    svg = ink_engine_save_svg(e);
    if (svg.find(id1) == std::string::npos) {
        return fail("undo did not restore rectangles");
    }
    ink_engine_destroy(e);
    std::cout << "engine smoke ok\n";
    std::cout << svg.substr(0, 200) << "\n";
    return 0;
}
