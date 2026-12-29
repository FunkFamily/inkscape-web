#!/usr/bin/env python3
"""Raw picture check for the Apparition gallery filter against Inkscape 1.5."""
from __future__ import annotations

import importlib.util
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path("/tmp/filter-parity")
INK = Path("/tmp/inkscape-15/Inkscape-5ebced1.AppImage")


def main():
    spec = importlib.util.spec_from_file_location("run_parity", Path(__file__).with_name("run_parity.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    svg = OUT / "web-apparition.svg"
    subprocess.run(["node", str(Path(__file__).with_name("write_apparition.js")), str(svg)], check=True)
    dest = OUT / "web-apparition-inkscape.png"
    proc = subprocess.run(
        ["xvfb-run", "-a", str(INK), str(svg), f"--export-filename={dest}", "--export-dpi=96"],
        check=False,
        text=True,
        capture_output=True,
    )
    if proc.returncode != 0 or not dest.exists():
        raise SystemExit(proc.stderr or proc.stdout or "Inkscape export failed")
    browser = OUT / "web-apparition-browser.png"
    mod.browser_render(svg, browser)
    result = mod.compare_png_raw(browser, dest)
    print(result)
    return 0 if result.get("match") else 1


if __name__ == "__main__":
    raise SystemExit(main())
