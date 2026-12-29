/* global InkscapeEngine */
let module = null;
let handle = null;
let api = {};

function wrap() {
  const c = (name, ret, args) => module.cwrap(name, ret, args);
  api.create = c("ink_engine_create", "number", []);
  api.newDocument = c("ink_engine_new_document", "number", ["number", "number", "number"]);
  api.loadSvg = c("ink_engine_load_svg", "number", ["number", "string"]);
  api.saveSvg = c("ink_engine_save_svg", "string", ["number"]);
  api.stateJson = c("ink_engine_state_json", "string", ["number"]);
  api.changesJson = c("ink_engine_changes_json", "string", ["number"]);
  api.lastError = c("ink_engine_last_error", "string", ["number"]);
  api.addRect = c("ink_engine_add_rect", "string", ["number", "number", "number", "number", "number"]);
  api.addEllipse = c("ink_engine_add_ellipse", "string", ["number", "number", "number", "number", "number"]);
  api.addStar = c("ink_engine_add_star", "string", ["number", "number", "number", "number", "number", "number"]);
  api.addPolygon = c("ink_engine_add_polygon", "string", ["number", "number", "number", "number", "number"]);
  api.addPath = c("ink_engine_add_path", "string", ["number", "string"]);
  api.addText = c("ink_engine_add_text", "string", ["number", "number", "number", "string"]);
  api.select = c("ink_engine_select", "number", ["number", "string", "number"]);
  api.clearSelection = c("ink_engine_clear_selection", "number", ["number"]);
  api.deleteSelection = c("ink_engine_delete_selection", "number", ["number"]);
  api.translate = c("ink_engine_translate_selection", "number", ["number", "number", "number"]);
  api.scale = c("ink_engine_scale_selection", "number", ["number", "number", "number", "number", "number"]);
  api.rotate = c("ink_engine_rotate_selection", "number", ["number", "number", "number", "number"]);
  api.setFill = c("ink_engine_set_fill", "number", ["number", "string"]);
  api.setStroke = c("ink_engine_set_stroke", "number", ["number", "string"]);
  api.setStrokeWidth = c("ink_engine_set_stroke_width", "number", ["number", "number"]);
  api.setOpacity = c("ink_engine_set_opacity", "number", ["number", "number"]);
  api.setText = c("ink_engine_set_text", "number", ["number", "string"]);
  api.booleanOp = c("ink_engine_boolean", "number", ["number", "string"]);
  api.convertToPath = c("ink_engine_convert_to_path", "number", ["number"]);
  api.nodesJson = c("ink_engine_nodes_json", "string", ["number"]);
  api.moveNode = c("ink_engine_move_node", "number", ["number", "number", "number", "number"]);
  api.moveHandle = c("ink_engine_move_handle", "number", ["number", "number", "number", "number", "number"]);
  api.raise = c("ink_engine_raise", "number", ["number"]);
  api.lower = c("ink_engine_lower", "number", ["number"]);
  api.raiseFront = c("ink_engine_raise_to_front", "number", ["number"]);
  api.lowerBack = c("ink_engine_lower_to_back", "number", ["number"]);
  api.addLayer = c("ink_engine_add_layer", "string", ["number", "string"]);
  api.setCurrentLayer = c("ink_engine_set_current_layer", "number", ["number", "string"]);
  api.renameLayer = c("ink_engine_rename_layer", "number", ["number", "string", "string"]);
  api.deleteLayer = c("ink_engine_delete_layer", "number", ["number", "string"]);
  api.toggleLayer = c("ink_engine_toggle_layer_visibility", "number", ["number", "string"]);
  api.undo = c("ink_engine_undo", "number", ["number"]);
  api.redo = c("ink_engine_redo", "number", ["number"]);
  api.beginUndo = c("ink_engine_begin_undo_group", "number", ["number"]);
  api.endUndo = c("ink_engine_end_undo_group", "number", ["number"]);
  api.hitTest = c("ink_engine_hit_test", "string", ["number", "number", "number"]);
  api.undoBytes = c("ink_engine_undo_bytes", "number", ["number"]);
  api.undoDepth = c("ink_engine_undo_depth", "number", ["number"]);
  api.run = c("ink_engine_run", "string", ["number", "string", "string", "string", "number", "number", "number", "number"]);
  api.query = c("ink_engine_query", "string", ["number", "string", "string"]);
}

function snapshot() {
  return {
    changes: JSON.parse(api.changesJson(handle)),
    undoBytes: api.undoBytes(handle),
    undoDepth: api.undoDepth(handle),
  };
}

self.onmessage = async (evt) => {
  const msg = evt.data || {};
  try {
    if (msg.cmd === "init") {
      importScripts("../engine/inkscape-engine.js");
      module = await InkscapeEngine({
        locateFile: (path) => "../engine/" + path,
      });
      wrap();
      handle = api.create();
      self.postMessage({ id: msg.id, ok: true, ...snapshot() });
      return;
    }
    if (!handle) throw new Error("engine worker is not ready");
    let result = null;
    let changes = null;
    if (msg.cmd === "call") {
      result = api[msg.name](handle, ...(msg.args || []));
      changes = snapshot();
    } else if (msg.cmd === "saveSvg") {
      result = api.saveSvg(handle);
    } else if (msg.cmd === "nodes") {
      result = JSON.parse(api.nodesJson(handle));
    } else if (msg.cmd === "state") {
      result = JSON.parse(api.stateJson(handle));
    } else if (msg.cmd === "run") {
      result = api.run(handle, msg.op || "", msg.a || "", msg.b || "", msg.n1 || 0, msg.n2 || 0, msg.n3 || 0, msg.n4 || 0);
      changes = snapshot();
    } else if (msg.cmd === "query") {
      result = api.query(handle, msg.op || "", msg.a || "");
    } else if (msg.cmd === "exportPng") {
      const svg = api.saveSvg(handle);
      result = { svg, width: msg.width, height: msg.height };
    } else {
      throw new Error("unknown worker command");
    }
    const error = api.lastError(handle);
    const payload = {
      id: msg.id,
      ok: true,
      result,
      error,
      undoBytes: api.undoBytes(handle),
      undoDepth: api.undoDepth(handle),
    };
    if (changes) Object.assign(payload, changes);
    self.postMessage(payload);
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: String(err && err.message ? err.message : err) });
  }
};
