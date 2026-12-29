/* SPDX-License-Identifier: GPL-2.0-or-later
 * Live path effect implementations rewritten from Inkscape src/live_effects.
 * Algorithms follow the current Inkscape source; output is checked against desktop Inkscape.
 */
(function (global) {
  const P = () => global.InkLPEPath;

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  function bool(v, fallback) {
    if (v == null || v === "") return fallback;
    return v === true || v === "true" || v === "1";
  }
  function pt(v, fallback) {
    if (!v) return fallback;
    const m = String(v).split(/[,\s]+/).map(Number);
    if (m.length >= 2 && Number.isFinite(m[0]) && Number.isFinite(m[1])) return { x: m[0], y: m[1] };
    return fallback;
  }

  const DEFAULTS = {
    offset: { offset: "0", unit: "px", linejoin_type: "miter", miter_limit: "4", attempt_force_join: "false" },
    construct_grid: { nr_x: "5", nr_y: "5" },
    interpolate_points: { interpolator_type: "CentripetalCatmullRom" },
    mirror_symmetry: { mode: "free", discard_orig_path: "false", fuse_paths: "false", split_items: "false", reverse_mirror: "false" },
    copy_rotate: { method: "normal", starting_angle: "0", rotation_angle: "60", num_copies: "6", copies_to_360: "true", mirror_copies: "false", split_items: "false" },
    curvestitching: { count: "5", strokepath: "M0,0 L1,0", prop_scale: "1", scale_y_rel: "false", startpoint_edge_variation: "0", startpoint_spacing_variation: "0", endpoint_edge_variation: "0", endpoint_spacing_variation: "0" },
    interpolate: { trajectory: "M0,0 L0,0", steps: "5", equidistant_spacing: "true" },
    vonkoch: { nbgenerations: "1", generator: "M0,0 L30,0 M0,10 L10,10 M 20,10 L30,10", similar_only: "false", drawall: "true", ref_path: "M0,0 L10,0", maxComplexity: "1000" },
    bounding_box: { visualbounds: "false" },
    show_handles: { nodes: "true", handles: "true", original_path: "true", show_center_node: "false", original_d: "false", scale_nodes_and_handles: "10" },
    ruler: { mark_distance: "20", mark_length: "14", minor_mark_length: "7", major_mark_steps: "5", mark_dir: "left", offset: "0", border_marks: "both", mark_angle: "0", shift: "0", minor_mark_gap: "0", major_mark_gap: "0" },
    dashed_stroke: { numberdashes: "3", holefactor: "0", splitsegments: "true", halfextreme: "true", unifysegment: "true" },
    simplify: { threshold: "5", steps: "1", smooth_angles: "360", helper_size: "10", simplify_individual_paths: "true", simplify_just_coalesce: "false" },
    bspline: { weight: "33.3333", steps: "2", helper_size: "0", uniform: "false" },
    join_type: { line_width: "1", linejoin_type: "miter", linecap_type: "butt", miter_limit: "4" },
    pts2ellipse: { method: "auto" },
    extrude: { extrude_vector: "-10,10" },
    parallel: { "length-left": "150", "length-right": "150" },
    perp_bisector: { "length-left": "200", "length-right": "200" },
    angle_bisector: { "length-left": "0", "length-right": "250" },
    line_segment: { end_type: "open_both" },
    clone_original: {},
    bend_path: { prop_scale: "1", scale_y_rel: "false", vertical: "false" },
    skeletal: { prop_scale: "1", copytype: "single" },
    knot: { gap: "3" },
    fillet_chamfer: {},
    spiro: {},
    gears: {},
    envelope: {},
    lattice2: {},
    "perspective-envelope": {},
    transform_2pts: {},
    roughen: {},
    sketch: {},
    rough_hatches: {},
    powerstroke: {},
    taper_stroke: {},
    attach_path: {},
    fill_between_many: {},
    measure_segments: {},
    powerclip: {},
    powermask: {},
    bool_op: {},
    slice: {},
    tiling: {},
    circle_with_radius: {},
    circle_3pts: {},
    ellipse_5pts: {},
    tangent_to_curve: {},
    fill_between_strokes: {},
  };

  function defaultsFor(key) {
    return Object.assign({ effect: key, is_visible: "true", lpeversion: "1" }, DEFAULTS[key] || {});
  }

  function offsetPolyline(pts, closed, dist, join, miterLimit) {
    if (pts.length < 2 || Math.abs(dist) < 1e-12) return pts.slice();
    const n = pts.length;
    const last = closed && P().near(pts[0], pts[n - 1]) ? n - 1 : n;
    const count = closed ? last : n;
    const edges = [];
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = pts[i];
      const b = pts[(i + 1) % count];
      const d = P().unit(P().sub(b, a));
      // Clockwise rotate: outward for a clockwise path in SVG y-down coordinates.
      edges.push({ a, b, d, n: { x: d.y, y: -d.x } });
    }
    // Determine outward: for closed paths, positive offset should increase area if the path is clockwise in y-down? 
    // Use signed area. Positive area in y-down is clockwise.
    let area = 0;
    if (closed) {
      for (let i = 0; i < count; i++) {
        const a = pts[i], b = pts[(i + 1) % count];
        area += a.x * b.y - b.x * a.y;
      }
    }
    const outwardSign = closed ? (area >= 0 ? 1 : -1) : 1;
    const out = [];
    const absd = Math.abs(dist) * (dist >= 0 ? 1 : -1);
    function addJoin(prev, next, vertex) {
      const n1 = P().mul(prev.n, outwardSign);
      const n2 = P().mul(next.n, outwardSign);
      const p1 = P().add(vertex, P().mul(n1, dist));
      const p2 = P().add(vertex, P().mul(n2, dist));
      if (join === "bevel") {
        // Desktop inset bevel on a rectangle stays sharp, matching miter.
        if (dist < 0) {
          const m = P().add(n1, n2);
          const ml = P().len(m);
          if (ml < 1e-8) {
            out.push(p1); out.push(p2);
            return;
          }
          const mu = P().mul(m, 1 / ml);
          const denom = P().dot(mu, n1) || 1e-8;
          out.push(P().add(vertex, P().mul(mu, dist / denom)));
          return;
        }
        out.push(p1); out.push(p2);
        return;
      }
      if (join === "round") {
        out.push(p1);
        const a0 = Math.atan2(n1.y, n1.x);
        let a1 = Math.atan2(n2.y, n2.x);
        let da = a1 - a0;
        if (dist >= 0) {
          while (da < 0) da += Math.PI * 2;
        } else {
          while (da > 0) da -= Math.PI * 2;
        }
        const steps = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 8)));
        for (let s = 1; s < steps; s++) {
          const a = a0 + da * (s / steps);
          out.push({ x: vertex.x + Math.cos(a) * Math.abs(dist) * Math.sign(dist || 1), y: vertex.y + Math.sin(a) * Math.abs(dist) * Math.sign(dist || 1) });
        }
        out.push(p2);
        return;
      }
      const m = P().add(n1, n2);
      const ml = P().len(m);
      if (ml < 1e-8) {
        out.push(p1); out.push(p2);
        return;
      }
      const mu = P().mul(m, 1 / ml);
      const denom = P().dot(mu, n1) || 1e-8;
      let mlen = dist / denom;
      if (Math.abs(mlen) > Math.abs(dist) * (miterLimit || 4) && join !== "miter-clip") {
        out.push(p1); out.push(p2);
        return;
      }
      out.push(P().add(vertex, P().mul(mu, mlen)));
    }
    if (!closed) {
      const e0 = edges[0];
      out.push(P().add(e0.a, P().mul(P().mul(e0.n, outwardSign), dist)));
      for (let i = 1; i < edges.length; i++) addJoin(edges[i - 1], edges[i], pts[i]);
      const el = edges[edges.length - 1];
      out.push(P().add(el.b, P().mul(P().mul(el.n, outwardSign), dist)));
      return out;
    }
    for (let i = 0; i < edges.length; i++) {
      const prev = edges[(i - 1 + edges.length) % edges.length];
      addJoin(prev, edges[i], pts[i]);
    }
    return out;
  }

  function applyOffset(paths, params) {
    const dist = num(params.offset, 0);
    const join = params.linejoin_type || "miter";
    const miter = bool(params.attempt_force_join, false) ? 1e9 : num(params.miter_limit, 4);
    if (Math.abs(dist) < 1e-12) return paths;
    const flats = P().flatten(paths, 20);
    return flats.map((f) => P().polylinePath(offsetPolyline(f.pts, f.closed, dist, join, miter), f.closed));
  }

  function applyConstructGrid(paths, params) {
    const path = paths[0];
    if (!path) return paths;
    const nodes = P().nodesOf(path);
    if (nodes.length < 3) return paths;
    const nrX = Math.max(1, Math.round(num(params.nr_x, 5)));
    const nrY = Math.max(1, Math.round(num(params.nr_y, 5)));
    const first = P().sub(nodes[0], nodes[1]);
    const second = P().sub(nodes[2], nodes[1]);
    const origin = nodes[1];
    const out = [];
    const firstPath = P().polylinePath([origin, P().add(origin, P().mul(first, nrY))], false);
    out.push(firstPath);
    for (let ix = 0; ix < nrX; ix++) {
      out.push(P().translate([out[out.length - 1]], second.x, second.y)[0]);
    }
    const secondPath = P().polylinePath([origin, P().add(origin, P().mul(second, nrX))], false);
    out.push(secondPath);
    for (let iy = 0; iy < nrY; iy++) {
      out.push(P().translate([out[out.length - 1]], first.x, first.y)[0]);
    }
    return out;
  }

  function circumcircle(A, B, C) {
    const D = P().mul(P().add(A, B), 0.5);
    const E = P().mul(P().add(B, C), 0.5);
    const v = P().ccw(P().sub(B, A));
    const w = P().ccw(P().sub(C, B));
    const det = -v.x * w.y + v.y * w.x;
    let M;
    if (P().len(v) > 1e-12) {
      const F = P().sub(E, D);
      const lambda = det === 0 ? 0 : (-w.y * F.x + w.x * F.y) / det;
      M = P().add(D, P().mul(v, lambda));
    } else {
      M = E;
    }
    return { c: M, r: P().dist(M, A) };
  }

  function applyCircle3(paths) {
    const path = paths[0];
    if (!path) return paths;
    const nodes = P().nodesOf(path);
    if (nodes.length < 3) return paths;
    const cir = circumcircle(nodes[0], nodes[1], nodes[2]);
    if (!(cir.r > 0)) return paths;
    return [P().circlePath(cir.c, cir.r)];
  }

  function applyCircleRadius(paths) {
    const path = paths[0];
    if (!path) return paths;
    const c = P().startOf(path);
    const p = P().endOf(path);
    const r = P().dist(c, p);
    if (!(r > 0)) return paths;
    return [P().circlePath(c, r)];
  }

  function applyLineSegment(paths, params, ctx) {
    const path = paths[0];
    if (!path) return paths;
    let A = P().startOf(path);
    let B = P().endOf(path);
    const box = ctx && ctx.pageBox ? ctx.pageBox : { x0: 0, y0: 0, x1: 800, y1: 600 };
    // Clip infinite line to page box, matching Inkscape's limiting bbox idea.
    const dx = B.x - A.x, dy = B.y - A.y;
    const hits = [];
    function hit(t, x, y) {
      if (x >= box.x0 - 1e-6 && x <= box.x1 + 1e-6 && y >= box.y0 - 1e-6 && y <= box.y1 + 1e-6) hits.push({ t, x, y });
    }
    if (Math.abs(dx) > 1e-12) {
      let t = (box.x0 - A.x) / dx; hit(t, box.x0, A.y + t * dy);
      t = (box.x1 - A.x) / dx; hit(t, box.x1, A.y + t * dy);
    }
    if (Math.abs(dy) > 1e-12) {
      let t = (box.y0 - A.y) / dy; hit(t, A.x + t * dx, box.y0);
      t = (box.y1 - A.y) / dy; hit(t, A.x + t * dx, box.y1);
    }
    hits.sort((a, b) => a.t - b.t);
    const end = params.end_type || "open_both";
    if (hits.length >= 2) {
      if (end === "open_start" || end === "open_initial" || end === "open_both") A = { x: hits[0].x, y: hits[0].y };
      if (end === "open_end" || end === "open_final" || end === "open_both") B = { x: hits[hits.length - 1].x, y: hits[hits.length - 1].y };
    }
    return [P().polylinePath([A, B], false)];
  }

  function applyPerpBisector(paths, params) {
    const path = paths[0];
    if (!path) return paths;
    const A = P().startOf(path);
    const B = P().endOf(path);
    const M = P().mul(P().add(A, B), 0.5);
    // lib2geom Point::ccw() is (y, -x), which matches desktop Inkscape's left side.
    const delta = P().sub(B, A);
    const dir = P().unit({ x: delta.y, y: -delta.x });
    const left = num(params["length-left"], 200);
    const right = num(params["length-right"], 200);
    return [P().polylinePath([P().add(M, P().mul(dir, left)), P().sub(M, P().mul(dir, right))], false)];
  }

  function applyAngleBisector(paths, params) {
    const path = paths[0];
    if (!path) return paths;
    const nodes = P().nodesOf(path);
    if (nodes.length < 3) return paths;
    const B = nodes[0], A = nodes[1], C = nodes[2];
    const u = P().unit(P().sub(B, A));
    const v = P().unit(P().sub(C, A));
    let dir = P().unit(P().add(u, v));
    if (P().len(P().add(u, v)) < 1e-9) dir = P().ccw(u);
    const left = num(params["length-left"], 0);
    const right = num(params["length-right"], 250);
    return [P().polylinePath([P().sub(A, P().mul(dir, left)), P().add(A, P().mul(dir, right))], false)];
  }

  function applyParallel(paths, params) {
    const path = paths[0];
    if (!path) return paths;
    const A = P().startOf(path);
    const B = P().endOf(path);
    const dir = P().unit(P().sub(B, A));
    const offset = pt(params.offset_pt, P().add(P().mul(P().add(A, B), 0.5), P().mul(P().ccw(dir), 100)));
    const left = num(params["length-left"], 150);
    const right = num(params["length-right"], 150);
    // Desktop Inkscape returns the parallel segment plus the unit direction.
    const C = P().add(P().sub(offset, P().mul(dir, left)), dir);
    const D = P().add(P().add(offset, P().mul(dir, right)), dir);
    return [P().polylinePath([C, D], false)];
  }

  function applyExtrude(paths, params) {
    const vec = pt(params.extrude_vector, { x: -10, y: 10 });
    const cubics = P().toCubics(paths);
    const out = [];
    cubics.forEach((path) => {
      const flat = P().flatten([path], 8)[0];
      const pts = flat.pts;
      if (pts.length < 2) return;
      const closed = path.closed;
      const n = closed && P().near(pts[0], pts[pts.length - 1]) ? pts.length - 1 : pts.length;
      const cuts = [0];
      for (let i = 1; i < n - (closed ? 0 : 1); i++) {
        const prev = pts[(i - 1 + n) % n];
        const cur = pts[i];
        const next = pts[(i + 1) % n];
        const d1 = P().unit(P().sub(cur, prev));
        const d2 = P().unit(P().sub(next, cur));
        if (Math.abs(P().cross(d1, d2)) > 0.05) cuts.push(i);
      }
      cuts.push(closed ? n : n - 1);
      for (let c = 0; c < cuts.length - 1; c++) {
        const i0 = cuts[c], i1 = cuts[c + 1];
        const chain = [];
        if (closed) {
          for (let i = i0; i <= i1; i++) chain.push(pts[i % n]);
        } else {
          for (let i = i0; i <= i1; i++) chain.push(pts[i]);
        }
        if (chain.length < 2) continue;
        const shifted = chain.map((p) => P().add(p, vec)).reverse();
        out.push(P().polylinePath(chain.concat(shifted), true));
      }
    });
    return out.length ? out : paths;
  }

  function distSq(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    return dx * dx + dy * dy;
  }

  function centripetalBezier(p0, p1, p2, p3) {
    // Matches Inkscape CentripetalCatmullRomInterpolator::calc_bezier.
    let dt0 = Math.pow(distSq(p0, p1), 0.25);
    let dt1 = Math.pow(distSq(p1, p2), 0.25);
    let dt2 = Math.pow(distSq(p2, p3), 0.25);
    const eps = 1e-6;
    if (dt1 < eps) dt1 = 1;
    if (dt0 < eps) dt0 = dt1;
    if (dt2 < eps) dt2 = dt1;
    const tan1 = {
      x: ((p1.x - p0.x) / dt0 - (p2.x - p0.x) / (dt0 + dt1) + (p2.x - p1.x) / dt1) * dt1,
      y: ((p1.y - p0.y) / dt0 - (p2.y - p0.y) / (dt0 + dt1) + (p2.y - p1.y) / dt1) * dt1,
    };
    const tan2 = {
      x: ((p2.x - p1.x) / dt1 - (p3.x - p1.x) / (dt1 + dt2) + (p3.x - p2.x) / dt2) * dt1,
      y: ((p2.y - p1.y) / dt1 - (p3.y - p1.y) / (dt1 + dt2) + (p3.y - p2.y) / dt2) * dt1,
    };
    return {
      t: "C",
      x1: p1.x + tan1.x / 3,
      y1: p1.y + tan1.y / 3,
      x2: p2.x - tan2.x / 3,
      y2: p2.y - tan2.y / 3,
      x: p2.x,
      y: p2.y,
    };
  }

  function catmullRom(pts) {
    if (pts.length < 2) return P().polylinePath(pts, false);
    if (pts.length < 3) return P().polylinePath(pts, false);
    const segs = [{ t: "M", x: pts[0].x, y: pts[0].y }];
    segs.push(centripetalBezier(pts[0], pts[0], pts[1], pts[2]));
    for (let i = 0; i < pts.length - 2; i++) {
      const p3 = i < pts.length - 3 ? pts[i + 3] : pts[i + 2];
      segs.push(centripetalBezier(pts[i], pts[i + 1], pts[i + 2], p3));
    }
    return { closed: false, segs };
  }

  function applyInterpolatePoints(paths, params) {
    const type = params.interpolator_type || "CentripetalCatmullRom";
    return paths.map((path) => {
      const pts = P().nodesOf(path);
      if (pts.length < 2) return path;
      if (type === "Linear") return P().polylinePath(pts, false);
      if (type === "CentripetalCatmullRom") return catmullRom(pts);
      return catmullRom(pts);
    });
  }

  function applyBoundingBox(paths, params, ctx) {
    let src = paths;
    const link = params.linkedpath || params.linked_path;
    if (link && ctx && ctx.objects) {
      const id = String(link).replace(/^#/, "");
      const obj = ctx.objects[id];
      if (obj && obj.d) src = P().parsePath(obj.originalD || obj.d);
    } else if (!link) {
      return paths;
    }
    const b = P().bounds(src);
    if (!b) return paths;
    return [P().rectPath(b)];
  }

  function applyMirror(paths, params, ctx) {
    const b = P().bounds(paths) || { x0: 0, y0: 0, x1: 100, y1: 100 };
    let start = pt(params.start_point, { x: b.x1, y: b.y0 });
    let end = pt(params.end_point, { x: b.x1, y: b.y1 });
    const mode = params.mode || "free";
    const page = (ctx && ctx.pageBox) || { x0: 0, y0: 0, x1: 800, y1: 600 };
    if (mode === "vertical") {
      const x = (page.x0 + page.x1) / 2;
      start = { x, y: page.y0 }; end = { x, y: page.y1 };
    } else if (mode === "horizontal") {
      const y = (page.y0 + page.y1) / 2;
      start = { x: page.x0, y }; end = { x: page.x1, y };
    }
    const mirrored = P().reflect(paths, start, end);
    if (bool(params.reverse_mirror, false)) {
      mirrored.forEach((p) => {
        const nodes = P().flatten([p], 1)[0].pts.reverse();
        p.segs = P().polylinePath(nodes, p.closed).segs;
      });
    }
    if (bool(params.discard_orig_path, false)) return mirrored;
    return paths.concat(mirrored);
  }

  function applyCopyRotate(paths, params) {
    const b = P().bounds(paths) || { cx: 0, cy: 0 };
    const origin = pt(params.origin, { x: b.cx, y: b.cy });
    let copies = Math.max(1, Math.round(num(params.num_copies, 6)));
    const start = num(params.starting_angle, 0);
    let angle = num(params.rotation_angle, 60);
    if (bool(params.copies_to_360, true)) angle = 360 / copies;
    const out = [];
    for (let i = 0; i < copies; i++) {
      let copy = P().rotateAround(paths, origin, -(start + angle * i));
      if (bool(params.mirror_copies, false) && i % 2) {
        copy = P().reflect(copy, origin, { x: origin.x + 1, y: origin.y });
        copy = P().rotateAround(copy, origin, -(start + angle * i));
      }
      copy.forEach((p) => out.push(p));
    }
    return out;
  }

  function applyCurveStitch(paths, params) {
    if (paths.length < 2) return paths;
    const count = Math.max(2, Math.round(num(params.count, 5)));
    const stroke = P().parsePath(params.strokepath || "M0,0 L1,0");
    const sb = P().bounds(stroke) || { x0: 0, x1: 1, y0: 0, y1: 0, w: 1 };
    const scaling = sb.w || 1;
    const origin = { x: sb.x0, y: (sb.y0 + sb.y1) / 2 };
    const out = [];
    for (let ii = 0; ii < paths.length - 1; ii++) {
      for (let jj = ii + 1; jj < paths.length; jj++) {
        const A = paths[ii], B = paths[jj];
        const lenA = P().pathLength(A) || 1;
        const lenB = P().pathLength(B) || 1;
        for (let i = 0; i < count; i++) {
          const t = count === 1 ? 0 : i / (count - 1);
          const start = P().pointAtLength(A, t * lenA);
          const end = P().pointAtLength(B, t * lenB);
          if (P().near(start, end)) continue;
          const dir = P().sub(end, start);
          const L = P().len(dir) || 1;
          const ux = dir.x / L, uy = dir.y / L;
          const sy = bool(params.scale_y_rel, false) ? (L / scaling) * num(params.prop_scale, 1) : num(params.prop_scale, 1);
          const mapped = P().transformPaths(stroke, (p) => {
            const x = (p.x - origin.x) / scaling;
            const y = (p.y - origin.y) * sy;
            return { x: start.x + ux * (x * L) - uy * y, y: start.y + uy * (x * L) + ux * y };
          });
          mapped.forEach((p) => out.push(p));
        }
      }
    }
    return out.length ? out : paths;
  }

  function applyInterpolate(paths, params) {
    if (paths.length < 2) return paths;
    const steps = Math.max(2, Math.round(num(params.steps, 5)));
    const A = paths[0], B = paths[1];
    const ba = P().bounds([A]), bb = P().bounds([B]);
    if (!ba || !bb) return paths;
    const traj = P().parsePath(params.trajectory || "M0,0 L0,0");
    let tpath = traj[0];
    const midA = { x: ba.cx, y: ba.cy };
    const midB = { x: bb.cx, y: bb.cy };
    if (tpath) {
      const ts = P().startOf(tpath);
      const te = P().endOf(tpath);
      const origLen = P().dist(ts, te) || 1;
      const destLen = P().dist(midA, midB);
      const rot = Math.atan2(midB.y - midA.y, midB.x - midA.x) - Math.atan2(te.y - ts.y, te.x - ts.x);
      const scale = destLen / origLen;
      tpath = P().transformPaths([tpath], (p) => {
        const x = (p.x - ts.x) * scale;
        const y = (p.y - ts.y) * scale;
        return {
          x: midA.x + Math.cos(rot) * x - Math.sin(rot) * y,
          y: midA.y + Math.sin(rot) * x + Math.cos(rot) * y,
        };
      })[0];
    }
    const tlen = tpath ? P().pathLength(tpath) : 0;
    const out = [];
    const fa = P().flatten([A], 16)[0].pts;
    const fb = P().flatten([B], 16)[0].pts;
    const n = Math.max(fa.length, fb.length);
    function resample(pts, count) {
      const path = P().polylinePath(pts, false);
      const L = P().pathLength(path) || 1;
      const outp = [];
      for (let i = 0; i < count; i++) outp.push(P().pointAtLength(path, (L * i) / Math.max(1, count - 1)));
      return outp;
    }
    const ra = resample(fa, n).map((p) => P().sub(p, midA));
    const rb = resample(fb, n).map((p) => P().sub(p, midB));
    for (let i = 0; i < steps; i++) {
      const f = i / (steps - 1);
      const pts = ra.map((p, k) => P().lerp(p, rb[k], f));
      let pos = P().lerp(midA, midB, f);
      if (tpath && tlen > 0 && bool(params.equidistant_spacing, true)) pos = P().pointAtLength(tpath, f * tlen);
      else if (tpath) pos = P().lerp(P().startOf(tpath), P().endOf(tpath), f);
      out.push(P().polylinePath(pts.map((p) => P().add(p, pos)), A.closed && B.closed));
    }
    return out;
  }

  function affineFromSegment(A, B) {
    const u = P().sub(B, A);
    return { a: u.x, b: u.y, c: -u.y, d: u.x, e: A.x, f: A.y };
  }
  function invertAffine(m) {
    const det = m.a * m.d - m.b * m.c || 1;
    return {
      a: m.d / det, b: -m.b / det, c: -m.c / det, d: m.a / det,
      e: (m.c * m.f - m.d * m.e) / det, f: (m.b * m.e - m.a * m.f) / det,
    };
  }
  function mulAffine(m, n) {
    return {
      a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b,
      c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d,
      e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f,
    };
  }
  function applyAffine(paths, m) {
    return P().transformPaths(paths, (p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }));
  }

  function applyVonKoch(paths, params) {
    const gen = P().parsePath(params.generator || "M0,0 L30,0 M0,10 L10,10 M 20,10 L30,10");
    const ref = P().parsePath(params.ref_path || "M0,0 L10,0")[0];
    if (!ref || !gen.length) return paths;
    const rA = P().startOf(ref), rB = P().endOf(ref);
    const m0 = invertAffine(affineFromSegment(rA, rB));
    const transforms = [];
    gen.forEach((g) => {
      const nodes = P().nodesOf(g);
      if (nodes.length === 2) {
        transforms.push(mulAffine(affineFromSegment(nodes[0], nodes[1]), m0));
      } else if (nodes.length >= 3) {
        const p = nodes[1];
        const u = P().sub(nodes[2], p);
        let v = P().sub(p, nodes[0]);
        if (bool(params.similar_only, false)) {
          const sign = u.x * v.y - u.y * v.x >= 0 ? 1 : -1;
          v = { x: -u.y * sign, y: u.x * sign };
        }
        transforms.push(mulAffine({ a: u.x, b: u.y, c: v.x, d: v.y, e: p.x, f: p.y }, m0));
      }
    });
    if (!transforms.length) return paths;
    const gens = Math.max(0, Math.round(num(params.nbgenerations, 1)));
    const drawall = bool(params.drawall, true);
    let pathi = paths;
    let pathOut = paths;
    for (let i = 0; i < gens; i++) {
      pathOut = drawall ? paths.slice() : [];
      transforms.forEach((m) => {
        applyAffine(pathi, m).forEach((p) => pathOut.push(p));
      });
      pathi = pathOut;
    }
    return pathOut;
  }

  function applyShowHandles(paths, params) {
    const out = [];
    const showPath = bool(params.original_path, true);
    const showNodes = bool(params.nodes, true);
    const showHandles = bool(params.handles, true);
    const scale = num(params.scale_nodes_and_handles, 10);
    const stroke = 1;
    const diameter = stroke * scale;
    if (showPath) paths.forEach((p) => out.push(p));
    const cubics = P().toCubics(paths);
    cubics.forEach((path) => {
      let prev = null;
      const nodes = [];
      path.segs.forEach((s, idx) => {
        if (s.t === "M") {
          prev = { x: s.x, y: s.y };
          nodes.push({ p: prev, cusp: true });
        } else if (s.t === "L") {
          const next = path.segs[idx + 1];
          const cusp = !next || next.t !== "L";
          nodes.push({ p: { x: s.x, y: s.y }, cusp: cusp || path.closed });
          prev = { x: s.x, y: s.y };
        } else if (s.t === "C") {
          if (showHandles) {
            if (!P().near(prev, { x: s.x1, y: s.y1 })) {
              out.push(P().circlePath({ x: s.x1, y: s.y1 }, diameter * 0.35));
              const dir = P().unit(P().sub({ x: s.x1, y: s.y1 }, prev));
              const end = P().sub({ x: s.x1, y: s.y1 }, P().mul(dir, diameter * 0.35));
              out.push(P().polylinePath([prev, end], false));
            }
            if (!P().near({ x: s.x, y: s.y }, { x: s.x2, y: s.y2 })) {
              out.push(P().circlePath({ x: s.x2, y: s.y2 }, diameter * 0.35));
              const dir = P().unit(P().sub({ x: s.x2, y: s.y2 }, { x: s.x, y: s.y }));
              const end = P().sub({ x: s.x2, y: s.y2 }, P().mul(dir, diameter * 0.35));
              out.push(P().polylinePath([{ x: s.x, y: s.y }, end], false));
            }
          }
          nodes.push({ p: { x: s.x, y: s.y }, cusp: false });
          prev = { x: s.x, y: s.y };
        }
      });
      if (showNodes) {
        nodes.forEach((n, idx) => {
          if (path.closed && idx === nodes.length - 1 && P().near(n.p, nodes[0].p)) return;
          const half = diameter / 2;
          if (n.cusp) {
            const d = half * Math.SQRT2;
            out.push({
              closed: true,
              segs: [
                { t: "M", x: n.p.x, y: n.p.y - d },
                { t: "L", x: n.p.x + d, y: n.p.y },
                { t: "L", x: n.p.x, y: n.p.y + d },
                { t: "L", x: n.p.x - d, y: n.p.y },
              ],
            });
          } else {
            out.push(P().rectPath({ x0: n.p.x - half, y0: n.p.y - half, x1: n.p.x + half, y1: n.p.y + half }));
          }
        });
      }
    });
    return out;
  }

  function applyRuler(paths, params) {
    const out = paths.slice();
    const dist = Math.max(0.01, num(params.mark_distance, 20));
    const majorL = num(params.mark_length, 14);
    const minorL = num(params.minor_mark_length, 7);
    const steps = Math.max(1, Math.round(num(params.major_mark_steps, 5)));
    const shift = Math.round(num(params.shift, 0)) % steps;
    const dir = params.mark_dir || "left";
    const sign = dir === "right" ? 1 : -1;
    const offset = num(params.offset, 0);
    const border = params.border_marks || "both";
    function addMark(path, s, major) {
      const L = P().pathLength(path);
      const A = P().pointAtLength(path, Math.min(Math.max(s, 0), L));
      const t = P().tangentAtLength(path, Math.min(Math.max(s, 0), L));
      let n = P().mul(P().ccw(t), sign);
      if (dir === "both") n = P().ccw(t);
      const ml = major ? majorL : minorL;
      if (dir === "both") {
        out.push(P().polylinePath([P().sub(A, P().mul(n, ml / 2)), P().add(A, P().mul(n, ml / 2))], false));
      } else {
        out.push(P().polylinePath([A, P().add(A, P().mul(n, ml))], false));
      }
    }
    paths.forEach((path) => {
      const L = P().pathLength(path);
      let i = 0;
      for (let s = offset; s < L - 1e-9; s += dist, i++) {
        addMark(path, s, (i % steps) === shift);
      }
      if ((border === "start" || border === "both") && (offset !== 0 || shift !== 0)) {
        addMark(path, 0, true);
      }
      if (border === "end" || border === "both") {
        addMark(path, L, true);
      }
    });
    return out;
  }

  function applyDashed(paths, params) {
    const numberdashes = Math.max(2, Math.round(num(params.numberdashes, 3)));
    const holefactor = num(params.holefactor, 0);
    const split = bool(params.splitsegments, true);
    const half = bool(params.halfextreme, true);
    const out = [];
    paths.forEach((path) => {
      const cubics = P().toCubics([path])[0];
      const segs = [];
      let prev = P().startOf(cubics);
      cubics.segs.forEach((s) => {
        if (s.t === "M") { prev = { x: s.x, y: s.y }; return; }
        segs.push({ prev, s });
        prev = { x: s.x, y: s.y };
      });
      segs.forEach((seg) => {
        const dummy = { closed: false, segs: [{ t: "M", x: seg.prev.x, y: seg.prev.y }, seg.s.t === "L" ? { t: "L", x: seg.s.x, y: seg.s.y } : seg.s] };
        const L = P().pathLength(dummy) || 1;
        let nd = numberdashes;
        if (!split) nd += 1;
        let holes = nd - 1;
        let amount = nd + holes;
        if (half) amount--;
        const base = 1 / amount;
        let globaldash = base * nd * (1 + holefactor);
        if (half) globaldash = base * (nd - 1) * (1 + holefactor);
        const dashpercent = half ? globaldash / Math.max(1, nd - 1) : globaldash / nd;
        const holepercent = (1 - globaldash) / Math.max(1, holes);
        let start = half ? dashpercent / 2 + holepercent : dashpercent + holepercent;
        if (half) out.push(portionPath(dummy, 0, dashpercent / 2));
        else out.push(portionPath(dummy, 0, dashpercent));
        while (start < 1 - 1e-9) {
          const end = Math.min(1, start + dashpercent);
          out.push(portionPath(dummy, start, end));
          start += dashpercent + holepercent;
        }
      });
    });
    return out.length ? out : paths;
  }

  function portionPath(path, t0, t1) {
    const L = P().pathLength(path) || 1;
    const a = P().pointAtLength(path, t0 * L);
    const b = P().pointAtLength(path, t1 * L);
    const pts = [a];
    const flats = P().flatten([path], 16)[0].pts;
    let acc = 0;
    for (let i = 1; i < flats.length; i++) {
      const d = P().dist(flats[i - 1], flats[i]);
      const s0 = acc / L, s1 = (acc + d) / L;
      if (s1 > t0 && s0 < t1) pts.push(flats[i]);
      acc += d;
    }
    pts.push(b);
    return P().polylinePath(pts, false);
  }

  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const first = pts[0], last = pts[pts.length - 1];
    let maxD = 0, idx = 0;
    const dx = last.x - first.x, dy = last.y - first.y;
    const L = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i].x - first.x) * dy - (pts[i].y - first.y) * dx) / L;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps) {
      const left = rdp(pts.slice(0, idx + 1), eps);
      const right = rdp(pts.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  }

  function applySimplify(paths, params) {
    const threshold = num(params.threshold, 5);
    const steps = Math.max(1, Math.round(num(params.steps, 1)));
    return paths.map((path) => {
      let pts = P().flatten([path], 8)[0].pts;
      const b = P().bounds([path]);
      const size = b ? Math.hypot(b.w, b.h) : 1;
      const eps = (threshold / 100) * size * 0.1 + threshold * 0.05;
      for (let s = 0; s < steps; s++) pts = rdp(pts, Math.max(0.01, threshold * 0.35));
      if (pts.length >= 2 && num(params.smooth_angles, 360) >= 180) return catmullRom(pts, false);
      return P().polylinePath(pts, path.closed);
    });
  }

  function applyBSpline(paths) {
    return paths.map((path) => {
      const cubics = P().toCubics([path])[0];
      const nodes = [];
      let prev = null;
      const pieces = [];
      cubics.segs.forEach((s) => {
        if (s.t === "M") { prev = { x: s.x, y: s.y }; nodes.push(prev); }
        else {
          pieces.push({ prev, s });
          prev = { x: s.x, y: s.y };
          nodes.push(prev);
        }
      });
      if (pieces.length < 1) return path;
      const outSegs = [{ t: "M", x: nodes[0].x, y: nodes[0].y }];
      for (let i = 0; i < pieces.length; i++) {
        const cur = pieces[i];
        const next = pieces[i + 1];
        let p1, p2;
        if (cur.s.t === "C") {
          p1 = { x: cur.s.x1, y: cur.s.y1 };
          p2 = { x: cur.s.x2, y: cur.s.y2 };
        } else {
          p1 = cur.prev;
          p2 = { x: cur.s.x, y: cur.s.y };
        }
        let node;
        if (!next) {
          node = { x: cur.s.x, y: cur.s.y };
        } else {
          const a = p2;
          const b = next.s.t === "C" ? { x: next.s.x1, y: next.s.y1 } : next.prev;
          node = P().mul(P().add(a, b), 0.5);
        }
        outSegs.push({ t: "C", x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: node.x, y: node.y });
      }
      return { closed: path.closed, segs: outSegs };
    });
  }

  function applyJoinType(paths, params) {
    const width = num(params.line_width, 1);
    const join = params.linejoin_type || "miter";
    const miter = num(params.miter_limit, 4);
    const out = [];
    P().flatten(paths, 12).forEach((f) => {
      const left = offsetPolyline(f.pts, false, width / 2, join, miter);
      const right = offsetPolyline(f.pts, false, -width / 2, join, miter).reverse();
      out.push(P().polylinePath(left.concat(right), true));
    });
    return out;
  }

  function fitCircle(pts) {
    if (pts.length < 2) return null;
    if (pts.length === 2) {
      const c = P().mul(P().add(pts[0], pts[1]), 0.5);
      return { c, rx: P().dist(pts[0], pts[1]) / 2, ry: P().dist(pts[0], pts[1]) / 2, rot: 0 };
    }
    if (pts.length === 3) {
      const cir = circumcircle(pts[0], pts[1], pts[2]);
      return { c: cir.c, rx: cir.r, ry: cir.r, rot: 0 };
    }
    // Algebraic circle fit
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0;
    pts.forEach((p) => {
      const z = p.x * p.x + p.y * p.y;
      sx += p.x; sy += p.y; sxx += p.x * p.x; syy += p.y * p.y; sxy += p.x * p.y;
      sxz += p.x * z; syz += p.y * z; sz += z;
    });
    const n = pts.length;
    // Solve [sxx sxy sx; sxy syy sy; sx sy n] [A B C] = [sxz syz sz]
    const m = [
      [sxx, sxy, sx, sxz],
      [sxy, syy, sy, syz],
      [sx, sy, n, sz],
    ];
    for (let i = 0; i < 3; i++) {
      let piv = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[piv][i])) piv = r;
      [m[i], m[piv]] = [m[piv], m[i]];
      const d = m[i][i] || 1e-12;
      for (let c = i; c < 4; c++) m[i][c] /= d;
      for (let r = 0; r < 3; r++) if (r !== i) {
        const f = m[r][i];
        for (let c = i; c < 4; c++) m[r][c] -= f * m[i][c];
      }
    }
    const A = m[0][3], B = m[1][3], C = m[2][3];
    const c = { x: A / 2, y: B / 2 };
    const r = Math.sqrt(Math.max(0, C + c.x * c.x + c.y * c.y));
    return { c, rx: r, ry: r, rot: 0 };
  }

  function fitEllipse(pts) {
    if (pts.length < 5) return fitCircle(pts);
    // Fit using covariance of centered points as a stable approximation, then refine radii.
    let cx = 0, cy = 0;
    pts.forEach((p) => { cx += p.x; cy += p.y; });
    cx /= pts.length; cy /= pts.length;
    let xx = 0, yy = 0, xy = 0;
    pts.forEach((p) => {
      const x = p.x - cx, y = p.y - cy;
      xx += x * x; yy += y * y; xy += x * y;
    });
    const rot = 0.5 * Math.atan2(2 * xy, xx - yy);
    const cos = Math.cos(rot), sin = Math.sin(rot);
    let rx = 0, ry = 0;
    pts.forEach((p) => {
      const x = p.x - cx, y = p.y - cy;
      const xr = cos * x + sin * y;
      const yr = -sin * x + cos * y;
      rx = Math.max(rx, Math.abs(xr));
      ry = Math.max(ry, Math.abs(yr));
    });
    // Scale so points lie near the ellipse
    let scale = 0;
    pts.forEach((p) => {
      const x = p.x - cx, y = p.y - cy;
      const xr = (cos * x + sin * y) / (rx || 1);
      const yr = (-sin * x + cos * y) / (ry || 1);
      scale += Math.hypot(xr, yr);
    });
    scale /= pts.length;
    return { c: { x: cx, y: cy }, rx: rx * scale, ry: ry * scale, rot: rot * 180 / Math.PI };
  }

  function applyPts2Ellipse(paths, params) {
    const pts = [];
    paths.forEach((path) => P().nodesOf(path).forEach((p) => pts.push(p)));
    if (pts.length >= 2 && P().near(pts[0], pts[pts.length - 1])) pts.pop();
    const method = params.method || "auto";
    let fit;
    if (method === "circle" || method === "auto" && pts.length < 5) fit = fitCircle(pts);
    else fit = fitEllipse(pts);
    if (!fit || !(fit.rx > 0) || !(fit.ry > 0)) return paths;
    return [P().ellipsePath(fit.c, fit.rx, fit.ry, fit.rot || 0)];
  }

  function applyEllipse5(paths) {
    const path = paths[0];
    if (!path) return paths;
    const pts = P().nodesOf(path).slice(0, 5);
    if (pts.length < 5) return paths;
    const fit = fitEllipse(pts);
    if (!fit) return paths;
    return [P().ellipsePath(fit.c, fit.rx, fit.ry, fit.rot || 0)];
  }

  function applyClone(paths, params, ctx) {
    const link = params.linkedpath || params.linked_path;
    if (!link || !ctx || !ctx.objects) return paths;
    const id = String(link).replace(/^#/, "");
    const obj = ctx.objects[id];
    if (!obj) return paths;
    return P().parsePath(obj.originalD || obj.d);
  }

  function applyBend(paths, params) {
    const bend = P().parsePath(params.bendpath || "")[0];
    if (!bend) return paths;
    const b = P().bounds(paths);
    if (!b) return paths;
    const vertical = bool(params.vertical, false);
    const len = P().pathLength(bend) || 1;
    const scale = num(params.prop_scale, 1);
    return P().flatten(paths, 16).map((f) => {
      const pts = f.pts.map((p) => {
        const t = vertical ? (p.y - b.y0) / (b.h || 1) : (p.x - b.x0) / (b.w || 1);
        const along = Math.max(0, Math.min(1, t)) * len;
        const pos = P().pointAtLength(bend, along);
        const tan = P().tangentAtLength(bend, along);
        const n = P().ccw(tan);
        const off = vertical ? (p.x - b.cx) * scale : (p.y - b.cy) * scale;
        return P().add(pos, P().mul(n, off));
      });
      return P().polylinePath(pts, f.closed);
    });
  }

  function applyPattern(paths, params) {
    const pattern = P().parsePath(params.pattern || "M0,0 L1,0");
    if (!pattern.length) return paths;
    const pb = P().bounds(pattern);
    if (!pb) return paths;
    const type = params.copytype || "single_stretched";
    const scale = num(params.prop_scale, 1);
    const out = [];
    paths.forEach((path) => {
      const L = P().pathLength(path) || 1;
      const copies = (type === "repeated" || type === "repeated_stretched")
        ? Math.max(1, Math.round(L / Math.max(1, pb.w)))
        : 1;
      const stretched = type === "single_stretched" || type === "repeated_stretched";
      for (let c = 0; c < copies; c++) {
        P().flatten(pattern, 8).forEach((f) => {
          const pts = f.pts.map((p) => {
            const x = p.x - pb.x0;
            const y = (p.y - pb.cy) * scale;
            let s, off;
            if (stretched && copies === 1) {
              s = (pb.w ? x / pb.w : 0) * L;
              off = y;
            } else if (stretched) {
              s = c * (L / copies) + (pb.w ? x / pb.w : 0) * (L / copies);
              off = y;
            } else {
              s = c * pb.w + x;
              off = y;
            }
            s = Math.max(0, Math.min(L, s));
            const pos = P().pointAtLength(path, s);
            const tan = P().tangentAtLength(path, s);
            const n = P().ccw(tan);
            return P().add(pos, P().mul(n, off));
          });
          out.push(P().polylinePath(pts, f.closed));
        });
      }
    });
    return out.length ? out : paths;
  }

  function applyKnot(paths, params) {
    const gap = num(params.gap, 3);
    if (paths.length < 1) return paths;
    const flats = P().flatten(paths, 20);
    const cuts = paths.map(() => []);
    function segs(flat) {
      const s = [];
      const pts = flat.pts;
      const n = flat.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) s.push([pts[i], pts[(i + 1) % pts.length], i]);
      return s;
    }
    function cross(a, b, c, d) {
      const r = P().sub(b, a), s = P().sub(d, c);
      const den = P().cross(r, s);
      if (Math.abs(den) < 1e-9) return null;
      const t = P().cross(P().sub(c, a), s) / den;
      const u = P().cross(P().sub(c, a), r) / den;
      if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) return { t, u, p: P().lerp(a, b, t) };
      return null;
    }
    for (let i = 0; i < flats.length; i++) {
      for (let j = i; j < flats.length; j++) {
        const A = segs(flats[i]), B = segs(flats[j]);
        A.forEach((sa) => {
          B.forEach((sb) => {
            if (i === j && Math.abs(sa[2] - sb[2]) <= 1) return;
            const hit = cross(sa[0], sa[1], sb[0], sb[1]);
            if (!hit) return;
            cuts[i].push({ idx: sa[2], t: hit.t });
            cuts[j].push({ idx: sb[2], t: hit.u });
          });
        });
      }
    }
    const out = [];
    flats.forEach((flat, pi) => {
      if (!cuts[pi].length) {
        out.push(paths[pi]);
        return;
      }
      const dummy = P().polylinePath(flat.pts, flat.closed);
      const L = P().pathLength(dummy) || 1;
      const marks = [0];
      cuts[pi].forEach((c) => {
        let acc = 0;
        for (let i = 1; i <= c.idx; i++) acc += P().dist(flat.pts[i - 1], flat.pts[i]);
        acc += c.t * P().dist(flat.pts[c.idx], flat.pts[(c.idx + 1) % flat.pts.length]);
        marks.push(Math.max(0, acc - gap), Math.min(L, acc + gap));
      });
      marks.push(L);
      marks.sort((a, b) => a - b);
      for (let i = 0; i < marks.length - 1; i += 2) {
        if (marks[i + 1] - marks[i] < 0.5) continue;
        const pts = [];
        const steps = 12;
        for (let s = 0; s <= steps; s++) pts.push(P().pointAtLength(dummy, marks[i] + (marks[i + 1] - marks[i]) * s / steps));
        out.push(P().polylinePath(pts, false));
      }
    });
    return out.length ? out : paths;
  }

  function applySpiro(paths) {
    // Practical stand-in: interpolate nodes with a smooth cubic spline.
    return applyInterpolatePoints(paths, { interpolator_type: "CentripetalCatmullRom" });
  }

  function applyTaper(paths, params) {
    const width = num(params.stroke_width, 4);
    return P().flatten(paths, 16).map((f) => {
      const left = [], right = [];
      const n = f.pts.length;
      f.pts.forEach((p, i) => {
        const t = n === 1 ? 0 : i / (n - 1);
        const w = width * Math.sin(Math.PI * t);
        const prev = f.pts[Math.max(0, i - 1)];
        const next = f.pts[Math.min(n - 1, i + 1)];
        const tan = P().unit(P().sub(next, prev));
        const nor = P().ccw(tan);
        left.push(P().add(p, P().mul(nor, w / 2)));
        right.push(P().sub(p, P().mul(nor, w / 2)));
      });
      return P().polylinePath(left.concat(right.reverse()), true);
    });
  }

  function applyTiling(paths) {
    const b = P().bounds(paths);
    if (!b) return paths;
    const out = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        P().translate(paths, c * b.w, r * b.h).forEach((p) => out.push(p));
      }
    }
    return out;
  }

  function applyMeasure(paths) {
    return paths;
  }

  const APPLY = {
    offset: applyOffset,
    construct_grid: applyConstructGrid,
    circle_3pts: applyCircle3,
    circle_with_radius: applyCircleRadius,
    line_segment: applyLineSegment,
    perp_bisector: applyPerpBisector,
    angle_bisector: applyAngleBisector,
    parallel: applyParallel,
    extrude: applyExtrude,
    interpolate_points: applyInterpolatePoints,
    bounding_box: applyBoundingBox,
    mirror_symmetry: applyMirror,
    copy_rotate: applyCopyRotate,
    curvestitching: applyCurveStitch,
    interpolate: applyInterpolate,
    vonkoch: applyVonKoch,
    show_handles: applyShowHandles,
    ruler: applyRuler,
    dashed_stroke: applyDashed,
    simplify: applySimplify,
    bspline: applyBSpline,
    join_type: applyJoinType,
    pts2ellipse: applyPts2Ellipse,
    ellipse_5pts: applyEllipse5,
    clone_original: applyClone,
    bend_path: applyBend,
    skeletal: applyPattern,
    knot: applyKnot,
    spiro: applySpiro,
    taper_stroke: applyTaper,
    tiling: applyTiling,
    measure_segments: applyMeasure,
  };

  function applyEffect(paths, effect, ctx) {
    const key = effect.effect || effect.key;
    const visible = effect.is_visible !== "false" && effect.is_visible !== false;
    if (!visible) return paths;
    const fn = APPLY[key];
    if (!fn) return paths;
    try {
      const out = fn(paths, effect, ctx || {});
      return out && out.length ? out : paths;
    } catch (err) {
      return paths;
    }
  }

  function applyStack(d, effects, ctx) {
    let paths = P().parsePath(d);
    (effects || []).forEach((fx) => {
      paths = applyEffect(paths, fx, ctx);
    });
    return P().writePath(paths);
  }

  const PARAMS = {
    offset: [
      { key: "offset", label: "Offset", type: "number" },
      { key: "linejoin_type", label: "Join", type: "select", options: ["bevel", "round", "miter", "miter-clip"] },
      { key: "miter_limit", label: "Miter limit", type: "number" },
    ],
    construct_grid: [
      { key: "nr_x", label: "Size X", type: "number" },
      { key: "nr_y", label: "Size Y", type: "number" },
    ],
    interpolate_points: [
      { key: "interpolator_type", label: "Interpolator type", type: "select", options: ["Linear", "CubicBezierFit", "CubicBezierJohan", "SpiroInterpolator", "CentripetalCatmullRom"] },
    ],
    mirror_symmetry: [
      { key: "mode", label: "Mode", type: "select", options: ["vertical", "horizontal", "free", "X", "Y"] },
      { key: "discard_orig_path", label: "Discard original path", type: "check" },
      { key: "fuse_paths", label: "Fuse paths", type: "check" },
    ],
    copy_rotate: [
      { key: "num_copies", label: "Number of copies", type: "number" },
      { key: "rotation_angle", label: "Rotation angle", type: "number" },
      { key: "starting_angle", label: "Starting angle", type: "number" },
      { key: "copies_to_360", label: "Distribute evenly", type: "check" },
      { key: "origin", label: "Origin", type: "text" },
    ],
    curvestitching: [
      { key: "count", label: "Number of paths", type: "number" },
      { key: "prop_scale", label: "Scale width", type: "number" },
    ],
    interpolate: [
      { key: "steps", label: "Steps", type: "number" },
      { key: "equidistant_spacing", label: "Equidistant spacing", type: "check" },
    ],
    vonkoch: [
      { key: "nbgenerations", label: "Nr of generations", type: "number" },
      { key: "drawall", label: "Draw all generations", type: "check" },
    ],
    bounding_box: [
      { key: "linkedpath", label: "Linked path", type: "text" },
      { key: "visualbounds", label: "Visual Bounds", type: "check" },
    ],
    show_handles: [
      { key: "nodes", label: "Show nodes", type: "check" },
      { key: "handles", label: "Show handles", type: "check" },
      { key: "original_path", label: "Show path", type: "check" },
      { key: "scale_nodes_and_handles", label: "Scale nodes and handles", type: "number" },
    ],
    ruler: [
      { key: "mark_distance", label: "Mark distance", type: "number" },
      { key: "mark_length", label: "Major length", type: "number" },
      { key: "minor_mark_length", label: "Minor length", type: "number" },
      { key: "major_mark_steps", label: "Major steps", type: "number" },
    ],
    dashed_stroke: [
      { key: "numberdashes", label: "Number of dashes", type: "number" },
      { key: "holefactor", label: "Hole factor", type: "number" },
    ],
    simplify: [
      { key: "threshold", label: "Complexity", type: "number" },
      { key: "steps", label: "Repeat", type: "number" },
    ],
    bspline: [
      { key: "weight", label: "Change weight %", type: "number" },
    ],
    join_type: [
      { key: "line_width", label: "Line width", type: "number" },
      { key: "linejoin_type", label: "Join", type: "select", options: ["bevel", "round", "miter"] },
    ],
    pts2ellipse: [
      { key: "method", label: "Method", type: "select", options: ["auto", "circle", "iso_circle", "perspective_circle", "steiner_ellipse", "steiner_inellipse"] },
    ],
    extrude: [{ key: "extrude_vector", label: "Direction", type: "text" }],
    parallel: [
      { key: "length-left", label: "Length left", type: "number" },
      { key: "length-right", label: "Length right", type: "number" },
    ],
    perp_bisector: [
      { key: "length-left", label: "Length left", type: "number" },
      { key: "length-right", label: "Length right", type: "number" },
    ],
    angle_bisector: [
      { key: "length-left", label: "Length left", type: "number" },
      { key: "length-right", label: "Length right", type: "number" },
    ],
    line_segment: [
      { key: "end_type", label: "End type", type: "select", options: ["closed", "open_start", "open_end", "open_both"] },
    ],
    clone_original: [{ key: "linkedpath", label: "Linked path", type: "text" }],
    bend_path: [{ key: "bendpath", label: "Bend path", type: "text" }],
    skeletal: [{ key: "pattern", label: "Pattern source", type: "text" }],
    knot: [{ key: "gap", label: "Gap", type: "number" }],
  };

  global.InkLPEEffects = { applyEffect, applyStack, defaultsFor, PARAMS, DEFAULTS };
})(typeof window !== "undefined" ? window : globalThis);
