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
      engine.beginUndo();
      try {
        for (const item of rendered.items) {
          if (item.kind === "rect") {
            const id = engine.addRect(item.x, item.y, item.w, item.h);
            engine.select([id]);
            engine.setFill(item.fill || "none");
            engine.setStroke(item.stroke || "none");
            engine.setStrokeWidth(item.strokeWidth || 0);
            engine.setOpacity(item.opacity == null ? 1 : item.opacity);
            if (item.rx || item.ry) engine.setCornerRadius(item.rx || 0, item.ry || item.rx || 0);
            created.push(id);
          } else if (item.kind === "text") {
            const id = engine.addText(item.x, item.y, item.text);
            engine.select([id]);
            engine.setFill(item.fill || "#000000");
            engine.setStroke("none");
            engine.setOpacity(item.opacity == null ? 1 : item.opacity);
            engine.setFont(item.fontSize || 16, item.fontFamily || "sans-serif");
            created.push(id);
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
