/* Compare web live path effects with desktop Inkscape 1.5.
 * A case passes only when desktop Inkscape changed the path and the web
 * result stays within 1 px. An effect matches only when every normal-setting
 * case for that effect passes, with at least three cases.
 * Ubuntu Inkscape 1.2.2 is not a valid baseline.
 */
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

const TIGHT_TOL = 1.0;
const MIN_CASES = 3;

function inkscapeVersionOf(bin) {
  const r = spawnSync(bin, ["--version"], { encoding: "utf8" });
  return (r.stdout || r.stderr || "").trim().split("\n").filter((l) => /Inkscape/.test(l)).pop() || "";
}

const REQUIRED_INKSCAPE = "Inkscape 1.5-dev (5ebced1, 2026-11-26)";

function isRequiredInkscape(version) {
  return version === REQUIRED_INKSCAPE;
}

function inkscapeBin() {
  const candidates = [];
  if (process.env.INKSCAPE_BIN) candidates.push(process.env.INKSCAPE_BIN);
  candidates.push("/tmp/inkscape-15/squashfs-root/AppRun");
  for (const bin of candidates) {
    const version = inkscapeVersionOf(bin);
    if (isRequiredInkscape(version)) return bin;
    if (version) {
      console.error(`Skipping ${bin}: ${version}. Path-effect parity requires ${REQUIRED_INKSCAPE}.`);
    }
  }
  throw new Error(`${REQUIRED_INKSCAPE} is required for LPE parity tests. Other builds are not counted.`);
}

const INKSCAPE = inkscapeBin();

function inkscapeVersion() {
  return inkscapeVersionOf(INKSCAPE);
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
  // Click-based effects stay unready unless Inkscape opens the document with the GUI fix.
  const r = spawnSync(INKSCAPE, ["--with-gui", "--batch-process", inp, "--actions", `select-by-id:p1;transform-translate:0,0;export-filename:${out};export-do`], { encoding: "utf8", timeout: 30000 });
  if (!fs.existsSync(out)) {
    throw new Error("Inkscape did not write output: " + (r.stderr || r.stdout || ""));
  }
  return fs.readFileSync(out, "utf8");
}

function hausdorff(a, b) {
  const pa = P.samplePath(P.parsePath(a), 120);
  const pb = P.samplePath(P.parsePath(b), 120);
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

function parseAttrs(attrs, key) {
  const params = { effect: key, is_visible: "true" };
  attrs.replace(/([:\w-]+)="([^"]*)"/g, (_, k, v) => { params[k] = v; return ""; });
  return params;
}

