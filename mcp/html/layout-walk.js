// SPDX-License-Identifier: GPL-3.0-or-later
// Runs inside the headless page through the debugger protocol. Page JavaScript stays disabled.
(function layoutWalk() {
  const MAX_ITEMS = 1500;
  const items = [];
  const warnings = [];

  function visible(el, cs) {
    if (!cs) return false;
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (Number(cs.opacity) === 0) return false;
    return true;
  }

  function parseColor(value) {
    if (!value || value === "transparent" || value === "rgba(0, 0, 0, 0)") return null;
    return value;
  }

  function radiusPx(value, size) {
    if (!value) return 0;
    const first = String(value).trim().split(/\s+/)[0];
    if (first.endsWith("%")) return (parseFloat(first) / 100) * size;
    const n = parseFloat(first);
    return Number.isFinite(n) ? n : 0;
  }

  function pageOffset() {
    return { x: window.scrollX || 0, y: window.scrollY || 0 };
  }

  function push(item) {
    if (items.length >= MAX_ITEMS) {
      const err = new Error("HTML produced more than " + MAX_ITEMS + " objects.");
      err.code = "too_many_objects";
      throw err;
    }
    items.push(item);
  }

  function walkText(node, cs) {
    const text = node.nodeValue || "";
    if (!text.trim()) return;
    const range = document.createRange();
    let line = null;
    const flush = () => {
      if (!line || !line.text.trim()) return;
      push({
        kind: "text",
        x: line.x,
        y: line.baseline,
        text: line.text.replace(/\s+/g, " ").trim(),
        fontSize: parseFloat(cs.fontSize) || 16,
        fontFamily: (cs.fontFamily || "sans-serif").split(",")[0].replace(/["']/g, "").trim() || "sans-serif",
        fill: parseColor(cs.color) || "#000000",
        opacity: Number(cs.opacity) || 1,
      });
    };
    for (let i = 0; i < text.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const top = Math.round(rect.top);
      if (!line || Math.abs(top - line.top) > 1) {
        flush();
        const ascent = rect.height * 0.8;
        line = {
          top,
          x: rect.left + (window.scrollX || 0),
          baseline: rect.top + ascent + (window.scrollY || 0),
          text: text[i],
        };
      } else {
        line.text += text[i];
      }
    }
    flush();
  }

  function walk(el) {
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "link" || tag === "meta" || tag === "head" || tag === "noscript") {
      return;
    }
    const cs = getComputedStyle(el);
    if (!visible(el, cs)) return;

    if (tag === "svg") {
      push({ kind: "svg", markup: el.outerHTML });
      return;
    }

    const rect = el.getBoundingClientRect();
    const scroll = pageOffset();
    const x = rect.left + scroll.x;
    const y = rect.top + scroll.y;
    const w = rect.width;
    const h = rect.height;
    const fill = parseColor(cs.backgroundColor);
    const borderW = parseFloat(cs.borderTopWidth) || 0;
    const borderColor = parseColor(cs.borderTopColor);
    const rx = radiusPx(cs.borderTopLeftRadius, w);
    const ry = radiusPx(cs.borderTopLeftRadius, h);

    if ((fill || (borderW > 0 && borderColor)) && w > 0.5 && h > 0.5 && tag !== "html" && tag !== "body") {
      push({
        kind: "rect",
        x, y, w, h,
        rx: Math.min(rx, w / 2),
        ry: Math.min(ry || rx, h / 2),
        fill: fill || "none",
        stroke: borderW > 0 && borderColor ? borderColor : "none",
        strokeWidth: borderW > 0 && borderColor ? borderW : 0,
        opacity: Number(cs.opacity) || 1,
      });
    } else if (tag === "body" && fill) {
      push({
        kind: "rect",
        x: 0, y: 0,
        w: Math.max(document.documentElement.clientWidth, w),
        h: Math.max(document.documentElement.clientHeight, h),
        rx: 0, ry: 0,
        fill,
        stroke: "none",
        strokeWidth: 0,
        opacity: 1,
      });
    }

    if (tag === "img") {
      warnings.push("Raster images are not converted into vector objects.");
    }

    for (const child of el.childNodes) {
      if (child.nodeType === 3) walkText(child, cs);
      else if (child.nodeType === 1) walk(child);
    }
  }

  walk(document.body || document.documentElement);
  return {
    width: Math.max(document.documentElement.scrollWidth, document.documentElement.clientWidth),
    height: Math.max(document.documentElement.scrollHeight, document.documentElement.clientHeight),
    items,
    warnings,
  };
})();
