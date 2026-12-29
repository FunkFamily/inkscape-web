/* SPDX-License-Identifier: GPL-2.0-or-later
 * Text tool and text styling modeled on Inkscape
 * src/ui/tools/text-tool.cpp and src/object/sp-text.cpp
 * (commit 4c39eccb3adaa568a8b535c4a522058c57405a65).
 */
(function (global) {
  const DEFAULTS = {
    family: "sans-serif",
    size: 40,
    weight: "normal",
    style: "normal",
    align: "start",
    lineHeight: 1.25,
    fill: "black",
  };

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function styleCss(st) {
    return "font-size:" + st.size + "px;font-family:" + st.family
      + ";font-weight:" + st.weight + ";font-style:" + st.style
      + ";line-height:" + st.lineHeight + ";text-align:" + st.align
      + ";text-anchor:" + (st.align === "middle" ? "middle" : st.align === "end" ? "end" : "start")
      + ";fill:" + st.fill + ";stroke:none";
  }

  function textSvg(opts) {
    const st = Object.assign({}, DEFAULTS, opts.style || {});
    const lines = String(opts.text || "").split("\n");
    const x = opts.x;
    const y = opts.y;
    let inner = "";
    lines.forEach((line, i) => {
      const ly = y + i * st.size * st.lineHeight;
      inner += '<tspan sodipodi:role="line" x="' + x + '" y="' + ly + '">' + esc(line) + "</tspan>";
    });
    let extra = "";
    if (opts.frame) {
      extra = ' white-space:pre;shape-inside:url(#' + opts.frame.id + ");";
    }
    return '<text xml:space="preserve" x="' + x + '" y="' + y + '" style="' + styleCss(st) + extra + '">' + inner + "</text>";
  }

  function frameRectSvg(frame) {
    return '<rect id="' + frame.id + '" x="' + frame.x + '" y="' + frame.y + '" width="' + frame.w + '" height="' + frame.h + '"/>';
  }

  function create() {
    const state = {
      style: Object.assign({}, DEFAULTS),
      editing: null,
      nascent: null,
      creatingFrame: false,
      frameStart: null,
      frameNow: null,
      caret: 0,
    };

    return {
      state,
      defaults: DEFAULTS,
      setStyle( partial ) {
        Object.assign(state.style, partial || {});
      },
      toggleBold() {
        state.style.weight = state.style.weight === "bold" ? "normal" : "bold";
        return state.style.weight;
      },
      toggleItalic() {
        state.style.style = state.style.style === "italic" ? "normal" : "italic";
        return state.style.style;
      },
      beginClick(p) {
        state.nascent = { x: p.x, y: p.y, text: "", frame: null };
        state.caret = 0;
        state.creatingFrame = false;
      },
      beginFrame(p) {
        state.creatingFrame = true;
        state.frameStart = { x: p.x, y: p.y };
        state.frameNow = { x: p.x, y: p.y };
      },
      moveFrame(p) {
        if (state.creatingFrame) state.frameNow = { x: p.x, y: p.y };
      },
      endFrame() {
        if (!state.creatingFrame || !state.frameStart || !state.frameNow) return null;
        const x = Math.min(state.frameStart.x, state.frameNow.x);
        const y = Math.min(state.frameStart.y, state.frameNow.y);
        const w = Math.abs(state.frameNow.x - state.frameStart.x);
        const h = Math.abs(state.frameNow.y - state.frameStart.y);
        state.creatingFrame = false;
        if (h < state.style.size) {
          state.nascent = { x: state.frameStart.x, y: state.frameStart.y, text: "", frame: null };
          return null;
        }
        const id = "flowRect" + Date.now();
        state.nascent = {
          x: x,
          y: y + state.style.size,
          text: "",
          frame: { id, x, y, w, h },
        };
        return state.nascent.frame;
      },
      type(ch) {
        if (!state.nascent && !state.editing) return;
        const target = state.editing || state.nascent;
        const t = target.text || "";
        target.text = t.slice(0, state.caret) + ch + t.slice(state.caret);
        state.caret += ch.length;
      },
      backspace() {
        const target = state.editing || state.nascent;
        if (!target || state.caret <= 0) return;
        target.text = target.text.slice(0, state.caret - 1) + target.text.slice(state.caret);
        state.caret--;
      },
      newline() {
        this.type("\n");
      },
      moveCaret(delta) {
        const target = state.editing || state.nascent;
        if (!target) return;
        state.caret = Math.max(0, Math.min((target.text || "").length, state.caret + delta));
      },
      startEdit(obj) {
        state.editing = {
          id: obj.id,
          x: obj.x,
          y: obj.y,
          text: obj.text || "",
          frame: obj.frame || null,
        };
        state.nascent = null;
        state.caret = (obj.text || "").length;
        if (obj.fontFamily) state.style.family = obj.fontFamily;
        if (obj.fontSize) state.style.size = obj.fontSize;
        if (obj.fontWeight) state.style.weight = obj.fontWeight;
        if (obj.fontStyle) state.style.style = obj.fontStyle;
      },
      current() { return state.editing || state.nascent; },
      markup() {
        const cur = this.current();
        if (!cur) return null;
        return {
          text: textSvg({ x: cur.x, y: cur.y, text: cur.text, style: state.style, frame: cur.frame }),
          frame: cur.frame ? frameRectSvg(cur.frame) : "",
          editingId: state.editing ? state.editing.id : "",
        };
      },
      cancel() {
        state.nascent = null;
        state.editing = null;
        state.creatingFrame = false;
      },
      previewFrame() {
        if (!state.creatingFrame || !state.frameStart || !state.frameNow) return null;
        return {
          x: Math.min(state.frameStart.x, state.frameNow.x),
          y: Math.min(state.frameStart.y, state.frameNow.y),
          w: Math.abs(state.frameNow.x - state.frameStart.x),
          h: Math.abs(state.frameNow.y - state.frameStart.y),
        };
      },
    };
  }

  global.InkTextTool = { create, textSvg, styleCss, DEFAULTS };
})(window);
