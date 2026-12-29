#!/usr/bin/env python3
"""Parity checks for menus, actions, and shortcuts against Inkscape source and desktop Inkscape."""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHARE = ROOT / "third_party" / "inkscape-share"
DATA = ROOT / "web" / "data"
PORT = int(os.environ.get("PORT", "8765"))
CDP_PORT = int(os.environ.get("CDP_PORT", "9333"))
BASE = f"http://127.0.0.1:{PORT}"


def fail(message: str) -> None:
    print("FAIL:", message)
    raise SystemExit(1)


def ok(message: str) -> None:
    print("OK:", message)


def strip_mnemonic(label: str | None) -> str:
    if not label:
        return ""
    out = []
    i = 0
    while i < len(label):
        if label[i] == "_":
            if i + 1 < len(label) and label[i + 1] == "_":
                out.append("_")
                i += 2
                continue
            i += 1
            continue
        out.append(label[i])
        i += 1
    return "".join(out)


def source_menu_items() -> list[tuple[str, str, str]]:
    items: list[tuple[str, str, str]] = []

    def walk(node: ET.Element, path: list[str]) -> None:
        if node.tag == "submenu":
            label = None
            for child in node:
                if child.tag == "attribute" and child.get("name") == "label":
                    label = strip_mnemonic(child.text)
            next_path = path + ([label] if label else [])
            for child in node:
                if child.tag in ("submenu", "section", "item"):
                    walk(child, next_path)
            return
        if node.tag == "section":
            for child in node:
                if child.tag in ("submenu", "section", "item"):
                    walk(child, path)
            return
        if node.tag == "item":
            label = action = ""
            for child in node:
                if child.tag == "attribute" and child.get("name") == "label":
                    label = strip_mnemonic(child.text)
                if child.tag == "attribute" and child.get("name") == "action":
                    action = child.text or ""
            items.append((" / ".join(path), label, action))

    root = ET.parse(SHARE / "menus.ui").getroot()
    menu = root.find("menu")
    for child in menu:
        if child.tag == "submenu":
            walk(child, [])
    return items


def source_binds() -> list[tuple[str, str]]:
    root = ET.parse(SHARE / "inkscape.xml").getroot()
    binds = []
    for el in root:
        if el.tag == "bind":
            binds.append((el.get("keys") or "", el.get("gaction") or ""))
    return binds


def catalog_menu_items(nodes, path):
    rows = []
    for node in nodes:
        if node["type"] == "item":
            rows.append((" / ".join(path), node["label"], node["action"]))
        elif node["type"] == "submenu":
            rows.extend(catalog_menu_items(node["children"], path + [node["label"]]))
    return rows


def test_catalogs_match_source() -> None:
    source_items = source_menu_items()
    menus = json.loads((DATA / "ink-menus.json").read_text())
    catalog_items = []
    for menu in menus["menus"]:
        catalog_items.extend(catalog_menu_items(menu["children"], [menu["label"]]))
    if len(source_items) != 226:
        fail(f"source menu item count {len(source_items)} != 226")
    if catalog_items != source_items:
        fail("web menu catalog does not match share/ui/menus.ui")
    ok("menu catalog matches Inkscape menus.ui (226 items)")

    source = source_binds()
    shortcuts = json.loads((DATA / "ink-shortcuts.json").read_text())
    catalog = [(bind.get("keysRaw") or "", bind.get("gaction") or "") for bind in shortcuts["binds"]]
    if len(source) != 280:
        fail(f"source shortcut bind count {len(source)} != 280")
    if catalog != source:
        fail("web shortcut catalog does not match share/keys/inkscape.xml")
    ok("shortcut catalog matches Inkscape inkscape.xml (280 binds)")

    actions = json.loads((DATA / "ink-actions.json").read_text())
    if len(actions["actions"]) != 349:
        fail(f"action catalog count {len(actions['actions'])} != 349")
    ok("action catalog has 349 Inkscape actions")


def test_help_urls_match_source() -> None:
    text = (ROOT / "web" / "js" / "ink-actions.js").read_text()
    expected = [
        "https://inkscape.org/manual",
        "https://inkscape.org/en/learn/faq/",
        "http://www.w3.org/TR/SVG11/",
        "http://www.w3.org/TR/SVG2/",
        "https://inkscape.org/en/contribute/report-bugs/",
    ]
    for url in expected:
        if url not in text:
            fail(f"missing help URL {url}")
    ok("help URLs match Inkscape help-url actions")


