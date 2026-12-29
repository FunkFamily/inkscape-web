/* SPDX-License-Identifier: GPL-3.0-or-later
 * Shape geometry matching desktop Inkscape.
 * Star, spiral, arc, and 3D-box math follows Inkscape
 * src/object/sp-star.cpp, sp-spiral.cpp, sp-ellipse.cpp, box3d.cpp,
 * and src/context-fns.cpp snap_rectangular_box.
 */
(function (global) {
  const PI = Math.PI;
  const GOLDEN = 1.6180339887498948482;
  const MID_1_GOLDEN = (1 + GOLDEN) / 2;
  const MID_GOLDEN_2 = (GOLDEN + 2) / 2;

  function fmt(n) {
    if (!Number.isFinite(n)) return "0";
    let s = n.toFixed(6);
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s === "-0" ? "0" : s;
  }

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function rectBox(center, pt, mods) {
    const confine = !!mods.ctrl;
    const offCenter = !!mods.shift;
    const rectEdge = !!mods.alt;
    let p0;
    let p1;
    if (confine) {
      let dx = pt.x - center.x;
      let dy = pt.y - center.y;
      if (!rectEdge) {
        if (Math.abs(dx) > Math.abs(dy) && dy !== 0) {
          const ratio = dx / dy;
          const ratioabs = Math.abs(ratio);
          const sign = ratio < 0 ? -1 : 1;
          if (MID_1_GOLDEN < ratioabs && ratioabs < MID_GOLDEN_2) dx = sign * GOLDEN * dy;
          else dx = Math.floor(ratio + 0.5) * dy;
        } else if (dx !== 0) {
          const ratio = dy / dx;
          const ratioabs = Math.abs(ratio);
          const sign = ratio < 0 ? -1 : 1;
          if (MID_1_GOLDEN < ratioabs && ratioabs < MID_GOLDEN_2) dy = sign * GOLDEN * dx;
          else dy = Math.floor(dy / dx + 0.5) * dx;
        }
      } else if (dx !== 0) {
        const ratio = dy / dx;
        const sign = ratio < 0 ? -1 : 1;
        if (Math.abs(dx) > Math.abs(dy) && dy !== 0) dy = sign * dx;
        else dx = sign * dy;
      }
      p1 = { x: center.x + dx, y: center.y + dy };
      p0 = offCenter ? { x: center.x - dx, y: center.y - dy } : { x: center.x, y: center.y };
    } else if (offCenter) {
      p1 = { x: pt.x, y: pt.y };
      p0 = { x: 2 * center.x - pt.x, y: 2 * center.y - pt.y };
    } else {
      p0 = { x: center.x, y: center.y };
      p1 = { x: pt.x, y: pt.y };
    }
    const x = Math.min(p0.x, p1.x);
    const y = Math.min(p0.y, p1.y);
    return { x, y, w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y), p0, p1 };
  }

  function ellipseBox(center, pt, mods) {
    let box = rectBox(center, pt, { ctrl: mods.ctrl, shift: mods.shift, alt: false });
    if (mods.alt) {
      const dir = { x: box.w / 2, y: box.h / 2 };
      const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
      if (!mods.ctrl) {
        if (Math.abs(dir.x) > 1e-6 && Math.abs(dir.y) > 1e-6) {
          const newDir = { x: (pt.x - c.x) * (dir.y / dir.x), y: pt.y - c.y };
          const lambda = Math.hypot(newDir.x, newDir.y) / dir.y;
          const d = { x: lambda * dir.x, y: lambda * dir.y };
          box = {
            x: c.x - Math.abs(d.x),
            y: c.y - Math.abs(d.y),
            w: Math.abs(d.x) * 2,
            h: Math.abs(d.y) * 2,
          };
        }
      } else {
        const r = mods.shift
          ? { x: 2 * center.x - pt.x, y: 2 * center.y - pt.y, x2: pt.x, y2: pt.y }
          : { x: center.x, y: center.y, x2: pt.x, y2: pt.y };
        const cc = { x: (r.x + r.x2) / 2, y: (r.y + r.y2) / 2 };
        const half = Math.hypot((r.x2 - r.x) / 2, (r.y2 - r.y) / 2);
        box = { x: cc.x - half, y: cc.y - half, w: half * 2, h: half * 2 };
      }
    }
    return box;
  }

  function starXY(star, knot, index, randomized) {
    const darg = (2 * PI) / star.sides;
    const arg = (knot === 1 ? star.arg1 : star.arg2) + index * darg;
    const r = knot === 1 ? star.r1 : star.r2;
    const xy = { x: r * Math.cos(arg) + star.cx, y: r * Math.sin(arg) + star.cy };
    if (!randomized || !star.randomized) return xy;
    const seed = pointUniqueInt(xy);
    const range = 2 * Math.max(star.r1, star.r2);
    return {
      x: xy.x + star.randomized * range * rnd(seed, 1),
      y: xy.y + star.randomized * range * rnd(seed, 2),
    };
  }

  function pointUniqueInt(o) {
    const x = Math.floor(o.x * 64) % 1024 + Math.floor(o.x * 1024) % 64;
    const y = Math.floor(o.y * 64) % 1024 + Math.floor(o.y * 1024) % 64;
    return ((65536 * x + y) >>> 0);
  }

  function lcgNext(prev) {
    return (Math.imul(69069, prev) + 1) >>> 0;
  }

  function rnd(seed, steps) {
    let lcg = seed >>> 0;
    for (let i = 0; i < steps; i++) lcg = lcgNext(lcg);
    return lcg / 4294967296 - 0.5;
  }

  function rot90Rel(o, n) {
    const dx = n.x - o.x;
    const dy = n.y - o.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: -dy / len, y: dx / len };
  }

  function starCurvePoint(star, knot, index, previ) {
    const o = starXY(star, knot, index, false);
    const pi = index > 0 ? index - 1 : star.sides - 1;
    const ni = index < star.sides - 1 ? index + 1 : 0;
    const other = knot === 2 ? 1 : 2;
    const prev = star.flatsided
      ? starXY(star, knot, pi, false)
      : starXY(star, other, knot === 2 ? index : pi, false);
    const next = star.flatsided
      ? starXY(star, knot, ni, false)
      : starXY(star, other, knot === 1 ? index : ni, false);
    const mid = { x: 0.5 * (prev.x + next.x), y: 0.5 * (prev.y + next.y) };
    const rel = rot90Rel(mid, next);
    const biss = { x: mid.x + 100000 * rel.x, y: mid.y + 100000 * rel.y };
    const prevLen = dist(prev, o);
    const nextLen = dist(next, o);
    const rot = rot90Rel(o, biss);
    let ret;
    if (previ) ret = { x: star.rounded * prevLen * rot.x, y: star.rounded * prevLen * rot.y };
    else ret = { x: star.rounded * nextLen * -1 * rot.x, y: star.rounded * nextLen * -1 * rot.y };
    if (!star.randomized) return { x: o.x + ret.x, y: o.y + ret.y };
    const seed = pointUniqueInt(o);
    const ang = star.randomized * PI * rnd(seed, 3);
    const cs = Math.cos(ang);
    const sn = Math.sin(ang);
    const rx = ret.x * cs - ret.y * sn;
    const ry = ret.x * sn + ret.y * cs;
    const scale = 1 + star.randomized * rnd(seed, 4);
    const orand = starXY(star, knot, index, true);
    return { x: orand.x + rx * scale, y: orand.y + ry * scale };
  }

  function starPath(star) {
    const sides = Math.max(star.flatsided ? 3 : 2, star.sides | 0);
    const s = Object.assign({}, star, { sides });
    const notRounded = Math.abs(s.rounded || 0) < 1e-4;
    const p = (knot, i) => starXY(s, knot, i, true);
    let d = "M " + fmt(p(1, 0).x) + " " + fmt(p(1, 0).y);
    const line = (pt) => { d += " L " + fmt(pt.x) + " " + fmt(pt.y); };
    const curve = (a, b, c) => {
      d += " C " + fmt(a.x) + " " + fmt(a.y) + " " + fmt(b.x) + " " + fmt(b.y) + " " + fmt(c.x) + " " + fmt(c.y);
    };
    if (!s.flatsided) {
      if (notRounded) line(p(2, 0));
      else curve(starCurvePoint(s, 1, 0, false), starCurvePoint(s, 2, 0, true), p(2, 0));
    }
    for (let i = 1; i < sides; i++) {
      if (notRounded) line(p(1, i));
      else if (!s.flatsided) curve(starCurvePoint(s, 2, i - 1, false), starCurvePoint(s, 1, i, true), p(1, i));
      else curve(starCurvePoint(s, 1, i - 1, false), starCurvePoint(s, 1, i, true), p(1, i));
      if (!s.flatsided) {
        if (notRounded) line(p(2, i));
        else curve(starCurvePoint(s, 1, i, false), starCurvePoint(s, 2, i, true), p(2, i));
      }
    }
    if (!notRounded) {
      if (!s.flatsided) curve(starCurvePoint(s, 2, sides - 1, false), starCurvePoint(s, 1, 0, true), p(1, 0));
      else curve(starCurvePoint(s, 1, sides - 1, false), starCurvePoint(s, 1, 0, true), p(1, 0));
    }
    return d + " Z";
  }

  function makeStar(opts) {
    const sides = Math.max(opts.flatsided ? 3 : 2, opts.sides || 5);
    const r1 = Math.max(opts.r1 || 0, 0.001);
    const flatsided = !!opts.flatsided;
    const r2 = flatsided ? Math.max(0, Math.min(r1, r1 * Math.cos(PI / sides))) : Math.max(0, Math.min(opts.r2 == null ? r1 * 0.5 : opts.r2, r1));
    const arg1 = opts.arg1 == null ? -PI / 2 : opts.arg1;
    return {
      cx: opts.cx, cy: opts.cy, r1, r2, sides, flatsided,
      arg1, arg2: opts.arg2 == null ? arg1 + PI / sides : opts.arg2,
      rounded: opts.rounded || 0, randomized: opts.randomized || 0,
    };
  }

  function arcPath(arc) {
    const cx = arc.cx, cy = arc.cy, rx = Math.abs(arc.rx), ry = Math.abs(arc.ry);
    if (rx <= 1e-12 || ry <= 1e-12) return "";
    let start = arc.start || 0;
    let end = arc.end == null ? 2 * PI : arc.end;
    const slice = isSlice(start, end);
    if (!slice) {
      start = 0;
      end = 2 * PI;
    }
    let incr = end - start;
    if (incr < 0) incr += 2 * PI;
    let numsegs = 1 + Math.floor(incr * 2 / PI);
    if (numsegs > 4) numsegs = 4;
    incr = incr / numsegs;
    const pt = (a) => ({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    let d = "M " + fmt(pt(start).x) + " " + fmt(pt(start).y);
    for (let seg = 0; seg < numsegs; seg++) {
      const a1 = start + (seg + 1) * incr;
      const large = incr > PI ? 1 : 0;
      const p1 = pt(a1);
      d += " A " + fmt(rx) + " " + fmt(ry) + " 0 " + large + " 1 " + fmt(p1.x) + " " + fmt(p1.y);
    }
    const kind = arc.arcType || "slice";
    if (slice && kind === "slice") d += " L " + fmt(cx) + " " + fmt(cy);
    if (!slice || kind !== "arc") d += " Z";
    return d;
  }

  function isSlice(start, end) {
    let ext = end - start;
    while (ext < 0) ext += 2 * PI;
    while (ext >= 2 * PI) ext -= 2 * PI;
    return !(Math.abs(ext) < 1e-9 || Math.abs(ext - 2 * PI) < 1e-9);
  }

  function spiralXY(sp, t) {
    const rad = sp.rad * Math.pow(t, sp.exp);
    const arg = 2 * PI * sp.revo * t + sp.arg;
    return { x: rad * Math.cos(arg) + sp.cx, y: rad * Math.sin(arg) + sp.cy };
  }

  function spiralPreview(sp) {
    const n = Math.max(24, Math.round(Math.abs(sp.revo) * 32));
    let d = "";
    for (let i = 0; i <= n; i++) {
      const t = sp.t0 + (1 - sp.t0) * (i / n);
      const p = spiralXY(sp, t);
      d += (i === 0 ? "M " : " L ") + fmt(p.x) + " " + fmt(p.y);
    }
    return d;
  }

  function defaultPerspective(width, height) {
    return {
      vpx: [0, height / 2, 1],
      vpy: [0, 1000, 0],
      vpz: [width, height / 2, 1],
      origin: [width / 2, height / 3, 1],
    };
  }

  function perspMatrix(persp) {
    return [persp.vpx, persp.vpy, persp.vpz, persp.origin];
  }

  function imagePt(cols, p) {
    const x = cols[0][0] * p[0] + cols[1][0] * p[1] + cols[2][0] * p[2] + cols[3][0] * p[3];
    const y = cols[0][1] * p[0] + cols[1][1] * p[1] + cols[2][1] * p[2] + cols[3][1] * p[3];
    const w = cols[0][2] * p[0] + cols[1][2] * p[1] + cols[2][2] * p[2] + cols[3][2] * p[3];
    if (Math.abs(w) < 1e-12) return { x: Infinity, y: Infinity };
    return { x: x / w, y: y / w };
  }

  function svgFromDoc(pt, height) {
    return { x: pt.x, y: height - pt.y };
  }

  function docFromSvg(pt, height) {
    return { x: pt.x, y: height - pt.y };
  }

  function solve3(A, b) {
    const m = A.map((row, i) => row.concat([b[i]]));
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
      if (Math.abs(m[piv][col]) < 1e-14) return null;
      if (piv !== col) { const tmp = m[col]; m[col] = m[piv]; m[piv] = tmp; }
      const div = m[col][col];
      for (let c = col; c < 4; c++) m[col][c] /= div;
      for (let r = 0; r < 3; r++) {
        if (r === col) continue;
        const f = m[r][col];
        for (let c = col; c < 4; c++) m[r][c] -= f * m[col][c];
      }
    }
    return [m[0][3], m[1][3], m[2][3]];
  }

  function preimage(cols, svgPt, coord, axis, height) {
    const pt = docFromSvg(svgPt, height);
    const tmat = [
      [cols[0][0], cols[1][0], cols[2][0], cols[3][0]],
      [cols[0][1], cols[1][1], cols[2][1], cols[3][1]],
      [cols[0][2], cols[1][2], cols[2][2], cols[3][2]],
    ];
    const known = axis;
    const free = [0, 1, 2, 3].filter((i) => i !== known);
    const A = [[], [], []];
    const rhs = [pt.x, pt.y, 1];
    // Homogeneous: tmat * X = w_scale * (pt.x, pt.y, 1), with X[known] = coord.
    // Use affine constraint X[3] free unless known is W.
    // Inkscape solves tmat x = (pt.x, pt.y, 1) with one coordinate fixed.
    for (let r = 0; r < 3; r++) {
      rhs[r] = (r === 0 ? pt.x : r === 1 ? pt.y : 1) - tmat[r][known] * coord;
      for (let c = 0; c < 3; c++) A[r][c] = tmat[r][free[c]];
    }
    const sol = solve3(A, rhs);
    if (!sol) return [0, 0, 0, 1];
    const out = [0, 0, 0, 0];
    out[known] = coord;
    free.forEach((idx, i) => { out[idx] = sol[i]; });
    return normalize4(out);
  }

  function normalize4(p) {
    if (Math.abs(p[3]) < 1e-12 || p[3] === 1) return p.slice();
    return [p[0] / p[3], p[1] / p[3], p[2] / p[3], 1];
  }

  function boxCorners(box, persp, height) {
    const cols = perspMatrix(persp);
    const c0 = normalize4(box.corner0);
    const c7 = normalize4(box.corner7);
    const corners = [];
    for (let id = 0; id < 8; id++) {
      const p = [
        id & 1 ? c7[0] : c0[0],
        id & 2 ? c7[1] : c0[1],
        id & 4 ? c7[2] : c0[2],
        1,
      ];
      corners.push(svgFromDoc(imagePt(cols, p), height));
    }
    return corners;
  }

  const FACE_TYPES = [6, 5, 3, 14, 13, 11];

  function faceCorners(type) {
    const rear = type & 8;
    const plane = type & 7;
    let dir1, dir2, orth;
    if (plane === 3) { dir1 = 1; dir2 = 2; orth = 4; }
    else if (plane === 5) { dir1 = 1; dir2 = 4; orth = 2; }
    else { dir1 = 2; dir2 = 4; orth = 1; }
    const c0 = rear ? orth : 0;
    return [c0, c0 ^ dir1, c0 ^ dir1 ^ dir2, c0 ^ dir2];
  }

  function facePath(corners, type) {
    const ids = faceCorners(type);
    const pts = ids.map((i) => corners[i]);
    return "M " + pts.map((p) => fmt(p.x) + " " + fmt(p.y)).join(" L ") + " Z";
  }

  function boxFaces(box, persp, height) {
    const corners = boxCorners(box, persp, height);
    return FACE_TYPES.map((type) => ({ type, d: facePath(corners, type), corners: faceCorners(type).map((i) => corners[i]) }));
  }

  function coordString(p) {
    return p.map((n) => fmt(n)).join(" : ");
  }

  function parseCoord(str, n) {
    const parts = String(str || "").split(":").map((s) => Number(s.trim()));
    while (parts.length < n) parts.push(parts.length === n - 1 ? 1 : 0);
    return parts.slice(0, n);
  }

  const api = {
    fmt, rectBox, ellipseBox, starPath, makeStar, starXY, arcPath, isSlice,
    spiralXY, spiralPreview, defaultPerspective, perspMatrix, imagePt,
    svgFromDoc, docFromSvg, preimage, normalize4, boxCorners, boxFaces,
    FACE_TYPES, coordString, parseCoord, GOLDEN,
  };
  global.InkShapeGeom = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
