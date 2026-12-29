// SPDX-License-Identifier: GPL-3.0-or-later
// Confirm the editor service worker can reopen the app offline.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const require = createRequire(import.meta.url);
const { chromium } = require("../mcp/node_modules/playwright-core");

const port = 18081;
const child = spawn("python3", ["-m", "http.server", String(port), "--directory", "web"], {
  stdio: "ignore",
});

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch("http://127.0.0.1:" + port + "/");
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Static editor server did not start");
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:" + port + "/", { waitUntil: "networkidle" });
    await page.waitForFunction(async () => {
      const ready = await navigator.serviceWorker.ready;
      return Boolean(ready && ready.active);
    }, null, { timeout: 20000 });
    await page.reload({ waitUntil: "networkidle" });
    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const status = document.getElementById("status");
      return status && /Ready/.test(status.textContent || "");
    }, null, { timeout: 20000 });
    const title = await page.title();
    if (title !== "Inkscape Web") throw new Error("Offline editor title was wrong");
    const manifest = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      return link && link.getAttribute("href");
    });
    if (manifest !== "manifest.json") throw new Error("Install manifest is missing");
  } finally {
    await browser.close();
  }
  console.log("Offline install smoke test passed.");
} finally {
  child.kill("SIGTERM");
  await once(child, "exit").catch(() => {});
}
