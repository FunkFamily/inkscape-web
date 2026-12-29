/* Drive headless Chrome over the DevTools protocol. */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const port = Number(process.env.CDP_PORT || 9223);

async function waitJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(150);
  }
  throw new Error("Chrome DevTools did not start");
}

export async function withPage(url, fn) {
  const chrome = spawn("google-chrome", [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    `--remote-debugging-port=${port}`,
    "--user-data-dir=/tmp/chrome-parity-" + port + "-" + Date.now(),
    "about:blank",
  ], { stdio: "ignore" });
  try {
    const tabs = await waitJson(`http://127.0.0.1:${port}/json/list`);
    const page = tabs.find((t) => t.type === "page") || tabs[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve);
      ws.addEventListener("error", reject);
    });
    let next = 1;
    const pending = new Map();
    ws.addEventListener("message", (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = next++;
      pending.set(id, (msg) => msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result));
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send("Runtime.enable");
    await send("Page.enable");
    await send("Page.navigate", { url });
    await sleep(800);
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.text + " " + JSON.stringify(result.exceptionDetails.exception || {}));
      }
      return result.result.value;
    };
    await evaluate(`new Promise((resolve, reject) => {
      const t0 = Date.now();
      const tick = () => {
        if (window.InkEditor && window.InkEngine && window.InkEngine.state()) resolve(true);
        else if (Date.now() - t0 > 15000) reject(new Error("editor did not start"));
        else setTimeout(tick, 50);
      };
      tick();
    })`);
    const out = await fn({ evaluate, send });
    ws.close();
    return out;
  } finally {
    chrome.kill("SIGKILL");
  }
}

if (process.argv[1] && process.argv[1].endsWith("chrome-eval.mjs") && process.argv[2]) {
  const value = await withPage(process.argv[2], async ({ evaluate }) => evaluate(process.argv[3] || "document.title"));
  console.log(JSON.stringify(value));
}
