/* Compare the JS Schneider fitter with vendored lib2geom. */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

const src = readFileSync(new URL("../../web/js/tools/bezier-fit.js", import.meta.url), "utf8");
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(src, ctx);

const pts = [];
for (let i = 0; i < 40; i++) {
  const t = i / 39;
  pts.push({ x: 20 + 180 * t, y: 80 + 40 * Math.sin(t * Math.PI * 2) });
}
const js = ctx.window.InkBezierFit.bezierFitCubicR(pts, 4, pts.length * 4);
const input = pts.map((p) => p.x + " " + p.y).join("\n") + "\n";
const native = spawnSync("/workspace/build/native/fit-cubic", {
  input,
  encoding: "utf8",
  env: { ...process.env, FIT_ERROR: "4" },
});
if (native.status !== 0) {
  console.error(native.stderr);
  process.exit(1);
}
const lines = native.stdout.trim().split(/\n/);
const n = Number(lines[0]);
if (n !== js.n) {
  console.error("segment count mismatch", n, js.n);
  process.exit(1);
}
let max = 0;
for (let i = 0; i < n * 4; i++) {
  const [x, y] = lines[i + 1].split(/\s+/).map(Number);
  max = Math.max(max, Math.hypot(x - js.pts[i].x, y - js.pts[i].y));
}
if (max > 1e-3) {
  console.error("fit points differ by", max);
  process.exit(1);
}
console.log("fit-compare ok segs=" + n + " maxDelta=" + max);
