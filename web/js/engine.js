/* Main-thread client for the drawing engine worker. */
(function (global) {
  let worker = null;
  let nextId = 1;
  const pending = new Map();
  let lastState = null;
  let lastChanges = null;
  let lastError = "";
  let undoBytes = 0;
  let undoDepth = 0;
  const listeners = [];

  function request(payload) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, ...payload });
    });
  }

  function onMessage(evt) {
    const msg = evt.data || {};
    const wait = pending.get(msg.id);
    if (!wait) return;
    pending.delete(msg.id);
    if (!msg.ok) {
      wait.reject(new Error(msg.error || "engine worker failed"));
      return;
    }
    if (msg.changes) {
      lastChanges = msg.changes;
      lastState = {
        width: msg.changes.width,
        height: msg.changes.height,
        currentLayer: msg.changes.currentLayer,
        canUndo: msg.changes.canUndo,
        canRedo: msg.changes.canRedo,
        selection: msg.changes.selection || [],
        revision: msg.changes.revision,
        layers: msg.changes.full ? (msg.changes.layers || msg.changes.dirty || []) : (lastState && lastState.layers) || [],
      };
    }
    if (msg.state) lastState = msg.state;
    if (msg.error) lastError = msg.error;
    if (typeof msg.undoBytes === "number") undoBytes = msg.undoBytes;
    if (typeof msg.undoDepth === "number") undoDepth = msg.undoDepth;
    listeners.forEach((fn) => fn(lastChanges, lastState));
    wait.resolve(msg);
  }

  global.InkEngine = {
    async ready() {
      if (worker) return;
      worker = new Worker("js/engine-worker.js");
      worker.onmessage = onMessage;
      await request({ cmd: "init" });
    },
    onChange(fn) {
      listeners.push(fn);
    },
    state() {
      return lastState;
    },
    changes() {
      return lastChanges;
    },
    lastError() {
      return lastError;
    },
    undoBytes() {
      return undoBytes;
    },
    undoDepth() {
      return undoDepth;
    },
    async call(name, ...args) {
      const msg = await request({ cmd: "call", name, args });
      return msg.result;
    },
    async saveSvg() {
      const msg = await request({ cmd: "saveSvg" });
      return msg.result;
    },
    async nodes() {
      const msg = await request({ cmd: "nodes" });
      return msg.result;
    },
    async refreshState() {
      const msg = await request({ cmd: "state" });
      return msg.result;
    },
    async run(op, a, b, n1, n2, n3, n4) {
      const msg = await request({
        cmd: "run",
        op,
        a: a == null ? "" : String(a),
        b: b == null ? "" : String(b),
        n1: n1 || 0,
        n2: n2 || 0,
        n3: n3 || 0,
        n4: n4 || 0,
      });
      return msg.result;
    },
    async query(op, a) {
      const msg = await request({ cmd: "query", op, a: a == null ? "" : String(a) });
      return msg.result;
    },
  };
})(window);
