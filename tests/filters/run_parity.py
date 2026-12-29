#!/usr/bin/env python3
"""Compare browser filter output with desktop Inkscape.

A PARITY.md filter row may be marked parity only when the matching check
in this file passes. Desktop Inkscape must actually run.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path("/tmp/filter-parity")
PLAIN = """<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     width="200" height="200" viewBox="0 0 200 200">
  <g inkscape:groupmode="layer" inkscape:label="Layer 1" id="layer1">
    <rect id="r1" x="40" y="40" width="80" height="80"
          style="fill:#4f8cc9;stroke:#1b1b1b;stroke-width:1.5"/>
  </g>
</svg>
"""


def run(cmd, **kw):
    return subprocess.run(cmd, check=False, text=True, capture_output=True, **kw)


def inkscape_version():
    exe = shutil.which("inkscape")
    if not exe:
        return None, "desktop Inkscape is not installed"
    proc = run(["inkscape", "--version"])
    if proc.returncode != 0:
        return None, (proc.stderr or proc.stdout or "inkscape --version failed").strip()
    return proc.stdout.strip(), None


def inkscape_actions(src: Path, actions: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "xvfb-run", "-a", "inkscape", str(src),
        "--batch-process",
        f"--actions={actions};export-filename:{dest};export-overwrite;export-do",
    ]
    proc = run(cmd)
    if proc.returncode != 0 or not dest.exists():
        raise RuntimeError(f"Inkscape actions failed: {proc.stderr or proc.stdout}")


def inkscape_png(src: Path, dest: Path):
    proc = run(["xvfb-run", "-a", "inkscape", str(src), f"--export-filename={dest}", "--export-dpi=96"])
    if proc.returncode != 0 or not dest.exists():
        raise RuntimeError(f"Inkscape PNG export failed: {proc.stderr or proc.stdout}")


def parse_filter_block(svg: str):
    m = re.search(r"<filter\b[\s\S]*?</filter>", svg)
    if not m:
        return None
    block = m.group(0)
    attrs = dict(re.findall(r'([:\w.-]+)="([^"]*)"', block.split(">", 1)[0]))
    prims = []
    for tag, raw in re.findall(r"<(fe[A-Za-z]+)\b([^>]*)/?>", block):
        prims.append({"tag": tag, "attrs": dict(re.findall(r'([:\w.-]+)="([^"]*)"', raw))})
    return {"attrs": attrs, "prims": prims}


def object_has_filter(svg: str) -> bool:
    return bool(re.search(r'filter\s*[:=]\s*"?url\(#', svg))


def strip_ids(prims):
    out = []
    for p in prims:
        attrs = {k: v for k, v in p["attrs"].items() if k != "id"}
        out.append({"tag": p["tag"], "attrs": attrs})
    return out


def compare_png(a: Path, b: Path):
    from PIL import Image
    ia = Image.open(a).convert("RGBA")
    ib = Image.open(b).convert("RGBA")
    if ia.size != ib.size:
        return {"match": False, "reason": f"size {ia.size} vs {ib.size}"}
    pa, pb = ia.load(), ib.load()
    w, h = ia.size
    diff = 0
    maxd = 0
    total = w * h
    for y in range(h):
        for x in range(w):
            da = pa[x, y]
            db = pb[x, y]
            d = max(abs(da[i] - db[i]) for i in range(4))
            if d:
                diff += 1
                maxd = max(maxd, d)
    return {
        "match": diff == 0,
        "pixels_different": diff,
        "pixels_total": total,
        "max_channel_delta": maxd,
        "pct_different": round(100.0 * diff / total, 3),
    }


def chrome_render(svg_path: Path, png_path: Path, port: int):
    html = f"""<!DOCTYPE html><html><body style="margin:0;background:#fff">
