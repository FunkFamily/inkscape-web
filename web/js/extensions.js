/* Run Inkscape Python extensions in the browser with Pyodide. */
(function () {
  const EXTENSIONS = [
    { id: "org.ekips.output.dxf_outlines", name: "Desktop Cutting Plotter R14", file: "dxf_outlines.py", kind: "output", ext: "dxf", run: true, note: "Python DXF writer. Needs shapes as paths." },
    { id: "org.inkscape.output.dxf_twelve", name: "Desktop Cutting Plotter R12", file: "dxf12_outlines.py", kind: "output", ext: "dxf", run: true, note: "Python DXF R12 writer." },
    { id: "org.ekips.output.hpgl_output", name: "HPGL Output", file: "hpgl_output.py", kind: "output", ext: "hpgl", run: true, note: "Python HPGL writer." },
    { id: "org.inkscape.output.fxg", name: "FXG Output", file: "svg2fxg.xsl", kind: "xslt", ext: "fxg", run: true, note: "XSLT, not Python. Runs in the browser XSLT engine." },
    { id: "org.inkscape.output.synfig_export", name: "Synfig Output", file: "synfig_output.py", kind: "output", ext: "sif", run: true, note: "Python Synfig writer. The browser skips the desktop Inkscape preprocess step." },
    { id: "org.inkscape.output.html5canvas", name: "HTML5 canvas", file: "ink2canvas.py", kind: "output", ext: "html", run: true, note: "Python HTML canvas writer." },
    { id: "com.kaioa.export_gimp_palette", name: "GIMP Palette", file: "export_gimp_palette.py", kind: "output", ext: "gpl", run: true, note: "Python palette writer." },
    { id: "org.inkscape.output.tar_layers", name: "Layers as SVG tar", file: "tar_layers.py", kind: "output", ext: "tar", run: true, note: "Python tar of one SVG per layer." },
    { id: "org.inkscape.output.compressed_media", name: "Compressed SVG with media", file: "media_zip.py", kind: "output", ext: "zip", run: true, note: "Python zip writer." },
    { id: "org.inkscape.output.scour_inkscape", name: "Optimized SVG", file: "output_scour.py", kind: "output", ext: "svg", run: true, note: "Uses Scour. Needs packaging and scour in Pyodide." },
    { id: "org.inkscape.raster.jpg_output", name: "Export to JPEG", file: "raster_output_jpg.py", kind: "raster", ext: "jpg", run: true, note: "Converts a PNG from this editor to JPEG with Pillow." },
    { id: "org.inkscape.raster.tiff_output", name: "Export to TIFF", file: "raster_output_tiff.py", kind: "raster", ext: "tiff", run: true, note: "Converts a PNG from this editor to TIFF with Pillow." },
    { id: "org.inkscape.raster.webp_output", name: "Export to WebP", file: "raster_output_webp.py", kind: "raster", ext: "webp", run: true, note: "Converts a PNG from this editor to WebP with Pillow." },
    { id: "org.inkscape.raster.png_output", name: "Optimized PNG", file: "raster_output_png.py", kind: "raster", ext: "png", run: false, note: "Needs the desktop optipng program." },
    { id: "com.activdesign.export.scribus", name: "PDF via Scribus", file: "scribus_export_pdf.py", kind: "output", ext: "pdf", run: false, note: "Needs the desktop Scribus program." },
    { id: "org.ekips.output.gimp_xcf", name: "GIMP XCF", file: "gimp_xcf.py", kind: "output", ext: "xcf", run: false, note: "Needs the desktop GIMP program." },
    { id: "jessyink.export", name: "JessyInk zip", file: "jessyink_export.py", kind: "output", ext: "zip", run: false, note: "Needs Inkscape to snapshot slides, which this browser cannot start." },
    { id: "org.inkscape.output.xaml_output", name: "XAML Output", file: "", kind: "output", ext: "xaml", run: false, note: "XAML lives in a separate Inkscape extension package that is not on this branch." },
    { id: "org.inkscape.color.brighter", name: "Brighter", file: "color_brighter.py", kind: "effect", run: true, note: "Lightens selected colours." },
    { id: "org.inkscape.color.darker", name: "Darker", file: "color_darker.py", kind: "effect", run: true, note: "Darkens selected colours." },
    { id: "org.inkscape.color.grayscale", name: "Greyscale", file: "color_grayscale.py", kind: "effect", run: true, note: "Turns selected colours grey." },
    { id: "org.inkscape.color.negative", name: "Negative", file: "color_negative.py", kind: "effect", run: true, note: "Inverts selected colours." },
    { id: "org.inkscape.color.blackandwhite", name: "Black and white", file: "color_blackandwhite.py", kind: "effect", run: true, note: "Turns selected colours black or white." },
    { id: "org.inkscape.filter.add_nodes", name: "Add Nodes", file: "addnodes.py", kind: "effect", run: true, note: "Adds nodes to selected paths." },
    { id: "org.cutlings.clean_up_path", name: "Clean up path", file: "clean_up_path.py", kind: "effect", run: true, note: "Cleans selected paths." },
    { id: "org.inkscape.color.desaturate", name: "Desaturate", file: "color_desaturate.py", kind: "effect", category: "Color", run: true, note: "Reduces colour saturation." },
    { id: "org.inkscape.color.lesslight", name: "Less lightness", file: "color_lesslight.py", kind: "effect", category: "Color", run: true, note: "Darkens selected colours in HSL." },
    { id: "org.inkscape.color.morelight", name: "More lightness", file: "color_morelight.py", kind: "effect", category: "Color", run: true, note: "Lightens selected colours in HSL." },
    { id: "org.inkscape.color.lesshue", name: "Less hue", file: "color_lesshue.py", kind: "effect", category: "Color", run: true, note: "Shifts hue down." },
    { id: "org.inkscape.color.morehue", name: "More hue", file: "color_morehue.py", kind: "effect", category: "Color", run: true, note: "Shifts hue up." },
    { id: "org.inkscape.color.lesssaturation", name: "Less saturation", file: "color_lesssaturation.py", kind: "effect", category: "Color", run: true, note: "Reduces saturation." },
    { id: "org.inkscape.color.moresaturation", name: "More saturation", file: "color_moresaturation.py", kind: "effect", category: "Color", run: true, note: "Increases saturation." },
    { id: "org.inkscape.color.removeblue", name: "Remove blue", file: "color_removeblue.py", kind: "effect", category: "Color", run: true, note: "Removes the blue channel." },
    { id: "org.inkscape.color.removegreen", name: "Remove green", file: "color_removegreen.py", kind: "effect", category: "Color", run: true, note: "Removes the green channel." },
    { id: "org.inkscape.color.removered", name: "Remove red", file: "color_removered.py", kind: "effect", category: "Color", run: true, note: "Removes the red channel." },
    { id: "org.inkscape.flatten", name: "Flatten beziers", file: "flatten.py", kind: "effect", category: "Modify Path", run: true, note: "Flattens curves in selected paths." },
    { id: "org.inkscape.straightseg", name: "Straighten segments", file: "straightseg.py", kind: "effect", category: "Modify Path", run: true, note: "Straightens nearly straight segments." },
  ];

  let pyodide = null;
  let pyReady = null;
  let filesMounted = false;

  function log(text) {
    const el = document.getElementById("ext-log");
    if (el) el.textContent = text;
  }

  async function loadScript(src) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load " + src));
      document.head.appendChild(s);
    });
  }

  async function mountExtensions(py) {
    if (filesMounted) return;
    const manifest = await (await fetch("extensions/manifest.json")).json();
    py.FS.mkdirTree("/extensions");
    for (const rel of manifest) {
      const url = "extensions/" + rel;
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = new Uint8Array(await res.arrayBuffer());
      const full = "/extensions/" + rel;
      const dir = full.slice(0, full.lastIndexOf("/"));
      py.FS.mkdirTree(dir);
      py.FS.writeFile(full, buf);
    }
    filesMounted = true;
  }

  async function ensurePyodide() {
    if (pyodide) return pyodide;
    if (pyReady) return pyReady;
    pyReady = (async () => {
      log("Loading Python in this browser…");
      if (!window.loadPyodide) await loadScript("pyodide/pyodide.js");
      pyodide = await loadPyodide({ indexURL: "pyodide/" });
      await pyodide.loadPackage(["lxml", "cssselect", "numpy", "pillow", "packaging", "micropip"]);
      await mountExtensions(pyodide);
      pyodide.runPython(`
import sys, os
sys.path.insert(0, "/extensions")
os.chdir("/extensions")
`);
      log("Python is ready.");
      return pyodide;
    })();
    return pyReady;
  }

  function download(name, bytes, mime) {
    const blob = new Blob([bytes], { type: mime || "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function pngBytes() {
    const svg = await InkEngine.saveSvg();
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    const c = document.createElement("canvas");
    c.width = window.InkEditor.scene.width;
    c.height = window.InkEditor.scene.height;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    const blob = await new Promise((resolve) => c.toBlob(resolve, "image/png"));
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function runXslt() {
    const svg = await InkEngine.saveSvg();
    const xslText = await (await fetch("extensions/svg2fxg.xsl")).text();
    const parser = new DOMParser();
    const xml = parser.parseFromString(svg, "image/svg+xml");
    const xsl = parser.parseFromString(xslText, "application/xml");
    const proc = new XSLTProcessor();
    proc.importStylesheet(xsl);
    const out = proc.transformToDocument(xml);
    const text = new XMLSerializer().serializeToString(out);
    download("drawing.fxg", text, "application/xml");
    return text;
  }

  async function runExtension(ext) {
    const ed = window.InkEditor;
    if (!ext.run) {
      log(ext.name + " cannot run in the browser.\n" + ext.note);
      ed.setStatus(ext.name + " cannot run in this browser.");
      return { ok: false, reason: ext.note };
    }
    ed.setStatus("Running " + ext.name + "…");
    if (ext.kind === "xslt") {
      const text = await runXslt();
      log(ext.name + " finished.\n" + ext.note);
      ed.setStatus(ext.name + " finished.");
      return { ok: true, text };
    }
    const py = await ensurePyodide();
    let svg = await InkEngine.saveSvg();
    py.FS.writeFile("/tmp-input.svg", svg);
    let inputPath = "/tmp-input.svg";
    if (ext.kind === "raster") {
      const png = await pngBytes();
      py.FS.writeFile("/tmp-input.png", png);
      py.runPython(`
from PIL import Image
im = Image.open("/tmp-input.png")
im.save("/tmp-input.png", dpi=(96, 96))
`);
      inputPath = "/tmp-input.png";
    }
    const needsPaths = [
      "org.ekips.output.dxf_outlines",
      "org.ekips.output.hpgl_output",
      "org.inkscape.output.synfig_export",
    ].includes(ext.id);
    if (needsPaths || ext.id === "org.inkscape.filter.add_nodes" || ext.id === "org.cutlings.clean_up_path" || ext.id === "org.inkscape.flatten" || ext.id === "org.inkscape.straightseg") {
      if (needsPaths) await InkEngine.run("selectAllLayers");
      await InkEngine.call("convertToPath");
      await ed.syncFromEngine();
      svg = await InkEngine.saveSvg();
      py.FS.writeFile("/tmp-input.svg", svg);
    }
    const ids = (ed.state() && ed.state().selection ? ed.state().selection : []).map((id) => "--id=" + id).join(" ");
    const outPath = "/tmp-output." + (ext.ext || "svg");
    const code = `
import io, os, sys, runpy, traceback
from inkex import command as inkcmd
from inkex import extensions as inkext

def _no_inkscape(*args, **kwargs):
    # Browser stand-in: the drawing is already prepared by the web editor.
    return ""

inkcmd.inkscape = _no_inkscape
inkcmd.is_inkscape_available = lambda: False
inkext.inkscape = _no_inkscape

sys.argv = [${JSON.stringify(ext.file)}]
${ext.kind === "effect" ? `ids = """${ids}""".split()
sys.argv += ids` : ""}
sys.argv += ["--output", ${JSON.stringify(outPath)}, ${JSON.stringify(inputPath)}]
out = io.BytesIO()
# Keep stdout/stderr for the dialog log.
_stdout, _stderr = sys.stdout, sys.stderr
sys.stdout = io.StringIO()
sys.stderr = io.StringIO()
err = ""
try:
    runpy.run_path(${JSON.stringify("/extensions/" + ext.file)}, run_name="__main__")
except SystemExit as e:
    if e.code not in (0, None):
        err = "exit " + str(e.code)
except Exception:
    err = traceback.format_exc()
log = sys.stdout.getvalue() + sys.stderr.getvalue()
sys.stdout, sys.stderr = _stdout, _stderr
(err, log)
`;
    let err = "";
    let pylog = "";
    try {
      const result = py.runPython(code);
      err = result.get(0);
      pylog = result.get(1);
      result.destroy();
    } catch (e) {
      err = String(e && e.message ? e.message : e);
    }
    if (err) {
      log(ext.name + " failed.\n" + err + "\n" + pylog);
      ed.setStatus(ext.name + " failed.");
      return { ok: false, reason: err, log: pylog };
    }
    if (ext.kind === "effect") {
      let next = svg;
      try { next = py.FS.readFile(outPath, { encoding: "utf8" }); }
      catch (e) {
        try { next = py.FS.readFile("/tmp-input.svg", { encoding: "utf8" }); } catch (e2) { /* keep */ }
      }
      // Effect extensions write SVG to stdout/--output.
      if (!next || next.indexOf("<svg") === -1) {
        log(ext.name + " did not return SVG.\n" + pylog);
        return { ok: false, reason: "no svg", log: pylog };
      }
      const ok = await InkEngine.call("loadSvg", next);
      if (!ok) throw new Error(InkEngine.lastError() || "Could not apply the extension result");
      await ed.syncFromEngine();
      log(ext.name + " finished.\n" + pylog);
      ed.setStatus(ext.name + " finished.");
      return { ok: true, svg: next };
    }
    const data = py.FS.readFile(outPath);
    download("drawing." + ext.ext, data);
    log(ext.name + " finished and downloaded.\n" + pylog);
    ed.setStatus(ext.name + " finished.");
    return { ok: true, bytes: data };
  }

  function fillDialog() {
    const body = document.querySelector('.dialog-body[data-dialog="extensions"]');
    if (!body) return;
    body.innerHTML = `
      <p class="hint">These are real Inkscape extensions. Python ones run in this browser with Pyodide, on your machine. Search or pick a category, then run one.</p>
      <input class="ext-search" id="ext-search" type="search" placeholder="Search extensions">
      <div class="ext-cats" id="ext-cats"></div>
      <div class="ext-list" id="ext-list"></div>
      <div id="ext-log" class="ext-log">Python loads the first time you run an extension.</div>
    `;
    const cats = ["All", "Export", "Color", "Modify Path", "Cannot run"];
    const catBox = document.getElementById("ext-cats");
    cats.forEach((cat) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = cat;
      b.dataset.cat = cat;
      if (cat === "All") b.classList.add("active");
      catBox.appendChild(b);
    });
    function categoryOf(ext) {
      if (!ext.run) return "Cannot run";
      if (ext.category) return ext.category;
      if (ext.kind === "effect") return ext.file.indexOf("color_") === 0 ? "Color" : "Modify Path";
      return "Export";
    }
    function renderList() {
      const q = (document.getElementById("ext-search").value || "").toLowerCase();
      const active = (catBox.querySelector("button.active") || {}).dataset?.cat || "All";
      const list = document.getElementById("ext-list");
      list.innerHTML = EXTENSIONS.filter((ext) => {
        const cat = categoryOf(ext);
        if (active !== "All" && cat !== active) return false;
        return !q || ext.name.toLowerCase().includes(q) || ext.id.toLowerCase().includes(q);
      }).map((ext) => {
        const status = ext.run ? "runs" : "does not run";
        const cls = ext.run ? "ext-status-run" : "ext-status-no";
        return `<button type="button" data-ext="${ext.id}">${ext.name} — <span class="${cls}">${status}</span></button>`;
      }).join("");
      list.querySelectorAll("[data-ext]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const ext = EXTENSIONS.find((e) => e.id === btn.dataset.ext);
          runExtension(ext).catch((err) => {
            log(String(err && err.message ? err.message : err));
            window.InkEditor.setStatus("Extension failed.");
          });
        });
      });
    }
    document.getElementById("ext-search").addEventListener("input", renderList);
    catBox.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        catBox.querySelectorAll("button").forEach((el) => el.classList.toggle("active", el === btn));
        renderList();
      });
    });
    renderList();
  }

  function ready(fn) {
    if (window.InkEditor) fn();
    else window.addEventListener("ink-ready", fn, { once: true });
  }

  ready(() => {
    fillDialog();
    window.InkExtensions = { EXTENSIONS, runExtension, ensurePyodide };
  });
})();
