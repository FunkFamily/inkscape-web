/* Snapping, guides, and grids. Behaviour follows Inkscape namedview settings. */
(function (global) {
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
      snapGlobal: root["inkscape:snap-global"] !== "false",
      snapBBox: root["inkscape:snap-bbox"] !== "false",
      snapNodes: root["inkscape:snap-nodes"] !== "false",
      snapGrids: root["inkscape:snap-grids"] !== "false",
      snapGuides: root["inkscape:snap-guides"] !== "false",
      snapPage: root["inkscape:snap-page"] !== "false",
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

  function snapPoint(p, nv, scene, viewScale, opts) {
    const out = { x: p.x, y: p.y, snapped: false, kind: "" };
    if (!nv || !nv.snapGlobal) return out;
    const tol = 8 / Math.max(viewScale || 1, 0.1);
    let best = tol;
    function consider(x, y, kind) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best) {
        best = d;
        out.x = x;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerX(x, kind) {
      const d = Math.abs(p.x - x);
      if (d < best) {
        best = d;
        out.x = x;
        out.snapped = true;
        out.kind = kind;
      }
    }
    function considerY(y, kind) {
      const d = Math.abs(p.y - y);
      if (d < best) {
        best = d;
        out.y = y;
        out.snapped = true;
        out.kind = kind;
      }
    }

    if (nv.snapPage && scene) {
      consider(0, 0, "page");
      consider(scene.width, 0, "page");
      consider(0, scene.height, "page");
      consider(scene.width, scene.height, "page");
      considerX(0, "page");
      considerX(scene.width, "page");
      considerY(0, "page");
      considerY(scene.height, "page");
    }
    if (nv.snapGrids && nv.showgrid) {
      (nv.grids || []).forEach((g) => {
        if (!g.enabled) return;
        const x = nearest(p.x, g.originx, g.spacingx);
        const y = nearest(p.y, g.originy, g.spacingy);
        consider(x, y, "grid");
      });
    }
    if (nv.snapGuides && nv.showguides) {
      (nv.guides || []).forEach((g) => {
        if (Math.abs(g.oy) > Math.abs(g.ox)) considerY(g.y, "guide");
        else considerX(g.x, "guide");
      });
    }
    if (nv.snapBBox && scene && scene.drawList) {
      scene.drawList.forEach((item) => {
        if (opts && opts.ignore && opts.ignore.has(item.id)) return;
        const b = item.box;
        consider(b.x0, b.y0, "bbox");
        consider(b.x1, b.y0, "bbox");
        consider(b.x0, b.y1, "bbox");
        consider(b.x1, b.y1, "bbox");
        consider((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, "bbox");
        considerX(b.x0, "bbox");
        considerX(b.x1, "bbox");
        considerY(b.y0, "bbox");
        considerY(b.y1, "bbox");
      });
    }
    return out;
  }

  function drawGrid(overlay, svgEl, nv, scene, view) {
    if (!nv || !nv.showgrid) return;
    (nv.grids || []).forEach((g) => {
      if (!g.visible || !g.enabled) return;
      const x0 = 0, y0 = 0, x1 = scene.width, y1 = scene.height;
      const sx = Math.max(1, g.spacingx);
      const sy = Math.max(1, g.spacingy);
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
      const horiz = Math.abs(g.oy) > Math.abs(g.ox);
      overlay.appendChild(svgEl("line", {
        class: "guide",
        "data-guide": g.id,
        x1: horiz ? 0 : g.x,
        y1: horiz ? g.y : 0,
        x2: horiz ? scene.width : g.x,
        y2: horiz ? g.y : scene.height,
        stroke: "#2a7fff",
        "stroke-width": 1 / view.scale,
      }));
    });
  }

  global.InkSnap = { parseNamedview, serializeNamedview, snapPoint, drawGrid, drawGuides };
})(window);
