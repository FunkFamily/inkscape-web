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

  function splitComma(value) {
    const parts = [];
    let current = "";
    let depth = 0;
    for (const ch of String(value || "")) {
      if (ch === "(") depth++;
      if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  }

  function dataUrl(value) {
    const match = String(value || "").match(/url\(\s*(['"]?)(data:[^'")]+)\1\s*\)/i);
    return match ? match[2] : null;
  }

  function parseBackground(cs) {
    const layers = [];
    for (const part of splitComma(cs.backgroundImage)) {
      if (!part || part === "none") continue;
      if (/^linear-gradient\(/i.test(part) || /^radial-gradient\(/i.test(part)) {
        layers.push({ type: "gradient", css: part });
      } else {
        const href = dataUrl(part);
        if (href) layers.push({ type: "image", href });
        else warnings.push("A background image was skipped because it was not a data: URI or a CSS gradient.");
      }
    }
    return layers;
  }

  function parseShadows(value) {
    if (!value || value === "none") return [];
    const shadows = [];
    for (const part of splitComma(value)) {
      if (/\binset\b/i.test(part)) {
        warnings.push("Inset shadows are not converted.");
        continue;
      }
      const colorMatch = part.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|\b[a-zA-Z]+\b/);
      const nums = part.replace(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g, " ").match(/-?\d*\.?\d+px/g) || [];
      if (nums.length < 2) continue;
      shadows.push({
        dx: parseFloat(nums[0]) || 0,
        dy: parseFloat(nums[1]) || 0,
        blur: nums[2] ? parseFloat(nums[2]) || 0 : 0,
        spread: nums[3] ? parseFloat(nums[3]) || 0 : 0,
        color: colorMatch ? colorMatch[0] : "rgba(0, 0, 0, 0.35)",
      });
    }
    return shadows;
  }

  function readTransform(el, cs) {
    if (!cs.transform || cs.transform === "none") return null;
    const box = untransformedBox(el);
    return {
      css: cs.transform,
      origin: cs.transformOrigin || "50% 50%",
      box,
    };
  }

  function untransformedBox(el) {
    const previous = el.style.transform;
    el.style.transform = "none";
    const rect = el.getBoundingClientRect();
    el.style.transform = previous;
    const scroll = pageOffset();
    return {
      x: rect.left + scroll.x,
      y: rect.top + scroll.y,
      w: rect.width,
      h: rect.height,
    };
  }

  function walkText(node, cs, transform) {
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
        transform: transform || null,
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

  function emitBox(el, cs, tag) {
    const transform = readTransform(el, cs);
    const rect = transform ? transform.box : (() => {
      const r = el.getBoundingClientRect();
      const scroll = pageOffset();
      return { x: r.left + scroll.x, y: r.top + scroll.y, w: r.width, h: r.height };
    })();
    const fill = parseColor(cs.backgroundColor);
    const borderW = parseFloat(cs.borderTopWidth) || 0;
    const borderColor = parseColor(cs.borderTopColor);
    const rx = Math.min(radiusPx(cs.borderTopLeftRadius, rect.w), rect.w / 2);
    const ry = Math.min(radiusPx(cs.borderTopLeftRadius, rect.h) || rx, rect.h / 2);
    const backgrounds = parseBackground(cs);
    const shadows = parseShadows(cs.boxShadow);
    const paintable = tag !== "html" && tag !== "body";
    const hasPaint = fill || (borderW > 0 && borderColor) || backgrounds.length || shadows.length;

    if (tag === "body" && (fill || backgrounds.length)) {
      push({
        kind: "rect",
        x: 0, y: 0,
        w: Math.max(document.documentElement.clientWidth, rect.w),
        h: Math.max(document.documentElement.clientHeight, rect.h),
        rx: 0, ry: 0,
        fill: fill || "none",
        stroke: "none",
        strokeWidth: 0,
        opacity: 1,
        backgrounds,
        shadows: [],
        transform: null,
      });
    }

    if (paintable && hasPaint && rect.w > 0.5 && rect.h > 0.5) {
      push({
        kind: "rect",
        x: rect.x, y: rect.y, w: rect.w, h: rect.h,
        rx, ry,
        fill: fill || "none",
        stroke: borderW > 0 && borderColor ? borderColor : "none",
        strokeWidth: borderW > 0 && borderColor ? borderW : 0,
        opacity: Number(cs.opacity) || 1,
        backgrounds,
        shadows,
        transform,
      });
    }
    return transform;
  }

  function walk(el, inheritedTransform) {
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

    const transform = emitBox(el, cs, tag) || inheritedTransform || null;

    if (tag === "img") {
      const href = el.getAttribute("src") || "";
      const rect = transform && transform.box ? transform.box : (() => {
        const r = el.getBoundingClientRect();
        const scroll = pageOffset();
        return { x: r.left + scroll.x, y: r.top + scroll.y, w: r.width, h: r.height };
      })();
      if (/^data:image\//i.test(href)) {
        push({
          kind: "image",
          href,
          x: rect.x, y: rect.y, w: rect.w, h: rect.h,
          opacity: Number(cs.opacity) || 1,
          transform,
        });
      } else {
        warnings.push("An image was skipped because it was not a data: URI.");
      }
    }

    const textTransform = transform;
    const previous = textTransform ? el.style.transform : null;
    if (textTransform) el.style.transform = "none";
    for (const child of el.childNodes) {
      if (child.nodeType === 3) walkText(child, cs, textTransform);
      else if (child.nodeType === 1) walk(child, textTransform);
    }
    if (textTransform) el.style.transform = previous;
  }

  walk(document.body || document.documentElement, null);
  return {
    width: Math.max(document.documentElement.scrollWidth, document.documentElement.clientWidth),
    height: Math.max(document.documentElement.scrollHeight, document.documentElement.clientHeight),
    items,
    warnings,
  };
})();
