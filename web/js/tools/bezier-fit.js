/* SPDX-License-Identifier: LGPL-2.1-only OR MPL-1.1
 * Bezier fitting used by Inkscape's pencil and calligraphy tools.
 * Port of lib2geom bezier-utils.cpp (Schneider, Graphics Gems 1990;
 * Kaplinski; Moulder). Kept under the lib2geom license.
 */
(function (global) {
  function P(x, y) { return { x: x, y: y }; }
  function add(a, b) { return P(a.x + b.x, a.y + b.y); }
  function sub(a, b) { return P(a.x - b.x, a.y - b.y); }
  function mul(a, s) { return P(a.x * s, a.y * s); }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function lensq(p) { return dot(p, p); }
  function isZero(p) { return p.x === 0 && p.y === 0; }
  function unit(p) {
    const L = Math.hypot(p.x, p.y);
    return L ? P(p.x / L, p.y / L) : P(0, 0);
  }
  function rot90(p) { return P(-p.y, p.x); }
  function eq(a, b) { return a.x === b.x && a.y === b.y; }

  function B0(u) { const s = 1 - u; return s * s * s; }
  function B1(u) { const s = 1 - u; return 3 * u * s * s; }
  function B2(u) { const s = 1 - u; return 3 * u * u * s; }
  function B3(u) { return u * u * u; }

  function bezierPt(degree, V, t) {
    const pascal = [[1, 0, 0, 0], [1, 1, 0, 0], [1, 2, 1, 0], [1, 3, 3, 1]];
    const s = 1 - t;
    const spow = [1, s, 0, 0];
    const tpow = [1, t, 0, 0];
    for (let i = 1; i < degree; i++) {
      spow[i + 1] = spow[i] * s;
      tpow[i + 1] = tpow[i] * t;
    }
    let ret = mul(V[0], spow[degree]);
    for (let i = 1; i <= degree; i++) {
      ret = add(ret, mul(V[i], pascal[degree][i] * spow[degree - i] * tpow[i]));
    }
    return ret;
  }

  function leftTangentSimple(d, len) {
    return unit(sub(d[1], d[0]));
  }
  function rightTangentSimple(d, len) {
    return unit(sub(d[len - 2], d[len - 1]));
  }
  function leftTangent(d, len, toleranceSq) {
    for (let i = 1; ; i++) {
      const t = sub(d[i], d[0]);
      const distsq = dot(t, t);
      if (toleranceSq < distsq) return unit(t);
      if (i === len - 1) return distsq === 0 ? leftTangentSimple(d, len) : unit(t);
    }
  }
  function rightTangent(d, len, toleranceSq) {
    const last = len - 1;
    for (let i = last - 1; ; i--) {
      const t = sub(d[i], d[last]);
      const distsq = dot(t, t);
      if (toleranceSq < distsq) return unit(t);
      if (i === 0) return distsq === 0 ? rightTangentSimple(d, len) : unit(t);
    }
  }
  function centerTangent(d, center) {
    let ret;
    if (eq(d[center + 1], d[center - 1])) ret = rot90(sub(d[center], d[center - 1]));
    else ret = sub(d[center - 1], d[center + 1]);
    return unit(ret);
  }

  function chordLengthParameterize(d, len) {
    const u = new Array(len);
    u[0] = 0;
    for (let i = 1; i < len; i++) u[i] = u[i - 1] + dist(d[i], d[i - 1]);
    const tot = u[len - 1];
    if (tot !== 0 && Number.isFinite(tot)) {
      for (let i = 1; i < len; i++) u[i] /= tot;
    } else if (tot !== 0) {
      for (let i = 1; i < len; i++) u[i] = i / (len - 1);
    }
    if (u[len - 1] !== 1) u[len - 1] = 1;
    return u;
  }

  function estimateLengths(bezier, data, u, len, tHat1, tHat2) {
    const C = [[0, 0], [0, 0]];
    const X = [0, 0];
    bezier[0] = data[0];
    bezier[3] = data[len - 1];
    for (let i = 0; i < len; i++) {
      const b0 = B0(u[i]), b1 = B1(u[i]), b2 = B2(u[i]), b3 = B3(u[i]);
      const a1 = mul(tHat1, b1);
      const a2 = mul(tHat2, b2);
      C[0][0] += dot(a1, a1);
      C[0][1] += dot(a1, a2);
      C[1][0] = C[0][1];
      C[1][1] += dot(a2, a2);
      const shortfall = sub(data[i], add(mul(bezier[0], b0 + b1), mul(bezier[3], b2 + b3)));
      X[0] += dot(a1, shortfall);
      X[1] += dot(a2, shortfall);
    }
    let alphaL, alphaR;
    const detC = C[0][0] * C[1][1] - C[1][0] * C[0][1];
    if (detC !== 0) {
      alphaL = (X[0] * C[1][1] - X[1] * C[0][1]) / detC;
      alphaR = (C[0][0] * X[1] - C[0][1] * X[0]) / detC;
    } else {
      const c0 = C[0][0] + C[0][1];
      if (c0 !== 0) alphaL = alphaR = X[0] / c0;
      else {
        const c1 = C[1][0] + C[1][1];
        alphaL = alphaR = c1 !== 0 ? X[1] / c1 : 0;
      }
    }
    if (alphaL < 1.0e-6 || alphaR < 1.0e-6) {
      alphaL = alphaR = dist(data[0], data[len - 1]) / 3;
    }
    bezier[1] = add(bezier[0], mul(tHat1, alphaL));
    bezier[2] = add(bezier[3], mul(tHat2, alphaR));
  }

  function estimateBi(bezier, ei, data, u, len) {
    const oi = 3 - ei;
    const num = [0, 0];
    let den = 0;
    for (let i = 0; i < len; i++) {
      const ui = u[i];
      const b = [B0(ui), B1(ui), B2(ui), B3(ui)];
      num[0] += b[ei] * (b[0] * bezier[0].x + b[oi] * bezier[oi].x + b[3] * bezier[3].x - data[i].x);
      num[1] += b[ei] * (b[0] * bezier[0].y + b[oi] * bezier[oi].y + b[3] * bezier[3].y - data[i].y);
      den -= b[ei] * b[ei];
    }
    if (den !== 0) bezier[ei] = P(num[0] / den, num[1] / den);
    else bezier[ei] = mul(add(mul(bezier[0], oi), mul(bezier[3], ei)), 1 / 3);
  }

  function generateBezier(bezier, data, u, len, tHat1, tHat2, toleranceSq) {
    const est1 = isZero(tHat1);
    const est2 = isZero(tHat2);
    let estT1 = est1 ? leftTangent(data, len, toleranceSq) : tHat1;
    const estT2 = est2 ? rightTangent(data, len, toleranceSq) : tHat2;
    estimateLengths(bezier, data, u, len, estT1, estT2);
    if (est1) {
      estimateBi(bezier, 1, data, u, len);
      if (!eq(bezier[1], bezier[0])) estT1 = unit(sub(bezier[1], bezier[0]));
      estimateLengths(bezier, data, u, len, estT1, estT2);
    }
  }

  function newtonRaphson(Q, Pnt, u) {
    const Q1 = [mul(sub(Q[1], Q[0]), 3), mul(sub(Q[2], Q[1]), 3), mul(sub(Q[3], Q[2]), 3)];
    const Q2 = [mul(sub(Q1[1], Q1[0]), 2), mul(sub(Q1[2], Q1[1]), 2)];
    const Qu = bezierPt(3, Q, u);
    const Q1u = bezierPt(2, Q1, u);
    const Q2u = bezierPt(1, Q2, u);
    const diff = sub(Qu, Pnt);
    const numerator = dot(diff, Q1u);
    const denominator = dot(Q1u, Q1u) + dot(diff, Q2u);
    let improved;
    if (denominator > 0) improved = u - numerator / denominator;
    else if (numerator > 0) improved = u * 0.98 - 0.01;
    else if (numerator < 0) improved = 0.031 + u * 0.98;
    else improved = u;
    if (!Number.isFinite(improved)) improved = u;
    else if (improved < 0) improved = 0;
    else if (improved > 1) improved = 1;
    const diffLensq = lensq(diff);
    for (let proportion = 0.125; ; proportion += 0.125) {
      if (lensq(sub(bezierPt(3, Q, improved), Pnt)) > diffLensq) {
        if (proportion > 1) { improved = u; break; }
        improved = (1 - proportion) * improved + proportion * u;
      } else break;
    }
    return improved;
  }

  function reparameterize(d, len, u, bez) {
    for (let i = 1; i < len - 1; i++) u[i] = newtonRaphson(bez, d[i], u[i]);
  }

  function computeHook(a, b, u, bez, tolerance) {
    const mid = mul(add(a, b), 0.5);
    const p = bezierPt(3, bez, u);
    const d = dist(mid, p);
    if (d < tolerance) return 0;
    return d / (dist(a, b) + tolerance);
  }

  function computeMaxErrorRatio(d, u, len, bez, tolerance, split) {
    let maxDistsq = 0;
    let maxHook = 0;
    let snapEnd = 0;
    let prev = bez[0];
    for (let i = 1; i <= len - 1; i++) {
      const curr = bezierPt(3, bez, u[i]);
      const distsq = lensq(sub(curr, d[i]));
      if (distsq > maxDistsq) {
        maxDistsq = distsq;
        split.i = i;
      }
      const hook = computeHook(prev, curr, 0.5 * (u[i - 1] + u[i]), bez, tolerance);
      if (maxHook < hook) {
        maxHook = hook;
        snapEnd = i;
      }
      prev = curr;
    }
    const distRatio = Math.sqrt(maxDistsq) / tolerance;
    if (maxHook <= distRatio) return distRatio;
    split.i = snapEnd - 1;
    return -maxHook;
  }

  const UNCONSTRAINED = P(0, 0);

  function bezierFitCubicFull(data, len, tHat1, tHat2, error, maxBeziers) {
    if (len < 2) return { n: 0, pts: [] };
    if (len === 2) {
      const bezier = [data[0], null, null, data[1]];
      const d = dist(bezier[0], bezier[3]) / 3;
      if (!Number.isFinite(d)) {
        bezier[1] = bezier[0];
        bezier[2] = bezier[3];
      } else {
        bezier[1] = isZero(tHat1) ? mul(add(mul(bezier[0], 2), bezier[3]), 1 / 3) : add(bezier[0], mul(tHat1, d));
        bezier[2] = isZero(tHat2) ? mul(add(bezier[0], mul(bezier[3], 2)), 1 / 3) : add(bezier[3], mul(tHat2, d));
      }
      return { n: 1, pts: bezier };
    }
    const u = chordLengthParameterize(data, len);
    if (u[len - 1] === 0) return { n: 0, pts: [] };
    const bezier = [null, null, null, null];
    generateBezier(bezier, data, u, len, tHat1, tHat2, error);
    reparameterize(data, len, u, bezier);
    const tolerance = Math.sqrt(error + 1e-9);
    const split = { i: 0 };
    let maxErrorRatio = computeMaxErrorRatio(data, u, len, bezier, tolerance, split);
    if (Math.abs(maxErrorRatio) <= 1) return { n: 1, pts: bezier.slice() };
    if (maxErrorRatio >= 0 && maxErrorRatio <= 3) {
      for (let i = 0; i < 4; i++) {
        generateBezier(bezier, data, u, len, tHat1, tHat2, error);
        reparameterize(data, len, u, bezier);
        maxErrorRatio = computeMaxErrorRatio(data, u, len, bezier, tolerance, split);
        if (Math.abs(maxErrorRatio) <= 1) return { n: 1, pts: bezier.slice() };
      }
    }
    let isCorner = maxErrorRatio < 0;
    let splitPoint = split.i;
    if (isCorner) {
      if (splitPoint === 0) {
        if (isZero(tHat1)) splitPoint++;
        else return bezierFitCubicFull(data, len, UNCONSTRAINED, tHat2, error, maxBeziers);
      } else if (splitPoint === len - 1) {
        if (isZero(tHat2)) splitPoint--;
        else return bezierFitCubicFull(data, len, tHat1, UNCONSTRAINED, error, maxBeziers);
      }
    }
    if (maxBeziers > 1) {
      let recT1, recT2;
      if (isCorner) {
        if (!(splitPoint > 0 && splitPoint < len - 1)) return { n: -1, pts: [] };
        recT1 = recT2 = UNCONSTRAINED;
      } else {
        recT2 = centerTangent(data, splitPoint);
        recT1 = mul(recT2, -1);
      }
      const left = bezierFitCubicFull(data.slice(0, splitPoint + 1), splitPoint + 1, tHat1, recT2, error, maxBeziers - 1);
      if (left.n < 0) return left;
      const right = bezierFitCubicFull(data.slice(splitPoint), len - splitPoint, recT1, tHat2, error, maxBeziers - left.n);
      if (right.n < 0) return right;
      return { n: left.n + right.n, pts: left.pts.concat(right.pts) };
    }
    return { n: -1, pts: [] };
  }

  function uniquePoints(data) {
    const out = [];
    for (let i = 0; i < data.length; i++) {
      const p = data[i];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (!out.length || !eq(out[out.length - 1], p)) out.push(P(p.x, p.y));
    }
    return out;
  }

  function bezierFitCubicR(data, error, maxBeziers) {
    const uniqued = uniquePoints(data);
    if (uniqued.length < 2) return { n: 0, pts: [] };
    return bezierFitCubicFull(uniqued, uniqued.length, UNCONSTRAINED, UNCONSTRAINED, error, maxBeziers);
  }

  function bezierFitCubicFullTangents(data, tHat1, tHat2, error, maxBeziers) {
    const uniqued = uniquePoints(data);
    if (uniqued.length < 2) return { n: 0, pts: [] };
    return bezierFitCubicFull(uniqued, uniqued.length, tHat1 || UNCONSTRAINED, tHat2 || UNCONSTRAINED, error, maxBeziers);
  }

  function pathFromFit(fit) {
    if (!fit || fit.n <= 0) return "";
    const fmt = (n) => String(Math.round(n * 1e6) / 1e6);
    let d = "M " + fmt(fit.pts[0].x) + " " + fmt(fit.pts[0].y);
    for (let c = 0; c < fit.n; c++) {
      const b = fit.pts;
      d += " C " + fmt(b[4 * c + 1].x) + " " + fmt(b[4 * c + 1].y)
        + " " + fmt(b[4 * c + 2].x) + " " + fmt(b[4 * c + 2].y)
        + " " + fmt(b[4 * c + 3].x) + " " + fmt(b[4 * c + 3].y);
    }
    return d;
  }

  global.InkBezierFit = {
    bezierFitCubicR,
    bezierFitCubicFull: bezierFitCubicFullTangents,
    pathFromFit,
    bezierPt,
  };
})(window);
