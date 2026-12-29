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
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path("/tmp/filter-parity")
APPIMAGE_15 = Path("/tmp/inkscape-15/Inkscape-5ebced1.AppImage")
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


def find_inkscape():
    candidates = []
    env = os.environ.get("INKSCAPE_BIN")
    if env:
        candidates.append(env)
    if APPIMAGE_15.exists():
        candidates.append(str(APPIMAGE_15))
    which = shutil.which("inkscape")
    if which:
        candidates.append(which)
    for exe in candidates:
        if not exe or not Path(exe).exists():
            continue
        version, err = inkscape_version(exe)
        if err or not version:
            continue
        if "1.5" in version:
            return exe
    return None


def inkscape_version(exe: str):
    proc = run([exe, "--version"])
    if proc.returncode != 0:
        return None, (proc.stderr or proc.stdout or "inkscape --version failed").strip()
    for line in (proc.stdout or "").splitlines():
        if line.startswith("Inkscape "):
            return line.strip(), None
    return (proc.stdout or "").strip(), None


def inkscape_actions(exe: str, src: Path, actions: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "xvfb-run", "-a", exe, str(src),
        "--batch-process",
        f"--actions={actions};export-filename:{dest};export-overwrite;export-do",
    ]
    proc = run(cmd)
    if proc.returncode != 0 or not dest.exists():
        raise RuntimeError(f"Inkscape actions failed: {proc.stderr or proc.stdout}")


def inkscape_png(exe: str, src: Path, dest: Path):
    proc = run(["xvfb-run", "-a", exe, str(src), f"--export-filename={dest}", "--export-dpi=96"])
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


def object_filter_value(svg: str):
    # Look at the first shape after defs, not the unused filter definition.
    body = svg.split("</defs>", 1)[-1]
    m = re.search(r'filter\s*[:=]\s*"?(url\([^)]+\))"?', body)
    return m.group(1) if m else None


def object_has_empty_filter(svg: str) -> bool:
    body = svg.split("</defs>", 1)[-1]
    return bool(re.search(r'filter\s*[:=]\s*""', body) or re.search(r'\sfilter=""', body))


def strip_ids(prims):
    out = []
    for p in prims:
        attrs = {k: v for k, v in p["attrs"].items() if k != "id"}
        out.append({"tag": p["tag"], "attrs": attrs})
    return out


def on_white(path: Path):
    from PIL import Image
    im = Image.open(path).convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
    return Image.alpha_composite(bg, im)


def compare_png_raw(a: Path, b: Path):
    """Compare stored PNG pixels. Empty pixels must match as stored."""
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
        "browser_empty": list(ia.getpixel((0, 0))),
        "inkscape_empty": list(ib.getpixel((0, 0))),
    }


def compare_png(a: Path, b: Path):
    ia, ib = on_white(a), on_white(b)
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
            d = max(abs(da[i] - db[i]) for i in range(3))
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


