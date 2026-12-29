/* Compare a few wired commands with desktop Inkscape output. */
const port = Number(process.env.CDP_PORT || 9333);
const base = process.env.TEST_URL || "http://127.0.0.1:8765/?reset=1";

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
    const ready = await evaluate("Boolean(window.InkEditor && window.InkActions && window.InkMenus)");
    if (ready) break;
    await sleep(250);
  }
  return { ws, send, evaluate };
}

async function main() {
  const { ws, send, evaluate } = await connect();
  const svg = await fetch("http://127.0.0.1:8765/samples/two-rects.svg").then((r) => r.text());
  const report = {};

  report.menus = await evaluate(`
    (() => {
      const labels = [];
      document.querySelectorAll('[data-menu]').forEach((btn) => labels.push(btn.textContent));
      return labels;
    })()
  `);

  await evaluate(`
    (async () => {
      const svg = ${JSON.stringify(svg)};
      await InkEngine.call("loadSvg", svg);
      await InkEditor.syncFromEngine();
      await InkActions.activate("win.select-all");
      await InkActions.activate("app.duplicate");
      return (InkEditor.scene.drawList || []).length;
    })()
  `);
  report.webDuplicateCount = await evaluate("(InkEditor.scene.drawList || []).length");
  report.webDuplicateSvg = await evaluate("InkEngine.saveSvg()");

  await evaluate(`
    (async () => {
      const svg = ${JSON.stringify(svg)};
      await InkEngine.call("loadSvg", svg);
      await InkEditor.syncFromEngine();
      await InkActions.activate("win.select-all");
      await InkActions.activate("app.path-union");
      return true;
    })()
  `);
  report.webUnionCount = await evaluate("(InkEditor.scene.drawList || []).length");
  report.webUnionSvg = await evaluate("InkEngine.saveSvg()");

  await evaluate(`
    (async () => {
      const svg = ${JSON.stringify(svg)};
      await InkEngine.call("loadSvg", svg);
      await InkEditor.syncFromEngine();
      await InkActions.activate("win.select-all");
      await InkActions.activate("app.selection-group");
      return true;
    })()
  `);
  report.webGroupSvg = await evaluate("InkEngine.saveSvg()");

  await send("Page.navigate", { url: base });
  for (let i = 0; i < 80; i += 1) {
    const ready = await evaluate("Boolean(window.InkEditor && window.InkMenus)");
    if (ready) break;
    await sleep(250);
  }
  await evaluate(`document.querySelector('[data-menu="edit"]').click()`);
  await sleep(200);
  const shot1 = await send("Page.captureScreenshot", { format: "png" });
  report.editMenuShot = shot1.result.data;

  await evaluate(`document.body.click(); document.querySelector('[data-menu="file"]').click()`);
  await sleep(200);
  const shot2 = await send("Page.captureScreenshot", { format: "png" });
  report.fileMenuShot = shot2.result.data;

  await evaluate(`
    document.body.click();
    document.querySelector('[data-menu="view"]').click();
  `);
  await sleep(150);
  await evaluate(`
    (() => {
      const rows = Array.from(document.querySelectorAll('#menu-panel .menu-row'));
      const zoom = rows.find((row) => row.textContent.includes('Zoom'));
      if (zoom) zoom.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    })()
  `);
  await sleep(200);
  const shot3 = await send("Page.captureScreenshot", { format: "png" });
  report.viewZoomShot = shot3.result.data;

  await evaluate(`
    document.body.click();
    InkActions.activate('win.canvas-command-palette');
  `);
  await sleep(250);
  const shot4 = await send("Page.captureScreenshot", { format: "png" });
  report.paletteShot = shot4.result.data;

  ws.close();
  const fs = await import("node:fs");
  fs.writeFileSync("/tmp/web-duplicate.svg", report.webDuplicateSvg || "");
  fs.writeFileSync("/tmp/web-union.svg", report.webUnionSvg || "");
  fs.writeFileSync("/tmp/web-group.svg", report.webGroupSvg || "");
  const out = { ...report };
  delete out.webDuplicateSvg;
  delete out.webUnionSvg;
  delete out.webGroupSvg;
  delete out.editMenuShot;
  delete out.fileMenuShot;
  delete out.viewZoomShot;
  delete out.paletteShot;
  fs.writeFileSync("/tmp/web-compare.json", JSON.stringify(out, null, 2));
  const media = process.env.MEDIA_DIR;
  if (media) {
    fs.mkdirSync(media, { recursive: true });
    fs.writeFileSync(media + "/menu-edit.png", Buffer.from(report.editMenuShot, "base64"));
    fs.writeFileSync(media + "/menu-file.png", Buffer.from(report.fileMenuShot, "base64"));
    fs.writeFileSync(media + "/menu-view-zoom.png", Buffer.from(report.viewZoomShot, "base64"));
    fs.writeFileSync(media + "/command-palette.png", Buffer.from(report.paletteShot, "base64"));
  }
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
