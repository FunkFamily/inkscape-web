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

  function px(value, size) {
    if (!value || value === "auto") return null;
    const first = String(value).trim().split(/\s+/)[0];
    if (first.endsWith("%")) return (parseFloat(first) / 100) * size;
    const n = parseFloat(first);
    return Number.isFinite(n) ? n : null;
  }

  function radiusPair(value, w, h) {
    const parts = String(value || "0").trim().split(/\s+/);
    const rx = px(parts[0], w) || 0;
    const ry = px(parts[1] || parts[0], h) || 0;
    return { rx: Math.min(rx, w / 2), ry: Math.min(ry, h / 2) };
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
      } else current += ch;
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  }

  function dataUrl(value) {
    const match = String(value || "").match(/url\(\s*(['"]?)(data:[^'")]+)\1\s*\)/i);
    return match ? match[2] : null;
  }

  function layerValue(list, index, fallback) {
    const parts = splitComma(list);
    if (!parts.length) return fallback;
    return parts[index] || parts[parts.length - 1] || fallback;
  }

  function parseBackground(cs, box) {
    const layers = [];
    const images = splitComma(cs.backgroundImage);
    images.forEach((part, index) => {
      if (!part || part === "none") return;
      const size = layerValue(cs.backgroundSize, index, "auto");
      const position = layerValue(cs.backgroundPosition, index, "0% 0%");
      const repeat = layerValue(cs.backgroundRepeat, index, "repeat");
      if (/^(linear|radial|conic)-gradient\(/i.test(part)) {
        layers.push({ type: "gradient", css: part, size, position, repeat });
      } else {
        const href = dataUrl(part);
        if (href) layers.push({ type: "image", href, size, position, repeat, boxW: box.w, boxH: box.h });
        else warnings.push("A background image was skipped because it was not a data: URI or a CSS gradient.");
      }
    });
    return layers;
  }

  function parseShadows(value) {
    if (!value || value === "none") return [];
    const shadows = [];
    for (const part of splitComma(value)) {
      const inset = /\binset\b/i.test(part);
      const colorMatch = part.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|\b[a-zA-Z]+\b/);
      const nums = part.replace(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|inset/gi, " ").match(/-?\d*\.?\d+px/g) || [];
      if (nums.length < 2) continue;
      shadows.push({
        inset,
        dx: parseFloat(nums[0]) || 0,
        dy: parseFloat(nums[1]) || 0,
        blur: nums[2] ? parseFloat(nums[2]) || 0 : 0,
        spread: nums[3] ? parseFloat(nums[3]) || 0 : 0,
        color: colorMatch && !/^(inset|px)$/i.test(colorMatch[0]) ? colorMatch[0] : "rgba(0, 0, 0, 0.35)",
      });
    }
    return shadows;
  }

  function parseFilters(value) {
    if (!value || value === "none") return [];
    const filters = [];
    const re = /([a-z-]+)\(([^)]*)\)/gi;
    let match;
    while ((match = re.exec(value))) {
      filters.push({ name: match[1].toLowerCase(), args: match[2].trim() });
    }
    return filters;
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

  function parseMatrix3d(css) {
    const match = String(css || "").match(/matrix3d\(([^)]+)\)/i);
    if (!match) return null;
    const n = match[1].split(",").map((part) => parseFloat(part.trim()));
    return n.length === 16 && n.every((v) => Number.isFinite(v)) ? n : null;
  }

  function projectPoint(m, x, y) {
    const X = m[0] * x + m[4] * y + m[12];
    const Y = m[1] * x + m[5] * y + m[13];
    const Z = m[2] * x + m[6] * y + m[14];
    const W = m[3] * x + m[7] * y + m[15];
    const w = Math.abs(W) < 1e-6 ? 1 : W;
    return { x: X / w, y: Y / w, z: Z / w };
  }

  function parentPerspective(el) {
    let node = el.parentElement;
    while (node) {
      const cs = getComputedStyle(node);
      if (cs.perspective && cs.perspective !== "none") {
        const distance = parseFloat(cs.perspective);
        if (distance > 0) {
          const box = untransformedBox(node);
          const origin = String(cs.perspectiveOrigin || "50% 50%").trim().split(/\s+/);
          return {
            distance,
            x: box.x + (px(origin[0], box.w) || box.w / 2),
            y: box.y + (px(origin[1] || "50%", box.h) || box.h / 2),
          };
        }
      }
      node = node.parentElement;
    }
    return null;
  }

  function readTransform(el, cs) {
    const perspective = parentPerspective(el);
    if ((!cs.transform || cs.transform === "none") && !perspective) return null;
    if (!cs.transform || cs.transform === "none") return null;
    const box = untransformedBox(el);
    const matrix3d = parseMatrix3d(cs.transform);
    if (matrix3d || perspective) {
      const origin = String(cs.transformOrigin || "50% 50%").trim().split(/\s+/);
      const ox = px(origin[0], box.w) || box.w / 2;
      const oy = px(origin[1] || "50%", box.h) || box.h / 2;
      const matrix = matrix3d || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      const corners = [[0, 0], [box.w, 0], [box.w, box.h], [0, box.h]].map(([x, y]) => {
        const p = projectPoint(matrix, x - ox, y - oy);
        let pageX = box.x + ox + p.x;
        let pageY = box.y + oy + p.y;
        if (perspective) {
          const scale = perspective.distance / (perspective.distance - p.z);
          pageX = perspective.x + (pageX - perspective.x) * scale;
          pageY = perspective.y + (pageY - perspective.y) * scale;
        }
        return { x: pageX, y: pageY };
      });
      warnings.push("A 3D transform was saved as the flat outline visible on the page, because SVG cannot store a 3D transform.");
      return { css: cs.transform, origin: cs.transformOrigin || "50% 50%", box, quad: corners, flat3d: true };
    }
    return { css: cs.transform, origin: cs.transformOrigin || "50% 50%", box };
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
        transform: transform && !transform.flat3d ? transform : null,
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
      } else line.text += text[i];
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
    const radii = {
      tl: radiusPair(cs.borderTopLeftRadius, rect.w, rect.h),
      tr: radiusPair(cs.borderTopRightRadius, rect.w, rect.h),
      br: radiusPair(cs.borderBottomRightRadius, rect.w, rect.h),
      bl: radiusPair(cs.borderBottomLeftRadius, rect.w, rect.h),
    };
    const backgrounds = parseBackground(cs, rect);
    const shadows = parseShadows(cs.boxShadow);
    const filters = parseFilters(cs.filter);
    const paintable = tag !== "html" && tag !== "body";
    const hasPaint = fill || (borderW > 0 && borderColor) || backgrounds.length || shadows.length;

    if (tag === "body" && (fill || backgrounds.length)) {
      push({
        kind: "rect",
        x: 0, y: 0,
        w: Math.max(document.documentElement.clientWidth, rect.w),
        h: Math.max(document.documentElement.clientHeight, rect.h),
        radii: { tl: { rx: 0, ry: 0 }, tr: { rx: 0, ry: 0 }, br: { rx: 0, ry: 0 }, bl: { rx: 0, ry: 0 } },
        fill: fill || "none",
        stroke: "none",
        strokeWidth: 0,
        opacity: 1,
        backgrounds,
        shadows: [],
        filters: [],
        transform: null,
      });
    }

    if (paintable && hasPaint && rect.w > 0.5 && rect.h > 0.5) {
      push({
        kind: "rect",
        x: rect.x, y: rect.y, w: rect.w, h: rect.h,
        radii,
        fill: fill || "none",
        stroke: borderW > 0 && borderColor ? borderColor : "none",
        strokeWidth: borderW > 0 && borderColor ? borderW : 0,
        opacity: Number(cs.opacity) || 1,
        backgrounds,
        shadows,
        filters,
        transform,
      });
    }
    return transform;
  }

  function walk(el, inheritedTransform) {
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "link" || tag === "meta" || tag === "head" || tag === "noscript") return;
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
          transform: transform && !transform.flat3d ? transform : null,
        });
      } else warnings.push("An image was skipped because it was not a data: URI.");
    }

    const textTransform = transform;
    const previous = textTransform && !textTransform.flat3d ? el.style.transform : null;
    if (previous !== null) el.style.transform = "none";
    for (const child of el.childNodes) {
      if (child.nodeType === 3) walkText(child, cs, textTransform);
      else if (child.nodeType === 1) walk(child, textTransform);
    }
    if (previous !== null) el.style.transform = previous;
  }

  walk(document.body || document.documentElement, null);
  return {
    width: Math.max(document.documentElement.scrollWidth, document.documentElement.clientWidth),
    height: Math.max(document.documentElement.scrollHeight, document.documentElement.clientHeight),
    items,
    warnings,
  };
})();