def browser_render(svg_path: Path, png_path: Path):
    """Draw the saved file with the same Cairo filter renderer the editor canvas uses."""
    from playwright.sync_api import sync_playwright
    import base64
    import urllib.request

    svg = svg_path.read_text()
    defs = re.search(r"<defs[\s\S]*?</defs>", svg)
    filt = re.search(r"filter:url\(#([^)]+)\)", svg)
    rect = re.search(r'<rect\b[^>]*\bx="([^"]+)"[^>]*\by="([^"]+)"[^>]*\bwidth="([^"]+)"[^>]*\bheight="([^"]+)"', svg)
    if not defs or not filt or not rect:
        raise RuntimeError(f"Could not read the filtered rectangle from {svg_path}")
    x, y, w, h = (float(rect.group(i)) for i in range(1, 5))
    path = f"M {x:g} {y:g} H {x + w:g} V {y + h:g} H {x:g} Z"
    try:
        urllib.request.urlopen("http://127.0.0.1:8080/engine/inkscape-filter.js", timeout=2)
    except Exception as exc:
        raise RuntimeError("Start bash scripts/serve.sh before the browser picture check") from exc

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.goto("http://127.0.0.1:8080/", wait_until="domcontentloaded")
        page.wait_for_function("() => window.InkscapeFilter")
        data = page.evaluate(
            """async ({defs, id, path}) => {
              const mod = await InkscapeFilter();
              const rc = mod.ccall(
                "ink_filter_render",
                "number",
                ["string", "string", "string", "number", "number", "string", "string"],
                [path, "#4f8cc9", "#1b1b1b", 1.5, 1, defs, id]
              );
              if (rc !== 0) throw new Error("filter renderer returned " + rc);
              const x = mod._ink_filter_x();
              const y = mod._ink_filter_y();
              const w = mod._ink_filter_w();
              const h = mod._ink_filter_h();
              const ptr = mod._ink_filter_pixels();
              const tile = document.createElement("canvas");
              tile.width = w;
              tile.height = h;
              const tctx = tile.getContext("2d");
              const image = tctx.createImageData(w, h);
              image.data.set(mod.HEAPU8.subarray(ptr, ptr + w * h * 4));
              tctx.putImageData(image, 0, 0);
              const bytes = mod.HEAPU8.subarray(ptr, ptr + w * h * 4);
              let binary = "";
              for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
              return { x, y, w, h, pixels: btoa(binary) };
            }""",
            {"defs": defs.group(0), "id": filt.group(1), "path": path},
        )
        browser.close()
    from PIL import Image

    # Canvas export stores empty pixels as transparent black. Write the
    # renderer bytes directly so empty pixels stay transparent white, as in
    # the Inkscape 1.5 PNG.
    page = bytearray([255, 255, 255, 0]) * (200 * 200)
    tile = base64.b64decode(data["pixels"])
    x, y, w, h = data["x"], data["y"], data["w"], data["h"]
    for row in range(h):
        dest_y = y + row
        if dest_y < 0 or dest_y >= 200:
            continue
        for col in range(w):
            dest_x = x + col
            if dest_x < 0 or dest_x >= 200:
                continue
            src = (row * w + col) * 4
            dst = (dest_y * 200 + dest_x) * 4
            page[dst:dst + 4] = tile[src:src + 4]
    Image.frombytes("RGBA", (200, 200), bytes(page)).save(png_path)


def display_env():
    env = os.environ.copy()
    if not env.get("DISPLAY"):
        env["DISPLAY"] = ":1"
    return env


def xdotool(*args):
    proc = subprocess.run(["xdotool", *args], check=False, text=True, capture_output=True, env=display_env())
    return proc.stdout.strip()


