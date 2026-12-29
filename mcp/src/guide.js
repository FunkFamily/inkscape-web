// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const GUIDE_PATH = path.resolve(__dirname, "../../docs/AGENT_HTML_GUIDE.md");
const PROMPT_NAME = "html_drawing_guide";
const RESOURCE_URI = "guide://html-drawing";

const SHORT_INSTRUCTIONS = [
  "Inkscape Web MCP draws editable vector objects with the same engine as the browser editor.",
  "Read the full HTML drawing guide from the prompt html_drawing_guide or the resource guide://html-drawing.",
  "Workflow: plan the page, create_document, apply_html in sections, list_objects, edit, export_png to self-check, then save_document.",
  "apply_html lays out cleaned HTML in hidden Chrome with JavaScript off. Boxes with a fill or border become shapes. Uniform corners stay rectangles. Mixed corner radii become paths. Linear, radial, and conic gradients, inset and outward shadows, CSS filters, sized or repeating data: backgrounds, text, and inline SVG are kept.",
  "Page units are pixels. Origin is top-left. Default size is 800 by 600. mode replace starts a new drawing. To add a section, use mode append, target current, and the open document size.",
  "HTML id, class, and data attributes are not copied onto rectangles and text. Inline SVG ids are kept. Nested HTML does not become groups. After apply_html, list_objects and then group if needed.",
  "Blocked: scripts, event handlers, javascript: URLs, frames, foreignObject, and any fetch that is not a data: or # URL.",
  "A 3D transform is saved as the flat outline visible on the page, with a warning, because SVG cannot store a live 3D transform. Unknown CSS filters are skipped with a warning. Repeating gradients, mixed side borders, bold or italic text, and CSS image rotation are still limited.",
  "Exports today: SVG from get_svg or save_document, and PNG from export_png. The full Inkscape format list is a later task.",
  "Limits: HTML 262144 bytes, 8000 ms render, 1500 objects, 1 MiB request body.",
].join(" ");

function readFullGuide() {
  return fs.readFileSync(GUIDE_PATH, "utf8");
}

function listPrompts() {
  return [{
    name: PROMPT_NAME,
    description: "Full guide for drawing with apply_html and the other MCP tools.",
  }];
}

function getPrompt(name) {
  if (name !== PROMPT_NAME) {
    const err = new Error("Unknown prompt: " + name);
    err.code = "unknown_prompt";
    throw err;
  }
  return {
    description: "Full guide for drawing with apply_html and the other MCP tools.",
    messages: [{
      role: "user",
      content: { type: "text", text: readFullGuide() },
    }],
  };
}

function listResources() {
  return [{
    uri: RESOURCE_URI,
    name: "html-drawing",
    description: "Full agent HTML drawing guide.",
    mimeType: "text/markdown",
  }];
}

function readResource(uri) {
  if (uri !== RESOURCE_URI) {
    const err = new Error("Unknown resource: " + uri);
    err.code = "unknown_resource";
    throw err;
  }
  return {
    contents: [{
      uri: RESOURCE_URI,
      mimeType: "text/markdown",
      text: readFullGuide(),
    }],
  };
}

module.exports = {
  GUIDE_PATH,
  PROMPT_NAME,
  RESOURCE_URI,
  SHORT_INSTRUCTIONS,
  readFullGuide,
  listPrompts,
  getPrompt,
  listResources,
  readResource,
};
