// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

const TOKEN = "test-token-not-a-secret";

function startServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ink-mcp-"));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [path.join(__dirname, "../src/server.js")], {
    env: {
      ...process.env,
      MCP_TOKEN: TOKEN,
      MCP_PORT: String(port),
      MCP_HOST: "127.0.0.1",
      MCP_DOCUMENT_DIR: dir,
      CHROME_PATH: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("server did not start: " + stderr)), 8000);
    const check = setInterval(() => {
      if (stderr.includes("listening")) {
        clearInterval(check);
        clearTimeout(timer);
        resolve({ child, port, dir, stderr: () => stderr });
      }
    }, 50);
    child.on("exit", (code) => {
      clearInterval(check);
      clearTimeout(timer);
      reject(new Error("server exited " + code + ": " + stderr));
    });
  });
}

async function rpc(port, body, headers) {
  const res = await fetch("http://127.0.0.1:" + port + "/mcp", {
    method: "POST",
    headers: Object.assign({
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: "Bearer " + TOKEN,
    }, headers || {}),
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, headers: res.headers, json };
}

async function openSession(port) {
  const init = await rpc(port, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } },
  });
  const session = init.headers.get("mcp-session-id");
  await rpc(port, { jsonrpc: "2.0", method: "notifications/initialized" }, { "Mcp-Session-Id": session });
  return { init, session };
}

async function callTool(port, session, name, args, id) {
  return rpc(port, {
    jsonrpc: "2.0",
    id: id || 10,
    method: "tools/call",
    params: { name, arguments: args || {} },
  }, { "Mcp-Session-Id": session });
}

module.exports = { TOKEN, startServer, rpc, openSession, callTool };
