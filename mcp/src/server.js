// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const { readToken, tokenMatches, originAllowed } = require("./auth");
const { createEngine } = require("./engine");
const { TOOLS, callTool } = require("./tools");
const { closeBrowser } = require("./browser");
const {
  SHORT_INSTRUCTIONS,
  listPrompts,
  getPrompt,
  listResources,
  readResource,
} = require("./guide");

const PROTOCOL = "2025-03-26";
const MAX_BODY = 1024 * 1024;

function log(message) {
  process.stderr.write(message + "\n");
}

function sendJson(res, status, body, headers) {
  const data = JSON.stringify(body);
  res.writeHead(status, Object.assign({
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data),
    "MCP-Protocol-Version": PROTOCOL,
  }, headers || {}));
  res.end(data);
}

function rpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("Request body is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function main() {
  const token = readToken();
  const host = process.env.MCP_HOST || "127.0.0.1";
  const port = Number(process.env.MCP_PORT || 3333);
  const sessions = new Map();

  const server = http.createServer(async (req, res) => {
    try {
      if (!originAllowed(req.headers.origin)) {
        sendJson(res, 403, { error: "Origin is not allowed." });
        return;
      }
      if (!tokenMatches(token, req.headers.authorization)) {
        res.writeHead(401, { "WWW-Authenticate": "Bearer", "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Missing or invalid bearer token." }));
        return;
      }

      const url = new URL(req.url, "http://" + host);
      if (url.pathname !== "/mcp") {
        sendJson(res, 404, { error: "Use POST /mcp." });
        return;
      }

      if (req.method === "GET") {
        res.writeHead(405, { Allow: "POST, DELETE" });
        res.end();
        return;
      }

      if (req.method === "DELETE") {
        const sid = req.headers["mcp-session-id"];
        const session = sid && sessions.get(sid);
        if (session) {
          session.engine.destroy();
          sessions.delete(sid);
        }
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method !== "POST") {
        res.writeHead(405, { Allow: "POST, DELETE" });
        res.end();
        return;
      }

      const accept = String(req.headers.accept || "");
      if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
        sendJson(res, 406, { error: "Accept must include application/json and text/event-stream." });
        return;
      }

      let message;
      try {
        message = JSON.parse(await readBody(req));
      } catch (err) {
        sendJson(res, 400, rpcError(null, -32700, "Parse error"));
        return;
      }

      const isInitialize = message && message.method === "initialize";
      let sessionId = req.headers["mcp-session-id"];
      let session = sessionId ? sessions.get(sessionId) : null;

      if (isInitialize) {
        const engine = await createEngine();
        sessionId = crypto.randomUUID();
        session = { engine, initialized: false };
        sessions.set(sessionId, session);
      } else if (!session) {
        sendJson(res, 400, rpcError(message && message.id, -32000, "Missing or unknown Mcp-Session-Id."));
        return;
      }

      if (message.method === "notifications/initialized" || (message.method && message.id === undefined)) {
        if (message.method === "notifications/initialized") session.initialized = true;
        res.writeHead(202, { "Mcp-Session-Id": sessionId, "MCP-Protocol-Version": PROTOCOL });
        res.end();
        return;
      }

      if (message.method === "initialize") {
        session.initialized = true;
        sendJson(res, 200, {
          jsonrpc: "2.0",
          id: message.id,
          result: {
            protocolVersion: PROTOCOL,
            capabilities: { tools: {}, prompts: {}, resources: {} },
            serverInfo: { name: "inkscape-web-mcp", version: "0.1.0" },
            instructions: SHORT_INSTRUCTIONS,
          },
        }, { "Mcp-Session-Id": sessionId });
        return;
      }

      if (message.method === "ping") {
        sendJson(res, 200, { jsonrpc: "2.0", id: message.id, result: {} }, { "Mcp-Session-Id": sessionId });
        return;
      }

      if (message.method === "tools/list") {
        sendJson(res, 200, {
          jsonrpc: "2.0",
          id: message.id,
          result: { tools: TOOLS },
        }, { "Mcp-Session-Id": sessionId });
        return;
      }

      if (message.method === "prompts/list") {
        sendJson(res, 200, {
          jsonrpc: "2.0",
          id: message.id,
          result: { prompts: listPrompts() },
        }, { "Mcp-Session-Id": sessionId });
        return;
      }

      if (message.method === "prompts/get") {
        const name = message.params && message.params.name;
        try {
          sendJson(res, 200, {
            jsonrpc: "2.0",
            id: message.id,
            result: getPrompt(name),
          }, { "Mcp-Session-Id": sessionId });
        } catch (err) {
          sendJson(res, 200, rpcError(message.id, -32602, err.message || "Unknown prompt"), { "Mcp-Session-Id": sessionId });
        }
        return;
      }

      if (message.method === "resources/list") {
        sendJson(res, 200, {
          jsonrpc: "2.0",
          id: message.id,
          result: { resources: listResources() },
        }, { "Mcp-Session-Id": sessionId });
        return;
      }

      if (message.method === "resources/read") {
        const uri = message.params && message.params.uri;
        try {
          sendJson(res, 200, {
            jsonrpc: "2.0",
            id: message.id,
            result: readResource(uri),
          }, { "Mcp-Session-Id": sessionId });
        } catch (err) {
          sendJson(res, 200, rpcError(message.id, -32602, err.message || "Unknown resource"), { "Mcp-Session-Id": sessionId });
        }
        return;
      }

      if (message.method === "tools/call") {
        const name = message.params && message.params.name;
        const args = (message.params && message.params.arguments) || {};
        try {
          const result = await callTool(session.engine, name, args);
          sendJson(res, 200, { jsonrpc: "2.0", id: message.id, result }, { "Mcp-Session-Id": sessionId });
        } catch (err) {
          sendJson(res, 200, {
            jsonrpc: "2.0",
            id: message.id,
            result: {
              isError: true,
              content: [{ type: "text", text: err.message || "Tool failed." }],
            },
          }, { "Mcp-Session-Id": sessionId });
        }
        return;
      }

      sendJson(res, 200, rpcError(message.id, -32601, "Method not found"), { "Mcp-Session-Id": sessionId });
    } catch (err) {
      log("request failed: " + (err && err.message ? err.message : "error"));
      if (!res.headersSent) sendJson(res, 500, { error: "Server error." });
    }
  });

  server.listen(port, host, () => {
    log("Inkscape Web MCP listening on http://" + host + ":" + port + "/mcp");
  });

  const shutdown = async () => {
    for (const session of sessions.values()) session.engine.destroy();
    sessions.clear();
    await closeBrowser();
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

if (require.main === module) {
  main().catch((err) => {
    log(err.message || "failed to start");
    process.exit(1);
  });
}

module.exports = { main };