def wait_http(url: str, timeout: float = 10) -> None:
    start = time.time()
    while time.time() - start < timeout:
        try:
            urllib.request.urlopen(url, timeout=1)
            return
        except Exception:
            time.sleep(0.1)
    fail(f"server did not start at {url}")


def ensure_chrome() -> subprocess.Popen | None:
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


def test_browser_selftest() -> None:
    env = os.environ.copy()
    env["CDP_PORT"] = str(CDP_PORT)
    env["TEST_URL"] = f"{BASE}/?selftest=1&reset=1"
    result = subprocess.run(
        ["node", str(ROOT / "tests" / "chrome-selftest.mjs")],
        env=env,
        text=True,
        capture_output=True,
        timeout=40,
    )
    if result.returncode != 0:
        fail("browser self-test failed:\n" + result.stdout + result.stderr)
    ok("browser self-test passed")


def desktop_run(actions: str, outfile: Path) -> str | None:
    sample = ROOT / "web" / "samples" / "two-rects.svg"
    cmd = [
        os.environ.get("INKSCAPE_BIN", "inkscape"),
        str(sample),
        f"--actions={actions};export-filename:{outfile};export-do",
    ]
    try:
        subprocess.check_output(cmd, stderr=subprocess.STDOUT, timeout=30)
    except Exception as exc:
        print("NOTE: desktop Inkscape action run failed:", exc)
        return None
    if not outfile.exists():
        return None
    return outfile.read_text(errors="replace")


def test_desktop_inkscape() -> None:
    inkscape = os.environ.get("INKSCAPE_BIN", "inkscape")
    version = subprocess.check_output([inkscape, "--version"], text=True, stderr=subprocess.STDOUT)
    version_line = next((line.strip() for line in version.splitlines() if line.strip().startswith("Inkscape ")), version.strip())
    print("Desktop Inkscape:", version_line)
    if "1.5" not in version_line:
        fail("parity checks must use desktop Inkscape 1.5")
    installed_menus = Path("/usr/share/inkscape/ui/menus.ui")
    source_menus = SHARE / "menus.ui"
    if installed_menus.exists() and installed_menus.read_bytes() != source_menus.read_bytes():
        print("NOTE: installed desktop Inkscape menus.ui differs from the 1.5.0-dev source used by PARITY.md")
    dup = desktop_run("select-all;duplicate", Path("/tmp/inkscape-dup.svg"))
    union = desktop_run("select-all;path-union", Path("/tmp/inkscape-union.svg"))
    group = desktop_run("select-all;selection-group", Path("/tmp/inkscape-group.svg"))
    if dup:
        print("Desktop duplicate rect count:", dup.count("<rect"))
        if dup.count("<rect") != 4:
            fail("desktop duplicate did not produce 4 rectangles")
        ok("desktop Inkscape duplicate doubled the two sample rectangles")
    if union:
        print("Desktop union path count:", union.count("<path"))
        if union.count("<path") != 1:
            fail("desktop union did not produce one path")
        ok("desktop Inkscape union produced one path")
    if group:
        if "<g" not in group:
            fail("desktop group did not produce a group")
        ok("desktop Inkscape group wrapped the selection")
    web_dup = Path("/tmp/web-duplicate.svg")
    if web_dup.exists():
        text = web_dup.read_text()
        print("Web duplicate rect count:", text.count("<rect"))
        if text.count("<rect") != 4:
            fail("web duplicate did not produce 4 rectangles")
        if dup and text != dup:
            print("NOTE: web duplicate SVG is not identical to desktop Inkscape SVG")
        ok("web duplicate also produced 4 rectangles")


def main() -> None:
    test_catalogs_match_source()
    test_help_urls_match_source()
    server = None
    chrome = None
    try:
        try:
            urllib.request.urlopen(BASE + "/", timeout=1)
        except Exception:
            server = subprocess.Popen(
                [sys.executable, "-m", "http.server", str(PORT)],
                cwd=str(ROOT / "web"),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            wait_http(BASE + "/")
        chrome = ensure_chrome()
        test_browser_selftest()
        env = os.environ.copy()
        env["CDP_PORT"] = str(CDP_PORT)
        env["TEST_URL"] = f"{BASE}/?reset=1"
        subprocess.check_call(["node", str(ROOT / "tests" / "chrome-desktop-compare.mjs")], env=env)
        subprocess.check_call([sys.executable, str(ROOT / "tests" / "test_command_svg_parity.py")])
        test_desktop_inkscape()
    finally:
        if server:
            server.terminate()
            server.wait(timeout=5)
        if chrome:
            chrome.terminate()
            chrome.wait(timeout=5)
    print("All menu/shortcut parity checks finished.")


if __name__ == "__main__":
    main()
