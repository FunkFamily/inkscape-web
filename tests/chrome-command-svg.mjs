/* Run matched document commands in the browser and save the SVG. */
import fs from "node:fs";

const port = Number(process.env.CDP_PORT || 9333);
const base = process.env.TEST_URL || "http://127.0.0.1:8765/?reset=1";
const outDir = process.env.OUT_DIR || "/tmp/ink-parity";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connect() {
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
  await send("Page.navigate", { url: base });
  for (let i = 0; i < 80; i += 1) {
    const ready = await evaluate("Boolean(window.InkEditor && window.InkActions)");
    if (ready) break;
    await sleep(250);
  }
  return { ws, send, evaluate };
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const svg = fs.readFileSync(new URL("../web/samples/two-rects.svg", import.meta.url), "utf8");
  const { ws, evaluate } = await connect();
  const cases = [
    ["duplicate", "await InkActions.activate('win.select-all'); await InkActions.activate('app.duplicate');"],
    ["group", "await InkActions.activate('win.select-all'); await InkActions.activate('app.selection-group');"],
    ["ungroup", "await InkActions.activate('win.select-all'); await InkActions.activate('app.selection-group'); await InkActions.activate('app.selection-ungroup');"],
    ["union", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-union');"],
    ["difference", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-difference');"],
    ["intersection", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-intersection');"],
    ["exclusion", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-exclusion');"],
    ["combine", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-combine');"],
    ["topath", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-to-path');"],
    ["delete", "await InkActions.activate('win.select-all'); await InkActions.activate('app.delete');"],
    ["raise-r1", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-raise');"],
    ["lower-r2", "await InkEngine.call('select','r2',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lower');"],
    ["front-r1", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-top');"],
    ["back-r2", "await InkEngine.call('select','r2',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-bottom');"],
    ["division", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-division');"],
    ["cut", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-cut');"],
    ["fliph-r1", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-flip-horizontal');"],
    ["flipv-r1", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-flip-vertical');"],
    ["fliph-all", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-flip-horizontal');"],
    ["flipv-all", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-flip-vertical');"],
    ["rotcw-r1", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-rotate-90-cw');"],
    ["rotccw-r1", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-rotate-90-ccw');"],
    ["rotcw-all", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-rotate-90-cw');"],
    ["rotccw-all", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-rotate-90-ccw');"],
    ["break", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-combine'); await InkActions.activate('app.path-break-apart');"],
    ["clone", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.clone');"],
    ["clone-all", "await InkActions.activate('win.select-all'); await InkActions.activate('app.clone');"],
    ["hide", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide');"],
    ["lock", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock');"],
    ["unlock", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock'); await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unlock');"],
    ["unhide", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide'); await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unhide');"],
    ["unhide-all", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide'); await InkActions.activate('app.unhide-all');"],
    ["unlock-all", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock'); await InkActions.activate('app.unlock-all');"],
    ["swap", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.swap-fill-and-stroke');"],
    ["swap-all", "await InkActions.activate('win.select-all'); await InkActions.activate('app.swap-fill-and-stroke');"],
    ["unhide-below", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide'); await InkEngine.call('select','layer1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unhide-below');"],
    ["unlock-below", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock'); await InkEngine.call('select','layer1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unlock-below');"],
  ];
  for (const [name, script] of cases) {
    await evaluate(`
      (async () => {
        const svg = ${JSON.stringify(svg)};
        await InkEngine.call("loadSvg", svg);
        await InkEditor.syncFromEngine();
        ${script}
        return true;
      })()
    `);
    const saved = await evaluate("InkEngine.saveSvg()");
    fs.writeFileSync(outDir + "/" + name + "-web.svg", saved || "");
  }
  ws.close();
  console.log("wrote web command SVGs");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
