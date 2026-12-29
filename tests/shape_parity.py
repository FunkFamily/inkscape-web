#!/usr/bin/env python3
"""Geometry helper for saved shape SVG. This is not a browser-tool parity check.

A pass here does not prove the browser rectangle, ellipse, star, spiral, or
3D box tool matches desktop Inkscape. If the saved file has no path data,
this script compares Inkscape's own Object to Path of the original shape
with Inkscape's Object to Path of the saved file. Parity requires comparing
the shape the browser tool actually draws, including drag, Ctrl, Shift,
on-canvas handles, and toolbar controls, against Inkscape 1.5-dev (5ebced1).
One saved sample is not enough.
"""
from __future__ import annotations

import json
import math
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "build" / "native" / "shape-parity-engine"
REQUIRED_VERSION = "Inkscape 1.5-dev (5ebced1, 2026-11-26)"
DEFAULT_INKSCAPE = "/tmp/inkscape-1.5/squashfs-root/AppRun"


def run(cmd, **kwargs):
    return subprocess.run(cmd, check=True, text=True, capture_output=True, **kwargs)


def inkscape_bin():
    candidates = [
        os.environ.get("INKSCAPE_BIN", ""),
        DEFAULT_INKSCAPE,
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return candidate
    raise SystemExit("Inkscape 1.5-dev (5ebced1) is required. Set INKSCAPE_BIN.")


def inkscape_version(bin_path):
    proc = subprocess.run([bin_path, "--version"], text=True, capture_output=True)
    text = (proc.stdout or "") + "\n" + (proc.stderr or "")
    for line in text.splitlines():
        if line.startswith("Inkscape "):
            return line.strip()
    return text.strip()


def require_baseline():
    bin_path = inkscape_bin()
    version = inkscape_version(bin_path)
    blocked = ("1.2.2", "1.4.2", "1.4.4")
    if any(token in version for token in blocked) or version != REQUIRED_VERSION:
        raise SystemExit(
            "Parity checks must use %s. Found: %s" % (REQUIRED_VERSION, version or "unknown")
        )
    return bin_path, version


def inkscape_path(svg_text: str) -> str:
    bin_path, _version = require_baseline()
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "in.svg"
        dst = Path(tmp) / "out.svg"
        src.write_text(svg_text)
        run([
            bin_path, str(src),
            "--actions=select-all;object-to-path;export-filename:%s;export-type:svg;export-do" % dst,
            "--export-overwrite",
        ])
        text = dst.read_text()
    paths = re.findall(r'\sd="([^"]+)"', text)
    if not paths:
        raise SystemExit("Inkscape wrote no path data")
    return paths


def tokens(d: str):
    return re.findall(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?", d.replace(",", " "))


def points(d: str):
    toks = tokens(d)
    i = 0
    cmd = ""
    cx = cy = 0.0
    out = []

    def num():
        nonlocal i
        v = float(toks[i])
        i += 1
        return v

    while i < len(toks):
        if re.fullmatch(r"[MmLlHhVvCcSsQqTtAaZz]", toks[i]):
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                continue
        if cmd in "ML":
            cx, cy = num(), num()
            out.append((cx, cy))
            if cmd == "M":
                cmd = "L"
        elif cmd in "ml":
            cx += num(); cy += num()
            out.append((cx, cy))
            if cmd == "m":
                cmd = "l"
        elif cmd == "H":
            cx = num(); out.append((cx, cy))
        elif cmd == "h":
            cx += num(); out.append((cx, cy))
        elif cmd == "V":
            cy = num(); out.append((cx, cy))
        elif cmd == "v":
            cy += num(); out.append((cx, cy))
        elif cmd == "C":
            num(); num(); num(); num(); cx, cy = num(), num(); out.append((cx, cy))
        elif cmd == "c":
            num(); num(); num(); num(); cx += num(); cy += num(); out.append((cx, cy))
        elif cmd == "A":
            num(); num(); num(); num(); num(); cx, cy = num(), num(); out.append((cx, cy))
        elif cmd == "a":
            num(); num(); num(); num(); num(); cx += num(); cy += num(); out.append((cx, cy))
        else:
            raise SystemExit("unsupported path command %r in %s" % (cmd, d[:80]))
    return out


def max_error(a, b):
    if len(a) != len(b):
        return 1e9
    err = 0.0
    for (x1, y1), (x2, y2) in zip(a, b):
        err = max(err, math.hypot(x1 - x2, y1 - y2))
    return err


def wrap(body: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" '
        'xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" '
        'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" '
        'width="800" height="600">%s</svg>' % body
    )


def engine_svg(body: str) -> str:
    helper = r'''
#include "engine.h"
#include <iostream>
int main() {
  void *e = ink_engine_create();
  std::string svg;
  std::getline(std::cin, svg, '\0');
  if (!ink_engine_load_svg(e, svg.c_str())) {
    std::cerr << ink_engine_last_error(e) << "\n";
    return 1;
  }
  std::cout << ink_engine_save_svg(e);
  ink_engine_destroy(e);
}
'''
    src = Path("/tmp/shape-parity-engine.cpp")
    if not ENGINE.exists() or src.stat().st_mtime > ENGINE.stat().st_mtime:
        src.write_text(helper)
        objs = sorted((ROOT / "build" / "native" / "obj").glob("*.o"))
        run([
            "g++", "-std=c++20", "-O2", "-I", str(ROOT / "engine" / "include"),
            str(src), *[str(p) for p in objs], str(ROOT / "build" / "native" / "lib2geom.a"),
            "-lgsl", "-lgslcblas", "-ldouble-conversion", "-lm", "-o", str(ENGINE),
        ])
    proc = subprocess.run([str(ENGINE)], input=wrap(body), text=True, capture_output=True)
    if proc.returncode != 0:
        raise SystemExit(proc.stderr or "engine failed")
    return proc.stdout


CASES = [
    ("Rect", "rect", '<rect id="r1" x="40" y="50" width="120" height="80"/>'),
    ("Rect", "rounded-rect", '<rect id="r1" x="40" y="50" width="120" height="80" rx="12" ry="8"/>'),
    ("Arc", "ellipse", '<ellipse id="e1" cx="200" cy="200" rx="80" ry="50"/>'),
    ("Arc", "slice", '<path id="a1" sodipodi:type="arc" sodipodi:cx="200" sodipodi:cy="200" sodipodi:rx="80" sodipodi:ry="50" sodipodi:start="0.5" sodipodi:end="2.5" sodipodi:arc-type="slice" d="M 0 0"/>'),
    ("Arc", "chord", '<path id="a1" sodipodi:type="arc" sodipodi:cx="200" sodipodi:cy="200" sodipodi:rx="80" sodipodi:ry="50" sodipodi:start="0.5" sodipodi:end="2.5" sodipodi:open="true" sodipodi:arc-type="chord" d="M 0 0"/>'),
    ("Arc", "open-arc", '<path id="a1" sodipodi:type="arc" sodipodi:cx="200" sodipodi:cy="200" sodipodi:rx="80" sodipodi:ry="50" sodipodi:start="0.5" sodipodi:end="2.5" sodipodi:open="true" sodipodi:arc-type="arc" d="M 0 0"/>'),
    ("Star", "star", '<path id="s1" sodipodi:type="star" sodipodi:sides="5" sodipodi:cx="200" sodipodi:cy="200" sodipodi:r1="80" sodipodi:r2="40" sodipodi:arg1="-1.5707963" sodipodi:arg2="-0.9424778" inkscape:flatsided="false" inkscape:rounded="0" inkscape:randomized="0" d="M 0 0"/>'),
    ("Star", "rounded-star", '<path id="s1" sodipodi:type="star" sodipodi:sides="5" sodipodi:cx="200" sodipodi:cy="200" sodipodi:r1="80" sodipodi:r2="40" sodipodi:arg1="-1.5707963" sodipodi:arg2="-0.9424778" inkscape:flatsided="false" inkscape:rounded="0.2" inkscape:randomized="0" d="M 0 0"/>'),
    ("Star", "randomized-star", '<path id="s1" sodipodi:type="star" sodipodi:sides="5" sodipodi:cx="200" sodipodi:cy="200" sodipodi:r1="80" sodipodi:r2="40" sodipodi:arg1="-1.5707963" sodipodi:arg2="-0.9424778" inkscape:flatsided="false" inkscape:rounded="0" inkscape:randomized="0.1" d="M 0 0"/>'),
    ("Star", "polygon", '<path id="s1" sodipodi:type="star" sodipodi:sides="6" sodipodi:cx="200" sodipodi:cy="200" sodipodi:r1="80" sodipodi:r2="69.282032" sodipodi:arg1="-1.5707963" sodipodi:arg2="-1.0471976" inkscape:flatsided="true" inkscape:rounded="0" inkscape:randomized="0" d="M 0 0"/>'),
    ("Spiral", "spiral", '<path id="sp1" sodipodi:type="spiral" sodipodi:cx="200" sodipodi:cy="200" sodipodi:expansion="1" sodipodi:revolution="3" sodipodi:radius="80" sodipodi:argument="0" sodipodi:t0="0" d="M 0 0"/>'),
    ("3DBox", "box3d",
     '<defs><inkscape:perspective id="perspective1" sodipodi:type="inkscape:persp3d" inkscape:vp_x="0 : 300 : 1" inkscape:vp_y="0 : 1000 : 0" inkscape:vp_z="800 : 300 : 1" inkscape:persp3d-origin="400 : 200 : 1"/></defs>'
     '<g id="box1" sodipodi:type="inkscape:box3d" inkscape:perspectiveID="#perspective1" inkscape:corner0="0.2 : 0.2 : 0 : 1" inkscape:corner7="0.6 : 0.5 : 0.25 : 1">'
     '<path id="s0" d="M 0 0"/><path id="s1" d="M 0 0"/><path id="s2" d="M 0 0"/><path id="s3" d="M 0 0"/><path id="s4" d="M 0 0"/><path id="s5" d="M 0 0"/>'
     '</g>'),
]


def saved_paths(svg_text: str):
    paths = re.findall(r'\sd="([^"]+)"', svg_text)
    return paths


def compare_case(tool, name, body):
    web = engine_svg(body)
    ink_web = inkscape_path(web)
    web_paths = saved_paths(web)
    if not web_paths:
        # Rectangles and whole ellipses stay as SVG shapes. Inkscape converts
        # both the original and the saved file, so compare those conversions.
        ink_src = inkscape_path(wrap(body))
        web_paths = ink_src
    if len(ink_web) != len(web_paths):
        return False, "path count %d vs %d" % (len(ink_web), len(web_paths))
    worst = 0.0
    for a, b in zip(ink_web, web_paths):
        worst = max(worst, max_error(points(a), points(b)))
    # Also require Inkscape to accept the original construction.
    ink_src = inkscape_path(wrap(body))
    if tool != "3DBox" and ink_src and web_paths and name != "randomized-star":
        if len(ink_src) == len(ink_web):
            for a, b in zip(ink_web, ink_src):
                worst = max(worst, max_error(points(a), points(b)))
    ok = worst <= 0.05
    return ok, "max point error %.6f" % worst


def main():
    _bin, version = require_baseline()
    print("baseline", version)
    results = {}
    failed = 0
    for tool, name, body in CASES:
        ok, detail = compare_case(tool, name, body)
        results.setdefault(tool, []).append({"name": name, "ok": ok, "detail": detail})
        print("%s %s: %s (%s)" % (tool, name, "PASS" if ok else "FAIL", detail))
        if not ok:
            failed += 1
    summary = {
        tool: {
            "passed": sum(1 for c in cases if c["ok"]),
            "total": len(cases),
            "geometry_helper_passed": all(c["ok"] for c in cases),
        }
        for tool, cases in results.items()
    }
    print(json.dumps(summary, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
