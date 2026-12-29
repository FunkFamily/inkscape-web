/* SPDX-License-Identifier: GPL-2.0-or-later
 * Calligraphic tool modeled on Inkscape
 * src/ui/tools/calligraphic-tool.cpp and dynamic-base.cpp
 * (commit 4c39eccb3adaa568a8b535c4a522058c57405a65).
 */
(function (global) {
  const SAMPLING_SIZE = 8;
  const DYNA_EPSILON = 0.5e-6;
  const DYNA_EPSILON_START = 0.5e-2;
  const DYNA_VEL_START = 1e-5;
  const TOLERANCE_CALLIGRAPHIC = 0.1;

  function fmt(n) {
    return String(Math.round(n * 1e6) / 1e6);
  }
  function lerp(t, a, b) { return a + (b - a) * t; }
  function polar(angle) { return { x: Math.cos(angle), y: Math.sin(angle) }; }
  function rot90(p) { return { x: -p.y, y: p.x }; }
  function len(p) { return Math.hypot(p.x, p.y); }

  function create() {
    const prefs = {
      mass: 2,
      wiggle: 0,
      angle: 30,
      width: 15.118,
      thinning: 10,
      tremor: 0,
      flatness: -90,
      capRounding: 0,
      usepressure: true,
      absWidth: true,
      unit: "mm",
    };
    const dyn = {
      drawing: false,
      justStarted: false,
      cur: { x: 0, y: 0 },
      last: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      velMax: 0,
      acc: { x: 0, y: 0 },
      ang: { x: 0, y: 0 },
      npoints: 0,
      point1: [],
      point2: [],
      cal1: [],
      cal2: [],
      pressure: 1,
    };

    function widthPx() {
      // Inkscape 1.5 stores the default nib as 15.118. A horizontal stroke from
      // that build is about 15 px wide, so the stored value is used as px.
      if (prefs.absWidth) return prefs.width;
      return prefs.width;
    }

    function apply(p, zoom, viewSize) {
      const maxExtent = Math.max(viewSize.w, viewSize.h, 1);
      const n = { x: p.x / maxExtent, y: p.y / maxExtent };
      const mass = 0.01 * prefs.mass;
      const drag = Math.max(0, Math.min(1, 1 - 0.01 * prefs.wiggle));
      const massScaled = lerp(mass, 1, 160);
      const dragScaled = lerp(drag * drag, 0, 0.5);
      const force = { x: n.x - dyn.cur.x, y: n.y - dyn.cur.y };
      const forceLen = len(force);
      if (forceLen < DYNA_EPSILON || (dyn.velMax < DYNA_VEL_START && forceLen < DYNA_EPSILON_START)) return false;
      dyn.acc = { x: force.x / massScaled, y: force.y / massScaled };
      dyn.vel = { x: dyn.vel.x + dyn.acc.x, y: dyn.vel.y + dyn.acc.y };
      dyn.velMax = Math.max(dyn.velMax, len(dyn.vel));
      let a1 = (prefs.angle * Math.PI) / 180;
      const flatness = 0.01 * prefs.flatness;
      if (flatness < 0) a1 *= -1;
      a1 = ((a1 % Math.PI) + Math.PI) % Math.PI;
      if (a1 > 0.5 * Math.PI) a1 -= Math.PI;
      const magVel = len(dyn.vel);
      if (magVel < DYNA_EPSILON) return false;
      const ang2 = rot90({ x: dyn.vel.x / magVel, y: dyn.vel.y / magVel });
      let a2 = Math.atan2(ang2.y, ang2.x);
      let flipped = false;
      if (Math.abs(a2 - a1) > 0.5 * Math.PI) {
        a2 += Math.PI;
        flipped = true;
      }
      if (a2 > Math.PI) a2 -= 2 * Math.PI;
      else if (a2 < -Math.PI) a2 += 2 * Math.PI;
      const newAng = a1 + (1 - Math.abs(flatness)) * (a2 - a1) - (flipped ? Math.PI : 0);
      const newAngVec = polar(newAng);
      if (len({ x: newAngVec.x - dyn.ang.x, y: newAngVec.y - dyn.ang.y }) / magVel > 4000) return false;
      dyn.ang = newAngVec;
      dyn.vel = { x: dyn.vel.x * (1 - dragScaled), y: dyn.vel.y * (1 - dragScaled) };
      dyn.last = { x: dyn.cur.x, y: dyn.cur.y };
      dyn.cur = { x: dyn.cur.x + dyn.vel.x, y: dyn.cur.y + dyn.vel.y };
      return true;
    }

    function brush(zoom, viewSize) {
      const maxExtent = Math.max(viewSize.w, viewSize.h, 1);
      const brush = { x: dyn.cur.x * maxExtent, y: dyn.cur.y * maxExtent };
      const velThin = 0.01 * prefs.thinning;
      const velThinScaled = lerp(velThin, 0, 160);
      const pressureThick = prefs.usepressure ? dyn.pressure : 1;
      const width = 0.01 * widthPx();
      let widthAdjusted = (pressureThick - velThinScaled * len(dyn.vel)) * width;
      widthAdjusted = Math.max(widthAdjusted, 0.02 * width);
      let dezoomify = 0.05 * 1000;
      if (!prefs.absWidth) dezoomify /= Math.max(zoom || 1, 0.01);
      // abs_width uses document units; convert the normalized nib back.
      const scale = prefs.absWidth ? widthPx() : dezoomify * widthAdjusted;
      const half = prefs.absWidth ? widthPx() * 0.5 * (widthAdjusted / Math.max(width, 1e-9)) : scale;
      const delLeft = { x: dyn.ang.x * half, y: dyn.ang.y * half };
      const delRight = { x: -dyn.ang.x * half, y: -dyn.ang.y * half };
      dyn.point1[dyn.npoints] = { x: brush.x + delLeft.x, y: brush.y + delLeft.y };
      dyn.point2[dyn.npoints] = { x: brush.x + delRight.x, y: brush.y + delRight.y };
      dyn.npoints++;
    }

    function fitSide(points, n, zoom) {
      const error = Math.pow((1 / Math.max(zoom || 1, 0.01)) * TOLERANCE_CALLIGRAPHIC, 2);
      return global.InkBezierFit.bezierFitCubicR(points.slice(0, n), error, 8);
    }

    function cap(from, to, rounding) {
      if (len({ x: to.x - from.x, y: to.y - from.y }) <= DYNA_EPSILON) return "";
      const delta = { x: to.x - from.x, y: to.y - from.y };
      const v = rot90(delta);
      const mag = rounding * len(v) / Math.SQRT2;
      const nv = { x: mag * v.x / (len(delta) || 1), y: mag * v.y / (len(delta) || 1) };
      return " C " + fmt(from.x + nv.x) + " " + fmt(from.y + nv.y)
        + " " + fmt(to.x + nv.x) + " " + fmt(to.y + nv.y)
        + " " + fmt(to.x) + " " + fmt(to.y);
    }

    function outlinePath(zoom) {
      if (dyn.cal1.length < 1 && dyn.npoints < 1) return "";
      const left = dyn.cal1.concat(dyn.point1.slice(0, dyn.npoints));
      const right = dyn.cal2.concat(dyn.point2.slice(0, dyn.npoints));
      if (left.length < 2 || right.length < 2) {
        if (dyn.npoints < 1) return "";
      }
      const L = left.length >= 2 ? left : dyn.point1.slice(0, Math.max(dyn.npoints, 1));
      const R = right.length >= 2 ? right : dyn.point2.slice(0, Math.max(dyn.npoints, 1));
      if (L.length < 1 || R.length < 1) return "";
      let d = "M " + fmt(L[0].x) + " " + fmt(L[0].y);
      for (let i = 1; i < L.length; i++) d += " L " + fmt(L[i].x) + " " + fmt(L[i].y);
      d += cap(L[L.length - 1], R[R.length - 1], prefs.capRounding) || (" L " + fmt(R[R.length - 1].x) + " " + fmt(R[R.length - 1].y));
      for (let i = R.length - 2; i >= 0; i--) d += " L " + fmt(R[i].x) + " " + fmt(R[i].y);
      d += cap(R[0], L[0], prefs.capRounding) || (" L " + fmt(L[0].x) + " " + fmt(L[0].y));
      d += " Z";
      return d;
    }

    function commitSegment(zoom, release) {
      if (dyn.npoints <= 0) return;
      if (dyn.npoints === SAMPLING_SIZE - 1 || release) {
        for (let i = 0; i < dyn.npoints; i++) {
          dyn.cal1.push(dyn.point1[i]);
          dyn.cal2.push(dyn.point2[i]);
        }
        dyn.point1[0] = dyn.point1[dyn.npoints - 1];
        dyn.point2[0] = dyn.point2[dyn.npoints - 1];
        dyn.npoints = 1;
      }
    }

    return {
      prefs,
      dyn,
      setPref(name, value) { prefs[name] = value; },
      resetStroke() {
        dyn.drawing = false;
        dyn.npoints = 0;
        dyn.point1 = [];
        dyn.point2 = [];
        dyn.cal1 = [];
        dyn.cal2 = [];
        dyn.vel = { x: 0, y: 0 };
        dyn.velMax = 0;
        dyn.ang = { x: 0, y: 0 };
      },
      pointerDown(p, viewSize, pressure) {
        this.resetStroke();
        dyn.drawing = true;
        dyn.justStarted = true;
        dyn.pressure = pressure == null ? 1 : pressure;
        const maxExtent = Math.max(viewSize.w, viewSize.h, 1);
        dyn.cur = { x: p.x / maxExtent, y: p.y / maxExtent };
        dyn.last = { x: dyn.cur.x, y: dyn.cur.y };
      },
      pointerMove(p, zoom, viewSize, pressure) {
        if (!dyn.drawing) return;
        dyn.pressure = pressure == null ? 1 : pressure;
        if (dyn.justStarted) {
          dyn.justStarted = false;
          const maxExtent = Math.max(viewSize.w, viewSize.h, 1);
          dyn.cur = { x: p.x / maxExtent, y: p.y / maxExtent };
          dyn.last = { x: dyn.cur.x, y: dyn.cur.y };
          dyn.vel = { x: 0, y: 0 };
          dyn.velMax = 0;
        }
        if (!apply(p, zoom, viewSize)) return;
        if (dyn.cur.x !== dyn.last.x || dyn.cur.y !== dyn.last.y) {
          brush(zoom, viewSize);
          commitSegment(zoom, false);
        }
      },
      previewD(zoom) { return outlinePath(zoom); },
      finish(zoom) {
        commitSegment(zoom, true);
        const d = outlinePath(zoom);
        this.resetStroke();
        return d;
      },
      cancel() { this.resetStroke(); },
    };
  }

  global.InkCalligraphyTool = { create };
})(window);
