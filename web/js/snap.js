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

  function parseNamedview(xml, pageHeight) {
    const src = xml || "";
    const root = parseAttrs(src.slice(0, src.indexOf(">") + 1) || src);
    const guides = [];
    const grids = [];
    const guideRe = /<sodipodi:guide\b[^>]*\/?>/g;
    let m;
    const height = Number(pageHeight);
    const yDown = Number.isFinite(height) && height > 0;
    while ((m = guideRe.exec(src))) {
      const a = parseAttrs(m[0]);
      const pos = (a.position || "0,0").split(",").map(Number);
      const ori = (a.orientation || "1,0").split(",").map(Number);
      // Inkscape stores guide Y from the bottom of the page when Y grows downward.
      const storedY = pos[1] || 0;
      guides.push({
        id: a.id || ("guide" + guides.length),
        x: pos[0] || 0,
        y: yDown ? height - storedY : storedY,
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
      lockGuides: root["inkscape:lockguides"] === "true",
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

  function serializeNamedview(nv, pageHeight) {
    const flags = [
      'id="namedview1"',
      'pagecolor="' + (nv.pagecolor || "#ffffff") + '"',
      'bordercolor="#666666"',
      'inkscape:document-units="' + (nv.units || "px") + '"',
      'units="' + (nv.units || "px") + '"',
      'showguides="' + (nv.showguides ? "true" : "false") + '"',
      'inkscape:lockguides="' + (nv.lockGuides ? "true" : "false") + '"',
      'showgrid="' + (nv.showgrid ? "true" : "false") + '"',
      'inkscape:snap-global="' + (nv.snapGlobal ? "true" : "false") + '"',
      'inkscape:snap-bbox="' + (nv.snapBBox ? "true" : "false") + '"',
      'inkscape:snap-nodes="' + (nv.snapNodes ? "true" : "false") + '"',
      'inkscape:snap-grids="' + (nv.snapGrids ? "true" : "false") + '"',
      'inkscape:snap-guides="' + (nv.snapGuides ? "true" : "false") + '"',
      'inkscape:snap-page="' + (nv.snapPage ? "true" : "false") + '"',
      'inkscape:snap-path="' + (nv.snapPaths ? "true" : "false") + '"',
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
    const height = Number(pageHeight);
    const yDown = Number.isFinite(height) && height > 0;
    (nv.guides || []).forEach((g) => {
      const storedY = yDown ? height - g.y : g.y;
      xml += '<sodipodi:guide id="' + g.id + '" position="' + g.x + "," + storedY +
        '" orientation="' + g.ox + "," + g.oy + '"' +
        (g.locked ? ' inkscape:locked="true"' : ' inkscape:locked="false"') +
        (g.color ? ' inkscape:color="' + g.color + '"' : "") +
        (g.label ? ' inkscape:label="' + g.label + '"' : "") + " />";
    });
    xml += "</sodipodi:namedview>";
    return xml;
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
    const nums = String(d || "").match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: Number(nums[i]), y: Number(nums[i + 1]) });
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
    function consider(x, y, kind, tol) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= (tol || best) && d <= best) {
        best = d;
        out.x = x;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerX(x, kind, tol) {
      const d = Math.abs(p.x - x);
      if (d <= (tol || best) && d <= best) {
        best = d;
        out.x = x;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerY(y, kind, tol) {
      const d = Math.abs(p.y - y);
      if (d <= (tol || best) && d <= best) {
        best = d;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }

    if (nv.snapPage && scene) {
      if (nv.snapPageCorner !== false) {
        consider(0, 0, "page-corner", guideTol);
        consider(scene.width, 0, "page-corner", guideTol);
        consider(0, scene.height, "page-corner", guideTol);
        consider(scene.width, scene.height, "page-corner", guideTol);
        consider(scene.width / 2, scene.height / 2, "page-center", guideTol);
      }
      if (nv.snapPageBorder !== false) {
        considerX(0, "page-border", guideTol);
        considerX(scene.width, "page-border", guideTol);
        considerY(0, "page-border", guideTol);
        considerY(scene.height, "page-border", guideTol);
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
        if (nv.snapObjectMid || nv.snapRotation) {
          consider((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, nv.snapRotation ? "rotation-center" : "object-mid", objTol);
        }
      });
    }
    if ((nv.snapNodes || nv.snapPaths || nv.snapLineMid) && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const pts = pathPoints(item.obj && item.obj.d).map((pt) => worldPoint(item, pt.x, pt.y));
        if (nv.snapNodes) pts.forEach((pt) => consider(pt.x, pt.y, "node", objTol));
        for (let i = 1; i < pts.length; i++) {
          if (nv.snapLineMid) consider((pts[i - 1].x + pts[i].x) / 2, (pts[i - 1].y + pts[i].y) / 2, "line-mid", objTol);
          if (nv.snapPaths) {
            const hit = distToSegment(p.x, p.y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
            if (hit.d <= objTol) consider(hit.x, hit.y, "path", objTol);
          }
        }
      });
    }
    return out;
  }

  function snapTranslation(box, dx, dy, nv, scene, viewScale, ignore) {
    if (!box || !nv || !nv.snapGlobal) return { dx, dy, snapped: false };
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
    if (!best) return { dx, dy, snapped: false };
    return { dx: best.dx, dy: best.dy, snapped: true, kind: best.kind, x: best.x, y: best.y };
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
    dlg.innerHTML = '<strong>Guideline</strong><div>X <input id="guide-x" type="number" step="0.1"></div>' +
      '<div>Y <input id="guide-y" type="number" step="0.1"></div>' +
      '<div>Angle <input id="guide-angle" type="number" step="0.1"></div>' +
      '<label><input id="guide-lock" type="checkbox"> Lock</label> ' +
      '<button type="button" id="guide-ok">OK</button> <button type="button" id="guide-del">Delete</button>';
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
    return new Promise((resolve) => {
      document.getElementById("guide-ok").onclick = async () => {
        guide.x = Number(document.getElementById("guide-x").value) || 0;
        guide.y = Number(document.getElementById("guide-y").value) || 0;
        const ang = Number(document.getElementById("guide-angle").value) || 0;
        guide.ox = Math.cos(ang * Math.PI / 180);
        guide.oy = Math.sin(ang * Math.PI / 180);
        guide.locked = document.getElementById("guide-lock").checked;
        dlg.hidden = true;
        if (ed) await ed.saveNamedview();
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

  global.InkSnap = {
    parseNamedview, serializeNamedview, snapPoint, snapTranslation, hitGuide,
    drawGrid, drawGuides, editGuide, SNAP_DISTANCE_PX, nearest, distToSegment,
  };
})(window);