def wait_for_window(name: str, timeout=12.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        found = xdotool("search", "--name", name)
        if found:
            return found.splitlines()[0]
        time.sleep(0.2)
    raise RuntimeError(f"Inkscape window {name!r} did not appear")


def click_blur_apply(dialog_id: str):
    from PIL import Image
    geo = {}
    for line in xdotool("getwindowgeometry", "--shell", dialog_id).splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            geo[key] = int(value)
    shot = OUT / "blur-dialog-screen.png"
    subprocess.run(["import", "-window", "root", str(shot)], check=True, env=display_env())
    im = Image.open(shot).convert("RGB")
    x0, y0, w, h = geo["X"], geo["Y"], geo["WIDTH"], geo["HEIGHT"]
    # Apply and Close are short gray buttons. Ignore long light strips.
    rows = []
    for y in range(y0 + h - 55, y0 + h - 8):
        buttons = []
        run = 0
        start = None
        for x in range(x0, x0 + w):
            r, g, b = im.getpixel((x, y))
            light = r > 90 and abs(r - g) < 18 and abs(g - b) < 18
            if light:
                if start is None:
                    start = x
                run += 1
            else:
                if 40 <= run <= 90:
                    buttons.append((start, x - 1))
                run = 0
                start = None
        if 40 <= run <= 90:
            buttons.append((start, x0 + w - 1))
        if len(buttons) >= 2:
            rows.append((y, buttons))
    if not rows:
        raise RuntimeError("Could not find the Apply button on the Inkscape Blur dialog")
    row_y, buttons = rows[len(rows) // 2]
    left, right = buttons[-1]
    cx = (left + right) // 2
    cy = row_y
    subprocess.run(["xdotool", "windowactivate", "--sync", dialog_id], check=False, env=display_env())
    time.sleep(0.15)
    subprocess.run(["xdotool", "mousemove", "--sync", str(cx), str(cy)], check=True, env=display_env())
    subprocess.run(["xdotool", "mousedown", "1"], check=True, env=display_env())
    time.sleep(0.08)
    subprocess.run(["xdotool", "mouseup", "1"], check=True, env=display_env())


def inkscape_apply_blur_gui(exe: str, src: Path, dest: Path):
    """Inkscape 1.5 opens the Blur prefs dialog even for the noprefs action.

    Apply the default 2 px blur in the desktop window, then save.
    """
    dest.parent.mkdir(parents=True, exist_ok=True)
    work = OUT / "ink-blur-gui.svg"
    work.write_text(src.read_text())
    env = display_env()
    proc = subprocess.Popen(
        [exe, "--with-gui", f"--actions=select-by-id:r1;org.inkscape.effect.filter.Blur", str(work)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        env=env,
    )
    try:
        dialog = wait_for_window("^Blur$")
        time.sleep(0.5)
        click_blur_apply(dialog)
        time.sleep(0.8)
        if xdotool("search", "--name", "^Blur$"):
            subprocess.run(["xdotool", "key", "Escape"], check=False, env=env)
            time.sleep(0.3)
        main = wait_for_window("ink-blur-gui.svg")
        subprocess.run(["xdotool", "windowactivate", "--sync", main], check=False, env=env)
        subprocess.run(["xdotool", "key", "ctrl+s"], check=True, env=env)
        time.sleep(1.0)
        subprocess.run(["xdotool", "key", "ctrl+q"], check=False, env=env)
        time.sleep(0.6)
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
    text = work.read_text()
    if "feGaussianBlur" not in text or "filter:url(" not in text:
        raise RuntimeError("Inkscape 1.5 GUI did not write a Blur filter")
    dest.write_text(text)


def apply_reference_filters(exe: str, report: dict):
    plain = OUT / "plain.svg"
    inkscape_apply_blur_gui(exe, plain, OUT / "ink-blur.svg")
    inkscape_actions(exe, OUT / "ink-blur.svg", "select-by-id:r1;edit-remove-filter", OUT / "ink-nofilter.svg")
    inkscape_actions(exe, plain, "select-by-id:r1;org.inkscape.effect.filter.f031.noprefs", OUT / "ink-inset.svg")
    report["reference_apply"] = inkscape_version(exe)[0]
    report["reference_apply_note"] = (
        "Inkscape 1.5-dev Blur opens a prefs dialog on the command line, so Blur was applied in the desktop window. "
        "Inset and Remove Filters ran from the 1.5 command line."
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {
        "inkscape": None,
        "inkscape_error": None,
        "checks": {},
    }
    exe = find_inkscape()
    if not exe:
        report["inkscape_error"] = "desktop Inkscape 1.5 is not installed"
        print(json.dumps(report, indent=2))
        (OUT / "report.json").write_text(json.dumps(report, indent=2))
        return 2
    version, err = inkscape_version(exe)
    report["inkscape"] = version
    report["inkscape_bin"] = exe
    report["inkscape_error"] = err
    if err:
        print(json.dumps(report, indent=2))
        (OUT / "report.json").write_text(json.dumps(report, indent=2))
        return 2

    (OUT / "plain.svg").write_text(PLAIN)

    node = run(["node", str(ROOT / "tests/filters/apply_web_filters.js"), str(OUT)])
    if node.returncode != 0:
        raise RuntimeError(node.stderr or node.stdout)

    apply_reference_filters(exe, report)

    web_blur = (OUT / "web-blur.svg").read_text()
    ink_blur = (OUT / "ink-blur.svg").read_text()
    web_inset = (OUT / "web-inset.svg").read_text()
    ink_inset = (OUT / "ink-inset.svg").read_text()
    web_none = (OUT / "web-nofilter.svg").read_text()

    # Remove Filters on our saved file, using the comparison Inkscape.
    web_id = re.search(r'<rect\b[^>]*\bid="([^"]+)"', web_blur)
    rect_id = web_id.group(1) if web_id else "rect2"
    inkscape_actions(exe, OUT / "web-blur.svg", f"select-by-id:{rect_id};edit-remove-filter", OUT / "ink-removed-web-blur.svg")
    ink_removed = (OUT / "ink-removed-web-blur.svg").read_text()

    wb, ib = parse_filter_block(web_blur), parse_filter_block(ink_blur)
    wi, ii = parse_filter_block(web_inset), parse_filter_block(ink_inset)

    blur_region_keys = ["x", "y", "width", "height"]
    blur_region_match = bool(wb and ib) and all(wb["attrs"].get(k) == ib["attrs"].get(k) for k in blur_region_keys)
    blur_prim_match = bool(wb and ib) and strip_ids(wb["prims"]) == strip_ids(ib["prims"])
    inset_prim_match = bool(wi and ii) and strip_ids(wi["prims"]) == strip_ids(ii["prims"])
    inset_label_match = bool(wi and ii) and wi["attrs"].get("inkscape:label") == ii["attrs"].get("inkscape:label")

    web_filter = object_filter_value(web_none)
    ink_filter = object_filter_value(ink_removed)
    remove_match = web_filter is None and ink_filter is None
    remove_identity = remove_match and not object_has_empty_filter(web_none) and not object_has_empty_filter(ink_removed)
    web_style_filter = "filter:url(" in web_blur
    ink_style_filter = "filter:url(" in ink_blur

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
    report["checks"]["filter_written_in_style"] = {
        "pass": web_style_filter and ink_style_filter,
        "web": web_style_filter,
        "inkscape": ink_style_filter,
    }

    inkscape_png(exe, OUT / "web-blur.svg", OUT / "web-blur-inkscape.png")
    inkscape_png(exe, OUT / "ink-blur.svg", OUT / "ink-blur-inkscape.png")
    inkscape_png(exe, OUT / "web-inset.svg", OUT / "web-inset-inkscape.png")
    inkscape_png(exe, OUT / "ink-inset.svg", OUT / "ink-inset-inkscape.png")
    inkscape_png(exe, OUT / "web-nofilter.svg", OUT / "web-nofilter-inkscape.png")
    inkscape_png(exe, OUT / "ink-removed-web-blur.svg", OUT / "ink-removed-web-blur.png")

    report["checks"]["blur_png_inkscape_identity"] = compare_png(
        OUT / "web-blur-inkscape.png", OUT / "ink-blur-inkscape.png"
    )
    report["checks"]["blur_png_inkscape_identity"]["pass"] = report["checks"]["blur_png_inkscape_identity"]["match"]
    report["checks"]["inset_png_inkscape_identity"] = compare_png(
        OUT / "web-inset-inkscape.png", OUT / "ink-inset-inkscape.png"
    )
    report["checks"]["inset_png_inkscape_identity"]["pass"] = report["checks"]["inset_png_inkscape_identity"]["match"]
    report["checks"]["remove_png_inkscape_identity"] = compare_png(
        OUT / "web-nofilter-inkscape.png", OUT / "ink-removed-web-blur.png"
    )
    report["checks"]["remove_png_inkscape_identity"]["pass"] = report["checks"]["remove_png_inkscape_identity"]["match"]
    report["checks"]["remove_filters"] = {
        "pass": remove_match,
        "web_filter": web_filter,
        "inkscape_filter": ink_filter,
        "identity_pass": remove_identity,
        "web_empty_filter": object_has_empty_filter(web_none),
        "inkscape_empty_filter": object_has_empty_filter(ink_removed),
    }

    try:
        browser_render(OUT / "web-blur.svg", OUT / "web-blur-browser.png")
        report["checks"]["blur_png_browser_vs_inkscape"] = compare_png_raw(
            OUT / "web-blur-browser.png", OUT / "web-blur-inkscape.png"
        )
        report["checks"]["blur_png_browser_vs_inkscape"]["pass"] = report["checks"]["blur_png_browser_vs_inkscape"]["match"]
    except Exception as exc:
        report["checks"]["blur_png_browser_vs_inkscape"] = {"pass": False, "error": str(exc)}

    try:
        browser_render(OUT / "web-inset.svg", OUT / "web-inset-browser.png")
        report["checks"]["inset_png_browser_vs_inkscape"] = compare_png_raw(
            OUT / "web-inset-browser.png", OUT / "web-inset-inkscape.png"
        )
        report["checks"]["inset_png_browser_vs_inkscape"]["pass"] = report["checks"]["inset_png_browser_vs_inkscape"]["match"]
    except Exception as exc:
        report["checks"]["inset_png_browser_vs_inkscape"] = {"pass": False, "error": str(exc)}

    report["parity"] = {
        "FilterEffects": bool(
            report["checks"]["blur_primitives"]["pass"]
            and report["checks"]["blur_region"]["pass"]
            and report["checks"].get("blur_png_browser_vs_inkscape", {}).get("pass")
        ),
        "FilterGallery": bool(
            report["checks"]["inset_primitives"]["pass"]
            and report["checks"]["inset_label"]["pass"]
            and report["checks"].get("inset_png_browser_vs_inkscape", {}).get("pass")
        ),
        "RemoveFilters": bool(
            report["checks"]["remove_filters"]["pass"]
            and report["checks"]["remove_filters"]["identity_pass"]
            and report["checks"]["remove_png_inkscape_identity"]["pass"]
            and report["checks"]["filter_written_in_style"]["pass"]
        ),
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
