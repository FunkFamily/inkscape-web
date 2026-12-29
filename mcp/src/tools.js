// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { renderHtml, HTML_LIMIT, TIME_LIMIT_MS, MAX_OBJECTS } = require("./browser");
const { saveNamed, readNamed } = require("./documents");
const { listExportFormats, exportEngineDocument } = require("./export-node");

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
    name: "list_export_formats",
    description: "List Inkscape export formats, whether each one works yet, and the options Inkscape exposes.",
    inputSchema: schema({}),
  },
  {
    name: "export",
    description: "Export the current drawing. Vector formats use the shared export code. Raster formats draw the shared engine SVG. A headless Inkscape fallback is not used.",
    inputSchema: schema({
      format: { type: "string", description: "Format id such as svg, png, pdf, jpeg, dxf." },
      area: { type: "string", enum: ["page", "drawing", "selection", "custom"] },
      areaBox: { type: "string", description: "Custom area as x0:y0:x1:y1." },
      ids: { type: "string" },
      idOnly: { type: "boolean" },
      dpi: { type: "number" },
      width: { type: "number" },
      height: { type: "number" },
      background: { type: "string" },
      backgroundOpacity: { type: "number" },
      margin: { type: "number" },
      bleed: { type: "number" },
      pdfVersion: { type: "string" },
      psLevel: { type: "string" },
      textToPath: { type: "string" },
      quality: { type: "number" },
      type: { type: "string", description: "JessyInk zip contents: pdf or png." },
      resolution: { type: "number" },
      title: { type: "string" },
    }, ["format"]),
  },
  {
    name: "export_png",
    description: "Export the current drawing as a PNG image. Same as export with format png.",
    inputSchema: schema({
      width: { type: "number" },
      height: { type: "number" },
      dpi: { type: "number" },
      background: { type: "string" },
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
  const value = svgTransform(transform);
  if (!value) return;
  engine.select([id]);
  engine.setTransform(value);
}

function paintRect(engine, item, created, seq) {
  for (const shadow of item.shadows || []) {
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
    engine.setOpacity(item.opacity == null ? 1 : item.opacity);
    if (item.rx || item.ry) engine.setCornerRadius((item.rx || 0) + shadow.spread, (item.ry || item.rx || 0) + shadow.spread);
    applyTransform(engine, id, item.transform);
    created.push(id);
    if (shadow.blur > 0) {
      const filterId = "htmlblur" + seq.n++;
      engine.importFragment(`<defs><filter id="${filterId}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${Math.max(0.1, shadow.blur / 2)}"/></filter></defs>`);
    }
  }

  let fill = item.fill || "none";
  const gradient = (item.backgrounds || []).find((layer) => layer.type === "gradient");
  if (gradient) {
    const gradId = "htmlgrad" + seq.n++;
    engine.importFragment(`<defs>${gradientDef(gradient.css, gradId)}</defs>`);
    fill = `url(#${gradId})`;
  }
  const id = engine.addRect(item.x, item.y, item.w, item.h);
  engine.select([id]);
  engine.setFill(fill);
  engine.setStroke(item.stroke || "none");
  engine.setStrokeWidth(item.strokeWidth || 0);
  engine.setOpacity(item.opacity == null ? 1 : item.opacity);
  if (item.rx || item.ry) engine.setCornerRadius(item.rx || 0, item.ry || item.rx || 0);
  applyTransform(engine, id, item.transform);
  created.push(id);

  for (const layer of item.backgrounds || []) {
    if (layer.type !== "image" || !/^data:image\//i.test(layer.href)) continue;
    const ids = engine.importFragment(
      `<image href="${layer.href}" x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" opacity="${item.opacity == null ? 1 : item.opacity}"/>`,
    );
    created.push(...ids);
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
    case "list_export_formats": {
      return textResult(listExportFormats());
    }
    case "export":
    case "export_png": {
      const format = name === "export_png" ? "png" : args.format;
      if (!format) throw new Error("format is required.");
      const exported = await exportEngineDocument(engine, format, args);
      const payload = {
        format: exported.format,
        filename: exported.filename,
        mimeType: exported.mimeType,
        renderer: exported.renderer,
        fallback: exported.fallback,
        warnings: exported.warnings,
        bytes: exported.bytes.length,
        base64: Buffer.from(exported.bytes).toString("base64"),
      };
      const content = [{ type: "text", text: JSON.stringify({
        format: payload.format,
        filename: payload.filename,
        mimeType: payload.mimeType,
        renderer: payload.renderer,
        fallback: payload.fallback,
        warnings: payload.warnings,
        bytes: payload.bytes,
      }) }];
      if (exported.mimeType === "image/png") {
        content.push({ type: "image", data: payload.base64, mimeType: "image/png" });
      }
      return {
        content,
        structuredContent: Object.assign({}, payload, exported.mimeType === "image/png" ? { pngBase64: payload.base64 } : {}),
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
            paintRect(engine, item, created, seq);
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
