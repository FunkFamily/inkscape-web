// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { listNamed, readNamed, saveNamed, NAME_RE } = require("./documents");

const MAX_SVG = 4 * 1024 * 1024;

function send(res, status, body, headers) {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  const type = typeof body === "string" ? "image/svg+xml; charset=utf-8" : "application/json";
  res.writeHead(status, Object.assign({
    "Content-Type": type,
    "Content-Length": Buffer.byteLength(data),
  }, headers || {}));
  res.end(data);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Document is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function handleDocumentsApi(req, res, url, cors) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    res.end();
    return true;
  }

  if (url.pathname === "/api/documents" && req.method === "GET") {
    send(res, 200, { documents: listNamed() }, cors);
    return true;
  }

  const match = url.pathname.match(/^\/api\/documents\/([^/]+)$/);
  if (!match) return false;
  const name = decodeURIComponent(match[1]);
  if (!NAME_RE.test(name)) {
    send(res, 400, { error: "Document name must be a simple .svg file name." }, cors);
    return true;
  }

  if (req.method === "GET") {
    try {
      send(res, 200, readNamed(name), cors);
    } catch (err) {
      send(res, 404, { error: err.message || "Document not found." }, cors);
    }
    return true;
  }

  if (req.method === "PUT") {
    let svg;
    try {
      svg = await readBody(req, MAX_SVG);
    } catch (err) {
      send(res, 413, { error: err.message || "Document is too large." }, cors);
      return true;
    }
    if (!/<svg[\s>]/i.test(svg)) {
      send(res, 400, { error: "Body must be an SVG document." }, cors);
      return true;
    }
    saveNamed(name, svg);
    send(res, 200, { name }, cors);
    return true;
  }

  send(res, 405, { error: "Use GET or PUT." }, cors);
  return true;
}

module.exports = { handleDocumentsApi };
