/* Capture the editor after Duplicate, Union, and Group. */
import fs from "node:fs";

const port = Number(process.env.CDP_PORT || 9333);
const base = process.env.TEST_URL || "http://127.0.0.1:8765/?reset=1";
const media = process.env.MEDIA_DIR || "/tmp/ink-media";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  fs.mkdirSync(media, { recursive: true });
  const pages = await fetch("http://127.0.0.1:" + port + "/json/list").then((r) => r.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  function send(method, params) {
    const id = nextId++;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve) => pending.set(id, resolve));
  }
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.result && result.result.exceptionDetails) {
      throw new Error(JSON.stringify(result.result.exceptionDetails));
    }
    return result.result.result.value;
  }
  await send("Page.enable");
  await send("Runtime.enable");
  const svg = fs.readFileSync("/workspace/web/samples/two-rects.svg", "utf8");
  const shots = [
    ["command-duplicate.png", "await InkActions.activate('win.select-all'); await InkActions.activate('app.duplicate');"],
    ["command-union.png", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-union');"],
    ["command-group.png", "await InkActions.activate('win.select-all'); await InkActions.activate('app.selection-group');"],
  ];
  for (const [name, script] of shots) {
    await send("Page.navigate", { url: base });
    for (let i = 0; i < 80; i += 1) {
      const ready = await evaluate("Boolean(window.InkEditor && window.InkActions)");
      if (ready) break;
      await sleep(250);
    }
    await evaluate(`
      (async () => {
        await InkEngine.call("loadSvg", ${JSON.stringify(svg)});
        await InkEditor.syncFromEngine();
        ${script}
        return true;
      })()
    `);
    await sleep(200);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(media + "/" + name, Buffer.from(shot.result.data, "base64"));
  }
  ws.close();
  console.log("wrote command screenshots");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
