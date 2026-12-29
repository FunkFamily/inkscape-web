/* Drive the editor in headless Chrome and collect self-test results. */
const port = Number(process.env.CDP_PORT || 9333);
const url = process.env.TEST_URL || "http://127.0.0.1:8765/?selftest=1&reset=1";

async function getJson(path) {
  const res = await fetch("http://127.0.0.1:" + port + path);
  return res.json();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  let pages = [];
  for (let i = 0; i < 40; i += 1) {
    try {
      pages = await getJson("/json/list");
      if (pages.length) break;
    } catch (err) {
      /* chrome is still starting */
    }
    await sleep(150);
  }
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page) throw new Error("no Chrome page");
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
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url });
  let payload = null;
  for (let i = 0; i < 80; i += 1) {
    const result = await send("Runtime.evaluate", {
      expression: "window.InkSelfTest ? JSON.stringify(window.InkSelfTest) : ''",
      returnByValue: true,
    });
    const value = result.result && result.result.result && result.result.result.value;
    if (value) {
      payload = JSON.parse(value);
      break;
    }
    await sleep(250);
  }
  ws.close();
  if (!payload) {
    console.error("self-test did not finish");
    process.exit(1);
  }
  console.log(JSON.stringify(payload, null, 2));
  process.exit(payload.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
