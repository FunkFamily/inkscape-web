// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { renderHtml, svgToPng, HTML_LIMIT, TIME_LIMIT_MS, MAX_OBJECTS } = require("./browser");
const { saveNamed, readNamed } = require("./documents");

function textResult(data) {
  return {
    content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
    structuredContent: typeof data === "string" ? { text: data } : data,
  };
}

function schema(properties, required) {
  return { type: "object", properties, required: required || [], additionalProperties: false };
}

const TOOLS = [
  {
    name: "create_document",
    description: "Create a new empty drawing and make it the current document.",
    inputSchema: schema({
      width: { type: "number", description: "Page width in pixels. Default 800." },
      height: { type: "number", description: "Page height in pixels. Default 600." },
    }),
  },
  {
    name: "open_document",
    description: "Open an SVG drawing from SVG text or from a saved document name.",
    inputSchema: schema({
      svg: { type: "string", description: "SVG document text." },
      name: { type: "string", description: "Saved file name such as card.svg." },
    }),
  },
  {
    name: "save_document",
    description: "Save the current drawing as an SVG file in the server document folder.",
    inputSchema: schema({
      name: { type: "string", description: "File name such as card.svg." },
    }, ["name"]),
  },
  {
    name: "add_shape",
    description: "Add a rectangle, ellipse, star, or polygon.",
    inputSchema: schema({
      type: { type: "string", enum: ["rect", "ellipse", "star", "polygon"] },
      x: { type: "number" },
      y: { type: "number" },
      width: { type: "number" },
      height: { type: "number" },
      cx: { type: "number" },
      cy: { type: "number" },
      rx: { type: "number" },
      ry: { type: "number" },
      r: { type: "number" },
      r1: { type: "number" },
      r2: { type: "number" },
      sides: { type: "number" },
      corner_radius: { type: "number", description: "Rounded corner radius for a rectangle." },
    }, ["type"]),
  },
  {
    name: "add_path",
    description: "Add a path from SVG path data.",
    inputSchema: schema({
      d: { type: "string", description: "SVG path data, for example M 10 10 L 40 10 L 40 40 Z." },
    }, ["d"]),
  },
  {
    name: "add_text",
    description: "Add a text object.",
    inputSchema: schema({
      x: { type: "number" },
      y: { type: "number" },
      text: { type: "string" },
      font_size: { type: "number" },
      font_family: { type: "string" },
    }, ["x", "y", "text"]),
  },
  {
    name: "set_style",
    description: "Set fill, stroke, stroke width, or opacity on objects. Colors are written into the SVG style attribute.",
    inputSchema: schema({
      ids: { type: "array", items: { type: "string" } },
      fill: { type: "string" },
      stroke: { type: "string" },
      stroke_width: { type: "number" },
      opacity: { type: "number" },
    }, ["ids"]),
  },
  {
    name: "group",
    description: "Group the given object ids. The objects must share one parent.",
    inputSchema: schema({
      ids: { type: "array", items: { type: "string" } },
    }, ["ids"]),
  },
  {
    name: "ungroup",
    description: "Ungroup the given group ids.",
    inputSchema: schema({
      ids: { type: "array", items: { type: "string" } },
    }, ["ids"]),
  },
  {
    name: "boolean_op",
    description: "Combine path-like objects with union, difference, or intersection.",
    inputSchema: schema({
      ids: { type: "array", items: { type: "string" } },
      op: { type: "string", enum: ["union", "difference", "intersection"] },
    }, ["ids", "op"]),
  },
  {
    name: "transform",
    description: "Move, scale, or rotate objects. You can also set an SVG transform string.",
    inputSchema: schema({
      ids: { type: "array", items: { type: "string" } },
      translate_x: { type: "number" },
      translate_y: { type: "number" },
      scale_x: { type: "number" },
      scale_y: { type: "number" },
      rotate: { type: "number" },
      origin_x: { type: "number" },
      origin_y: { type: "number" },
      transform: { type: "string", description: "Optional SVG transform that replaces the current transform." },
    }, ["ids"]),
  },
  {
    name: "list_objects",
    description: "List objects in the current drawing.",
    inputSchema: schema({}),
  },
  {
    name: "get_svg",
    description: "Return the current drawing as SVG text.",
    inputSchema: schema({}),
  },
  {
    name: "export_png",
    description: "Export the current drawing as a PNG image. The PNG is a raster of the SVG produced by the shared drawing engine.",
    inputSchema: schema({
      width: { type: "number" },
      height: { type: "number" },
    }),
  },
  {
    name: "apply_html",
    description: "Turn an HTML fragment or full page into editable vector objects. Inline SVG is kept after sanitizing.",
    inputSchema: schema({
      html: { type: "string" },
      mode: { type: "string", enum: ["replace", "append"], description: "Replace the drawing or append to it. Default replace." },
      target: { type: "string", enum: ["current", "new"], description: "Use the current document or create a new one. Default new when none is open." },
      width: { type: "number" },
      height: { type: "number" },
    }, ["html"]),
  },
];

