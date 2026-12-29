/* Snapping, guides, and grids.
 * Defaults follow current Inkscape: 10 screen-pixel object/grid/guide tolerance,
 * namedview persistence, and the snap-controls categories.
 * Source: src/snap.cpp, src/snap-preferences, share/ui/toolbar-snap.ui
 */
(function (global) {
  const SNAP_DISTANCE_PX = 10;

  function parseAttrs(tag) {
    const attrs = {};
    const re = /([:\w-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(tag))) attrs[m[1]] = m[2];
    return attrs;
  }

  function flag(root, key, fallback) {
    if (root[key] === undefined) return fallback;
    return root[key] !== "false" && root[key] !== "0";
  }

  function parseNamedview(xml) {
    const src = xml || "";
    const root = parseAttrs(src.slice(0, src.indexOf(">") + 1) || src);
    const guides = [];
    const grids = [];
    const guideRe = /<sodipodi:guide\b[^>]*\/?>/g;
    let m;
    while ((m = guideRe.exec(src))) {
      const a = parseAttrs(m[0]);
      const pos = (a.position || "0,0").split(",").map(Number);
      const ori = (a.orientation || "1,0").split(",").map(Number);
      guides.push({
        id: a.id || ("guide" + guides.length),
        x: pos[0] || 0,
        y: pos[1] || 0,
        ox: ori[0] || 0,
        oy: ori[1] || 0,
        locked: a["inkscape:locked"] === "true",
        color: a["inkscape:color"] || "#2a7fff",
        label: a["inkscape:label"] || "",
      });
    }
    const gridRe = /<inkscape:grid\b[^>]*\/?>/g;
    while ((m = gridRe.exec(src))) {
      const a = parseAttrs(m[0]);
      grids.push({
        id: a.id || "grid1",
        type: a.type || "xygrid",
        enabled: a.enabled !== "false",
        visible: a.visible !== "false",
        originx: Number(a.originx || 0),
        originy: Number(a.originy || 0),
        spacingx: Number(a.spacingx || 10),
        spacingy: Number(a.spacingy || 10),
        empspacing: Number(a.empspacing || 5),
        anglex: Number(a.anglex || a["gridanglex"] || 30),
        anglez: Number(a.anglez || a["gridanglez"] || 30),
      });
    }
    if (!grids.length) {
      grids.push({
        id: "grid1", type: "xygrid", enabled: true, visible: true,
        originx: 0, originy: 0, spacingx: 10, spacingy: 10, empspacing: 5,
        anglex: 30, anglez: 30,
      });
    }
    return {
      showguides: root.showguides !== "false",
      showgrid: root.showgrid === "true",
      snapGlobal: flag(root, "inkscape:snap-global", true),
      snapBBox: flag(root, "inkscape:snap-bbox", true),
      snapBBoxEdge: flag(root, "inkscape:snap-bbox-edge", true),
      snapBBoxCorner: flag(root, "inkscape:snap-bbox-corner", true),
      snapBBoxMid: flag(root, "inkscape:snap-bbox-edge-midpoint", true),
      snapBBoxCenter: flag(root, "inkscape:snap-bbox-center", true),
      snapNodes: flag(root, "inkscape:snap-nodes", true),
      snapPaths: flag(root, "inkscape:snap-path", true),
      snapPathIntersect: flag(root, "inkscape:snap-intersection", false),
      snapPathGuideIntersect: flag(root, "inkscape:snap-intersection-guide", false),
      snapLineMid: flag(root, "inkscape:snap-midpoints", true),
      snapObjectMid: flag(root, "inkscape:snap-object-midpoints", false),
      snapRotation: flag(root, "inkscape:snap-center", false),
      snapGrids: flag(root, "inkscape:snap-grids", true),
      snapGridIntersect: flag(root, "inkscape:snap-grid-intersect", true),
      snapGridLine: flag(root, "inkscape:snap-grid-line", true),
      snapGuides: flag(root, "inkscape:snap-guides", true),
      snapPage: flag(root, "inkscape:snap-page", true),
      snapPageBorder: flag(root, "inkscape:snap-page-border", true),
      snapPageCorner: true,
      snapOthers: flag(root, "inkscape:snap-others", true),
      snapAlign: flag(root, "inkscape:snap-alignment", true),
      snapDistribute: flag(root, "inkscape:snap-distribution", true),
      snapPerp: flag(root, "inkscape:snap-perpendicular", false),
      snapTang: flag(root, "inkscape:snap-tangential", false),
      snapClip: flag(root, "inkscape:snap-clip", false),
      snapMask: flag(root, "inkscape:snap-mask", false),
      objectTolerance: Number(root.objecttolerance || 10),
      gridTolerance: Number(root.gridtolerance || 10),
      guideTolerance: Number(root.guidetolerance || 10),
      units: root.units || root["inkscape:document-units"] || "px",
      pagecolor: root.pagecolor || "#ffffff",
      guides,
      grids,
      raw: src,
    };
  }

  function serializeNamedview(nv) {
    const flags = [
      'id="namedview1"',
      'pagecolor="' + (nv.pagecolor || "#ffffff") + '"',
      'bordercolor="#666666"',
      'inkscape:document-units="' + (nv.units || "px") + '"',
      'units="' + (nv.units || "px") + '"',
      'showguides="' + (nv.showguides ? "true" : "false") + '"',
      'showgrid="' + (nv.showgrid ? "true" : "false") + '"',
      'inkscape:snap-global="' + (nv.snapGlobal ? "true" : "false") + '"',
      'inkscape:snap-bbox="' + (nv.snapBBox ? "true" : "false") + '"',
      'inkscape:snap-nodes="' + (nv.snapNodes ? "true" : "false") + '"',
      'inkscape:snap-grids="' + (nv.snapGrids ? "true" : "false") + '"',
      'inkscape:snap-guides="' + (nv.snapGuides ? "true" : "false") + '"',
      'inkscape:snap-page="' + (nv.snapPage ? "true" : "false") + '"',
      'inkscape:snap-path="' + (nv.snapPaths ? "true" : "false") + '"',
      'inkscape:snap-intersection="' + (nv.snapPathIntersect ? "true" : "false") + '"',
      'inkscape:snap-alignment="' + (nv.snapAlign ? "true" : "false") + '"',
      'inkscape:snap-distribution="' + (nv.snapDistribute ? "true" : "false") + '"',
      'inkscape:snap-perpendicular="' + (nv.snapPerp ? "true" : "false") + '"',
      'inkscape:snap-tangential="' + (nv.snapTang ? "true" : "false") + '"',
      'inkscape:snap-clip="' + (nv.snapClip ? "true" : "false") + '"',
      'inkscape:snap-mask="' + (nv.snapMask ? "true" : "false") + '"',
      'inkscape:snap-center="' + (nv.snapRotation ? "true" : "false") + '"',
      'objecttolerance="' + (nv.objectTolerance || 10) + '"',
      'gridtolerance="' + (nv.gridTolerance || 10) + '"',
      'guidetolerance="' + (nv.guideTolerance || 10) + '"',
    ];
    let xml = "<sodipodi:namedview " + flags.join(" ") + ">";
    (nv.grids || []).forEach((g) => {
      xml += '<inkscape:grid type="' + (g.type || "xygrid") + '" id="' + g.id +
        '" enabled="' + (g.enabled ? "true" : "false") +
        '" visible="' + (g.visible ? "true" : "false") +
        '" originx="' + g.originx + '" originy="' + g.originy +
        '" spacingx="' + g.spacingx + '" spacingy="' + g.spacingy +
        '" empspacing="' + (g.empspacing || 5) + '"';
      if (g.type === "axonomgrid") {
        xml += ' anglex="' + (g.anglex || 30) + '" anglez="' + (g.anglez || 30) + '"';
      }
      xml += " />";
    });
    (nv.guides || []).forEach((g) => {
      xml += '<sodipodi:guide id="' + g.id + '" position="' + g.x + "," + g.y +
        '" orientation="' + g.ox + "," + g.oy + '"' +
        (g.locked ? ' inkscape:locked="true"' : "") +
        (g.color ? ' inkscape:color="' + g.color + '"' : "") +
        (g.label ? ' inkscape:label="' + g.label + '"' : "") + " />";
    });
    xml += "</sodipodi:namedview>";
    return xml;
  }

  function segmentIntersection(a, b, c, d) {
    const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
    if (Math.abs(den) < 1e-9) return null;
    const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
    const u = ((a.x - c.x) * (a.y - b.y) - (a.y - c.y) * (a.x - b.x)) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  }

  function lineSegmentIntersection(guide, a, b) {
    const gx = guide.x, gy = guide.y, ox = guide.ox || 0, oy = guide.oy || 0;
    const c = { x: gx - ox * 1e5, y: gy - oy * 1e5 };
    const d = { x: gx + ox * 1e5, y: gy + oy * 1e5 };
    return segmentIntersection(a, b, c, d);
  }

  function snapLabel(kind) {
    const labels = {
      "grid-intersect": "Snap to grid intersection",
      "grid-line": "Snap to grid line",
      guide: "Snap to guide",
      "guide-origin": "Snap to guide origin",
      "bbox-corner": "Snap to bounding box corner",
      "bbox-edge": "Snap to bounding box edge",
      "bbox-edge-mid": "Snap to bounding box edge midpoint",
      "bbox-center": "Snap to bounding box center",
      node: "Snap to cusp node",
      path: "Snap to path",
      "line-mid": "Snap to line midpoint",
      "page-corner": "Snap to page corner",
      "page-border": "Snap to page border",
      "page-center": "Snap to page center",
      "align-x": "Snap to alignment",
      "align-y": "Snap to alignment",
      distribution: "Snap to equidistant spacing",
      "clip-path": "Snap to clipping path",
      "mask-path": "Snap to mask path",
      perpendicular: "Snap to perpendicular",
      tangent: "Snap to tangent",
      "path-intersection": "Snap to path intersection",
      "path-guide-intersection": "Snap to path and guide intersection",
      "guide-intersection": "Snap to guide intersection",
      "grid-guide-intersection": "Snap to grid and guide intersection",
      "rotation-center": "Snap to rotation center",
    };
    return labels[kind] || (kind ? "Snap to " + kind : "Snap");
  }

  function nearest(value, origin, spacing) {
    if (!spacing) return value;
    return origin + Math.round((value - origin) / spacing) * spacing;
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const x = x1 + t * dx, y = y1 + t * dy;
    return { x, y, d: Math.hypot(px - x, py - y), t };
  }

  function pathPoints(d) {
    const tokens = String(d || "").match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const pts = [];
    let i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd = "M";
    const num = () => Number(tokens[i++]);
    while (i < tokens.length) {
      if (/^[MmLlHhVvCcSsQqTtAaZz]$/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const c = cmd.toUpperCase();
      if (c === "Z") { cx = sx; cy = sy; pts.push({ x: cx, y: cy }); continue; }
      if (c === "H") { const x = num(); cx = rel ? cx + x : x; pts.push({ x: cx, y: cy }); continue; }
      if (c === "V") { const y = num(); cy = rel ? cy + y : y; pts.push({ x: cx, y: cy }); continue; }
      if (c === "C") { num(); num(); num(); num(); const x = num(), y = num(); cx = rel ? cx + x : x; cy = rel ? cy + y : y; pts.push({ x: cx, y: cy }); continue; }
      if (c === "S" || c === "Q") { num(); num(); const x = num(), y = num(); cx = rel ? cx + x : x; cy = rel ? cy + y : y; pts.push({ x: cx, y: cy }); continue; }
      if (c === "A") { num(); num(); num(); num(); num(); const x = num(), y = num(); cx = rel ? cx + x : x; cy = rel ? cy + y : y; pts.push({ x: cx, y: cy }); continue; }
      const x = num(), y = num();
      cx = rel ? cx + x : x; cy = rel ? cy + y : y;
      if (c === "M") { sx = cx; sy = cy; cmd = rel ? "l" : "L"; }
      pts.push({ x: cx, y: cy });
    }
    return pts;
  }

  function pathSamples(d) {
    const tokens = String(d || "").match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const pts = [];
    let i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd = "M";
    const num = () => Number(tokens[i++]);
    const push = (x, y, move) => pts.push({ x, y, move: Boolean(move) });
    const cubic = (x1, y1, x2, y2, x, y) => {
      for (let s = 1; s <= 12; s++) {
        const t = s / 12, u = 1 - t;
        push(
          u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y
        );
      }
    };
    while (i < tokens.length) {
      if (/^[MmLlHhVvCcSsQqTtAaZz]$/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const c = cmd.toUpperCase();
      if (c === "Z") { cx = sx; cy = sy; push(cx, cy); continue; }
      if (c === "H") { const x = num(); cx = rel ? cx + x : x; push(cx, cy); continue; }
      if (c === "V") { const y = num(); cy = rel ? cy + y : y; push(cx, cy); continue; }
      if (c === "C") {
        let x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
        if (rel) { x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy; }
        cubic(x1, y1, x2, y2, x, y);
        cx = x; cy = y; continue;
      }
      if (c === "S" || c === "Q") {
        let x1 = num(), y1 = num(), x = num(), y = num();
        if (rel) { x1 += cx; y1 += cy; x += cx; y += cy; }
        if (c === "Q") cubic(cx + 2 / 3 * (x1 - cx), cy + 2 / 3 * (y1 - cy), x + 2 / 3 * (x1 - x), y + 2 / 3 * (y1 - y), x, y);
        else cubic(x1, y1, x1, y1, x, y);
        cx = x; cy = y; continue;
      }
      if (c === "A") {
        let rx = Math.abs(num()), ry = Math.abs(num()), rot = num() * Math.PI / 180, large = num(), sweep = num(), x = num(), y = num();
        if (rel) { x += cx; y += cy; }
        if (!rx || !ry) { cx = x; cy = y; push(cx, cy); continue; }
        const dx = (cx - x) / 2, dy = (cy - y) / 2;
        const cos = Math.cos(rot), sin = Math.sin(rot);
        const x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
        let rxs = rx * rx, rys = ry * ry, x1s = x1 * x1, y1s = y1 * y1;
        const lam = x1s / rxs + y1s / rys;
        if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; rxs = rx * rx; rys = ry * ry; }
        const sign = large === sweep ? -1 : 1;
        const sq = Math.max(0, (rxs * rys - rxs * y1s - rys * x1s) / (rxs * y1s + rys * x1s));
        const coef = sign * Math.sqrt(sq);
        const cx1 = coef * (rx * y1 / ry), cy1 = coef * -(ry * x1 / rx);
        const cx0 = cos * cx1 - sin * cy1 + (cx + x) / 2;
        const cy0 = sin * cx1 + cos * cy1 + (cy + y) / 2;
        const ang = (ux, uy, vx, vy) => {
          const dot = ux * vx + uy * vy;
          const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
          let a = Math.acos(Math.min(1, Math.max(-1, dot / len)));
          if (ux * vy - uy * vx < 0) a = -a;
          return a;
        };
        const theta1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
        let dtheta = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
        if (!sweep && dtheta > 0) dtheta -= 2 * Math.PI;
        if (sweep && dtheta < 0) dtheta += 2 * Math.PI;
        for (let s = 1; s <= 12; s++) {
          const t = theta1 + dtheta * s / 12;
          push(cx0 + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy0 + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos);
        }
        cx = x; cy = y; continue;
      }
      const x = num(), y = num();
      cx = rel ? cx + x : x; cy = rel ? cy + y : y;
      if (c === "M") { sx = cx; sy = cy; cmd = rel ? "l" : "L"; push(cx, cy, true); continue; }
      push(cx, cy);
    }
    return pts;
  }

  function worldPoint(item, x, y) {
    const m = (item.obj && item.obj._world) || [1, 0, 0, 1, 0, 0];
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
  }

  function snapPoint(p, nv, scene, viewScale, opts) {
    const out = { x: p.x, y: p.y, snapped: false, kind: "" };
    if (!nv || !nv.snapGlobal) return out;
    const scale = Math.max(viewScale || 1, 0.1);
    const objTol = (nv.objectTolerance || SNAP_DISTANCE_PX) / scale;
    const gridTol = (nv.gridTolerance || SNAP_DISTANCE_PX) / scale;
    const guideTol = (nv.guideTolerance || SNAP_DISTANCE_PX) / scale;
    let best = Math.max(objTol, gridTol, guideTol);
    function snapWeight(kind) {
      if (/intersect|node|corner|center|origin/.test(kind || "")) return 3;
      if (/mid|cusp|smooth/.test(kind || "")) return 2;
      return 1;
    }
    function consider(x, y, kind, tol) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > (tol || best)) return;
      const closer = !out.snapped || d < best - 1e-6;
      const tie = out.snapped && Math.abs(d - best) <= 0.5 && snapWeight(kind) > snapWeight(out.kind);
      if (closer || tie) {
        best = d;
        out.x = x;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function isPointSnap(kind) {
      return /intersect|corner|node|center|mid|cusp|smooth|origin/.test(kind || "");
    }
    function considerX(x, kind, tol) {
      if (out.snapped && isPointSnap(out.kind)) return;
      const d = Math.abs(p.x - x);
      if (d <= (tol || best) && d <= best) {
        best = d;
        out.x = x;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerY(y, kind, tol) {
      if (out.snapped && isPointSnap(out.kind)) return;
      const d = Math.abs(p.y - y);
      if (d <= (tol || best) && d <= best) {
        best = d;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }

    if (nv.snapPage && scene) {
      if (nv.snapPageBorder !== false) {
        considerX(0, "page-border", guideTol);
        considerX(scene.width, "page-border", guideTol);
        considerY(0, "page-border", guideTol);
        considerY(scene.height, "page-border", guideTol);
      }
      if (nv.snapPageCorner !== false) {
        const corners = [
          [0, 0, "page-corner"], [scene.width, 0, "page-corner"],
          [0, scene.height, "page-corner"], [scene.width, scene.height, "page-corner"],
          [scene.width / 2, scene.height / 2, "page-center"],
        ];
        corners.forEach(([cx, cy, kind]) => {
          if (Math.abs(p.x - cx) <= guideTol && Math.abs(p.y - cy) <= guideTol) {
            best = Math.hypot(p.x - cx, p.y - cy);
            out.x = cx;
            out.y = cy;
            out.snapped = true;
            out.kind = kind;
          }
        });
      }
    }
    if (nv.snapGrids) {
      (nv.grids || []).forEach((g) => {
        if (!g.enabled) return;
        if (g.type === "axonomgrid") {
          const y = nearest(p.y, g.originy, g.spacingy);
          if (nv.snapGridLine !== false) considerY(y, "grid-line", gridTol);
          const ax = Math.tan((g.anglex || 30) * Math.PI / 180);
          const az = Math.tan((g.anglez || 30) * Math.PI / 180);
          const x1 = g.originx + (p.y - g.originy) / (ax || 1e-6);
          const x2 = g.originx - (p.y - g.originy) / (az || 1e-6);
          consider(nearest(p.x, x1, g.spacingy), y, "grid-intersect", gridTol);
          consider(nearest(p.x, x2, g.spacingy), y, "grid-intersect", gridTol);
        } else {
          const x = nearest(p.x, g.originx, g.spacingx);
          const y = nearest(p.y, g.originy, g.spacingy);
          if (nv.snapGridIntersect !== false) consider(x, y, "grid-intersect", gridTol);
          if (nv.snapGridLine !== false) {
            considerX(x, "grid-line", gridTol);
            considerY(y, "grid-line", gridTol);
          }
        }
      });
    }
    if (nv.snapGuides && nv.showguides) {
      (nv.guides || []).forEach((g) => {
        const horiz = Math.abs(g.oy) > Math.abs(g.ox) && Math.abs(g.ox) < 1e-9;
        const vert = Math.abs(g.ox) > Math.abs(g.oy) && Math.abs(g.oy) < 1e-9;
        if (horiz) considerY(g.y, "guide", guideTol);
        else if (vert) considerX(g.x, "guide", guideTol);
        else {
          const hit = distToSegment(p.x, p.y, g.x - g.ox * 1e5, g.y - g.oy * 1e5, g.x + g.ox * 1e5, g.y + g.oy * 1e5);
          if (hit.d <= guideTol) consider(hit.x, hit.y, "guide", guideTol);
        }
        consider(g.x, g.y, "guide-origin", guideTol);
      });
    }
    if (nv.snapBBox && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const b = item.box;
        if (nv.snapBBoxCorner !== false) {
          consider(b.x0, b.y0, "bbox-corner", objTol);
          consider(b.x1, b.y0, "bbox-corner", objTol);
          consider(b.x0, b.y1, "bbox-corner", objTol);
          consider(b.x1, b.y1, "bbox-corner", objTol);
        }
        if (nv.snapBBoxCenter !== false) consider((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, "bbox-center", objTol);
        if (nv.snapBBoxMid !== false) {
          consider((b.x0 + b.x1) / 2, b.y0, "bbox-edge-mid", objTol);
          consider((b.x0 + b.x1) / 2, b.y1, "bbox-edge-mid", objTol);
          consider(b.x0, (b.y0 + b.y1) / 2, "bbox-edge-mid", objTol);
          consider(b.x1, (b.y0 + b.y1) / 2, "bbox-edge-mid", objTol);
        }
        if (nv.snapBBoxEdge !== false) {
          considerX(b.x0, "bbox-edge", objTol);
          considerX(b.x1, "bbox-edge", objTol);
          considerY(b.y0, "bbox-edge", objTol);
          considerY(b.y1, "bbox-edge", objTol);
        }
        if (nv.snapObjectMid) {
          consider((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, "object-mid", objTol);
        }
      });
    }
    if (nv.snapRotation && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const b = item.box;
        consider((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, "rotation-center", objTol);
      });
    }
    if ((nv.snapNodes || nv.snapPaths || nv.snapLineMid || nv.snapPerp || nv.snapTang) && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        snapPathItem(item, item.obj && item.obj.d);
      });
    }
    if ((nv.snapClip || nv.snapMask) && scene) {
      const defs = scene.defs || "";
      const re = /<(clipPath|mask)\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
      let m;
      while ((m = re.exec(defs))) {
        if (m[1] === "clipPath" && !nv.snapClip) continue;
        if (m[1] === "mask" && !nv.snapMask) continue;
        const d = / d="([^"]+)"/.exec(m[3]);
        if (d) snapPathItem({ obj: { _world: [1, 0, 0, 1, 0, 0] } }, d[1], m[1] === "clipPath" ? "clip" : "mask");
      }
    }
    if (nv.snapPathIntersect && scene && scene.drawList) {
      const segs = [];
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const pts = pathSamples(item.obj && item.obj.d).map((pt) => ({ ...worldPoint(item, pt.x, pt.y), move: pt.move }));
        for (let i = 1; i < pts.length; i++) {
          if (pts[i].move) continue;
          segs.push([pts[i - 1], pts[i]]);
        }
      });
      for (let i = 0; i < segs.length; i++) {
        for (let j = i + 1; j < segs.length; j++) {
          const hit = segmentIntersection(segs[i][0], segs[i][1], segs[j][0], segs[j][1]);
          if (hit) consider(hit.x, hit.y, "path-intersection", objTol);
        }
      }
      if (nv.snapGuides && nv.showguides) {
        (nv.guides || []).forEach((g) => {
          segs.forEach(([a, b]) => {
            const hit = lineSegmentIntersection(g, a, b);
            if (hit) consider(hit.x, hit.y, "path-guide-intersection", objTol);
          });
        });
      }
    }
    if (nv.snapGuides && nv.showguides && (nv.guides || []).length > 1) {
      for (let i = 0; i < nv.guides.length; i++) {
        for (let j = i + 1; j < nv.guides.length; j++) {
          const a = nv.guides[i], b = nv.guides[j];
          const hit = segmentIntersection(
            { x: a.x - (a.ox || 0) * 1e5, y: a.y - (a.oy || 0) * 1e5 },
            { x: a.x + (a.ox || 0) * 1e5, y: a.y + (a.oy || 0) * 1e5 },
            { x: b.x - (b.ox || 0) * 1e5, y: b.y - (b.oy || 0) * 1e5 },
            { x: b.x + (b.ox || 0) * 1e5, y: b.y + (b.oy || 0) * 1e5 }
          );
          if (hit) consider(hit.x, hit.y, "guide-intersection", guideTol);
        }
      }
    }
    if (nv.snapGrids && nv.snapGuides && nv.showguides) {
      (nv.grids || []).forEach((g) => {
        if (!g.enabled || g.type === "axonomgrid") return;
        (nv.guides || []).forEach((guide) => {
          const horiz = Math.abs(guide.oy) > Math.abs(guide.ox) && Math.abs(guide.ox) < 1e-9;
          const vert = Math.abs(guide.ox) >= Math.abs(guide.oy) && Math.abs(guide.oy) < 1e-9;
          if (vert) {
            const y = nearest(p.y, g.originy, g.spacingy);
            consider(guide.x, y, "grid-guide-intersection", Math.max(gridTol, guideTol));
          } else if (horiz) {
            const x = nearest(p.x, g.originx, g.spacingx);
            consider(x, guide.y, "grid-guide-intersection", Math.max(gridTol, guideTol));
          }
        });
      });
    }
    if (nv.snapAlign && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const b = item.box;
        considerX(b.x0, "align-x", objTol);
        considerX(b.x1, "align-x", objTol);
        considerX((b.x0 + b.x1) / 2, "align-x", objTol);
        considerY(b.y0, "align-y", objTol);
        considerY(b.y1, "align-y", objTol);
        considerY((b.y0 + b.y1) / 2, "align-y", objTol);
      });
    }
    return out;

    function snapPathItem(item, d, kindPrefix) {
      const pts = pathPoints(d).map((pt) => worldPoint(item, pt.x, pt.y));
      const samples = pathSamples(d).map((pt) => ({ ...worldPoint(item, pt.x, pt.y), move: pt.move }));
      if (nv.snapNodes) pts.forEach((pt) => consider(pt.x, pt.y, (kindPrefix || "") + "node", objTol));
      if (nv.snapLineMid) {
        for (let i = 1; i < pts.length; i++) consider((pts[i - 1].x + pts[i].x) / 2, (pts[i - 1].y + pts[i].y) / 2, "line-mid", objTol);
      }
      for (let i = 1; i < samples.length; i++) {
        if (samples[i].move) continue;
        if (nv.snapPaths || kindPrefix) {
          const hit = distToSegment(p.x, p.y, samples[i - 1].x, samples[i - 1].y, samples[i].x, samples[i].y);
          if (hit.d <= objTol) consider(hit.x, hit.y, kindPrefix ? kindPrefix + "-path" : "path", objTol);
        }
        if ((nv.snapPerp || nv.snapTang) && opts && opts.origin) {
          const vx = samples[i].x - samples[i - 1].x, vy = samples[i].y - samples[i - 1].y;
          const len = Math.hypot(vx, vy) || 1;
          const tx = vx / len, ty = vy / len;
          const hit = distToSegment(p.x, p.y, samples[i - 1].x, samples[i - 1].y, samples[i].x, samples[i].y);
          const ox = hit.x - opts.origin.x, oy = hit.y - opts.origin.y;
          const olen = Math.hypot(ox, oy) || 1;
          const dot = (ox / olen) * tx + (oy / olen) * ty;
          if (nv.snapTang && Math.abs(Math.abs(dot) - 1) < 0.08 && hit.d <= objTol) consider(hit.x, hit.y, "tangent", objTol);
          if (nv.snapPerp && Math.abs(dot) < 0.08 && hit.d <= objTol) consider(hit.x, hit.y, "perpendicular", objTol);
        }
      }
    }
  }

  function snapTranslation(box, dx, dy, nv, scene, viewScale, ignore) {
    if (!box || !nv || !nv.snapGlobal) return { dx, dy, snapped: false };
    const startDx = dx, startDy = dy;
    const sources = [
      { x: box.x, y: box.y },
      { x: box.x + box.w, y: box.y },
      { x: box.x, y: box.y + box.h },
      { x: box.x + box.w, y: box.y + box.h },
      { x: box.x + box.w / 2, y: box.y },
      { x: box.x + box.w / 2, y: box.y + box.h },
      { x: box.x, y: box.y + box.h / 2 },
      { x: box.x + box.w, y: box.y + box.h / 2 },
      { x: box.x + box.w / 2, y: box.y + box.h / 2 },
    ];
    let best = null;
    sources.forEach((src) => {
      const moved = { x: src.x + dx, y: src.y + dy };
      const hit = snapPoint(moved, nv, scene, viewScale, ignore ? { ignore } : null);
      if (!hit.snapped) return;
      const ddx = hit.x - moved.x;
      const ddy = hit.y - moved.y;
      const dist = Math.hypot(ddx, ddy);
      if (!best || dist < best.dist) best = { dx: dx + ddx, dy: dy + ddy, dist, kind: hit.kind, x: hit.x, y: hit.y };
    });
    if (best) {
      dx = best.dx;
      dy = best.dy;
    }
    if (nv.snapDistribute && scene && scene.drawList) {
      const others = scene.drawList.filter((item) => !(ignore && ignore.has(item.id))).map((item) => item.box);
      const moved = { x0: box.x + dx, y0: box.y + dy, x1: box.x + box.w + dx, y1: box.y + box.h + dy };
      for (let i = 0; i < others.length; i++) {
        for (let j = i + 1; j < others.length; j++) {
          const gapX = Math.abs(others[j].x0 - others[i].x1);
          const gapY = Math.abs(others[j].y0 - others[i].y1);
          others.forEach((b) => {
            const targetRight = b.x1 + gapX;
            const targetLeft = b.x0 - gapX - box.w;
            if (Math.abs(moved.x0 - targetRight) <= (nv.objectTolerance || 10) / Math.max(viewScale || 1, 0.1)) {
              dx += targetRight - moved.x0;
            }
            if (Math.abs(moved.x0 - targetLeft) <= (nv.objectTolerance || 10) / Math.max(viewScale || 1, 0.1)) {
              dx += targetLeft - moved.x0;
            }
            const targetDown = b.y1 + gapY;
            const targetUp = b.y0 - gapY - box.h;
            if (Math.abs((box.y + dy) - targetDown) <= (nv.objectTolerance || 10) / Math.max(viewScale || 1, 0.1)) {
              dy += targetDown - (box.y + dy);
            }
            if (Math.abs((box.y + dy) - targetUp) <= (nv.objectTolerance || 10) / Math.max(viewScale || 1, 0.1)) {
              dy += targetUp - (box.y + dy);
            }
          });
        }
      }
    }
    if (!best) {
      const distributed = dx !== startDx || dy !== startDy;
      return { dx, dy, snapped: distributed, kind: distributed ? "distribution" : "" };
    }
    return { dx, dy, snapped: true, kind: best.kind, x: best.x, y: best.y };
  }

  function hitGuide(p, nv, viewScale) {
    if (!nv || !nv.showguides) return null;
    const tol = 6 / Math.max(viewScale || 1, 0.1);
    let best = null;
    (nv.guides || []).forEach((g) => {
      const hit = distToSegment(p.x, p.y, g.x - g.ox * 1e5, g.y - g.oy * 1e5, g.x + g.ox * 1e5, g.y + g.oy * 1e5);
      if (hit.d <= tol && (!best || hit.d < best.d)) best = { guide: g, d: hit.d };
    });
    return best && best.guide;
  }

  function drawGrid(overlay, svgEl, nv, scene, view) {
    if (!nv || !nv.showgrid) return;
    (nv.grids || []).forEach((g) => {
      if (!g.visible || !g.enabled) return;
      const x0 = 0, y0 = 0, x1 = scene.width, y1 = scene.height;
      if (g.type === "axonomgrid") {
        const sy = Math.max(0.1, g.spacingy);
        const ax = Math.tan((g.anglex || 30) * Math.PI / 180);
        const az = Math.tan((g.anglez || 30) * Math.PI / 180);
        let i = 0;
        for (let y = nearest(y0, g.originy, sy); y <= y1 + 0.01; y += sy, i++) {
          const major = i % (g.empspacing || 5) === 0;
          overlay.appendChild(svgEl("line", {
            x1: x0, y1: y, x2: x1, y2: y,
            stroke: major ? "#9bb0c7" : "#d5dee8",
            "stroke-width": (major ? 0.8 : 0.4) / view.scale,
          }));
        }
        const span = Math.max(scene.width, scene.height) * 2;
        for (let k = -40; k <= 40; k++) {
          const ox = g.originx + k * sy;
          overlay.appendChild(svgEl("line", {
            x1: ox, y1: g.originy, x2: ox + span, y2: g.originy + span * ax,
            stroke: "#d5dee8", "stroke-width": 0.4 / view.scale,
          }));
          overlay.appendChild(svgEl("line", {
            x1: ox, y1: g.originy, x2: ox - span, y2: g.originy + span * az,
            stroke: "#d5dee8", "stroke-width": 0.4 / view.scale,
          }));
        }
        return;
      }
      const sx = Math.max(0.1, g.spacingx);
      const sy = Math.max(0.1, g.spacingy);
      let i = 0;
      for (let x = nearest(x0, g.originx, sx); x <= x1 + 0.01; x += sx, i++) {
        const major = i % (g.empspacing || 5) === 0;
        overlay.appendChild(svgEl("line", {
          x1: x, y1: y0, x2: x, y2: y1,
          stroke: major ? "#9bb0c7" : "#d5dee8",
          "stroke-width": (major ? 0.8 : 0.4) / view.scale,
        }));
      }
      i = 0;
      for (let y = nearest(y0, g.originy, sy); y <= y1 + 0.01; y += sy, i++) {
        const major = i % (g.empspacing || 5) === 0;
        overlay.appendChild(svgEl("line", {
          x1: x0, y1: y, x2: x1, y2: y,
          stroke: major ? "#9bb0c7" : "#d5dee8",
          "stroke-width": (major ? 0.8 : 0.4) / view.scale,
        }));
      }
    });
  }

  function drawGuides(overlay, svgEl, nv, scene, view) {
    if (!nv || !nv.showguides) return;
    (nv.guides || []).forEach((g) => {
      const horiz = Math.abs(g.oy) > Math.abs(g.ox) && Math.abs(g.ox) < 1e-9;
      const vert = Math.abs(g.ox) >= Math.abs(g.oy) && Math.abs(g.oy) < 1e-9;
      overlay.appendChild(svgEl("line", {
        class: "guide",
        "data-guide": g.id,
        x1: horiz ? 0 : (vert ? g.x : g.x - g.ox * 2000),
        y1: horiz ? g.y : (vert ? 0 : g.y - g.oy * 2000),
        x2: horiz ? scene.width : (vert ? g.x : g.x + g.ox * 2000),
        y2: horiz ? g.y : (vert ? scene.height : g.y + g.oy * 2000),
        stroke: g.locked ? "#8888cc" : (g.color || "#2a7fff"),
        "stroke-width": 1 / view.scale,
      }));
    });
  }

  function ensureGuideDialog() {
    let dlg = document.getElementById("guide-props");
    if (dlg) return dlg;
    dlg = document.createElement("div");
    dlg.id = "guide-props";
    dlg.hidden = true;
    dlg.style.cssText = "position:fixed;z-index:40;background:#2c2c2c;color:#eee;padding:10px;border:1px solid #555;font-size:12px;";
    dlg.innerHTML = '<strong>Guideline</strong>' +
      '<div>X <input id="guide-x" type="number" step="0.1"></div>' +
      '<div>Y <input id="guide-y" type="number" step="0.1"></div>' +
      '<div>Angle <input id="guide-angle" type="number" step="0.1"></div>' +
      '<div>Label <input id="guide-label" type="text"></div>' +
      '<div>Color <input id="guide-color" type="color" value="#2a7fff"></div>' +
      '<label><input id="guide-rel" type="checkbox"> Relative change</label> ' +
      '<label><input id="guide-lock" type="checkbox"> Lock</label> ' +
      '<button type="button" id="guide-ok">OK</button> ' +
      '<button type="button" id="guide-dup">Duplicate</button> ' +
      '<button type="button" id="guide-del">Delete</button>';
    document.body.appendChild(dlg);
    return dlg;
  }

  async function editGuide(guide) {
    const ed = global.InkEditor;
    const dlg = ensureGuideDialog();
    dlg.hidden = false;
    dlg.style.left = "80px";
    dlg.style.top = "80px";
    document.getElementById("guide-x").value = guide.x;
    document.getElementById("guide-y").value = guide.y;
    document.getElementById("guide-angle").value = (Math.atan2(guide.oy, guide.ox) * 180 / Math.PI).toFixed(2);
    document.getElementById("guide-lock").checked = !!guide.locked;
    document.getElementById("guide-label").value = guide.label || "";
    document.getElementById("guide-color").value = guide.color || "#2a7fff";
    document.getElementById("guide-rel").checked = false;
    const old = { x: guide.x, y: guide.y, angle: Math.atan2(guide.oy, guide.ox) * 180 / Math.PI };
    return new Promise((resolve) => {
      document.getElementById("guide-ok").onclick = async () => {
        const rel = document.getElementById("guide-rel").checked;
        const x = Number(document.getElementById("guide-x").value) || 0;
        const y = Number(document.getElementById("guide-y").value) || 0;
        const ang = Number(document.getElementById("guide-angle").value) || 0;
        guide.x = rel ? old.x + x : x;
        guide.y = rel ? old.y + y : y;
        const useAng = rel ? old.angle + ang : ang;
        guide.ox = Math.cos(useAng * Math.PI / 180);
        guide.oy = Math.sin(useAng * Math.PI / 180);
        guide.locked = document.getElementById("guide-lock").checked;
        guide.label = document.getElementById("guide-label").value;
        guide.color = document.getElementById("guide-color").value;
        dlg.hidden = true;
        if (ed) await ed.saveNamedview();
        resolve(true);
      };
      document.getElementById("guide-dup").onclick = async () => {
        const nv = ed.namedview();
        nv.guides.push({ ...guide, id: "guide" + Date.now() });
        dlg.hidden = true;
        await ed.saveNamedview();
        resolve(true);
      };
      document.getElementById("guide-del").onclick = async () => {
        const nv = ed.namedview();
        nv.guides = nv.guides.filter((g) => g.id !== guide.id);
        dlg.hidden = true;
        await ed.saveNamedview();
        resolve(true);
      };
    });
  }

  function ensureGridEditor() {
    let dlg = document.getElementById("grid-editor");
    if (dlg) return dlg;
    dlg = document.createElement("div");
    dlg.id = "grid-editor";
    dlg.hidden = true;
    dlg.style.cssText = "position:fixed;z-index:40;background:#2c2c2c;color:#eee;padding:10px;border:1px solid #555;font-size:12px;right:20px;top:80px;";
    dlg.innerHTML = '<strong>Grid</strong>' +
      '<div>Type <select id="grid-ed-type"><option value="xygrid">Rectangular</option><option value="axonomgrid">Axonometric</option></select></div>' +
      '<div>Origin X <input id="grid-ox" type="number" step="0.1"> Y <input id="grid-oy" type="number" step="0.1"></div>' +
      '<div>Spacing X <input id="grid-sx" type="number" step="0.1"> Y <input id="grid-sy" type="number" step="0.1"></div>' +
      '<div>Angle X <input id="grid-ax" type="number" step="0.1"> Z <input id="grid-az" type="number" step="0.1"></div>' +
      '<div>Major every <input id="grid-emp" type="number" step="1"></div>' +
      '<label><input id="grid-en" type="checkbox"> Enabled</label> <label><input id="grid-vis" type="checkbox"> Visible</label>' +
      '<div><button type="button" id="grid-ok">OK</button> <button type="button" id="grid-add">New</button> <button type="button" id="grid-del">Remove</button></div>';
    document.body.appendChild(dlg);
    return dlg;
  }

  async function editGrid() {
    const ed = global.InkEditor;
    const nv = ed.namedview();
    if (!nv.grids[0]) nv.grids.push({ id: "grid1", type: "xygrid", enabled: true, visible: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10, empspacing: 5, anglex: 30, anglez: 30 });
    const g = nv.grids[0];
    const dlg = ensureGridEditor();
    dlg.hidden = false;
    document.getElementById("grid-ed-type").value = g.type || "xygrid";
    document.getElementById("grid-ox").value = g.originx;
    document.getElementById("grid-oy").value = g.originy;
    document.getElementById("grid-sx").value = g.spacingx;
    document.getElementById("grid-sy").value = g.spacingy;
    document.getElementById("grid-ax").value = g.anglex || 30;
    document.getElementById("grid-az").value = g.anglez || 30;
    document.getElementById("grid-emp").value = g.empspacing || 5;
    document.getElementById("grid-en").checked = g.enabled !== false;
    document.getElementById("grid-vis").checked = g.visible !== false;
    document.getElementById("grid-ok").onclick = async () => {
      g.type = document.getElementById("grid-ed-type").value;
      g.originx = Number(document.getElementById("grid-ox").value) || 0;
      g.originy = Number(document.getElementById("grid-oy").value) || 0;
      g.spacingx = Number(document.getElementById("grid-sx").value) || 10;
      g.spacingy = Number(document.getElementById("grid-sy").value) || 10;
      g.anglex = Number(document.getElementById("grid-ax").value) || 30;
      g.anglez = Number(document.getElementById("grid-az").value) || 30;
      g.empspacing = Number(document.getElementById("grid-emp").value) || 5;
      g.enabled = document.getElementById("grid-en").checked;
      g.visible = document.getElementById("grid-vis").checked;
      nv.showgrid = g.visible;
      dlg.hidden = true;
      await ed.saveNamedview();
    };
    document.getElementById("grid-add").onclick = async () => {
      nv.grids.push({ id: "grid" + Date.now(), type: "xygrid", enabled: true, visible: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10, empspacing: 5, anglex: 30, anglez: 30 });
      await ed.saveNamedview();
    };
    document.getElementById("grid-del").onclick = async () => {
      nv.grids.shift();
      dlg.hidden = true;
      await ed.saveNamedview();
    };
  }

  global.InkSnap = {
    parseNamedview, serializeNamedview, snapPoint, snapTranslation, hitGuide,
    drawGrid, drawGuides, editGuide, editGrid, SNAP_DISTANCE_PX, nearest, distToSegment, snapLabel,
  };
})(window);
