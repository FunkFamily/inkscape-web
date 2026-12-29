/* Path helpers for Inkscape-like tools. */
(function (global) {
  function fmt(n) {
    return String(Math.round(n * 1000) / 1000);
  }

  function spiralPath(cx, cy, radius, turns, inner, arg) {
    const n = Math.max(24, Math.round(Math.abs(turns) * 36));
    const a0 = arg == null ? 0 : arg;
    let d = "";
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = inner + (radius - inner) * t;
      const a = a0 + t * turns * Math.PI * 2;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      d += (i === 0 ? "M " : " L ") + fmt(x) + " " + fmt(y);
    }
    return d;
  }

  function rdp(points, eps) {
    if (points.length < 3) return points.slice();
    const first = points[0];
    const last = points[points.length - 1];
    let maxD = 0;
    let idx = 0;
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    const len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < points.length - 1; i++) {
      const d = Math.abs((points[i].x - first.x) * dy - (points[i].y - first.y) * dx) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps) {
      const left = rdp(points.slice(0, idx + 1), eps);
      const right = rdp(points.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  }

  function polylinePath(points, close) {
    if (!points.length) return "";
    let d = "M " + fmt(points[0].x) + " " + fmt(points[0].y);
    for (let i = 1; i < points.length; i++) d += " L " + fmt(points[i].x) + " " + fmt(points[i].y);
    if (close) d += " Z";
    return d;
  }

  function calligraphyPath(points, width, angleDeg) {
    if (points.length < 2) return "";
    const a = (angleDeg || 30) * Math.PI / 180;
    const nx = Math.cos(a) * width / 2;
    const ny = Math.sin(a) * width / 2;
    const left = [];
    const right = [];
    points.forEach((p) => {
      left.push({ x: p.x + nx, y: p.y + ny });
      right.push({ x: p.x - nx, y: p.y - ny });
    });
    return polylinePath(left.concat(right.reverse()), true);
  }

  function box3d(x, y, w, h, dx, dy) {
    const x2 = x + w;
    const y2 = y + h;
    const faces = [
      { d: "M " + fmt(x) + " " + fmt(y) + " L " + fmt(x2) + " " + fmt(y) + " L " + fmt(x2) + " " + fmt(y2) + " L " + fmt(x) + " " + fmt(y2) + " Z", fill: "#4f8cc9" },
      { d: "M " + fmt(x2) + " " + fmt(y) + " L " + fmt(x2 + dx) + " " + fmt(y + dy) + " L " + fmt(x2 + dx) + " " + fmt(y2 + dy) + " L " + fmt(x2) + " " + fmt(y2) + " Z", fill: "#3d6f9e" },
      { d: "M " + fmt(x) + " " + fmt(y) + " L " + fmt(x + dx) + " " + fmt(y + dy) + " L " + fmt(x2 + dx) + " " + fmt(y + dy) + " L " + fmt(x2) + " " + fmt(y) + " Z", fill: "#7eadd6" },
    ];
    return faces;
  }

  function arcPath(cx, cy, rx, ry, start, end, slice) {
    const a0 = start;
    const a1 = end;
    const x0 = cx + rx * Math.cos(a0);
    const y0 = cy + ry * Math.sin(a0);
    const x1 = cx + rx * Math.cos(a1);
    const y1 = cy + ry * Math.sin(a1);
    const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
    const sweep = a1 > a0 ? 1 : 0;
    let d = "M " + fmt(x0) + " " + fmt(y0) +
      " A " + fmt(rx) + " " + fmt(ry) + " 0 " + large + " " + sweep + " " + fmt(x1) + " " + fmt(y1);
    if (slice) d += " L " + fmt(cx) + " " + fmt(cy) + " Z";
    return d;
  }

  global.InkGeom = { fmt, spiralPath, rdp, polylinePath, calligraphyPath, box3d, arcPath };
})(window);
