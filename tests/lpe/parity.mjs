/* Compare web live path effects with desktop Inkscape output. */
import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const { loadLpe } = require("./load.js");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const g = loadLpe(ROOT);
const P = g.InkLPEPath;
const E = g.InkLPEEffects;

function whichInkscape() {
  const r = spawnSync("inkscape", ["--version"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("desktop Inkscape is required for LPE parity tests");
  return (r.stdout || r.stderr || "").trim();
}

function svgDoc(effectAttrs, d, extra = "") {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="400" height="400" viewBox="0 0 400 400">
  <defs>
    <inkscape:path-effect id="path-effect1" ${effectAttrs}/>
  </defs>
  ${extra}
  <path id="p1" d="${d}" inkscape:original-d="${d}" inkscape:path-effect="#path-effect1" style="fill:none;stroke:#000;stroke-width:1"/>
</svg>
`;
}

function extractD(svg) {
  const m = svg.match(/id="p1"[\s\S]*?\sd="([^"]*)"/) || svg.match(/\sd="([^"]*)"[\s\S]*id="p1"/);
  return m ? m[1] : "";
}

function desktopApply(svgText) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lpe-parity-"));
  const inp = path.join(dir, "in.svg");
  const out = path.join(dir, "out.svg");
  fs.writeFileSync(inp, svgText);
  const r = spawnSync("inkscape", [inp, "--actions", `select-by-id:p1;transform-translate:0,0;export-filename:${out};export-do`], { encoding: "utf8" });
  if (!fs.existsSync(out)) {
    throw new Error("Inkscape did not write output: " + (r.stderr || r.stdout || ""));
  }
  return fs.readFileSync(out, "utf8");
}

function hausdorff(a, b) {
  const pa = P.samplePath(P.parsePath(a), 80);
  const pb = P.samplePath(P.parsePath(b), 80);
  if (!pa.length || !pb.length) return Infinity;
  function directed(src, dst) {
    let max = 0;
    src.forEach((p) => {
      let best = Infinity;
      dst.forEach((q) => { best = Math.min(best, P.dist(p, q)); });
      max = Math.max(max, best);
    });
    return max;
  }
  return Math.max(directed(pa, pb), directed(pb, pa));
}

const CASES = [
  {
    key: "offset",
    attrs: 'effect="offset" is_visible="true" offset="10" unit="px" linejoin_type="miter" miter_limit="4"',
    d: "M 40,40 L 160,40 L 160,160 L 40,160 Z",
    tol: 1.5,
  },
  {
    key: "offset",
    name: "offset-round",
    attrs: 'effect="offset" is_visible="true" offset="8" unit="px" linejoin_type="round"',
    d: "M 40,40 L 160,40 L 160,160 L 40,160 Z",
    tol: 2.5,
  },
  {
    key: "construct_grid",
    attrs: 'effect="construct_grid" is_visible="true" nr_x="3" nr_y="2"',
    d: "M 40,80 L 40,40 L 100,40",
    tol: 1.0,
  },
  {
    key: "interpolate_points",
    name: "interpolate-points-catmull",
    attrs: 'effect="interpolate_points" is_visible="true" interpolator_type="CentripetalCatmullRom"',
    d: "M 20,80 L 60,20 L 100,80 L 140,20",
    tol: 1.5,
  },
  {
    key: "interpolate_points",
    name: "interpolate-points-linear",
    attrs: 'effect="interpolate_points" is_visible="true" interpolator_type="Linear"',
    d: "M 20,80 L 60,20 L 100,80 L 140,20",
    tol: 1.0,
  },
  {
    key: "mirror_symmetry",
    attrs: 'effect="mirror_symmetry" is_visible="true" mode="free" start_point="200,0" end_point="200,400" discard_orig_path="false" fuse_paths="false"',
    d: "M 40,40 L 120,40 L 120,120 L 40,120 Z",
    tol: 1.5,
  },
  {
    key: "copy_rotate",
    attrs: 'effect="copy_rotate" is_visible="true" method="normal" origin="200,200" starting_angle="0" rotation_angle="90" num_copies="4" copies_to_360="true"',
    d: "M 220,180 L 260,180 L 260,220 L 220,220 Z",
    tol: 2.0,
  },
  {
    key: "curvestitching",
    attrs: 'effect="curvestitching" is_visible="true" count="5" strokepath="M0,0 L1,0" prop_scale="1"',
    d: "M 40,40 L 40,200 M 160,40 L 160,200",
    tol: 1.5,
  },
  {
    key: "interpolate",
    attrs: 'effect="interpolate" is_visible="true" trajectory="M0,0 L100,0" steps="3" equidistant_spacing="true"',
    d: "M 20,40 L 40,40 L 40,60 L 20,60 Z M 20,140 L 60,140 L 60,180 L 20,180 Z",
    tol: 3.0,
  },
  {
    key: "extrude",
    attrs: 'effect="extrude" is_visible="true" extrude_vector="-10,10"',
    d: "M 40,40 L 120,40 L 120,100 L 40,100 Z",
    tol: 3.0,
  },
  {
    key: "pts2ellipse",
    attrs: 'effect="pts2ellipse" is_visible="true" method="auto"',
    d: "M 50,100 L 100,50 L 150,100",
    tol: 2.0,
  },
  {
    key: "ellipse_5pts",
    attrs: 'effect="ellipse_5pts" is_visible="true"',
    d: "M 100,40 L 160,80 L 140,150 L 60,150 L 40,80",
    tol: 8.0,
  },
  {
    key: "ruler",
    attrs: 'effect="ruler" is_visible="true" mark_distance="20" mark_length="14" minor_mark_length="7" major_mark_steps="5" mark_dir="left" offset="0" border_marks="both"',
    d: "M 20,100 L 220,100",
    tol: 1.5,
  },
  {
    key: "show_handles",
    attrs: 'effect="show_handles" is_visible="true" nodes="true" handles="true" original_path="true" scale_nodes_and_handles="10"',
    d: "M 40,40 L 120,40 C 140,40 160,80 160,120",
    tol: 3.0,
  },
  {
    key: "bspline",
    attrs: 'effect="bspline" is_visible="true" weight="33.3333"',
    d: "M 20,100 L 60,40 L 100,100 L 140,40 L 180,100",
    tol: 2.0,
  },
  {
    key: "clone_original",
    attrs: 'effect="clone_original" is_visible="true" linkedpath="#src"',
    d: "M 10,10 L 20,10",
    extra: '<path id="src" d="M 40,40 L 120,40 L 80,120 Z" style="fill:#ccc;stroke:#000"/>',
    objects: { src: { d: "M 40,40 L 120,40 L 80,120 Z", originalD: "M 40,40 L 120,40 L 80,120 Z" } },
    tol: 1.5,
  },
  {
    key: "parallel",
    attrs: 'effect="parallel" is_visible="true" offset_pt="100,60" length-left="50" length-right="50"',
    d: "M 40,100 L 160,100",
    tol: 2.0,
  },
  {
    key: "knot",
    attrs: 'effect="knot" is_visible="true"',
    d: "M 40,40 L 160,160 M 160,40 L 40,160",
    tol: 6.0,
  },
  {
    key: "join_type",
    attrs: 'effect="join_type" is_visible="true"',
    d: "M 40,40 L 160,40 L 160,160",
    tol: 3.0,
  },
  {
    key: "bend_path",
    attrs: 'effect="bend_path" is_visible="true" bendpath="M 20,200 C 80,40 160,40 220,200" prop_scale="1"',
    d: "M 40,80 L 160,80 L 160,120 L 40,120 Z",
    tol: 12.0,
  },
  {
    key: "skeletal",
    attrs: 'effect="skeletal" is_visible="true" pattern="M 0,0 L 10,0 L 10,10 L 0,10 Z" copytype="single" prop_scale="1"',
    d: "M 20,100 C 80,20 140,180 200,100",
    tol: 12.0,
  },
  {
    key: "vonkoch",
    attrs: 'effect="vonkoch" is_visible="true" nbgenerations="1" generator="M0,0 L30,0 M0,10 L10,10 M 20,10 L30,10" drawall="false" ref_path="M0,0 L10,0"',
    d: "M 40,200 L 200,200",
    tol: 8.0,
  },
  {
    key: "simplify",
    attrs: 'effect="simplify" is_visible="true" threshold="5" steps="1"',
    d: "M 20,100 L 40,102 L 60,98 L 80,101 L 100,99 L 120,100 L 140,80 L 160,100",
    tol: 8.0,
  },
  {
    key: "taper_stroke",
    attrs: 'effect="taper_stroke" is_visible="true"',
    d: "M 20,100 L 200,100",
    tol: 8.0,
  },
  {
    key: "tiling",
    attrs: 'effect="tiling" is_visible="true"',
    d: "M 40,40 L 80,40 L 80,80 L 40,80 Z",
    tol: 8.0,
  },
];

const version = whichInkscape();
const results = [];
let failed = 0;

for (const c of CASES) {
  const name = c.name || c.key;
  let desktopD = "";
  let webD = "";
  let err = "";
  let dist = Infinity;
  try {
    const svg = svgDoc(c.attrs, c.d, c.extra || "");
    desktopD = extractD(desktopApply(svg));
    const params = { effect: c.key, is_visible: "true" };
    c.attrs.replace(/([:\w-]+)="([^"]*)"/g, (_, k, v) => { params[k] = v; return ""; });
    webD = E.applyStack(c.d, [params], { objects: c.objects || {}, pageBox: { x0: 0, y0: 0, x1: 400, y1: 400 } });
    dist = hausdorff(desktopD, webD);
  } catch (e) {
    err = String(e && e.message ? e.message : e);
  }
  const pass = !err && dist <= c.tol;
  if (!pass) failed++;
  results.push({ name, key: c.key, pass, dist, tol: c.tol, err, desktopD: desktopD.slice(0, 120), webD: webD.slice(0, 120) });
  const mark = pass ? "PASS" : "FAIL";
  console.log(`${mark} ${name} dist=${Number.isFinite(dist) ? dist.toFixed(3) : "inf"} tol=${c.tol}${err ? " " + err : ""}`);
  if (!pass) {
    console.log("  desktop:", desktopD.slice(0, 160));
    console.log("  web    :", webD.slice(0, 160));
  }
}

const byKey = {};
results.forEach((r) => {
  if (!byKey[r.key]) byKey[r.key] = { pass: true, cases: 0 };
  byKey[r.key].cases++;
  if (!r.pass) byKey[r.key].pass = false;
});

const summary = {
  inkscape: version,
  cases: results.length,
  passed: results.filter((r) => r.pass).length,
  failed,
  effects: byKey,
};
fs.mkdirSync(path.join(ROOT, "tests/lpe"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "tests/lpe/last-run.json"), JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
process.exit(failed ? 1 : 0);