const CASES = [
  // Offset: join types, sign, and a curved path
  { key: "offset", name: "offset-miter-out", attrs: 'effect="offset" is_visible="true" offset="10" unit="px" linejoin_type="miter" miter_limit="4"', d: "M 40,40 L 160,40 L 160,160 L 40,160 Z" },
  { key: "offset", name: "offset-round-out", attrs: 'effect="offset" is_visible="true" offset="8" unit="px" linejoin_type="round"', d: "M 40,40 L 160,40 L 160,160 L 40,160 Z" },
  { key: "offset", name: "offset-bevel-in", attrs: 'effect="offset" is_visible="true" offset="-6" unit="px" linejoin_type="bevel"', d: "M 40,40 L 160,40 L 160,160 L 40,160 Z" },
  { key: "offset", name: "offset-curve", attrs: 'effect="offset" is_visible="true" offset="10" unit="px" linejoin_type="round"', d: "M 40,100 C 40,40 160,40 160,100 C 160,160 40,160 40,100 Z" },

  { key: "construct_grid", name: "grid-3x2", attrs: 'effect="construct_grid" is_visible="true" nr_x="3" nr_y="2"', d: "M 40,80 L 40,40 L 100,40" },
  { key: "construct_grid", name: "grid-5x5", attrs: 'effect="construct_grid" is_visible="true" nr_x="5" nr_y="5"', d: "M 40,80 L 40,40 L 100,40" },
  { key: "construct_grid", name: "grid-skew", attrs: 'effect="construct_grid" is_visible="true" nr_x="2" nr_y="3"', d: "M 50,90 L 40,40 L 110,55" },

  { key: "interpolate_points", name: "interp-catmull", attrs: 'effect="interpolate_points" is_visible="true" interpolator_type="CentripetalCatmullRom"', d: "M 20,80 L 60,20 L 100,80 L 140,20" },
  { key: "interpolate_points", name: "interp-catmull-2", attrs: 'effect="interpolate_points" is_visible="true" interpolator_type="CentripetalCatmullRom"', d: "M 30,120 L 70,40 L 120,130 L 180,50 L 230,110" },
  { key: "interpolate_points", name: "interp-catmull-3", attrs: 'effect="interpolate_points" is_visible="true" interpolator_type="CentripetalCatmullRom"', d: "M 40,140 L 90,40 L 150,120 L 210,50" },

  { key: "mirror_symmetry", name: "mirror-free", attrs: 'effect="mirror_symmetry" is_visible="true" mode="free" start_point="200,0" end_point="200,400" discard_orig_path="false" fuse_paths="false"', d: "M 40,40 L 120,40 L 120,120 L 40,120 Z" },
  { key: "mirror_symmetry", name: "mirror-discard", attrs: 'effect="mirror_symmetry" is_visible="true" mode="free" start_point="200,0" end_point="200,400" discard_orig_path="true" fuse_paths="false"', d: "M 40,40 L 120,40 L 120,120 L 40,120 Z" },
  { key: "mirror_symmetry", name: "mirror-triangle", attrs: 'effect="mirror_symmetry" is_visible="true" mode="free" start_point="180,20" end_point="180,220" discard_orig_path="false"', d: "M 40,50 L 140,50 L 90,140 Z" },

  { key: "copy_rotate", name: "rotate-4", attrs: 'effect="copy_rotate" is_visible="true" method="normal" origin="200,200" starting_angle="0" rotation_angle="90" num_copies="4" copies_to_360="true"', d: "M 220,180 L 260,180 L 260,220 L 220,220 Z" },
  { key: "copy_rotate", name: "rotate-6", attrs: 'effect="copy_rotate" is_visible="true" method="normal" origin="200,200" starting_angle="0" rotation_angle="60" num_copies="6" copies_to_360="true"', d: "M 230,170 L 270,170 L 250,210 Z" },
  { key: "copy_rotate", name: "rotate-3-start", attrs: 'effect="copy_rotate" is_visible="true" method="normal" origin="180,180" starting_angle="15" rotation_angle="120" num_copies="3" copies_to_360="true"', d: "M 200,140 L 240,140 L 240,180 L 200,180 Z" },

  { key: "curvestitching", name: "stitch-5", attrs: 'effect="curvestitching" is_visible="true" count="5" strokepath="M0,0 L1,0" prop_scale="1"', d: "M 40,40 L 40,200 M 160,40 L 160,200" },
  { key: "curvestitching", name: "stitch-8", attrs: 'effect="curvestitching" is_visible="true" count="8" strokepath="M0,0 L1,0" prop_scale="1"', d: "M 40,40 L 40,200 M 160,40 L 160,200" },
  { key: "curvestitching", name: "stitch-curves", attrs: 'effect="curvestitching" is_visible="true" count="6" strokepath="M0,0 L1,0"', d: "M 40,40 C 40,100 40,140 40,200 M 160,40 C 180,100 140,140 160,200" },

  { key: "interpolate", name: "blend-3", attrs: 'effect="interpolate" is_visible="true" trajectory="M0,0 L100,0" steps="3" equidistant_spacing="true"', d: "M 20,40 L 40,40 L 40,60 L 20,60 Z M 20,140 L 60,140 L 60,180 L 20,180 Z" },
  { key: "interpolate", name: "blend-5", attrs: 'effect="interpolate" is_visible="true" trajectory="M0,0 L100,0" steps="5" equidistant_spacing="true"', d: "M 20,40 L 40,40 L 40,60 L 20,60 Z M 20,140 L 60,140 L 60,180 L 20,180 Z" },
  { key: "interpolate", name: "blend-open", attrs: 'effect="interpolate" is_visible="true" trajectory="M0,0 L80,0" steps="4" equidistant_spacing="true"', d: "M 20,40 L 80,50 M 30,150 L 90,170" },

  { key: "extrude", name: "extrude-default", attrs: 'effect="extrude" is_visible="true" extrude_vector="-10,10"', d: "M 40,40 L 120,40 L 120,100 L 40,100 Z" },
  { key: "extrude", name: "extrude-right", attrs: 'effect="extrude" is_visible="true" extrude_vector="20,0"', d: "M 40,40 L 120,40 L 120,100 L 40,100 Z" },
  { key: "extrude", name: "extrude-triangle", attrs: 'effect="extrude" is_visible="true" extrude_vector="-8,12"', d: "M 50,40 L 130,40 L 90,110 Z" },

  { key: "pts2ellipse", name: "pts-3", attrs: 'effect="pts2ellipse" is_visible="true" method="auto"', d: "M 50,100 L 100,50 L 150,100" },
  { key: "pts2ellipse", name: "pts-circle", attrs: 'effect="pts2ellipse" is_visible="true" method="circle"', d: "M 50,100 L 100,50 L 150,100 L 100,150" },
  { key: "pts2ellipse", name: "pts-5", attrs: 'effect="pts2ellipse" is_visible="true" method="auto"', d: "M 100,40 L 160,80 L 140,150 L 60,150 L 40,80" },

  { key: "ellipse_5pts", name: "ell5-a", attrs: 'effect="ellipse_5pts" is_visible="true"', d: "M 100,40 L 160,80 L 140,150 L 60,150 L 40,80" },
  { key: "ellipse_5pts", name: "ell5-b", attrs: 'effect="ellipse_5pts" is_visible="true"', d: "M 80,50 L 150,40 L 180,110 L 120,170 L 50,120" },
  { key: "ellipse_5pts", name: "ell5-c", attrs: 'effect="ellipse_5pts" is_visible="true"', d: "M 60,60 L 140,50 L 170,120 L 100,160 L 40,110" },

  { key: "ruler", name: "ruler-left", attrs: 'effect="ruler" is_visible="true" mark_distance="20" mark_length="14" minor_mark_length="7" major_mark_steps="5" mark_dir="left" offset="0" border_marks="both"', d: "M 20,100 L 220,100" },
  { key: "ruler", name: "ruler-right", attrs: 'effect="ruler" is_visible="true" mark_distance="25" mark_length="12" minor_mark_length="6" major_mark_steps="4" mark_dir="right" offset="0"', d: "M 20,140 L 220,140" },
  { key: "ruler", name: "ruler-both", attrs: 'effect="ruler" is_visible="true" mark_distance="20" mark_length="14" minor_mark_length="7" major_mark_steps="5" mark_dir="both"', d: "M 30,80 L 210,80" },

  { key: "show_handles", name: "handles-curve", attrs: 'effect="show_handles" is_visible="true" nodes="true" handles="true" original_path="true" scale_nodes_and_handles="10"', d: "M 40,40 L 120,40 C 140,40 160,80 160,120" },
  { key: "show_handles", name: "handles-rect", attrs: 'effect="show_handles" is_visible="true" nodes="true" handles="true" original_path="true" scale_nodes_and_handles="10"', d: "M 40,40 L 120,40 L 120,100 L 40,100 Z" },
  { key: "show_handles", name: "handles-scale", attrs: 'effect="show_handles" is_visible="true" nodes="true" handles="false" original_path="true" scale_nodes_and_handles="16"', d: "M 30,50 L 90,20 L 150,50" },

  { key: "bspline", name: "bspline-zigzag", attrs: 'effect="bspline" is_visible="true" weight="33.3333"', d: "M 20,100 L 60,40 L 100,100 L 140,40 L 180,100" },
  { key: "bspline", name: "bspline-open", attrs: 'effect="bspline" is_visible="true"', d: "M 20,80 L 70,30 L 120,90 L 180,40" },
  { key: "bspline", name: "bspline-closed", attrs: 'effect="bspline" is_visible="true"', d: "M 40,40 L 140,40 L 140,120 L 40,120 Z" },
  { key: "bspline", name: "bspline-curve", attrs: 'effect="bspline" is_visible="true"', d: "M 20,100 C 20,40 80,40 80,100 C 80,160 160,160 160,100" },

  { key: "clone_original", name: "clone-triangle", attrs: 'effect="clone_original" is_visible="true" linkedpath="#src"', d: "M 10,10 L 20,10", extra: '<path id="src" d="M 40,40 L 120,40 L 80,120 Z"/>', objects: { src: { d: "M 40,40 L 120,40 L 80,120 Z", originalD: "M 40,40 L 120,40 L 80,120 Z" } } },
  { key: "clone_original", name: "clone-rect", attrs: 'effect="clone_original" is_visible="true" linkedpath="#src"', d: "M 10,10 L 20,10", extra: '<path id="src" d="M 50,50 L 150,50 L 150,130 L 50,130 Z"/>', objects: { src: { d: "M 50,50 L 150,50 L 150,130 L 50,130 Z", originalD: "M 50,50 L 150,50 L 150,130 L 50,130 Z" } } },
  { key: "clone_original", name: "clone-curve", attrs: 'effect="clone_original" is_visible="true" linkedpath="#src"', d: "M 10,10 L 20,10", extra: '<path id="src" d="M 40,100 C 80,20 140,180 200,100"/>', objects: { src: { d: "M 40,100 C 80,20 140,180 200,100", originalD: "M 40,100 C 80,20 140,180 200,100" } } },

  { key: "parallel", name: "parallel-h", attrs: 'effect="parallel" is_visible="true" offset_pt="100,60" length-left="50" length-right="50"', d: "M 40,100 L 160,100" },
  { key: "parallel", name: "parallel-long", attrs: 'effect="parallel" is_visible="true" offset_pt="100,70" length-left="80" length-right="40"', d: "M 40,100 L 160,100" },
  { key: "parallel", name: "parallel-diag", attrs: 'effect="parallel" is_visible="true" offset_pt="120,80" length-left="40" length-right="40"', d: "M 40,40 L 160,120" },

  { key: "knot", name: "knot-x", attrs: 'effect="knot" is_visible="true"', d: "M 40,40 L 160,160 M 160,40 L 40,160" },
  { key: "knot", name: "knot-x-2", attrs: 'effect="knot" is_visible="true"', d: "M 30,80 L 200,80 M 115,20 L 115,160" },
  { key: "knot", name: "knot-gap", attrs: 'effect="knot" is_visible="true" gap="6"', d: "M 40,40 L 160,160 M 160,40 L 40,160" },

  { key: "join_type", name: "join-default", attrs: 'effect="join_type" is_visible="true"', d: "M 40,40 L 160,40 L 160,160" },
  { key: "join_type", name: "join-round", attrs: 'effect="join_type" is_visible="true" linejoin_type="round" line_width="4"', d: "M 40,40 L 160,40 L 160,160" },
  { key: "join_type", name: "join-bevel", attrs: 'effect="join_type" is_visible="true" linejoin_type="bevel" line_width="6"', d: "M 30,80 L 120,40 L 200,100" },

  { key: "bend_path", name: "bend-default", attrs: 'effect="bend_path" is_visible="true" bendpath="M 20,200 C 80,40 160,40 220,200" prop_scale="1"', d: "M 40,80 L 160,80 L 160,120 L 40,120 Z" },
  { key: "bend_path", name: "bend-line", attrs: 'effect="bend_path" is_visible="true" bendpath="M 20,180 L 200,80" prop_scale="1"', d: "M 40,80 L 160,80 L 160,120 L 40,120 Z" },
  { key: "bend_path", name: "bend-wide", attrs: 'effect="bend_path" is_visible="true" bendpath="M 20,200 C 80,40 160,40 220,200" prop_scale="1.5"', d: "M 30,70 L 180,70 L 180,130 L 30,130 Z" },

  { key: "skeletal", name: "pattern-single", attrs: 'effect="skeletal" is_visible="true" pattern="M 0,0 L 10,0 L 10,10 L 0,10 Z" copytype="single" prop_scale="1"', d: "M 20,100 C 80,20 140,180 200,100" },
  { key: "skeletal", name: "pattern-repeat", attrs: 'effect="skeletal" is_visible="true" pattern="M 0,0 L 10,0 L 10,10 L 0,10 Z" copytype="repeated" prop_scale="1"', d: "M 20,100 C 80,20 140,180 200,100" },
  { key: "skeletal", name: "pattern-stretch", attrs: 'effect="skeletal" is_visible="true" pattern="M 0,0 L 10,0 L 10,10 L 0,10 Z" copytype="single_stretched" prop_scale="1"', d: "M 20,120 L 200,120" },

  { key: "vonkoch", name: "koch-1", attrs: 'effect="vonkoch" is_visible="true" nbgenerations="1" generator="M0,0 L30,0 M0,10 L10,10 M 20,10 L30,10" drawall="false" ref_path="M0,0 L10,0"', d: "M 40,200 L 200,200" },
  { key: "vonkoch", name: "koch-drawall", attrs: 'effect="vonkoch" is_visible="true" nbgenerations="1" generator="M0,0 L30,0 M0,10 L10,10 M 20,10 L30,10" drawall="true" ref_path="M0,0 L10,0"', d: "M 40,200 L 200,200" },
  { key: "vonkoch", name: "koch-2", attrs: 'effect="vonkoch" is_visible="true" nbgenerations="2" generator="M0,0 L30,0 M0,10 L10,10 M 20,10 L30,10" drawall="false" ref_path="M0,0 L10,0" maxComplexity="5000"', d: "M 40,200 L 200,200" },

  { key: "simplify", name: "simplify-5", attrs: 'effect="simplify" is_visible="true" threshold="5" steps="1"', d: "M 20,100 L 40,102 L 60,98 L 80,101 L 100,99 L 120,100 L 140,80 L 160,100" },
  { key: "simplify", name: "simplify-20", attrs: 'effect="simplify" is_visible="true" threshold="20" steps="1"', d: "M 20,100 L 40,102 L 60,98 L 80,101 L 100,99 L 120,100 L 140,80 L 160,100" },
  { key: "simplify", name: "simplify-steps", attrs: 'effect="simplify" is_visible="true" threshold="5" steps="3"', d: "M 20,80 L 50,82 L 80,78 L 110,90 L 140,70 L 170,100" },

  { key: "taper_stroke", name: "taper-line", attrs: 'effect="taper_stroke" is_visible="true"', d: "M 20,100 L 200,100" },
  { key: "taper_stroke", name: "taper-curve", attrs: 'effect="taper_stroke" is_visible="true"', d: "M 20,100 C 80,20 140,180 200,100" },
  { key: "taper_stroke", name: "taper-short", attrs: 'effect="taper_stroke" is_visible="true"', d: "M 40,60 L 160,140" },

  { key: "tiling", name: "tile-default", attrs: 'effect="tiling" is_visible="true"', d: "M 40,40 L 80,40 L 80,80 L 40,80 Z" },
  { key: "tiling", name: "tile-rect", attrs: 'effect="tiling" is_visible="true"', d: "M 30,30 L 90,30 L 90,60 L 30,60 Z" },
  { key: "tiling", name: "tile-triangle", attrs: 'effect="tiling" is_visible="true"', d: "M 40,40 L 80,40 L 60,80 Z" },

  // Effects that may or may not recompute in this desktop build
  { key: "circle_3pts", name: "c3-a", attrs: 'effect="circle_3pts" is_visible="true"', d: "M 50,100 L 100,50 L 150,100" },
  { key: "circle_3pts", name: "c3-b", attrs: 'effect="circle_3pts" is_visible="true"', d: "M 40,80 L 90,40 L 150,90" },
  { key: "circle_3pts", name: "c3-c", attrs: 'effect="circle_3pts" is_visible="true"', d: "M 60,140 L 120,60 L 180,140" },

  { key: "circle_with_radius", name: "cr-a", attrs: 'effect="circle_with_radius" is_visible="true"', d: "M 100,100 L 160,100" },
  { key: "circle_with_radius", name: "cr-b", attrs: 'effect="circle_with_radius" is_visible="true"', d: "M 80,80 L 80,150" },
  { key: "circle_with_radius", name: "cr-c", attrs: 'effect="circle_with_radius" is_visible="true"', d: "M 50,50 L 90,90" },

  { key: "perp_bisector", name: "perp-a", attrs: 'effect="perp_bisector" is_visible="true" length-left="40" length-right="40"', d: "M 40,100 L 160,100" },
  { key: "perp_bisector", name: "perp-b", attrs: 'effect="perp_bisector" is_visible="true" length-left="60" length-right="20"', d: "M 50,40 L 150,140" },
  { key: "perp_bisector", name: "perp-c", attrs: 'effect="perp_bisector" is_visible="true"', d: "M 30,180 L 210,60" },

  { key: "angle_bisector", name: "ang-a", attrs: 'effect="angle_bisector" is_visible="true" length-left="0" length-right="80"', d: "M 40,40 L 100,120 L 160,40" },
  { key: "angle_bisector", name: "ang-b", attrs: 'effect="angle_bisector" is_visible="true" length-left="20" length-right="60"', d: "M 30,80 L 100,40 L 170,90" },
  { key: "angle_bisector", name: "ang-c", attrs: 'effect="angle_bisector" is_visible="true"', d: "M 40,160 L 80,40 L 160,150" },

  { key: "line_segment", name: "seg-end", attrs: 'effect="line_segment" is_visible="true" end_type="open_end"', d: "M 40,40 L 160,120" },
  { key: "line_segment", name: "seg-open", attrs: 'effect="line_segment" is_visible="true" end_type="open_both"', d: "M 40,40 L 160,120" },
  { key: "line_segment", name: "seg-start", attrs: 'effect="line_segment" is_visible="true" end_type="open_start"', d: "M 60,50 L 180,140" },

  { key: "dashed_stroke", name: "dash-3", attrs: 'effect="dashed_stroke" is_visible="true" numberdashes="3" holefactor="0" splitsegments="true" halfextreme="true"', d: "M 20,100 L 220,100" },
  { key: "dashed_stroke", name: "dash-5", attrs: 'effect="dashed_stroke" is_visible="true" numberdashes="5"', d: "M 20,80 L 220,140" },
  { key: "dashed_stroke", name: "dash-curve", attrs: 'effect="dashed_stroke" is_visible="true" numberdashes="4"', d: "M 20,100 C 80,20 140,180 200,100" },

  { key: "bounding_box", name: "bbox-self", attrs: 'effect="bounding_box" is_visible="true" linkedpath="#p1" visualbounds="false"', d: "M 40,50 L 160,50 L 120,140 Z" },
  { key: "bounding_box", name: "bbox-rect", attrs: 'effect="bounding_box" is_visible="true" linkedpath="#p1"', d: "M 30,30 L 170,30 L 170,110 L 30,110 Z" },
  { key: "bounding_box", name: "bbox-curve", attrs: 'effect="bounding_box" is_visible="true" linkedpath="#p1"', d: "M 40,100 C 80,20 140,180 200,100" },

  { key: "spiro", name: "spiro-a", attrs: 'effect="spiro" is_visible="true"', d: "M 20,100 L 60,40 L 100,100 L 140,40 L 180,100" },
  { key: "spiro", name: "spiro-b", attrs: 'effect="spiro" is_visible="true"', d: "M 30,80 L 80,30 L 140,90 L 200,40" },
  { key: "spiro", name: "spiro-c", attrs: 'effect="spiro" is_visible="true"', d: "M 40,120 L 90,40 L 150,130" },
];