function flatten(nodes, out) {
  for (const node of nodes || []) {
    out.push({
      id: node.id,
      type: node.type,
      label: node.label,
      fill: node.fill,
      stroke: node.stroke,
      strokeWidth: node.strokeWidth,
      opacity: node.opacity,
      transform: node.transform,
      text: node.text || undefined,
    });
    if (node.children && node.children.length) flatten(node.children, out);
  }
  return out;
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

function originPx(token, size) {
  const value = String(token || "50%").trim();
  if (value.endsWith("%")) return (parseFloat(value) / 100) * size;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : size / 2;
}

function svgTransform(transform) {
  if (!transform || !transform.css || !transform.box) return "";
  const box = transform.box;
  const parts = String(transform.origin || "50% 50%").trim().split(/\s+/);
  const ox = box.x + originPx(parts[0], box.w);
  const oy = box.y + originPx(parts[1] || "50%", box.h);
  return `translate(${ox} ${oy}) ${transform.css} translate(${-ox} ${-oy})`;
}

function gradientDef(css, id) {
  const inner = css.replace(/^[a-z-]+\(/i, "").replace(/\)$/, "");
  const parts = splitComma(inner);
  let stops = parts;
  let angle = 180;
  if (/^-?\d*\.?\d+deg$/i.test(parts[0]) || /^to\s+/i.test(parts[0])) {
    const head = parts.shift();
    if (/deg$/i.test(head)) angle = parseFloat(head);
    else if (/to\s+right/i.test(head)) angle = 90;
    else if (/to\s+left/i.test(head)) angle = 270;
    else if (/to\s+top/i.test(head)) angle = 0;
    else angle = 180;
    stops = parts;
  } else if (/^radial-gradient/i.test(css)) {
    if (/^(circle|ellipse|closest|farthest|at\s)/i.test(parts[0])) parts.shift();
    stops = parts;
  }
  const parsed = stops.map((stop, index) => {
    const match = stop.match(/^(.*?)(?:\s+(-?\d*\.?\d+)%)?$/);
    const color = (match ? match[1] : stop).trim();
    const offset = match && match[2] != null ? Number(match[2]) : (stops.length === 1 ? 0 : (index / (stops.length - 1)) * 100);
    return { color, offset };
  });
  const stopXml = parsed.map((stop) => `<stop offset="${stop.offset}%" stop-color="${stop.color}"/>`).join("");
  if (/^radial-gradient/i.test(css)) {
    return `<radialGradient id="${id}" cx="50%" cy="50%" r="50%">${stopXml}</radialGradient>`;
  }
  const rad = (angle * Math.PI) / 180;
  const x = Math.sin(rad);
  const y = -Math.cos(rad);
  const x1 = 50 - x * 50;
  const y1 = 50 - y * 50;
  const x2 = 50 + x * 50;
  const y2 = 50 + y * 50;
  return `<linearGradient id="${id}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stopXml}</linearGradient>`;
}

function applyTransform(engine, id, transform) {
  if (!transform || transform.flat3d) return;
  const value = svgTransform(transform);
  if (!value) return;
  engine.select([id]);
  engine.setTransform(value);
}

function radiiOf(item) {
  if (item.radii) return item.radii;
  const rx = item.rx || 0;
  const ry = item.ry || rx;
  return { tl: { rx, ry }, tr: { rx, ry }, br: { rx, ry }, bl: { rx, ry } };
}

function uniformRadii(radii) {
  const corners = [radii.tl, radii.tr, radii.br, radii.bl];
  return corners.every((corner) => corner.rx === corners[0].rx && corner.ry === corners[0].ry);
}

function roundedPath(x, y, w, h, radii) {
  const tl = radii.tl, tr = radii.tr, br = radii.br, bl = radii.bl;
  return [
    `M ${x + tl.rx} ${y}`,
    `H ${x + w - tr.rx}`,
    `A ${tr.rx} ${tr.ry} 0 0 1 ${x + w} ${y + tr.ry}`,
    `V ${y + h - br.ry}`,
    `A ${br.rx} ${br.ry} 0 0 1 ${x + w - br.rx} ${y + h}`,
    `H ${x + bl.rx}`,
    `A ${bl.rx} ${bl.ry} 0 0 1 ${x} ${y + h - bl.ry}`,
    `V ${y + tl.ry}`,
    `A ${tl.rx} ${tl.ry} 0 0 1 ${x + tl.rx} ${y}`,
    "Z",
  ].join(" ");
}

function quadPath(quad) {
  return quad.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" ") + " Z";
}

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function parseRgb(color) {
  const text = String(color || "").trim();
  const rgb = text.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!hex) return [0, 0, 0];
  const raw = hex[1].length === 3 ? hex[1].split("").map((ch) => ch + ch).join("") : hex[1];
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

