#!/usr/bin/env python3
"""Generate web command SVG output, then compare it with desktop Inkscape."""
from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from svg_drawing import drawing_tree, drawings_match  # noqa: E402

SAMPLE = ROOT / "web" / "samples" / "two-rects.svg"
OUT = Path("/tmp/ink-parity")
PORT = int(os.environ.get("PORT", "8765"))
CDP_PORT = int(os.environ.get("CDP_PORT", "9333"))
BASE = f"http://127.0.0.1:{PORT}"
INKSCAPE = os.environ.get("INKSCAPE_BIN", "inkscape")

CASES = [
    ("duplicate", "select-all;duplicate", "await InkActions.activate('win.select-all'); await InkActions.activate('app.duplicate');"),
    ("group", "select-all;selection-group", "await InkActions.activate('win.select-all'); await InkActions.activate('app.selection-group');"),
    ("ungroup", "select-all;selection-group;selection-ungroup", "await InkActions.activate('win.select-all'); await InkActions.activate('app.selection-group'); await InkActions.activate('app.selection-ungroup');"),
    ("union", "select-all;path-union", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-union');"),
    ("difference", "select-all;path-difference", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-difference');"),
    ("intersection", "select-all;path-intersection", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-intersection');"),
    ("exclusion", "select-all;path-exclusion", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-exclusion');"),
    ("combine", "select-all;path-combine", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-combine');"),
    ("topath", "select-all;object-to-path", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-to-path');"),
    ("delete", "select-all;delete", "await InkActions.activate('win.select-all'); await InkActions.activate('app.delete');"),
    ("raise-r1", "select-by-id:r1;selection-raise", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-raise');"),
    ("lower-r2", "select-by-id:r2;selection-lower", "await InkEngine.call('select','r2',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lower');"),
    ("front-r1", "select-by-id:r1;selection-top", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-top');"),
    ("back-r2", "select-by-id:r2;selection-bottom", "await InkEngine.call('select','r2',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-bottom');"),
    ("division", "select-all;path-division", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-division');"),
    ("cut", "select-all;path-cut", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-cut');"),
    ("fliph-r1", "select-by-id:r1;object-flip-horizontal", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-flip-horizontal');"),
    ("flipv-r1", "select-by-id:r1;object-flip-vertical", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-flip-vertical');"),
    ("fliph-all", "select-all;object-flip-horizontal", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-flip-horizontal');"),
    ("flipv-all", "select-all;object-flip-vertical", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-flip-vertical');"),
    ("rotcw-r1", "select-by-id:r1;object-rotate-90-cw", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-rotate-90-cw');"),
    ("rotccw-r1", "select-by-id:r1;object-rotate-90-ccw", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.object-rotate-90-ccw');"),
    ("rotcw-all", "select-all;object-rotate-90-cw", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-rotate-90-cw');"),
    ("rotccw-all", "select-all;object-rotate-90-ccw", "await InkActions.activate('win.select-all'); await InkActions.activate('app.object-rotate-90-ccw');"),
    ("break", "select-all;path-combine;path-break-apart", "await InkActions.activate('win.select-all'); await InkActions.activate('app.path-combine'); await InkActions.activate('app.path-break-apart');"),
    ("clone", "select-by-id:r1;clone", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.clone');"),
    ("clone-all", "select-all;clone", "await InkActions.activate('win.select-all'); await InkActions.activate('app.clone');"),
    ("hide", "select-by-id:r1;selection-hide", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide');"),
    ("lock", "select-by-id:r1;selection-lock", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock');"),
    ("unlock", "select-by-id:r1;selection-lock;select-by-id:r1;selection-unlock", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock'); await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unlock');"),
    ("unhide", "select-by-id:r1;selection-hide;select-by-id:r1;selection-unhide", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide'); await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unhide');"),
    ("unhide-all", "select-by-id:r1;selection-hide;unhide-all", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide'); await InkActions.activate('app.unhide-all');"),
    ("unlock-all", "select-by-id:r1;selection-lock;unlock-all", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock'); await InkActions.activate('app.unlock-all');"),
    ("swap", "select-by-id:r1;swap-fill-and-stroke", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.swap-fill-and-stroke');"),
    ("swap-all", "select-all;swap-fill-and-stroke", "await InkActions.activate('win.select-all'); await InkActions.activate('app.swap-fill-and-stroke');"),
    ("unhide-below", "select-by-id:r1;selection-hide;select-by-id:layer1;selection-unhide-below", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-hide'); await InkEngine.call('select','layer1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unhide-below');"),
    ("unlock-below", "select-by-id:r1;selection-lock;select-by-id:layer1;selection-unlock-below", "await InkEngine.call('select','r1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-lock'); await InkEngine.call('select','layer1',0); await InkEditor.syncFromEngine(); await InkActions.activate('app.selection-unlock-below');"),
]


def wait_http(url: str, timeout: float = 15) -> None:
    start = time.time()
    while time.time() - start < timeout:
        try:
            urllib.request.urlopen(url, timeout=1)
            return
        except Exception:
            time.sleep(0.1)
    raise SystemExit(f"server did not start at {url}")


def ensure_server():
    try:
        urllib.request.urlopen(BASE + "/", timeout=1)
        return None
    except Exception:
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(PORT)],
            cwd=str(ROOT / "web"),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        wait_http(BASE + "/")
        return proc


def ensure_chrome():
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{CDP_PORT}/json/version", timeout=1)
        return None
    except Exception:
        proc = subprocess.Popen(
            [
                "google-chrome",
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                f"--remote-debugging-port={CDP_PORT}",
                "--user-data-dir=/tmp/chrome-ink-test",
                "--no-first-run",
                "--disable-dev-shm-usage",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        wait_http(f"http://127.0.0.1:{CDP_PORT}/json/version")
        return proc


def run_inkscape(actions: str, outfile: Path) -> str:
    subprocess.check_call(
        [
            INKSCAPE,
            str(SAMPLE),
            f"--actions={actions};export-filename:{outfile};export-do",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return outfile.read_text()


def generate_web_outputs() -> None:
    env = os.environ.copy()
    env["CDP_PORT"] = str(CDP_PORT)
    env["TEST_URL"] = f"{BASE}/?reset=1"
    env["OUT_DIR"] = str(OUT)
    subprocess.check_call(["node", str(ROOT / "tests" / "chrome-command-svg.mjs")], env=env)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    version = subprocess.check_output([INKSCAPE, "--version"], text=True, stderr=subprocess.STDOUT)
    version_line = next((line.strip() for line in version.splitlines() if line.strip().startswith("Inkscape ")), version.strip())
    print("Desktop Inkscape:", version_line)
    if "1.5" not in version_line:
        raise SystemExit("Parity checks must use desktop Inkscape 1.5.")
    server = ensure_server()
    chrome = ensure_chrome()
    try:
        generate_web_outputs()
        failed = []
        for name, actions, _script in CASES:
            desktop = run_inkscape(actions, OUT / f"{name}-desktop.svg")
            web_path = OUT / f"{name}-web.svg"
            if not web_path.exists():
                print("MISSING web output", name)
                failed.append(name)
                continue
            web = web_path.read_text()
            if drawings_match(web, desktop):
                print("MATCH", name)
            else:
                print("DIFF", name)
                print(" web", drawing_tree(web))
                print(" ink", drawing_tree(desktop))
                failed.append(name)
        if failed:
            print("Failed:", ", ".join(failed))
            raise SystemExit(1)
        print("All compared command drawings match desktop Inkscape.")
    finally:
        if server:
            server.terminate()
            server.wait(timeout=5)
        if chrome:
            chrome.terminate()
            chrome.wait(timeout=5)


if __name__ == "__main__":
    main()