const version = inkscapeVersion();
if (version !== REQUIRED_INKSCAPE) {
  throw new Error(`Expected ${REQUIRED_INKSCAPE}, found ${version}`);
}
const onlyKeys = (process.env.LPE_KEYS || "").split(",").map((s) => s.trim()).filter(Boolean);
const previous = fs.existsSync(path.join(ROOT, "tests/lpe/last-run.json"))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, "tests/lpe/last-run.json"), "utf8"))
  : { summary: { matchingEffects: [], effects: {} }, results: [] };
const matchedAlready = new Set(previous.summary.matchingEffects || []);
const results = [];

for (const c of CASES) {
  if (onlyKeys.length && !onlyKeys.includes(c.key)) continue;
  if (!onlyKeys.length && matchedAlready.has(c.key) && process.env.LPE_RERUN_MATCHED !== "1") continue;
  const name = c.name || c.key;
  let desktopD = "";
  let webD = "";
  let err = "";
  let dist = Infinity;
  let desktopMoved = false;
  try {
    const svg = svgDoc(c.attrs, c.d, c.extra || "");
    desktopD = extractD(desktopApply(svg));
    const params = parseAttrs(c.attrs, c.key);
    webD = E.applyStack(c.d, [params], { objects: c.objects || {}, pageBox: { x0: 0, y0: 0, x1: 400, y1: 400 } });
    dist = hausdorff(desktopD, webD);
    desktopMoved = hausdorff(desktopD, c.d) > TIGHT_TOL;
  } catch (e) {
    err = String(e && e.message ? e.message : e);
  }
  const tight = !err && dist <= TIGHT_TOL;
  results.push({
    name, key: c.key, tight, dist, desktopMoved, err,
    desktopD: desktopD.slice(0, 140), webD: webD.slice(0, 140),
  });
  const mark = tight && desktopMoved ? "PASS" : "FAIL";
  console.log(`${mark} ${name} dist=${Number.isFinite(dist) ? dist.toFixed(3) : "inf"} moved=${desktopMoved}${err ? " " + err : ""}`);
  if (!tight) {
    console.log("  desktop:", desktopD.slice(0, 160));
    console.log("  web    :", webD.slice(0, 160));
  }
}

