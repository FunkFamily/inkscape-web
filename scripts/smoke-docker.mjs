// SPDX-License-Identifier: GPL-3.0-or-later
// Draw through MCP, then open that drawing in the browser editor.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("../mcp/node_modules/playwright-core");

const editorUrl = process.env.EDITOR_URL;
const mcpUrl = process.env.MCP_URL;
const token = process.env.TOKEN;
if (!editorUrl || !mcpUrl || !token) {
  throw new Error("EDITOR_URL, MCP_URL, and TOKEN are required.");
}

async function rpc(body, headers) {
  const res = await fetch(mcpUrl + "/mcp", {
    method: "POST",
    headers: Object.assign({
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: "Bearer " + token,
    }, headers || {}),
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  if (text) json = JSON.parse(text);
  return { status: res.status, headers: res.headers, json };
}

const init = await rpc({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "smoke", version: "0" } },
});
if (init.status !== 200) throw new Error("MCP initialize failed");
const session = init.headers.get("mcp-session-id");
await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, { "Mcp-Session-Id": session });

async function call(name, args, id) {
  const result = await rpc({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name, arguments: args },
  }, { "Mcp-Session-Id": session });
  if (result.json.result && result.json.result.isError) {
    throw new Error(result.json.result.content[0].text);
  }
  return result.json.result.structuredContent;
}

await call("create_document", { width: 240, height: 160 }, 2);
const rect = await call("add_shape", { type: "rect", x: 24, y: 24, width: 90, height: 50 }, 3);
await call("set_style", { ids: [rect.id], fill: "#e85d4c", stroke: "#1b1b1b", stroke_width: 2 }, 4);
await call("save_document", { name: "smoke-agent.svg" }, 5);

const listed = await fetch(editorUrl + "/api/documents", {
  headers: { Authorization: "Bearer " + token },
});
if (!listed.ok) throw new Error("Editor proxy could not list shared drawings");
const names = (await listed.json()).documents || [];
if (!names.includes("smoke-agent.svg")) throw new Error("Agent drawing was not in the shared library");

const editorPage = await fetch(editorUrl + "/");
if (!editorPage.ok) throw new Error("Editor page did not load");
const html = await editorPage.text();
if (!html.includes("Inkscape Web") || !html.includes("Export PNG")) {
  throw new Error("Editor page was missing expected controls");
}
if (!html.includes("js/library.js")) throw new Error("Editor is missing the shared library script");

const chromePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const page = await browser.newPage();
  await page.addInitScript((value) => {
    sessionStorage.setItem("inkscape-web-library-token", value);
  }, token);
  await page.goto(editorUrl + "/?doc=smoke-agent.svg", { waitUntil: "networkidle" });
  await page.waitForFunction(() => {
    const status = document.getElementById("status");
    return status && /Opened smoke-agent\.svg/.test(status.textContent || "");
  }, null, { timeout: 20000 });
  const svg = await page.evaluate(() => window.InkEngine && window.InkEngine.saveSvg && window.InkEngine.saveSvg());
  if (!svg || !svg.includes("#e85d4c")) {
    throw new Error("Editor did not load the agent drawing");
  }

  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker) return false;
    const ready = await navigator.serviceWorker.ready;
    return Boolean(ready && ready.active);
  }, null, { timeout: 20000 });
  await page.goto(editorUrl + "/", { waitUntil: "networkidle" });
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const status = document.getElementById("status");
    return status && /Ready/.test(status.textContent || "");
  }, null, { timeout: 20000 });
  const offlineOk = await page.evaluate(() => {
    const exportBtn = document.getElementById("btn-export-png");
    return Boolean(exportBtn && window.InkEngine && window.InkEngine.saveSvg);
  });
  if (!offlineOk) throw new Error("Editor did not reopen offline after the first load");
} finally {
  await browser.close();
}
