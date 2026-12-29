/* Snapping, guides, and grids.
 * Defaults follow desktop Inkscape 1.2: snap distance in screen pixels,
 * grid/guide/bbox/page targets, and namedview persistence.
 * Source reference: src/snap.cpp, src/snap-preferences, share/ui/toolbar-snap.ui
 */
(function (global) {
  const SNAP_DISTANCE_PX = 10; // Inkscape default snap tolerance is about 10 screen px

  function parseAttrs(tag) {
    const attrs = {};
    const re = /([:\w-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(tag))) attrs[m[1]] = m[2];
    return attrs;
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
      });
    }
    if (!grids.length) {
      grids.push({
        id: "grid1", type: "xygrid", enabled: true, visible: true,
        originx: 0, originy: 0, spacingx: 10, spacingy: 10, empspacing: 5,
      });
    }
    return {
      showguides: root.showguides !== "false",
      showgrid: root.showgrid === "true",
      gridsEnabled: root["inkscape:document-units"] ? true : true,
      snapGlobal: root["inkscape:snap-global"] !== "false",
      snapBBox: root["inkscape:snap-bbox"] !== "false",
      snapBBoxEdge: root["inkscape:bbox-paths"] !== "true",
      snapBBoxCorner: true,
      snapBBoxMid: true,
      snapNodes: root["inkscape:snap-nodes"] !== "false",
      snapGrids: root["inkscape:snap-grids"] !== "false",
      snapGuides: root["inkscape:snap-guides"] !== "false",
      snapPage: root["inkscape:snap-page"] !== "false" && root["inkscape:snap-page"] !== "0",
      snapPageBorder: true,
      snapPageCorner: true,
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
    ];
    let xml = "<sodipodi:namedview " + flags.join(" ") + ">";
    (nv.grids || []).forEach((g) => {
      xml += '<inkscape:grid type="' + (g.type || "xygrid") + '" id="' + g.id +
        '" enabled="' + (g.enabled ? "true" : "false") +
        '" visible="' + (g.visible ? "true" : "false") +
        '" originx="' + g.originx + '" originy="' + g.originy +
        '" spacingx="' + g.spacingx + '" spacingy="' + g.spacingy +
        '" empspacing="' + (g.empspacing || 5) + '" />';
    });
    (nv.guides || []).forEach((g) => {
      xml += '<sodipodi:guide id="' + g.id + '" position="' + g.x + "," + g.y +
        '" orientation="' + g.ox + "," + g.oy + '"' +
        (g.locked ? ' inkscape:locked="true"' : "") + " />";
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
    return { x, y, d: Math.hypot(px - x, py - y) };
  }

  function snapPoint(p, nv, scene, viewScale, opts) {
    const out = { x: p.x, y: p.y, snapped: false, kind: "" };
    if (!nv || !nv.snapGlobal) return out;
    const tol = SNAP_DISTANCE_PX / Math.max(viewScale || 1, 0.1);
    let best = tol;
    function consider(x, y, kind) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= best) {
        best = d;
        out.x = x;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerX(x, kind) {
      const d = Math.abs(p.x - x);
      if (d <= best) {
        best = d;
        out.x = x;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerY(y, kind) {
      const d = Math.abs(p.y - y);
      if (d <= best) {
        best = d;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }

    if (nv.snapPage && scene) {
      consider(0, 0, "page-corner");
      consider(scene.width, 0, "page-corner");
      consider(0, scene.height, "page-corner");
      consider(scene.width, scene.height, "page-corner");
      considerX(0, "page-border");
      considerX(scene.width, "page-border");
      considerY(0, "page-border");
      considerY(scene.height, "page-border");
    }
    // Inkscape snaps to enabled grids even when the grid is hidden.
    if (nv.snapGrids) {
      (nv.grids || []).forEach((g) => {
        if (!g.enabled) return;
        const x = nearest(p.x, g.originx, g.spacingx);
        const y = nearest(p.y, g.originy, g.spacingy);
        consider(x, y, "grid-intersect");
        considerX(x, "grid-line");
        considerY(y, "grid-line");
      });
    }
    if (nv.snapGuides && nv.showguides) {
      (nv.guides || []).forEach((g) => {
        const horiz = Math.abs(g.oy) > Math.abs(g.ox) && Math.abs(g.ox) < 1e-9;
        const vert = Math.abs(g.ox) > Math.abs(g.oy) && Math.abs(g.oy) < 1e-9;
        if (horiz) considerY(g.y, "guide");
        else if (vert) considerX(g.x, "guide");
        else {
          // orientation is the guide direction in Inkscape namedview
          const hit = distToSegment(p.x, p.y, g.x - g.ox * 1e5, g.y - g.oy * 1e5, g.x + g.ox * 1e5, g.y + g.oy * 1e5);
          if (hit.d <= best) consider(hit.x, hit.y, "guide");
        }
        consider(g.x, g.y, "guide-origin");
      });
    }
    if (nv.snapBBox && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const b = item.box;
        consider(b.x0, b.y0, "bbox-corner");
        consider(b.x1, b.y0, "bbox-corner");
        consider(b.x0, b.y1, "bbox-corner");
        consider(b.x1, b.y1, "bbox-corner");
        consider((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, "bbox-mid");
        consider((b.x0 + b.x1) / 2, b.y0, "bbox-edge-mid");
        consider((b.x0 + b.x1) / 2, b.y1, "bbox-edge-mid");
        consider(b.x0, (b.y0 + b.y1) / 2, "bbox-edge-mid");
        consider(b.x1, (b.y0 + b.y1) / 2, "bbox-edge-mid");
        considerX(b.x0, "bbox-edge");
        considerX(b.x1, "bbox-edge");
        considerY(b.y0, "bbox-edge");
        considerY(b.y1, "bbox-edge");
      });
    }
    if (nv.snapNodes && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const nums = String(item.obj.d || "").match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
        if (!nums) return;
        for (let i = 0; i + 1 < nums.length; i += 2) {
          consider(Number(nums[i]), Number(nums[i + 1]), "node");
        }
      });
    }
    return out;
  }

  function drawGrid(overlay, svgEl, nv, scene, view) {
    if (!nv || !nv.showgrid) return;
    (nv.grids || []).forEach((g) => {
      if (!g.visible || !g.enabled) return;
      const x0 = 0, y0 = 0, x1 = scene.width, y1 = scene.height;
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
        stroke: g.locked ? "#8888cc" : "#2a7fff",
        "stroke-width": 1 / view.scale,
      }));
    });
  }

  global.InkSnap = {
    parseNamedview, serializeNamedview, snapPoint, drawGrid, drawGuides,
    SNAP_DISTANCE_PX, nearest,
  };
})(window);