<canvas id="c" width="200" height="200"></canvas>
<script>
const svg = {json.dumps(svg_path.read_text())};
const img = new Image();
img.onload = () => {{
  const c = document.getElementById('c');
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,200,200);
  ctx.drawImage(img, 0, 0, 200, 200);
  document.body.dataset.ready = '1';
}};
img.src = URL.createObjectURL(new Blob([svg], {{type:'image/svg+xml'}}));
</script></body></html>"""
    page = OUT / (svg_path.stem + "-render.html")
    page.write_text(html)
    shot = OUT / (svg_path.stem + "-chrome.png")
    proc = run([
        "timeout", "20",
        "google-chrome", "--headless=new", "--disable-gpu", "--no-sandbox",
        "--user-data-dir=/tmp/filter-parity-chrome",
        "--virtual-time-budget=3000",
        f"--screenshot={shot}", "--window-size=200,200",
        page.as_uri(),
    ])
    if not shot.exists():
        raise RuntimeError(f"Chrome render failed: {proc.stderr or proc.stdout}")
    # Chrome screenshot includes extra chrome; crop to 200x200 if needed
    from PIL import Image
    im = Image.open(shot).convert("RGBA")
    im.crop((0, 0, 200, 200)).save(png_path)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {
        "inkscape": None,
        "inkscape_error": None,
        "checks": {},
    }
    version, err = inkscape_version()
    report["inkscape"] = version
    report["inkscape_error"] = err
    if err:
        print(json.dumps(report, indent=2))
        (OUT / "report.json").write_text(json.dumps(report, indent=2))
        return 2

    plain = OUT / "plain.svg"
    plain.write_text(PLAIN)

    node = run(["node", str(ROOT / "tests/filters/apply_web_filters.js"), str(OUT)])
    if node.returncode != 0:
        raise RuntimeError(node.stderr or node.stdout)

    inkscape_actions(plain, "select-by-id:r1;org.inkscape.effect.filter.Blur.noprefs", OUT / "ink-blur.svg")
    inkscape_actions(OUT / "ink-blur.svg", "select-by-id:r1;edit-remove-filter", OUT / "ink-nofilter.svg")
    inkscape_actions(plain, "select-by-id:r1;org.inkscape.effect.filter.f031.noprefs", OUT / "ink-inset.svg")

    web_blur = (OUT / "web-blur.svg").read_text()
    ink_blur = (OUT / "ink-blur.svg").read_text()
    web_inset = (OUT / "web-inset.svg").read_text()
    ink_inset = (OUT / "ink-inset.svg").read_text()
    web_none = (OUT / "web-nofilter.svg").read_text()
    ink_none = (OUT / "ink-nofilter.svg").read_text()

    wb, ib = parse_filter_block(web_blur), parse_filter_block(ink_blur)
    wi, ii = parse_filter_block(web_inset), parse_filter_block(ink_inset)

    blur_region_keys = ["x", "y", "width", "height"]
    blur_region_match = bool(wb and ib) and all(wb["attrs"].get(k) == ib["attrs"].get(k) for k in blur_region_keys)
    blur_prim_match = bool(wb and ib) and strip_ids(wb["prims"]) == strip_ids(ib["prims"])
    inset_prim_match = bool(wi and ii) and strip_ids(wi["prims"]) == strip_ids(ii["prims"])
    inset_label_match = bool(wi and ii) and wi["attrs"].get("inkscape:label") == ii["attrs"].get("inkscape:label")
    web_filter_attr = re.search(r'\sfilter="[^"]*"', web_none)
    ink_filter_attr = re.search(r'filter\s*[:=]', ink_none)
    remove_match = (not object_has_filter(web_none)) and (not object_has_filter(ink_none))
    remove_identity = (web_filter_attr is None) and (ink_filter_attr is None)

    report["checks"]["blur_region"] = {
        "pass": blur_region_match,
        "web": {k: wb["attrs"].get(k) for k in blur_region_keys} if wb else None,
        "inkscape": {k: ib["attrs"].get(k) for k in blur_region_keys} if ib else None,
    }
    report["checks"]["blur_primitives"] = {
        "pass": blur_prim_match,
        "web": strip_ids(wb["prims"]) if wb else None,
        "inkscape": strip_ids(ib["prims"]) if ib else None,
    }
    report["checks"]["inset_primitives"] = {
        "pass": inset_prim_match,
        "web": strip_ids(wi["prims"]) if wi else None,
        "inkscape": strip_ids(ii["prims"]) if ii else None,
    }
    report["checks"]["inset_label"] = {"pass": inset_label_match}

    inkscape_png(OUT / "web-blur.svg", OUT / "web-blur-inkscape.png")
    inkscape_png(OUT / "ink-blur.svg", OUT / "ink-blur-inkscape.png")
    inkscape_png(OUT / "web-inset.svg", OUT / "web-inset-inkscape.png")
    inkscape_png(OUT / "ink-inset.svg", OUT / "ink-inset-inkscape.png")
    report["checks"]["blur_png_inkscape_identity"] = compare_png(
        OUT / "web-blur-inkscape.png", OUT / "ink-blur-inkscape.png"
    )
    report["checks"]["blur_png_inkscape_identity"]["pass"] = report["checks"]["blur_png_inkscape_identity"]["match"]
    report["checks"]["inset_png_inkscape_identity"] = compare_png(
        OUT / "web-inset-inkscape.png", OUT / "ink-inset-inkscape.png"
    )
    report["checks"]["inset_png_inkscape_identity"]["pass"] = report["checks"]["inset_png_inkscape_identity"]["match"]
    report["checks"]["remove_filters"] = {
        "pass": remove_match,
        "web_has_filter": object_has_filter(web_none),
        "inkscape_has_filter": object_has_filter(ink_none),
        "identity_pass": remove_identity,
        "web_filter_attr": web_filter_attr.group(0).strip() if web_filter_attr else None,
        "note": "Inkscape removes the filter property. This engine currently leaves filter=\"\" because the WASM build cannot be rebuilt here.",
    }

    # Visual compare: same SVG rendered by desktop Inkscape and by Chrome.
    try:
        chrome_render(OUT / "web-blur.svg", OUT / "web-blur-chrome.png", 0)
        report["checks"]["blur_png_chrome_vs_inkscape"] = compare_png(
            OUT / "web-blur-chrome.png", OUT / "web-blur-inkscape.png"
        )
        report["checks"]["blur_png_chrome_vs_inkscape"]["pass"] = report["checks"]["blur_png_chrome_vs_inkscape"]["match"]
    except Exception as exc:
        report["checks"]["blur_png_chrome_vs_inkscape"] = {"pass": False, "error": str(exc)}

    try:
        chrome_render(OUT / "web-inset.svg", OUT / "web-inset-chrome.png", 0)
        report["checks"]["inset_png_chrome_vs_inkscape"] = compare_png(
            OUT / "web-inset-chrome.png", OUT / "web-inset-inkscape.png"
        )
        report["checks"]["inset_png_chrome_vs_inkscape"]["pass"] = report["checks"]["inset_png_chrome_vs_inkscape"]["match"]
    except Exception as exc:
        report["checks"]["inset_png_chrome_vs_inkscape"] = {"pass": False, "error": str(exc)}

    # Filter Editor / Gallery / Remove Filters parity gates.
    report["parity"] = {
        "FilterEffects": bool(
            report["checks"]["blur_primitives"]["pass"]
            and report["checks"]["blur_region"]["pass"]
            and report["checks"].get("blur_png_chrome_vs_inkscape", {}).get("pass")
        ),
        "FilterGallery": bool(
            report["checks"]["inset_primitives"]["pass"]
            and report["checks"]["inset_label"]["pass"]
            and report["checks"].get("inset_png_chrome_vs_inkscape", {}).get("pass")
        ),
        "RemoveFilters": bool(report["checks"]["remove_filters"]["pass"] and report["checks"]["remove_filters"]["identity_pass"]),
    }

    (OUT / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        sys.exit(1)
