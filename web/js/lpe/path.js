/* SPDX-License-Identifier: GPL-2.0-or-later
 * SVG path helpers for live path effects.
 * Geometry follows Inkscape / lib2geom conventions used by the LPE stack.
 */
(function (global) {
  const EPS = 1e-9;

  function fmt(n) {
    if (!Number.isFinite(n)) return "0";
    let s = (Math.round(n * 1e6) / 1e6).toString();
    if (s === "-0") s = "0";
    return s;
  }

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function add(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
  function mul(a, s) { return { x: a.x * s, y: a.y * s }; }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function cross(a, b) { return a.x * b.y - a.y * b.x; }
  function len(a) { return Math.hypot(a.x, a.y); }
  function unit(a) {
    const l = len(a) || 1;
    return { x: a.x / l, y: a.y / l };
  }
  function ccw(a) { return { x: -a.y, y: a.x }; }
  function lerp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
  function near(a, b, eps) { return dist(a, b) <= (eps == null ? 1e-6 : eps); }

  function tokenize(d) {
    const out = [];
    const re = /([MmZzLlHhVvCcSsQqTtAa])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;
    let m;
    while ((m = re.exec(d || ""))) out.push(m[1] || m[2]);
    return out;
  }

  function parsePath(d) {
    const tok = tokenize(d);
    const paths = [];
    let i = 0;
    let cx = 0, cy = 0, sx = 0, sy = 0;
    let lastC = null, lastQ = null;
    let cur = null;

    function startPath(x, y) {
      cur = { closed: false, segs: [{ t: "M", x, y }] };
      paths.push(cur);
      cx = sx = x; cy = sy = y;
      lastC = lastQ = null;
    }

    function num() { return Number(tok[i++]); }

    while (i < tok.length) {
      let cmd = tok[i++];
      if (!/[A-Za-z]/.test(cmd)) { i--; cmd = "L"; }
      const rel = cmd === cmd.toLowerCase();
      const c = cmd.toUpperCase();
      if (c === "Z") {
        if (cur) {
          cur.closed = true;
          cx = sx; cy = sy;
        }
        lastC = lastQ = null;
        continue;
      }
      if (c === "M") {
        let x = num(), y = num();
        if (rel) { x += cx; y += cy; }
        startPath(x, y);
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x2 = num(), y2 = num();
          if (rel) { x2 += cx; y2 += cy; }
          cur.segs.push({ t: "L", x: x2, y: y2 });
          cx = x2; cy = y2;
        }
        continue;
      }
      if (!cur) startPath(cx, cy);
      if (c === "L") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x = num(), y = num();
          if (rel) { x += cx; y += cy; }
          cur.segs.push({ t: "L", x, y });
          cx = x; cy = y;
        }
        lastC = lastQ = null;
      } else if (c === "H") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x = num();
          if (rel) x += cx;
          cur.segs.push({ t: "L", x, y: cy });
          cx = x;
        }
        lastC = lastQ = null;
      } else if (c === "V") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let y = num();
          if (rel) y += cy;
          cur.segs.push({ t: "L", x: cx, y });
          cy = y;
        }
        lastC = lastQ = null;
      } else if (c === "C") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
          if (rel) { x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy; }
          cur.segs.push({ t: "C", x1, y1, x2, y2, x, y });
          lastC = { x: x2, y: y2 }; lastQ = null;
          cx = x; cy = y;
        }
      } else if (c === "S") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x2 = num(), y2 = num(), x = num(), y = num();
          if (rel) { x2 += cx; y2 += cy; x += cx; y += cy; }
          const x1 = lastC ? 2 * cx - lastC.x : cx;
          const y1 = lastC ? 2 * cy - lastC.y : cy;
          cur.segs.push({ t: "C", x1, y1, x2, y2, x, y });
          lastC = { x: x2, y: y2 }; lastQ = null;
          cx = x; cy = y;
        }
      } else if (c === "Q") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x1 = num(), y1 = num(), x = num(), y = num();
          if (rel) { x1 += cx; y1 += cy; x += cx; y += cy; }
          cur.segs.push({ t: "Q", x1, y1, x, y });
          lastQ = { x: x1, y: y1 }; lastC = null;
          cx = x; cy = y;
        }
      } else if (c === "T") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let x = num(), y = num();
          if (rel) { x += cx; y += cy; }
          const x1 = lastQ ? 2 * cx - lastQ.x : cx;
          const y1 = lastQ ? 2 * cy - lastQ.y : cy;
          cur.segs.push({ t: "Q", x1, y1, x, y });
          lastQ = { x: x1, y: y1 }; lastC = null;
          cx = x; cy = y;
        }
      } else if (c === "A") {
        while (i < tok.length && !/[A-Za-z]/.test(tok[i])) {
          let rx = num(), ry = num(), rot = num(), large = num(), sweep = num(), x = num(), y = num();
          if (rel) { x += cx; y += cy; }
          cur.segs.push({ t: "A", rx, ry, rot, large: !!large, sweep: !!sweep, x, y, x0: cx, y0: cy });
          cx = x; cy = y;
          lastC = lastQ = null;
        }
      }
    }
    return paths.filter((p) => p.segs.length);
  }

  function writePath(paths) {
    const parts = [];
    (paths || []).forEach((p) => {
      p.segs.forEach((s, idx) => {
        if (s.t === "M") parts.push("M " + fmt(s.x) + "," + fmt(s.y));
        else if (s.t === "L") parts.push("L " + fmt(s.x) + "," + fmt(s.y));
        else if (s.t === "C") parts.push("C " + fmt(s.x1) + "," + fmt(s.y1) + " " + fmt(s.x2) + "," + fmt(s.y2) + " " + fmt(s.x) + "," + fmt(s.y));
        else if (s.t === "Q") parts.push("Q " + fmt(s.x1) + "," + fmt(s.y1) + " " + fmt(s.x) + "," + fmt(s.y));
        else if (s.t === "A") parts.push("A " + fmt(s.rx) + "," + fmt(s.ry) + " " + fmt(s.rot) + " " + (s.large ? 1 : 0) + " " + (s.sweep ? 1 : 0) + " " + fmt(s.x) + "," + fmt(s.y));
        if (idx === p.segs.length - 1 && p.closed) parts.push("Z");
      });
    });
    return parts.join(" ");
  }

  function cubicPoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  }

  function quadPoint(p0, p1, p2, t) {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }

  function arcToCubics(seg) {
    // Convert SVG arc to cubic beziers (endpoint parameterization).
    let rx = Math.abs(seg.rx), ry = Math.abs(seg.ry);
    const x0 = seg.x0, y0 = seg.y0, x1 = seg.x, y1 = seg.y;
    if (rx < EPS || ry < EPS || (near({ x: x0, y: y0 }, { x: x1, y: y1 }))) {
      return [{ t: "L", x: x1, y: y1 }];
    }
    const phi = (seg.rot || 0) * Math.PI / 180;
    const cos = Math.cos(phi), sin = Math.sin(phi);
    const dx = (x0 - x1) / 2, dy = (y0 - y1) / 2;
    const x1p = cos * dx + sin * dy;
    const y1p = -sin * dx + cos * dy;
    let rxs = rx * rx, rys = ry * ry;
    const lam = (x1p * x1p) / rxs + (y1p * y1p) / rys;
    if (lam > 1) {
      const s = Math.sqrt(lam);
      rx *= s; ry *= s; rxs = rx * rx; rys = ry * ry;
    }
    const sign = seg.large === seg.sweep ? -1 : 1;
    const num = rxs * rys - rxs * y1p * y1p - rys * x1p * x1p;
    const den = rxs * y1p * y1p + rys * x1p * x1p;
    const coef = sign * Math.sqrt(Math.max(0, num / den));
    const cxp = coef * (rx * y1p) / ry;
    const cyp = coef * -(ry * x1p) / rx;
    const cx = cos * cxp - sin * cyp + (x0 + x1) / 2;
    const cy = sin * cxp + cos * cyp + (y0 + y1) / 2;
    function angle(ux, uy, vx, vy) {
      const d = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
      let a = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / d)));
      if (ux * vy - uy * vx < 0) a = -a;
      return a;
    }
    let theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dtheta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!seg.sweep && dtheta > 0) dtheta -= 2 * Math.PI;
    if (seg.sweep && dtheta < 0) dtheta += 2 * Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(dtheta) / (Math.PI / 2)));
    const delta = dtheta / n;
    const t = (4 / 3) * Math.tan(delta / 4);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a1 = theta1 + i * delta;
      const a2 = a1 + delta;
      const cos1 = Math.cos(a1), sin1 = Math.sin(a1);
      const cos2 = Math.cos(a2), sin2 = Math.sin(a2);
      const p1 = { x: rx * cos1, y: ry * sin1 };
      const p2 = { x: rx * cos2, y: ry * sin2 };
      const q1 = { x: p1.x - t * rx * sin1, y: p1.y + t * ry * cos1 };
      const q2 = { x: p2.x + t * rx * sin2, y: p2.y - t * ry * cos2 };
      function map(p) {
        return { x: cos * p.x - sin * p.y + cx, y: sin * p.x + cos * p.y + cy };
      }
      const c1 = map(q1), c2 = map(q2), e = map(p2);
      out.push({ t: "C", x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: e.x, y: e.y });
    }
    return out;
  }

  function toCubics(paths) {
    return (paths || []).map((p) => {
      const segs = [];
      let prev = null;
      p.segs.forEach((s) => {
        if (s.t === "M") {
          segs.push({ t: "M", x: s.x, y: s.y });
          prev = { x: s.x, y: s.y };
        } else if (s.t === "L") {
          segs.push({ t: "L", x: s.x, y: s.y });
          prev = { x: s.x, y: s.y };
        } else if (s.t === "C") {
          segs.push(s);
          prev = { x: s.x, y: s.y };
        } else if (s.t === "Q") {
          const p0 = prev;
          const c1 = { x: p0.x + 2 / 3 * (s.x1 - p0.x), y: p0.y + 2 / 3 * (s.y1 - p0.y) };
          const c2 = { x: s.x + 2 / 3 * (s.x1 - s.x), y: s.y + 2 / 3 * (s.y1 - s.y) };
          segs.push({ t: "C", x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: s.x, y: s.y });
          prev = { x: s.x, y: s.y };
        } else if (s.t === "A") {
          arcToCubics(s).forEach((c) => segs.push(c));
          prev = { x: s.x, y: s.y };
        }
      });
      if (p.closed && prev && !near(prev, { x: p.segs[0].x, y: p.segs[0].y })) {
        segs.push({ t: "L", x: p.segs[0].x, y: p.segs[0].y });
      }
      return { closed: p.closed, segs };
    });
  }

  function nodesOf(path) {
    const pts = [];
    path.segs.forEach((s) => {
      if (s.t === "M" || s.t === "L" || s.t === "C" || s.t === "Q" || s.t === "A") {
        pts.push({ x: s.x, y: s.y });
      }
    });
    return pts;
  }

  function startOf(path) {
    const m = path.segs[0];
    return { x: m.x, y: m.y };
  }

  function endOf(path) {
    if (path.closed) return startOf(path);
    const s = path.segs[path.segs.length - 1];
    return { x: s.x, y: s.y };
  }

  function sampleSeg(prev, s, steps) {
    const pts = [];
    const n = Math.max(2, steps || 16);
    if (s.t === "L") {
      for (let i = 1; i <= n; i++) pts.push(lerp(prev, { x: s.x, y: s.y }, i / n));
    } else if (s.t === "C") {
      for (let i = 1; i <= n; i++) pts.push(cubicPoint(prev, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }, { x: s.x, y: s.y }, i / n));
    } else if (s.t === "Q") {
      for (let i = 1; i <= n; i++) pts.push(quadPoint(prev, { x: s.x1, y: s.y1 }, { x: s.x, y: s.y }, i / n));
    } else if (s.t === "A") {
      const cubics = arcToCubics(s);
      let p = prev;
      cubics.forEach((c) => {
        for (let i = 1; i <= n; i++) pts.push(cubicPoint(p, { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }, { x: c.x, y: c.y }, i / n));
        p = { x: c.x, y: c.y };
      });
    }
    return pts;
  }

  function flatten(paths, steps) {
    return (paths || []).map((p) => {
      const pts = [];
      let prev = null;
      p.segs.forEach((s) => {
        if (s.t === "M") {
          prev = { x: s.x, y: s.y };
          pts.push(prev);
        } else {
          sampleSeg(prev, s, steps).forEach((q) => pts.push(q));
          prev = { x: s.x, y: s.y };
        }
      });
      return { closed: p.closed, pts };
    });
  }

  function polylinePath(pts, closed) {
    if (!pts.length) return { closed: !!closed, segs: [] };
    const segs = [{ t: "M", x: pts[0].x, y: pts[0].y }];
    for (let i = 1; i < pts.length; i++) segs.push({ t: "L", x: pts[i].x, y: pts[i].y });
    return { closed: !!closed, segs };
  }

  function bounds(paths) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    flatten(paths, 12).forEach((p) => {
      p.pts.forEach((q) => {
        x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y);
        x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
      });
    });
    if (!Number.isFinite(x0)) return null;
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  function transformPaths(paths, fn) {
    return paths.map((p) => ({
      closed: p.closed,
      segs: p.segs.map((s) => {
        const o = { t: s.t };
        if (s.t === "M" || s.t === "L") {
          const q = fn({ x: s.x, y: s.y });
          o.x = q.x; o.y = q.y;
        } else if (s.t === "C") {
          const a = fn({ x: s.x1, y: s.y1 });
          const b = fn({ x: s.x2, y: s.y2 });
          const c = fn({ x: s.x, y: s.y });
          o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y; o.x = c.x; o.y = c.y;
        } else if (s.t === "Q") {
          const a = fn({ x: s.x1, y: s.y1 });
          const c = fn({ x: s.x, y: s.y });
          o.x1 = a.x; o.y1 = a.y; o.x = c.x; o.y = c.y;
        } else if (s.t === "A") {
          const c = fn({ x: s.x, y: s.y });
          o.rx = s.rx; o.ry = s.ry; o.rot = s.rot; o.large = s.large; o.sweep = s.sweep;
          o.x = c.x; o.y = c.y; o.x0 = s.x0; o.y0 = s.y0;
        }
        return o;
      }),
    }));
  }

  function translate(paths, dx, dy) {
    return transformPaths(paths, (p) => ({ x: p.x + dx, y: p.y + dy }));
  }

  function rotateAround(paths, origin, deg) {
    const a = deg * Math.PI / 180;
    const c = Math.cos(a), s = Math.sin(a);
    return transformPaths(paths, (p) => {
      const x = p.x - origin.x, y = p.y - origin.y;
      return { x: origin.x + c * x - s * y, y: origin.y + s * x + c * y };
    });
  }

  function reflect(paths, a, b) {
    const d = sub(b, a);
    const L = len(d) || 1;
    const ux = d.x / L, uy = d.y / L;
    return transformPaths(paths, (p) => {
      const vx = p.x - a.x, vy = p.y - a.y;
      const proj = vx * ux + vy * uy;
      const rx = 2 * proj * ux - vx;
      const ry = 2 * proj * uy - vy;
      return { x: a.x + rx, y: a.y + ry };
    });
  }

  function pathLength(path, steps) {
    const flat = flatten([path], steps || 24)[0];
    let L = 0;
    for (let i = 1; i < flat.pts.length; i++) L += dist(flat.pts[i - 1], flat.pts[i]);
    if (path.closed && flat.pts.length) L += dist(flat.pts[flat.pts.length - 1], flat.pts[0]);
    return L;
  }

  function pointAtLength(path, target, steps) {
    const flat = flatten([path], steps || 24)[0];
    const pts = flat.pts.slice();
    if (path.closed && pts.length) pts.push(pts[0]);
    if (!pts.length) return { x: 0, y: 0 };
    if (target <= 0) return pts[0];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = dist(pts[i - 1], pts[i]);
      if (acc + d >= target) {
        const t = d < EPS ? 0 : (target - acc) / d;
        return lerp(pts[i - 1], pts[i], t);
      }
      acc += d;
    }
    return pts[pts.length - 1];
  }

  function tangentAtLength(path, target) {
    const a = pointAtLength(path, Math.max(0, target - 0.5));
    const b = pointAtLength(path, target + 0.5);
    return unit(sub(b, a));
  }

  function samplePath(paths, count) {
    const pts = [];
    const flats = flatten(paths, 20);
    const lengths = flats.map((p) => {
      let L = 0;
      for (let i = 1; i < p.pts.length; i++) L += dist(p.pts[i - 1], p.pts[i]);
      if (p.closed && p.pts.length) L += dist(p.pts[p.pts.length - 1], p.pts[0]);
      return L;
    });
    const total = lengths.reduce((a, b) => a + b, 0) || 1;
    flats.forEach((p, pi) => {
      const n = Math.max(2, Math.round(count * (lengths[pi] / total)));
      const dummy = { closed: p.closed, segs: polylinePath(p.pts, p.closed).segs };
      for (let i = 0; i < n; i++) pts.push(pointAtLength(dummy, (lengths[pi] * i) / Math.max(1, n - 1)));
    });
    return pts;
  }

  function circlePath(c, r) {
    const k = 0.5522847498307936 * r;
    return {
      closed: true,
      segs: [
        { t: "M", x: c.x + r, y: c.y },
        { t: "C", x1: c.x + r, y1: c.y + k, x2: c.x + k, y2: c.y + r, x: c.x, y: c.y + r },
        { t: "C", x1: c.x - k, y1: c.y + r, x2: c.x - r, y2: c.y + k, x: c.x - r, y: c.y },
        { t: "C", x1: c.x - r, y1: c.y - k, x2: c.x - k, y2: c.y - r, x: c.x, y: c.y - r },
        { t: "C", x1: c.x + k, y1: c.y - r, x2: c.x + r, y2: c.y - k, x: c.x + r, y: c.y },
      ],
    };
  }

  function ellipsePath(c, rx, ry, rotDeg) {
    const path = circlePath({ x: 0, y: 0 }, 1);
    const a = (rotDeg || 0) * Math.PI / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    return transformPaths([path], (p) => {
      const x = p.x * rx, y = p.y * ry;
      return { x: c.x + cos * x - sin * y, y: c.y + sin * x + cos * y };
    })[0];
  }

  function rectPath(b) {
    return {
      closed: true,
      segs: [
        { t: "M", x: b.x0, y: b.y0 },
        { t: "L", x: b.x1, y: b.y0 },
        { t: "L", x: b.x1, y: b.y1 },
        { t: "L", x: b.x0, y: b.y1 },
      ],
    };
  }

  global.InkLPEPath = {
    EPS, fmt, dist, add, sub, mul, dot, cross, len, unit, ccw, lerp, near,
    parsePath, writePath, toCubics, nodesOf, startOf, endOf, flatten, polylinePath,
    bounds, transformPaths, translate, rotateAround, reflect, pathLength, pointAtLength,
    tangentAtLength, samplePath, circlePath, ellipsePath, rectPath, cubicPoint,
  };
})(typeof window !== "undefined" ? window : globalThis);