function mixColor(a, b, t) {
  const ca = parseRgb(a);
  const cb = parseRgb(b);
  const mix = ca.map((value, index) => Math.round(value + (cb[index] - value) * t));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

function conicWedges(css, item) {
  const inner = css.replace(/^conic-gradient\(/i, "").replace(/\)$/, "");
  const parts = splitComma(inner);
  let from = 0;
  if (/^from\s+/i.test(parts[0])) {
    const angle = parts.shift().match(/(-?\d*\.?\d+)deg/i);
    from = angle ? Number(angle[1]) : 0;
  }
  if (/^at\s+/i.test(parts[0])) parts.shift();
  const stops = parts.map((stop, index) => {
    const match = stop.match(/^(.*?)(?:\s+(-?\d*\.?\d+)(deg|%)?)?$/);
    return {
      color: (match ? match[1] : stop).trim(),
      pos: match && match[2] != null ? Number(match[2]) : (parts.length === 1 ? 0 : (index / (parts.length - 1)) * 360),
    };
  });
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const radius = Math.hypot(item.w, item.h) / 2;
  const steps = 48;
  const wedges = [];
  for (let i = 0; i < steps; i++) {
    const a0 = from + (i * 360) / steps;
    const a1 = from + ((i + 1) * 360) / steps;
    const mid = ((i + 0.5) * 360) / steps;
    let color = stops[0] ? stops[0].color : "#000";
    for (let s = 0; s < stops.length - 1; s++) {
      if (mid >= stops[s].pos && mid <= stops[s + 1].pos) {
        const span = Math.max(0.001, stops[s + 1].pos - stops[s].pos);
        color = mixColor(stops[s].color, stops[s + 1].color, (mid - stops[s].pos) / span);
      }
    }
    const p0 = polar(cx, cy, radius, a0);
    const p1 = polar(cx, cy, radius, a1);
    wedges.push({ d: `M ${cx} ${cy} L ${p0.x} ${p0.y} L ${p1.x} ${p1.y} Z`, fill: color });
  }
  return wedges;
}

function polar(cx, cy, radius, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

function filterMarkup(filters, id, warnings) {
  const parts = [];
  for (const filter of filters || []) {
    const arg = filter.args;
    if (filter.name === "blur") {
      parts.push(`<feGaussianBlur stdDeviation="${Math.max(0, parseFloat(arg) || 0)}"/>`);
    } else if (filter.name === "grayscale") {
      const amount = Math.min(1, Math.max(0, parseFloat(arg) || 0));
      parts.push(`<feColorMatrix type="saturate" values="${1 - amount}"/>`);
    } else if (filter.name === "saturate") {
      parts.push(`<feColorMatrix type="saturate" values="${parseFloat(arg) || 0}"/>`);
    } else if (filter.name === "hue-rotate") {
      parts.push(`<feColorMatrix type="hueRotate" values="${parseFloat(arg) || 0}"/>`);
    } else if (filter.name === "brightness") {
      const slope = parseFloat(arg) || 0;
      parts.push(`<feComponentTransfer><feFuncR type="linear" slope="${slope}"/><feFuncG type="linear" slope="${slope}"/><feFuncB type="linear" slope="${slope}"/></feComponentTransfer>`);
    } else if (filter.name === "contrast") {
      const slope = parseFloat(arg) || 0;
      const intercept = 0.5 - slope / 2;
      parts.push(`<feComponentTransfer><feFuncR type="linear" slope="${slope}" intercept="${intercept}"/><feFuncG type="linear" slope="${slope}" intercept="${intercept}"/><feFuncB type="linear" slope="${slope}" intercept="${intercept}"/></feComponentTransfer>`);
    } else if (filter.name === "invert") {
      const amount = Math.min(1, Math.max(0, parseFloat(arg) || 0));
      parts.push(`<feComponentTransfer><feFuncR type="table" tableValues="${amount} ${1 - amount}"/><feFuncG type="table" tableValues="${amount} ${1 - amount}"/><feFuncB type="table" tableValues="${amount} ${1 - amount}"/></feComponentTransfer>`);
    } else if (filter.name === "opacity") {
      parts.push(`<feComponentTransfer><feFuncA type="linear" slope="${parseFloat(arg) || 0}"/></feComponentTransfer>`);
    } else if (filter.name === "sepia") {
      parts.push(`<feColorMatrix type="matrix" values="0.393 0.769 0.189 0 0 0.349 0.686 0.168 0 0 0.272 0.534 0.131 0 0 0 0 0 1 0"/>`);
    } else if (filter.name === "drop-shadow") {
      const nums = arg.match(/-?\d*\.?\d+px/g) || [];
      const color = (arg.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/) || ["#000"])[0];
      parts.push(`<feDropShadow dx="${parseFloat(nums[0]) || 0}" dy="${parseFloat(nums[1]) || 0}" stdDeviation="${(parseFloat(nums[2]) || 0) / 2}" flood-color="${color}"/>`);
    } else {
      warnings.push("CSS filter " + filter.name + " cannot become a vector object.");
    }
  }
  if (!parts.length) return "";
  return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%">${parts.join("")}</filter>`;
}

function lengthPx(token, size, fallback) {
  const value = String(token || "").trim();
  if (!value || value === "auto") return fallback;
  if (value.endsWith("%")) return (parseFloat(value) / 100) * size;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

function dataUriSize(href) {
  const match = String(href || "").match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const buf = Buffer.from(match[2], "base64");
  const kind = match[1].toLowerCase();
  if (kind === "png" && buf.length >= 24) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (kind === "gif" && buf.length >= 10) return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
  if ((kind === "jpeg" || kind === "jpg") && buf.length > 4) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const size = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      i += 2 + size;
    }
  }
  if (kind === "webp" && buf.length >= 30 && buf.toString("ascii", 12, 16) === "VP8X") {
    return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  }
  return null;
}

