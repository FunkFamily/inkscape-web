// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.svg$/;

function documentDir() {
  const dir = path.resolve(process.env.MCP_DOCUMENT_DIR || path.join(process.cwd(), "mcp-documents"));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function resolveName(name) {
  if (!NAME_RE.test(name || "")) {
    throw new Error("Document name must be a simple file name ending in .svg, using letters, numbers, dot, dash, or underscore.");
  }
  const dir = documentDir();
  const full = path.resolve(dir, name);
  if (!full.startsWith(dir + path.sep)) {
    throw new Error("Document name is outside the document folder.");
  }
  return full;
}

function saveNamed(name, svg) {
  const full = resolveName(name);
  fs.writeFileSync(full, svg, "utf8");
  return full;
}

function readNamed(name) {
  const full = resolveName(name);
  if (!fs.existsSync(full)) throw new Error("No saved document named " + name);
  return fs.readFileSync(full, "utf8");
}

function listNamed() {
  const dir = documentDir();
  return fs.readdirSync(dir).filter((name) => NAME_RE.test(name)).sort();
}

module.exports = { documentDir, saveNamed, readNamed, listNamed, NAME_RE };
