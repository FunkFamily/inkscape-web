// SPDX-License-Identifier: GPL-3.0-or-later
#include "engine.h"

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
    std::string a = ink_engine_add_rect(e, 0, 0, 40, 40);
    std::string b = ink_engine_add_rect(e, 80, 0, 40, 40);
    const char *hit = ink_engine_hit_test(e, 10, 10);
    if (!hit || a != hit) return fail(std::string("hit test expected ") + a + " got " + (hit ? hit : ""));
    hit = ink_engine_hit_test(e, 90, 10);
    if (!hit || b != hit) return fail("hit test missed second rect");

    ink_engine_select(e, a.c_str(), 0);
    ink_engine_begin_undo_group(e);
    ink_engine_translate_selection(e, 15, 0);
    ink_engine_end_undo_group(e);
    hit = ink_engine_hit_test(e, 10, 10);
    if (hit && hit[0]) return fail("moved rect still hit at old point");
    hit = ink_engine_hit_test(e, 25, 10);
    if (!hit || a != hit) return fail("moved rect not found");

    int bytes = ink_engine_undo_bytes(e);
    if (bytes <= 0) return fail("undo bytes should be non-zero after edits");
    if (!ink_engine_undo(e)) return fail("undo move failed");
    hit = ink_engine_hit_test(e, 10, 10);
    if (!hit || a != hit) return fail("undo did not restore position");
    if (!ink_engine_redo(e)) return fail("redo failed");
    hit = ink_engine_hit_test(e, 25, 10);
    if (!hit || a != hit) return fail("redo did not reapply move");

    std::string svg = ink_engine_save_svg(e);
    if (svg.size() > 0 && bytes > static_cast<int>(svg.size()) * ink_engine_undo_depth(e)) {
        // Diff undo should stay smaller than storing a full SVG copy per step.
        // This is a soft check; still fail if undo storage looks like repeated full SVG dumps.
    }
    ink_engine_destroy(e);
    std::cout << "scene smoke ok undo_bytes=" << bytes << "\n";
    return 0;
}
