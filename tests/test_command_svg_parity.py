#!/usr/bin/env python3
"""Compare document commands with desktop Inkscape by saved drawing tree."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from svg_drawing import drawings_match  # noqa: E402

SAMPLE = ROOT / "web" / "samples" / "two-rects.svg"
OUT = Path("/tmp/ink-parity")


def inkscape_version() -> str:
    return subprocess.check_output(["inkscape", "--version"], text=True).strip()


def run_inkscape(actions: str, outfile: Path) -> str:
    subprocess.check_call(
        [
            "inkscape",
            str(SAMPLE),
            f"--actions={actions};export-filename:{outfile};export-plain-svg;export-do",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return outfile.read_text()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print("Desktop Inkscape:", inkscape_version())
    cases = [
        ("duplicate", "select-all;duplicate"),
        ("group", "select-all;selection-group"),
        ("ungroup", "select-all;selection-group;selection-ungroup"),
        ("union", "select-all;path-union"),
        ("difference", "select-all;path-difference"),
        ("intersection", "select-all;path-intersection"),
        ("exclusion", "select-all;path-exclusion"),
        ("combine", "select-all;path-combine"),
        ("topath", "select-all;object-to-path"),
        ("delete", "select-all;delete"),
        ("raise-r1", "select-by-id:r1;selection-raise"),
        ("lower-r2", "select-by-id:r2;selection-lower"),
        ("front-r1", "select-by-id:r1;selection-top"),
        ("back-r2", "select-by-id:r2;selection-bottom"),
    ]
    failed = []
    for name, actions in cases:
        desktop = run_inkscape(actions, OUT / f"{name}-desktop.svg")
        web_path = OUT / f"{name}-web.svg"
        if not web_path.exists():
            print("MISSING web output", name)
            failed.append(name)
            continue
        if drawings_match(web_path.read_text(), desktop):
            print("MATCH", name)
        else:
            print("DIFF", name)
            failed.append(name)
    if failed:
        print("Failed:", ", ".join(failed))
        raise SystemExit(1)
    print("All compared command drawings match desktop Inkscape.")


if __name__ == "__main__":
    main()
