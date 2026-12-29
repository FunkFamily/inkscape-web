/* SPDX-License-Identifier: GPL-3.0-or-later
 * C ABI for the Inkscape Web drawing engine.
 * The browser editor and a later MCP server should call these same functions.
 */
#ifndef INKSCAPE_WEB_ENGINE_H
#define INKSCAPE_WEB_ENGINE_H

#ifdef __cplusplus
extern "C" {
#endif

void *ink_engine_create(void);
void ink_engine_destroy(void *engine);

int ink_engine_new_document(void *engine, double width, double height);
int ink_engine_load_svg(void *engine, const char *svg);
const char *ink_engine_save_svg(void *engine);
const char *ink_engine_state_json(void *engine);
const char *ink_engine_last_error(void *engine);

const char *ink_engine_add_rect(void *engine, double x, double y, double w, double h);
const char *ink_engine_add_ellipse(void *engine, double cx, double cy, double rx, double ry);
const char *ink_engine_add_star(void *engine, double cx, double cy, double r1, double r2, int sides);
const char *ink_engine_add_polygon(void *engine, double cx, double cy, double r, int sides);
const char *ink_engine_add_path(void *engine, const char *d);
const char *ink_engine_add_text(void *engine, double x, double y, const char *text);

int ink_engine_select(void *engine, const char *ids_csv, int additive);
int ink_engine_clear_selection(void *engine);
int ink_engine_delete_selection(void *engine);

int ink_engine_translate_selection(void *engine, double dx, double dy);
int ink_engine_scale_selection(void *engine, double sx, double sy, double ox, double oy);
int ink_engine_rotate_selection(void *engine, double degrees, double ox, double oy);

int ink_engine_set_fill(void *engine, const char *fill);
int ink_engine_set_stroke(void *engine, const char *stroke);
int ink_engine_set_stroke_width(void *engine, double width);
int ink_engine_set_opacity(void *engine, double opacity);
int ink_engine_set_text(void *engine, const char *text);

int ink_engine_boolean(void *engine, const char *op);
int ink_engine_convert_to_path(void *engine);

const char *ink_engine_nodes_json(void *engine);
int ink_engine_move_node(void *engine, int node_index, double x, double y);
int ink_engine_move_handle(void *engine, int node_index, int handle, double x, double y);

int ink_engine_raise(void *engine);
int ink_engine_lower(void *engine);
int ink_engine_raise_to_front(void *engine);
int ink_engine_lower_to_back(void *engine);

const char *ink_engine_add_layer(void *engine, const char *label);
int ink_engine_set_current_layer(void *engine, const char *id);
int ink_engine_rename_layer(void *engine, const char *id, const char *label);
int ink_engine_delete_layer(void *engine, const char *id);
int ink_engine_toggle_layer_visibility(void *engine, const char *id);

int ink_engine_undo(void *engine);
int ink_engine_redo(void *engine);
int ink_engine_begin_undo_group(void *engine);
int ink_engine_end_undo_group(void *engine);

int ink_engine_revision(void *engine);
const char *ink_engine_hit_test(void *engine, double x, double y);
const char *ink_engine_changes_json(void *engine);
int ink_engine_undo_depth(void *engine);
int ink_engine_undo_bytes(void *engine);

/* Extra document commands used by tools, dialogs, guides, and grids.
 * op names are stable strings such as "duplicate", "group", "setNamedview".
 * Unused string args may be null. Unused numbers may be 0.
 * Returns a string result (id, json, or empty) owned by the engine.
 */
const char *ink_engine_run(void *engine, const char *op, const char *a, const char *b,
                           double n1, double n2, double n3, double n4);
const char *ink_engine_query(void *engine, const char *op, const char *a);

#ifdef __cplusplus
}
#endif

#endif
