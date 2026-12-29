/* SPDX-License-Identifier: GPL-2.0-or-later
 * Host glue for the pen, pencil, calligraphy, and text tools.
 * Keeps editor.js from owning the Inkscape tool state machines.
 */
(function (global) {
  const pen = global.InkPenTool.create();
  const pencil = global.InkPencilTool.create();
  const calligraphy = global.InkCalligraphyTool.create();
  const text = global.InkTextTool.create();

  function num(id, fallback) {
    const el = document.getElementById(id);
    const n = el ? Number(el.value) : NaN;
    return Number.isFinite(n) ? n : fallback;
  }

  function syncToolbarFromDom() {
    const penMode = document.querySelector("#pen-mode-wrap .mode-btn.active");
    const pencilMode = document.querySelector("#pencil-mode-wrap .mode-btn.active");
    if (penMode) pen.setMode(penMode.dataset.mode);
    if (pencilMode) pencil.setMode(pencilMode.dataset.mode);
    pencil.setTolerance(num("pencil-smooth", 15));
    calligraphy.setPref("width", num("calligraphy-width", 15.118));
    calligraphy.setPref("angle", num("calligraphy-angle", 30));
    calligraphy.setPref("thinning", num("calligraphy-thinning", 10));
    calligraphy.setPref("mass", num("calligraphy-mass", 2));
    calligraphy.setPref("flatness", num("calligraphy-fixation", -90));
    calligraphy.setPref("capRounding", num("calligraphy-caps", 0));
    calligraphy.setPref("tremor", num("calligraphy-tremor", 0));
    calligraphy.setPref("wiggle", num("calligraphy-wiggle", 0));
    const family = document.getElementById("text-family");
    const size = document.getElementById("text-size");
    if (family) text.setStyle({ family: family.value || "sans-serif" });
    if (size) text.setStyle({ size: Number(size.value) || 40 });
  }

  async function commitPath(d, filled) {
    if (!d) return;
    if (filled) {
      await global.InkEngine.run("addFilledPath", d, "black");
      await global.InkEngine.call("setStroke", "none");
    } else {
      await global.InkEngine.call("addPath", d);
      await global.InkEngine.call("setFill", "none");
      await global.InkEngine.call("setStroke", "black");
      await global.InkEngine.call("setStrokeWidth", 1);
    }
  }

  async function commitText() {
    const mark = text.markup();
    if (!mark) return;
    const cur = text.current();
    if (!cur || !(cur.text || "").length) {
      text.cancel();
      return;
    }
    if (cur.frame) {
      const defs = (global.InkEngine.state && "") ;
      const existing = await global.InkEngine.query("defs");
      const rect = mark.frame;
      let next = existing || "<defs id=\"defs1\"></defs>";
      if (!next.includes(cur.frame.id)) {
        next = next.replace("</defs>", rect + "</defs>");
        if (!next.includes("</defs>")) next = "<defs id=\"defs1\">" + rect + "</defs>";
      }
      await global.InkEngine.run("setDefs", next);
    }
    if (text.state.editing && text.state.editing.id) {
      await global.InkEngine.call("select", text.state.editing.id, 0);
      await global.InkEngine.call("setText", cur.text);
      await global.InkEngine.run("setTextStyle", text.state.style.family, text.state.style.weight, text.state.style.size, 0);
      await global.InkEngine.run("setAttr", "font-style", text.state.style.style);
      await global.InkEngine.run("setAttr", "font-weight", text.state.style.weight);
    } else {
      await global.InkEngine.run("addRaw", mark.text);
    }
    text.cancel();
  }

  function bindToolbar() {
    document.querySelectorAll("#pen-mode-wrap .mode-btn, #pencil-mode-wrap .mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wrap = btn.parentElement;
        wrap.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b === btn));
        syncToolbarFromDom();
      });
    });
    ["pencil-smooth", "calligraphy-width", "calligraphy-angle", "calligraphy-thinning", "calligraphy-mass",
      "calligraphy-fixation", "calligraphy-caps", "calligraphy-tremor", "calligraphy-wiggle", "text-family", "text-size"]
      .forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("change", syncToolbarFromDom);
      });
    const bold = document.getElementById("text-bold");
    const italic = document.getElementById("text-italic");
    if (bold) bold.addEventListener("click", async () => {
      text.toggleBold();
      bold.classList.toggle("active", text.state.style.weight === "bold");
      if (text.current()) await commitTextKeepEditing();
      else await applyStyleToSelection();
    });
    if (italic) italic.addEventListener("click", async () => {
      text.toggleItalic();
      italic.classList.toggle("active", text.state.style.style === "italic");
      if (text.current()) await commitTextKeepEditing();
      else await applyStyleToSelection();
    });
    ["text-family", "text-size"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", async () => {
        syncToolbarFromDom();
        await applyStyleToSelection();
      });
    });
  }

  async function applyStyleToSelection() {
    const ed = global.InkEditor;
    if (!ed) return;
    const objs = ed.selectedObjects().filter((o) => o.type === "text");
    if (!objs.length) return;
    syncToolbarFromDom();
    for (const obj of objs) {
      await global.InkEngine.call("select", obj.id, 0);
      await global.InkEngine.run("setFont", text.state.style.family, obj.text || "", text.state.style.size);
      await global.InkEngine.run("setAttr", "font-weight", text.state.style.weight);
      await global.InkEngine.run("setAttr", "font-style", text.state.style.style);
    }
    await ed.syncFromEngine();
  }

  async function commitTextKeepEditing() {
    const editing = text.state.editing;
    await commitText();
    if (editing) text.startEdit(editing);
    if (global.InkEditor) await global.InkEditor.syncFromEngine();
  }

  function showControls(tool) {
    const show = (id, on) => {
      const el = document.getElementById(id);
      if (el) el.hidden = !on;
    };
    show("pencil-smooth-wrap", tool === "pencil");
    show("pencil-mode-wrap", tool === "pencil" || tool === "pen");
    show("pen-mode-wrap", false);
    show("calligraphy-wrap", tool === "calligraphy");
    show("text-style-wrap", tool === "text");
    const oldPen = document.getElementById("pencil-smooth-wrap");
    if (tool === "pen" && oldPen) oldPen.hidden = true;
  }

  global.InkPenText = {
    pen, pencil, calligraphy, text,
    bindToolbar,
    showControls,
    syncToolbarFromDom,
    commitText,
    applyStyleToSelection,
    isOwned(tool) {
      return tool === "pen" || tool === "pencil" || tool === "calligraphy" || tool === "text";
    },
    cancel() {
      pen.cancel();
      pencil.cancel();
      calligraphy.cancel();
      text.cancel();
    },
    preview(svgEl, overlay, scale) {
      if (pen.isDrawing()) {
        overlay.appendChild(svgEl("path", {
          d: pen.previewD(),
          fill: "none", stroke: "#ff0000", "stroke-width": 1 / scale,
        }));
      }
      if (pencil.state.drawing && pencil.state.points.length) {
        overlay.appendChild(svgEl("path", {
          d: pencil.previewD(scale) || "",
          fill: "none", stroke: "#ff0000", "stroke-width": 1 / scale,
        }));
      }
      if (calligraphy.dyn.drawing) {
        const d = calligraphy.previewD(scale);
        if (d) overlay.appendChild(svgEl("path", { d, fill: "rgba(255,0,0,0.45)", stroke: "none" }));
      }
      const frame = text.previewFrame();
      if (frame) {
        overlay.appendChild(svgEl("rect", {
          x: frame.x, y: frame.y, width: frame.w, height: frame.h,
          fill: "none", stroke: "#0000ff", "stroke-width": 1 / scale,
        }));
      }
      const cur = text.current();
      if (cur) {
        const st = text.state.style;
        const lines = String(cur.text || "").split("\n");
        lines.forEach((line, i) => {
          const node = svgEl("text", {
            x: cur.x,
            y: cur.y + i * st.size * st.lineHeight,
            fill: st.fill,
            "font-size": st.size,
            "font-family": st.family,
            "font-weight": st.weight,
            "font-style": st.style,
          });
          node.textContent = line;
          overlay.appendChild(node);
        });
        const last = lines[lines.length - 1] || "";
        const caretX = cur.x + last.length * st.size * 0.5;
        const caretY = cur.y + (lines.length - 1) * st.size * st.lineHeight;
        overlay.appendChild(svgEl("line", {
          x1: caretX, y1: caretY - st.size, x2: caretX, y2: caretY + 2,
          stroke: "#000000", "stroke-width": 1 / scale,
        }));
      }
    },
    async pointerDown(tool, p, mods, ctx) {
      syncToolbarFromDom();
      if (tool === "pen") {
        const result = pen.pointerDown(p, mods, ctx.scale);
        if (result.close) {
          const d = pen.finish(true);
          await commitPath(d, false);
          await ctx.sync();
        }
        ctx.paint();
        return true;
      }
      if (tool === "pencil") {
        pencil.pointerDown(p);
        ctx.paint();
        return true;
      }
      if (tool === "calligraphy") {
        calligraphy.pointerDown(p, ctx.viewSize, mods.pressure);
        ctx.paint();
        return true;
      }
      if (tool === "text") {
        if (text.current()) await commitText();
        const hit = ctx.hitText && ctx.hitText(p);
        if (hit) {
          text.startEdit(hit);
          ctx.paint();
          return true;
        }
        text.beginClick(p);
        text.beginFrame(p);
        ctx.paint();
        return true;
      }
      return false;
    },
    pointerMove(tool, p, mods, ctx) {
      if (tool === "pen" && pen.isDrawing()) {
        pen.pointerMove(p, mods);
        ctx.paint();
        return true;
      }
      if (tool === "pencil" && pencil.state.drawing) {
        pencil.pointerMove(p);
        ctx.paint();
        return true;
      }
      if (tool === "calligraphy" && calligraphy.dyn.drawing) {
        calligraphy.pointerMove(p, ctx.scale, ctx.viewSize, mods.pressure);
        ctx.paint();
        return true;
      }
      if (tool === "text" && text.state.creatingFrame) {
        text.moveFrame(p);
        ctx.paint();
        return true;
      }
      if (tool === "pen") {
        pen.state.cursor = p;
        if (pen.isDrawing()) ctx.paint();
      }
      return false;
    },
    async pointerUp(tool, p, mods, ctx) {
      if (tool === "pen") {
        pen.pointerUp();
        ctx.paint();
        return true;
      }
      if (tool === "pencil" && pencil.state.drawing) {
        pencil.pointerMove(p);
        const d = pencil.finish(ctx.scale, mods.alt);
        await commitPath(d, false);
        await ctx.sync();
        return true;
      }
      if (tool === "calligraphy" && calligraphy.dyn.drawing) {
        calligraphy.pointerMove(p, ctx.scale, ctx.viewSize, mods.pressure);
        const d = calligraphy.finish(ctx.scale);
        await commitPath(d, true);
        await ctx.sync();
        return true;
      }
      if (tool === "text") {
        const start = text.state.frameStart;
        text.moveFrame(p);
        const dragged = start && Math.hypot(p.x - start.x, p.y - start.y) > 4;
        if (dragged) text.endFrame();
        else {
          text.state.creatingFrame = false;
        }
        ctx.paint();
        if (global.InkEditor) global.InkEditor.setStatus("Type text; Enter starts a new line. Ctrl+B bold, Ctrl+I italic.");
        return true;
      }
      return false;
    },
    async keyDown(tool, evt, ctx) {
      if (tool === "pen" && pen.isDrawing()) {
        if (evt.key === "Enter") {
          const d = pen.finish(evt.shiftKey);
          await commitPath(d, false);
          await ctx.sync();
          return true;
        }
        if (evt.key === "Escape") {
          pen.cancel();
          ctx.paint();
          return true;
        }
        if (evt.key === "Backspace" || evt.key === "Delete") {
          pen.undoPoint();
          ctx.paint();
          return true;
        }
      }
      if (tool === "pencil" && evt.key === "Enter" && pencil.state.sketches.length) {
        const d = pencil.finishSketch(ctx.scale);
        await commitPath(d, false);
        await ctx.sync();
        return true;
      }
      if (tool === "text" && text.current()) {
        if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "b") {
          evt.preventDefault();
          text.toggleBold();
          ctx.paint();
          return true;
        }
        if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "i") {
          evt.preventDefault();
          text.toggleItalic();
          ctx.paint();
          return true;
        }
        if (evt.key === "Enter") {
          evt.preventDefault();
          text.newline();
          ctx.paint();
          return true;
        }
        if (evt.key === "Backspace") {
          evt.preventDefault();
          text.backspace();
          ctx.paint();
          return true;
        }
        if (evt.key === "Escape") {
          text.cancel();
          ctx.paint();
          return true;
        }
        if (evt.key === "ArrowLeft") { text.moveCaret(-1); ctx.paint(); return true; }
        if (evt.key === "ArrowRight") { text.moveCaret(1); ctx.paint(); return true; }
        if (evt.key.length === 1 && !evt.ctrlKey && !evt.metaKey && !evt.altKey) {
          evt.preventDefault();
          text.type(evt.key);
          ctx.paint();
          return true;
        }
      }
      if (tool === "text" && (evt.ctrlKey || evt.metaKey) && (evt.key.toLowerCase() === "b" || evt.key.toLowerCase() === "i")) {
        evt.preventDefault();
        if (evt.key.toLowerCase() === "b") text.toggleBold();
        else text.toggleItalic();
        await applyStyleToSelection();
        return true;
      }
      return false;
    },
    async finishPen(ctx) {
      if (!pen.isDrawing()) return;
      const d = pen.finish(false);
      await commitPath(d, false);
      await ctx.sync();
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindToolbar);
  else bindToolbar();
})(window);