const kept = (previous.results || []).filter((r) => !results.some((n) => n.key === r.key));
const allResults = kept.concat(results);
const byKey = {};
allResults.forEach((r) => {
  if (!byKey[r.key]) byKey[r.key] = { cases: 0, tightPasses: 0, desktopMoved: 0, match: false };
  byKey[r.key].cases++;
  if (r.tight) byKey[r.key].tightPasses++;
  if (r.desktopMoved) byKey[r.key].desktopMoved++;
});
Object.keys(byKey).forEach((key) => {
  const e = byKey[key];
  e.match = e.cases >= MIN_CASES && e.tightPasses === e.cases && e.desktopMoved === e.cases;
});

const summary = {
  inkscape: version,
  tightTol: TIGHT_TOL,
  minCases: MIN_CASES,
  cases: allResults.length,
  tightPasses: allResults.filter((r) => r.tight).length,
  matchingEffects: Object.keys(byKey).filter((k) => byKey[k].match),
  effects: byKey,
};
fs.mkdirSync(path.join(ROOT, "tests/lpe"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "tests/lpe/last-run.json"), JSON.stringify({ summary, results: allResults }, null, 2));
console.log(JSON.stringify(summary, null, 2));
process.exit(summary.matchingEffects.length ? 0 : 1);