function backgroundBox(layer, item) {
  const sizeParts = String(layer.size || "auto").trim().split(/\s+/);
  const natural = dataUriSize(layer.href) || { w: item.w, h: item.h };
  let w = natural.w;
  let h = natural.h;
  if (sizeParts[0] === "contain" || sizeParts[0] === "cover") {
    const scale = sizeParts[0] === "cover"
      ? Math.max(item.w / natural.w, item.h / natural.h)
      : Math.min(item.w / natural.w, item.h / natural.h);
    w = natural.w * scale;
    h = natural.h * scale;
  } else if (sizeParts[0] && sizeParts[0] !== "auto") {
    w = lengthPx(sizeParts[0], item.w, natural.w);
    h = lengthPx(sizeParts[1] || "auto", item.h, natural.h * (w / natural.w));
  }
  const pos = String(layer.position || "0% 0%").trim().split(/\s+/);
  const x = item.x + lengthPx(pos[0], item.w - w, 0);
  const y = item.y + lengthPx(pos[1] || pos[0], item.h - h, 0);
  return { x, y, w, h };
}

function importShape(engine, markup) {
  return engine.importFragment(markup);
}

function paintRect(engine, item, created, seq, warnings) {
  const radii = radiiOf(item);
  const shapePath = item.transform && item.transform.quad
    ? quadPath(item.transform.quad)
    : (!uniformRadii(radii) ? roundedPath(item.x, item.y, item.w, item.h, radii) : "");
  const clipId = "htmlclip" + seq.n++;
  engine.importFragment(`<defs><clipPath id="${clipId}">${shapePath ? `<path d="${shapePath}"/>` : `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="${radii.tl.rx}" ry="${radii.tl.ry}"/>`}</clipPath></defs>`);

  let filterId = "";
  const filterXml = filterMarkup(item.filters, "htmlfilter" + seq.n, warnings);
  if (filterXml) {
    filterId = "htmlfilter" + seq.n++;
    engine.importFragment(`<defs>${filterXml}</defs>`);
  }

  for (const shadow of item.shadows || []) {
    let blurAttr = "";
    if (shadow.blur > 0) {
      const blurId = "htmlblur" + seq.n++;
      engine.importFragment(`<defs><filter id="${blurId}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${Math.max(0.1, shadow.blur / 2)}"/></filter></defs>`);
      blurAttr = ` filter="url(#${blurId})"`;
    }
    if (shadow.inset) {
      const outer = shapePath || roundedPath(item.x, item.y, item.w, item.h, radii);
      const inner = roundedPath(
        item.x + shadow.dx + shadow.spread,
        item.y + shadow.dy + shadow.spread,
        Math.max(0, item.w - shadow.spread * 2),
        Math.max(0, item.h - shadow.spread * 2),
        radii,
      );
      const ids = importShape(engine, `<path d="${outer} ${inner}" fill-rule="evenodd" clip-path="url(#${clipId})"${blurAttr} style="fill:${shadow.color};stroke:none"/>`);
      created.push(...ids);
    } else if (blurAttr) {
      const ids = importShape(engine, `<rect x="${item.x + shadow.dx - shadow.spread}" y="${item.y + shadow.dy - shadow.spread}" width="${item.w + shadow.spread * 2}" height="${item.h + shadow.spread * 2}" rx="${radii.tl.rx + shadow.spread}" ry="${radii.tl.ry + shadow.spread}"${blurAttr} style="fill:${shadow.color || "rgba(0,0,0,0.35)"};stroke:none"/>`);
      created.push(...ids);
    } else {
      const id = engine.addRect(
        item.x + shadow.dx - shadow.spread,
        item.y + shadow.dy - shadow.spread,
        item.w + shadow.spread * 2,
        item.h + shadow.spread * 2,
      );
      engine.select([id]);
      engine.setFill(shadow.color || "rgba(0,0,0,0.35)");
      engine.setStroke("none");
      engine.setStrokeWidth(0);
      if (uniformRadii(radii)) engine.setCornerRadius(radii.tl.rx + shadow.spread, radii.tl.ry + shadow.spread);
      applyTransform(engine, id, item.transform);
      created.push(id);
    }
  }

  const conic = (item.backgrounds || []).find((layer) => layer.type === "gradient" && /^conic-gradient/i.test(layer.css));
  if (conic) {
    for (const wedge of conicWedges(conic.css, item)) {
      const ids = importShape(engine, `<path d="${wedge.d}" clip-path="url(#${clipId})" style="fill:${wedge.fill};stroke:none"/>`);
      created.push(...ids);
    }
  }

  let fill = item.fill || "none";
  const gradient = (item.backgrounds || []).find((layer) => layer.type === "gradient" && !/^conic-gradient/i.test(layer.css));
  if (gradient) {
    const gradId = "htmlgrad" + seq.n++;
    engine.importFragment(`<defs>${gradientDef(gradient.css, gradId)}</defs>`);
    fill = `url(#${gradId})`;
  }

  const filterAttr = filterId ? ` filter="url(#${filterId})"` : "";
  let id;
  if (shapePath || filterAttr) {
    const d = shapePath || roundedPath(item.x, item.y, item.w, item.h, radii);
    const ids = importShape(engine, `<path d="${d}"${filterAttr} style="fill:${fill};stroke:${item.stroke || "none"};stroke-width:${item.strokeWidth || 0};opacity:${item.opacity == null ? 1 : item.opacity}"/>`);
    id = ids[0];
    created.push(...ids);
    if (!item.transform || !item.transform.quad) applyTransform(engine, id, item.transform);
  } else {
    id = engine.addRect(item.x, item.y, item.w, item.h);
    engine.select([id]);
    engine.setFill(fill);
    engine.setStroke(item.stroke || "none");
    engine.setStrokeWidth(item.strokeWidth || 0);
    engine.setOpacity(item.opacity == null ? 1 : item.opacity);
    if (radii.tl.rx || radii.tl.ry) engine.setCornerRadius(radii.tl.rx, radii.tl.ry);
    applyTransform(engine, id, item.transform);
    created.push(id);
  }

  for (const layer of item.backgrounds || []) {
    if (layer.type !== "image" || !/^data:image\//i.test(layer.href)) continue;
    const box = backgroundBox(layer, item);
    const repeat = String(layer.repeat || "repeat");
    if (repeat !== "no-repeat") {
      const patternId = "htmlpat" + seq.n++;
      const tileW = repeat === "repeat-y" ? item.w : box.w;
      const tileH = repeat === "repeat-x" ? item.h : box.h;
      engine.importFragment(`<defs><pattern id="${patternId}" patternUnits="userSpaceOnUse" x="${box.x}" y="${box.y}" width="${tileW}" height="${tileH}"><image href="${xmlEscape(layer.href)}" width="${box.w}" height="${box.h}"/></pattern></defs>`);
      const ids = importShape(engine, `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" clip-path="url(#${clipId})" style="fill:url(#${patternId});stroke:none"/>`);
      created.push(...ids);
    } else {
      const ids = importShape(engine, `<image href="${xmlEscape(layer.href)}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" clip-path="url(#${clipId})" opacity="${item.opacity == null ? 1 : item.opacity}"/>`);
      created.push(...ids);
    }
  }
  return id;
}

function applyStyle(engine, args) {
  engine.select(args.ids);
  if (args.fill !== undefined) engine.setFill(args.fill);
  if (args.stroke !== undefined) engine.setStroke(args.stroke);
  if (args.stroke_width !== undefined) engine.setStrokeWidth(args.stroke_width);
  if (args.opacity !== undefined) engine.setOpacity(args.opacity);
}

async function callTool(engine, name, args) {
  args = args || {};
  switch (name) {
    case "create_document": {
      const width = Number(args.width) > 0 ? Number(args.width) : 800;
      const height = Number(args.height) > 0 ? Number(args.height) : 600;
      engine.newDocument(width, height);
      return textResult({ width, height, svg: engine.saveSvg() });
    }
    case "open_document": {
      let svg = args.svg;
      if (!svg && args.name) svg = readNamed(args.name);
      if (!svg) throw new Error("Provide svg text or a saved document name.");
      engine.loadSvg(svg);
      const state = engine.state();
      return textResult({ width: state.width, height: state.height, svg: engine.saveSvg() });
    }
    case "save_document": {
      engine.requireOpen();
      const file = saveNamed(args.name, engine.saveSvg());
      return textResult({ name: args.name, path: file });
    }
    case "add_shape": {
      engine.requireOpen();
      let id;
      if (args.type === "rect") {
        id = engine.addRect(Number(args.x) || 0, Number(args.y) || 0, Number(args.width) || 0, Number(args.height) || 0);
        if (args.corner_radius) {
          engine.select([id]);
          engine.setCornerRadius(Number(args.corner_radius), Number(args.corner_radius));
        }
      } else if (args.type === "ellipse") {
        id = engine.addEllipse(Number(args.cx) || 0, Number(args.cy) || 0, Number(args.rx) || 0, Number(args.ry) || 0);
      } else if (args.type === "star") {
        id = engine.addStar(Number(args.cx) || 0, Number(args.cy) || 0, Number(args.r1) || 0, Number(args.r2) || 0, Number(args.sides) || 5);
      } else if (args.type === "polygon") {
        id = engine.addPolygon(Number(args.cx) || 0, Number(args.cy) || 0, Number(args.r) || 0, Number(args.sides) || 5);
      } else {
        throw new Error("Shape type must be rect, ellipse, star, or polygon.");
      }
      return textResult({ id, svg: engine.saveSvg() });
    }
    case "add_path": {
      engine.requireOpen();
      if (!args.d) throw new Error("Path data d is required.");
      const id = engine.addPath(String(args.d));
      return textResult({ id, svg: engine.saveSvg() });
    }
    case "add_text": {
      engine.requireOpen();
      const id = engine.addText(Number(args.x) || 0, Number(args.y) || 0, String(args.text || ""));
      if (args.font_size || args.font_family) {
        engine.select([id]);
        engine.setFont(Number(args.font_size) || 0, args.font_family || "");
      }
      return textResult({ id, svg: engine.saveSvg() });
    }
    case "set_style": {
      engine.requireOpen();
      if (!Array.isArray(args.ids) || !args.ids.length) throw new Error("ids is required.");
      applyStyle(engine, args);
      return textResult({ ids: args.ids, svg: engine.saveSvg() });
    }
    case "group": {
      engine.requireOpen();
      engine.select(args.ids || []);
      const id = engine.group();
      return textResult({ id, svg: engine.saveSvg() });
    }
    case "ungroup": {
      engine.requireOpen();
      engine.select(args.ids || []);
      engine.ungroup();
      return textResult({ ids: engine.state().selection, svg: engine.saveSvg() });
    }
    case "boolean_op": {
      engine.requireOpen();
      engine.select(args.ids || []);
      const id = engine.booleanOp(args.op);
      return textResult({ id, svg: engine.saveSvg() });
    }
    case "transform": {
      engine.requireOpen();
      engine.select(args.ids || []);
      if (args.transform) engine.setTransform(args.transform);
      if (args.translate_x || args.translate_y) engine.translate(Number(args.translate_x) || 0, Number(args.translate_y) || 0);
      if (args.scale_x !== undefined || args.scale_y !== undefined) {
        engine.scale(args.scale_x === undefined ? 1 : Number(args.scale_x), args.scale_y === undefined ? 1 : Number(args.scale_y), Number(args.origin_x) || 0, Number(args.origin_y) || 0);
      }
      if (args.rotate) engine.rotate(Number(args.rotate) || 0, Number(args.origin_x) || 0, Number(args.origin_y) || 0);
      return textResult({ ids: args.ids, svg: engine.saveSvg() });
    }
    case "list_objects": {
      const state = engine.state();
      return textResult({ width: state.width, height: state.height, objects: flatten(state.layers, []) });
    }
    case "get_svg": {
      return textResult({ svg: engine.saveSvg() });
    }
    case "export_png": {
      const state = engine.state();
      const width = Number(args.width) > 0 ? Number(args.width) : state.width;
      const height = Number(args.height) > 0 ? Number(args.height) : state.height;
      const png = await svgToPng(engine.saveSvg(), width, height);
      return {
        content: [
          { type: "text", text: JSON.stringify({ width, height, mimeType: "image/png", renderer: "svg-raster", note: "PNG is a raster of the SVG from the shared WASM engine. The browser editor still exports PNG in the browser." }) },
          { type: "image", data: png.toString("base64"), mimeType: "image/png" },
        ],
        structuredContent: {
          width,
          height,
          mimeType: "image/png",
          renderer: "svg-raster",
          pngBase64: png.toString("base64"),
        },
      };
    }
    case "apply_html": {
      const mode = args.mode === "append" ? "append" : "replace";
      const width = Number(args.width) > 0 ? Number(args.width) : 800;
      const height = Number(args.height) > 0 ? Number(args.height) : 600;
      const target = args.target || (engine.open ? "current" : "new");
      if (target === "new" || !engine.open || mode === "replace") {
        if (target === "current" && !engine.open) {
          throw new Error("No document is open. Call create_document or set target to new.");
        }
        if (target === "new" || mode === "replace") engine.newDocument(width, height);
      }
      engine.requireOpen();
      const rendered = await renderHtml(args.html, { width, height });
      const created = [];
      const seq = { n: 1 };
      engine.beginUndo();
      try {
        for (const item of rendered.items) {
          if (item.kind === "rect") {
            paintRect(engine, item, created, seq, rendered.warnings);
          } else if (item.kind === "text") {
            const id = engine.addText(item.x, item.y, item.text);
            engine.select([id]);
            engine.setFill(item.fill || "#000000");
            engine.setStroke("none");
            engine.setOpacity(item.opacity == null ? 1 : item.opacity);
            engine.setFont(item.fontSize || 16, item.fontFamily || "sans-serif");
            applyTransform(engine, id, item.transform);
            created.push(id);
          } else if (item.kind === "image") {
            if (!/^data:image\//i.test(item.href || "")) {
              rendered.warnings.push("An image was skipped because it was not a data: URI.");
              continue;
            }
            const ids = engine.importFragment(
              `<image href="${item.href}" x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" opacity="${item.opacity == null ? 1 : item.opacity}"/>`,
            );
            created.push(...ids);
          } else if (item.kind === "svg") {
            try {
              const ids = engine.importFragment(item.markup);
              created.push(...ids);
            } catch (err) {
              rendered.warnings.push(err.message || "Inline SVG had no drawable objects.");
            }
          }
        }
      } finally {
        engine.endUndo();
      }
      return textResult({
        ids: created,
        warnings: rendered.warnings,
        blocked: rendered.blocked,
        limits: { htmlBytes: HTML_LIMIT, timeoutMs: TIME_LIMIT_MS, maxObjects: MAX_OBJECTS },
        svg: engine.saveSvg(),
      });
    }
    default:
      throw new Error("Unknown tool: " + name);
  }
}

module.exports = { TOOLS, callTool };
