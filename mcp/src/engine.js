// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const path = require("node:path");

const ENGINE_JS = path.resolve(__dirname, "../../web/engine/inkscape-engine.js");

let modulePromise = null;

function loadModule() {
  if (!modulePromise) {
    const factory = require(ENGINE_JS);
    modulePromise = factory();
  }
  return modulePromise;
}

class DrawingEngine {
  constructor(mod) {
    this.mod = mod;
    this.handle = mod._ink_engine_create();
    this.open = false;
  }

  destroy() {
    if (this.handle) {
      this.mod._ink_engine_destroy(this.handle);
      this.handle = 0;
    }
  }

  call(name, ret, types, args) {
    return this.mod.ccall(name, ret, types, args);
  }

  lastError() {
    return this.call("ink_engine_last_error", "string", ["number"], [this.handle]) || "";
  }

  requireOpen() {
    if (!this.open) {
      const err = new Error("No document is open. Call create_document or open_document first.");
      err.code = "no_document";
      throw err;
    }
  }

  newDocument(width, height) {
    const ok = this.call("ink_engine_new_document", "number", ["number", "number", "number"], [
      this.handle,
      width,
      height,
    ]);
    if (!ok) throw new Error(this.lastError() || "could not create document");
    this.open = true;
  }

  loadSvg(svg) {
    const ok = this.call("ink_engine_load_svg", "number", ["number", "string"], [this.handle, svg]);
    if (!ok) throw new Error(this.lastError() || "could not open SVG");
    this.open = true;
  }

  saveSvg() {
    this.requireOpen();
    return this.call("ink_engine_save_svg", "string", ["number"], [this.handle]);
  }

  state() {
    this.requireOpen();
    return JSON.parse(this.call("ink_engine_state_json", "string", ["number"], [this.handle]));
  }

  select(ids) {
    const csv = Array.isArray(ids) ? ids.join(",") : String(ids || "");
    this.call("ink_engine_select", "number", ["number", "string", "number"], [this.handle, csv, 0]);
  }

  addRect(x, y, w, h) {
    return this.call("ink_engine_add_rect", "string", ["number", "number", "number", "number", "number"], [
      this.handle, x, y, w, h,
    ]);
  }

  addEllipse(cx, cy, rx, ry) {
    return this.call("ink_engine_add_ellipse", "string", ["number", "number", "number", "number", "number"], [
      this.handle, cx, cy, rx, ry,
    ]);
  }

  addStar(cx, cy, r1, r2, sides) {
    return this.call(
      "ink_engine_add_star",
      "string",
      ["number", "number", "number", "number", "number", "number"],
      [this.handle, cx, cy, r1, r2, sides],
    );
  }

  addPolygon(cx, cy, r, sides) {
    return this.call("ink_engine_add_polygon", "string", ["number", "number", "number", "number", "number"], [
      this.handle, cx, cy, r, sides,
    ]);
  }

  addPath(d) {
    return this.call("ink_engine_add_path", "string", ["number", "string"], [this.handle, d]);
  }

  addText(x, y, text) {
    return this.call("ink_engine_add_text", "string", ["number", "number", "number", "string"], [
      this.handle, x, y, text,
    ]);
  }

  setFill(fill) {
    this.call("ink_engine_set_fill", "number", ["number", "string"], [this.handle, fill]);
  }

  setStroke(stroke) {
    this.call("ink_engine_set_stroke", "number", ["number", "string"], [this.handle, stroke]);
  }

  setStrokeWidth(width) {
    this.call("ink_engine_set_stroke_width", "number", ["number", "number"], [this.handle, width]);
  }

  setOpacity(opacity) {
    this.call("ink_engine_set_opacity", "number", ["number", "number"], [this.handle, opacity]);
  }

  setCornerRadius(rx, ry) {
    const ok = this.call("ink_engine_set_corner_radius", "number", ["number", "number", "number"], [
      this.handle, rx, ry,
    ]);
    if (!ok) throw new Error(this.lastError() || "could not set corner radius");
  }

  setFont(size, family) {
    const ok = this.call("ink_engine_set_font", "number", ["number", "number", "string"], [
      this.handle, size || 0, family || "",
    ]);
    if (!ok) throw new Error(this.lastError() || "could not set font");
  }

  setTransform(transform) {
    const ok = this.call("ink_engine_set_transform", "number", ["number", "string"], [
      this.handle, transform || "",
    ]);
    if (!ok) throw new Error(this.lastError() || "could not set transform");
  }

  translate(dx, dy) {
    this.call("ink_engine_translate_selection", "number", ["number", "number", "number"], [this.handle, dx, dy]);
  }

  scale(sx, sy, ox, oy) {
    this.call("ink_engine_scale_selection", "number", ["number", "number", "number", "number", "number"], [
      this.handle, sx, sy, ox, oy,
    ]);
  }

  rotate(degrees, ox, oy) {
    this.call("ink_engine_rotate_selection", "number", ["number", "number", "number", "number"], [
      this.handle, degrees, ox, oy,
    ]);
  }

  group() {
    const id = this.call("ink_engine_group", "string", ["number"], [this.handle]);
    if (!id) throw new Error(this.lastError() || "could not group");
    return id;
  }

  ungroup() {
    const ok = this.call("ink_engine_ungroup", "number", ["number"], [this.handle]);
    if (!ok) throw new Error(this.lastError() || "could not ungroup");
  }

  booleanOp(op) {
    const ok = this.call("ink_engine_boolean", "number", ["number", "string"], [this.handle, op]);
    if (!ok) throw new Error(this.lastError() || "boolean operation failed");
    const state = this.state();
    return state.selection[0] || "";
  }

  importFragment(svg) {
    const ids = this.call("ink_engine_import_fragment", "string", ["number", "string"], [this.handle, svg]);
    if (!ids) throw new Error(this.lastError() || "could not import SVG");
    return ids.split(",").filter((id) => id && id !== "defs");
  }

  beginUndo() {
    this.call("ink_engine_begin_undo_group", "number", ["number"], [this.handle]);
  }

  endUndo() {
    this.call("ink_engine_end_undo_group", "number", ["number"], [this.handle]);
  }
}

async function createEngine() {
  const mod = await loadModule();
  return new DrawingEngine(mod);
}

module.exports = { createEngine, ENGINE_JS };
