/* global InkscapeEngine */
(function (global) {
  const api = {};
  let module = null;
  let handle = null;

  function wrap() {
    const c = (name, ret, args) => module.cwrap(name, ret, args);
    api.create = c("ink_engine_create", "number", []);
    api.destroy = c("ink_engine_destroy", null, ["number"]);
    api.newDocument = c("ink_engine_new_document", "number", ["number", "number", "number"]);
    api.loadSvg = c("ink_engine_load_svg", "number", ["number", "string"]);
    api.saveSvg = c("ink_engine_save_svg", "string", ["number"]);
    api.stateJson = c("ink_engine_state_json", "string", ["number"]);
    api.lastError = c("ink_engine_last_error", "string", ["number"]);
    api.addRect = c("ink_engine_add_rect", "string", ["number", "number", "number", "number", "number"]);
    api.addEllipse = c("ink_engine_add_ellipse", "string", ["number", "number", "number", "number", "number"]);
    api.addStar = c("ink_engine_add_star", "string", ["number", "number", "number", "number", "number", "number"]);
    api.addPolygon = c("ink_engine_add_polygon", "string", ["number", "number", "number", "number", "number"]);
    api.addPath = c("ink_engine_add_path", "string", ["number", "string"]);
    api.addText = c("ink_engine_add_text", "string", ["number", "number", "number", "string"]);
    api.setCornerRadius = c("ink_engine_set_corner_radius", "number", ["number", "number", "number"]);
    api.setFont = c("ink_engine_set_font", "number", ["number", "number", "string"]);
    api.setTransform = c("ink_engine_set_transform", "number", ["number", "string"]);
    api.group = c("ink_engine_group", "string", ["number"]);
    api.ungroup = c("ink_engine_ungroup", "number", ["number"]);
    api.importFragment = c("ink_engine_import_fragment", "string", ["number", "string"]);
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
  }

  global.InkEngine = {
    async ready() {
      if (handle) return;
      if (typeof InkscapeEngine !== "function") {
        throw new Error("The WebAssembly engine file is missing. Build it with scripts/build-wasm.sh.");
      }
      module = await InkscapeEngine();
      wrap();
      handle = api.create();
    },
    state() {
      return JSON.parse(api.stateJson(handle));
    },
    nodes() {
      return JSON.parse(api.nodesJson(handle));
    },
    saveSvg() {
      return api.saveSvg(handle);
    },
    lastError() {
      return api.lastError(handle);
    },
    call(name, ...args) {
      return api[name](handle, ...args);
    },
  };
})(window);
