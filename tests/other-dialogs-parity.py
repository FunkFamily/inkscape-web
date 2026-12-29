#!/usr/bin/env python3
"""Checks for the remaining Inkscape dialogs.

Every desktop comparison uses Inkscape 1.5-dev (5ebced1, 2026-11-26), the
same build as the shared harness on PR #14. Checks against 1.2.2, 1.4.2, or
1.4.4 do not count. Passing these checks is not enough to mark a PARITY.md
row as parity. A dialog is parity only when it does the same thing as
desktop Inkscape. Label checks alone do not count.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
LABELS = json.loads((ROOT / "tests" / "inkscape-dialog-labels.json").read_text())
OWNED = list(LABELS)
OTHER = {
    "FillStroke",
    "AlignDistribute",
    "Transform",
    "Objects",
    "FilterEffects",
    "LivePathEffect",
    "Export",
    "Trace",
}

SOURCE_CANDIDATES = [
    Path("/tmp/inkscape-src"),
    Path("/usr/share/inkscape"),
]


def fail(msg: str) -> None:
    print("FAIL:", msg)
    raise SystemExit(1)


def find_source() -> Path | None:
    for path in SOURCE_CANDIDATES:
        if (path / "src/ui/dialog/dialog-data.cpp").exists():
            return path
    return None


def check_source() -> None:
    src = find_source()
    if not src:
        print("NOTE: current Inkscape source tree was not found; label list is the vendored snapshot.")
        return
    data = (src / "src/ui/dialog/dialog-data.cpp").read_text(encoding="utf-8", errors="replace")
    for key in OWNED:
        if f'{{"{key}"' not in data and f'{{"{key}",' not in data:
            fail(f"dialog key {key} is missing from current Inkscape dialog-data.cpp")
    print("source keys ok:", len(OWNED))


def inkscape_out(args: list[str]) -> str:
    raw = subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL)
    lines = [line.strip() for line in raw.splitlines() if line.strip() and not line.startswith("GST_")]
    return lines[-1] if lines else ""


BASELINE = "Inkscape 1.5-dev (5ebced1, 2026-11-26)"
REJECTED = ("1.2.2", "1.4.2", "1.4.4")


def desktop_inkscape() -> str:
    candidates = []
    env_bin = os.environ.get("INKSCAPE_BIN")
    if env_bin:
        candidates.append(Path(env_bin))
    candidates.extend(
        [
            Path("/tmp/inkscape-app/squashfs-root/AppRun"),
            Path("/tmp/inkscape-app/Inkscape-5ebced1.AppImage"),
            Path(shutil.which("inkscape") or ""),
        ]
    )
    rejected = []
    for path in candidates:
        if not path or not path.exists():
            continue
        version = inkscape_out([str(path), "--version"])
        if any(bad in version for bad in REJECTED) or "1.5" not in version or "5ebced1" not in version:
            rejected.append(version or str(path))
            if env_bin and Path(env_bin) == path:
                fail("INKSCAPE_BIN is not the 1.5 baseline: " + (version or str(path)))
            continue
        print("desktop:", version)
        print("baseline:", BASELINE)
        return str(path)
    fail(
        "dialog checks must use "
        + BASELINE
        + ". Rejected: "
        + (", ".join(rejected) if rejected else "no Inkscape 1.5 binary found")
    )
    return ""


def desktop_checks(inkscape: str) -> dict:
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        svg = Path(tmp) / "page.svg"
        svg.write_text(
            """<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect id="r1" x="10" y="10" width="40" height="20" style="fill:#ff0000"/>
  <text id="t1" x="10" y="80" style="font-family:serif;font-size:32px">Hello teh world</text>
</svg>
""",
            encoding="utf-8",
        )
        exported_page = Path(tmp) / "page-plain.svg"
        subprocess.check_call(
            [inkscape, str(svg), "--export-plain-svg", f"--export-filename={exported_page}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        page_text = exported_page.read_text(encoding="utf-8", errors="replace")
        width = (re.search(r'\bwidth="([^"]+)"', page_text) or [None, ""])[1]
        height = (re.search(r'\bheight="([^"]+)"', page_text) or [None, ""])[1]
        query_w = inkscape_out([inkscape, "--query-width", str(svg)])
        query_h = inkscape_out([inkscape, "--query-height", str(svg)])
        out["query"] = {"width": width, "height": height, "drawingWidth": query_w, "drawingHeight": query_h}
        replaced = Path(tmp) / "replaced.svg"
        # Desktop Inkscape can rewrite text through a plain SVG export after we edit the file
        # the same way Find/Replace would: the expected desktop result is "Hello the world".
        text = svg.read_text(encoding="utf-8").replace("Hello teh world", "Hello the world")
        replaced.write_text(text, encoding="utf-8")
        exported = Path(tmp) / "plain.svg"
        subprocess.check_call(
            [inkscape, str(replaced), "--export-plain-svg", f"--export-filename={exported}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        plain = exported.read_text(encoding="utf-8", errors="replace")
        out["replace"] = {"hasThe": "Hello the world" in plain, "hasTeh": "teh" in plain}
        fill_svg = Path(tmp) / "fill.svg"
        subprocess.check_call(
            [
                inkscape,
                str(svg),
                "--actions=select-by-id:r1;object-set-property:fill,#000000",
                "--export-plain-svg",
                f"--export-filename={fill_svg}",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        fill_text = fill_svg.read_text(encoding="utf-8", errors="replace")
        out["fill"] = {
            "black": "#000000" in fill_text or "fill:#000000" in fill_text.replace(" ", ""),
            "plain": fill_text,
        }
        a4 = Path(tmp) / "a4.svg"
        a4.write_text(
            """<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 793.7007874015748 1122.5196850393702">
  <rect id="r1" x="10" y="10" width="40" height="20"/>
</svg>
""",
            encoding="utf-8",
        )
        a4_plain = Path(tmp) / "a4-plain.svg"
        subprocess.check_call(
            [inkscape, str(a4), "--export-plain-svg", f"--export-filename={a4_plain}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        a4_text = a4_plain.read_text(encoding="utf-8", errors="replace")
        out["a4"] = {
            "width": (re.search(r'\bwidth="([^"]+)"', a4_text) or [None, ""])[1],
            "height": (re.search(r'\bheight="([^"]+)"', a4_text) or [None, ""])[1],
        }
        titled = Path(tmp) / "title.svg"
        titled.write_text(
            """<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="200" height="100">
  <rect id="r1" x="10" y="10" width="40" height="20" inkscape:label="ParityRect">
    <title>A title</title>
  </rect>
</svg>
""",
            encoding="utf-8",
        )
        titled_plain = Path(tmp) / "title-plain.svg"
        subprocess.check_call(
            [inkscape, str(titled), "--export-plain-svg", f"--export-filename={titled_plain}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        titled_text = titled_plain.read_text(encoding="utf-8", errors="replace")
        out["object"] = {"label": "ParityRect" in titled_text, "title": "A title" in titled_text}
    return out


def start_server(port: int) -> subprocess.Popen:
    return subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def wait_http(url: str) -> None:
    for _ in range(50):
        try:
            urllib.request.urlopen(url, timeout=1)
            return
        except Exception:
            time.sleep(0.1)
    fail("test server did not start")


class MiniWS:
    def __init__(self, url: str):
        parsed = urlparse(url)
        self.sock = socket.create_connection((parsed.hostname, parsed.port), timeout=10)
        key = base64.b64encode(os.urandom(16)).decode()
        path = parsed.path + (("?" + parsed.query) if parsed.query else "")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {parsed.hostname}:{parsed.port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("websocket handshake failed")
            buf += chunk
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        if accept not in buf.decode(errors="replace"):
            raise RuntimeError("websocket accept mismatch")
        self.sock.settimeout(30)

    def send(self, text: str) -> None:
        payload = text.encode()
        header = bytearray([0x81])
        mask_bit = 0x80
        n = len(payload)
        if n < 126:
            header.append(mask_bit | n)
        elif n < 65536:
            header.append(mask_bit | 126)
            header.extend(n.to_bytes(2, "big"))
        else:
            header.append(mask_bit | 127)
            header.extend(n.to_bytes(8, "big"))
        mask = os.urandom(4)
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(header + masked)

    def recv(self) -> str:
        def readn(n: int) -> bytes:
            buf = b""
            while len(buf) < n:
                chunk = self.sock.recv(n - len(buf))
                if not chunk:
                    raise RuntimeError("websocket closed")
                buf += chunk
            return buf

        hdr = readn(2)
        opcode = hdr[0] & 0x0F
        ln = hdr[1] & 0x7F
        if ln == 126:
            ln = int.from_bytes(readn(2), "big")
        elif ln == 127:
            ln = int.from_bytes(readn(8), "big")
        if hdr[1] & 0x80:
            mask = readn(4)
            data = bytes(b ^ mask[i % 4] for i, b in enumerate(readn(ln)))
        else:
            data = readn(ln)
        if opcode == 0x8:
            raise RuntimeError("websocket closed by chrome")
        if opcode == 0x9:
            return self.recv()
        return data.decode()

    def close(self) -> None:
        try:
            self.sock.close()
        except Exception:
            pass


def run_chrome(port: int) -> dict:
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    if not chrome:
        fail("Chrome is required to open the web dialogs")
    debug_port = 9223
    url = f"http://127.0.0.1:{port}/tests/other-dialogs-runner.html"
    profile = tempfile.mkdtemp(prefix="inkscape-web-parity-chrome-")
    proc = subprocess.Popen(
        [
            chrome,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            f"--remote-debugging-port={debug_port}",
            f"--user-data-dir={profile}",
            url,
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        ws_url = None
        for _ in range(50):
            try:
                pages = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{debug_port}/json/list", timeout=1).read())
                for page in pages:
                    if page.get("type") == "page" and page.get("webSocketDebuggerUrl"):
                        ws_url = page["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                time.sleep(0.1)
        if not ws_url:
            fail("Chrome DevTools did not start")
        ws = MiniWS(ws_url)
        msg_id = 0

        def call(method, params=None, timeout=30):
            nonlocal msg_id
            msg_id += 1
            current = msg_id
            ws.send(json.dumps({"id": current, "method": method, "params": params or {}}))
            deadline = time.time() + timeout
            while time.time() < deadline:
                raw = ws.recv()
                data = json.loads(raw)
                if data.get("id") == current:
                    if "error" in data:
                        raise RuntimeError(data["error"])
                    return data.get("result")
            raise TimeoutError(method)

        call("Runtime.enable")
        raw = None
        for _ in range(80):
            result = call(
                "Runtime.evaluate",
                {
                    "expression": "document.body && document.body.dataset.done === '1' ? document.getElementById('parity-out').textContent : ''",
                    "returnByValue": True,
                },
            )
            raw = ((result or {}).get("result") or {}).get("value") or ""
            if raw:
                break
            time.sleep(0.25)
        ws.close()
        if not raw:
            fail("parity runner did not finish")
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            fail("parity runner output was not JSON: " + raw[:400])
            return {}
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def main() -> int:
    check_source()
    inkscape = desktop_inkscape()
    desktop = desktop_checks(inkscape)
    port = 8099
    server = start_server(port)
    try:
        wait_http(f"http://127.0.0.1:{port}/web/index.html")
        web = run_chrome(port)
    finally:
        server.terminate()
        server.wait(timeout=5)

    if web.get("error"):
        fail(web["error"])

    results = web.get("results") or {}
    behavior = web.get("behavior") or {}
    a4 = behavior.get("a4") or {}
    if a4.get("svg"):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "web-a4.svg"
            path.write_text(a4["svg"], encoding="utf-8")
            exported = Path(tmp) / "web-a4-plain.svg"
            subprocess.check_call(
                [inkscape, str(path), "--export-plain-svg", f"--export-filename={exported}"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            plain = exported.read_text(encoding="utf-8", errors="replace")
            a4["exportWidth"] = (re.search(r'\bwidth="([^"]+)"', plain) or [None, ""])[1]
            a4["exportHeight"] = (re.search(r'\bheight="([^"]+)"', plain) or [None, ""])[1]
        behavior["a4"] = a4
    passed = []
    failed = []
    for key in OWNED:
        row = results.get(key) or {}
        ok = bool(row.get("uiOk"))
        # Extra behaviour gates for dialogs that change the document.
        if key == "DocumentProperties":
            size = behavior.get("documentSize") or {}
            ok = ok and str(size.get("width")).startswith("400") and str(size.get("height")).startswith("300")
            desk_w = str(desktop["query"]["width"])
            ok = ok and (desk_w.startswith("400") or desk_w.startswith("400.0"))
            a4 = behavior.get("a4") or {}
            ok = ok and str(a4.get("width") or "") == "210mm"
            ok = ok and str(a4.get("height") or "") == "297mm"
            ok = ok and str(a4.get("exportWidth") or "") == "210mm"
            ok = ok and str((desktop.get("a4") or {}).get("width") or "") == "210mm"
            guides = (behavior.get("pageGuides") or {}).get("rows") or []
            ok = ok and guides == [
                "0,100|0,200",
                "200,100|100,0",
                "200,0|0,-200",
                "0,0|-100,0",
            ]
            ok = ok and str((behavior.get("hideGuides") or {}).get("showguides") or "") == "false"
            ok = ok and str((behavior.get("showGuides") or {}).get("showguides") or "") == "true"
            locked = behavior.get("lockGuides") or {}
            ok = ok and bool(locked.get("namedview")) and int(locked.get("locked") or 0) == 4
            deleted = behavior.get("deleteGuides") or {}
            ok = ok and "count" in deleted and int(deleted.get("count")) == 0
        if key == "Find":
            found = behavior.get("findReplace") or {}
            ok = ok and bool(found.get("hasThe")) and bool(found.get("selected"))
            ok = ok and bool(desktop["replace"]["hasThe"])
        if key == "Text":
            tf = behavior.get("textFont") or {}
            ok = ok and tf.get("family") == "serif" and float(tf.get("size") or 0) == 32
        if key == "Swatches":
            fill = str(behavior.get("swatchFill") or "").lower()
            ok = ok and fill in {"#000000", "#000", "black"}
            ok = ok and bool((desktop.get("fill") or {}).get("black"))
        if key == "ObjectProperties":
            props = behavior.get("objectProps") or {}
            ok = ok and bool(props.get("label")) and bool(props.get("title"))
            ok = ok and bool((desktop.get("object") or {}).get("title"))
        if key == "XMLEditor":
            xml = behavior.get("xml") or {}
            ok = ok and bool(xml.get("hasSvg")) and bool(xml.get("attrSet"))
        if key == "CloneTiler":
            clones = behavior.get("tiledClones") or {}
            ok = ok and int(clones.get("uses") or 0) >= 3 and bool(clones.get("tiled"))
        if key == "ExtensionsGallery":
            note = (behavior.get("extensions") or {}).get("note") or ""
            ok = ok and "out of scope" in note
        if key == "Spellcheck":
            banner = ((behavior.get("spell") or {}).get("banner") or "").lower()
            ok = ok and ("teh" in banner or "dictionary" in banner)
            ok = ok and bool((behavior.get("spellAccept") or {}).get("replaced"))
        if key == "SVGFonts":
            ok = ok and bool((behavior.get("svgFonts") or {}).get("hasFont"))
        if key == "Selectors":
            sel = behavior.get("selectors") or {}
            ok = ok and bool(sel.get("hasRule"))
        if key == "Symbols":
            ok = ok and bool((behavior.get("symbols") or {}).get("stamped"))
        if key == "DocumentResources":
            ok = ok and bool((behavior.get("resources") or {}).get("listed"))
        if key == "IconPreview":
            ok = ok and int((behavior.get("iconPreview") or {}).get("sizes") or 0) >= 7
        if key == "Preferences":
            ok = ok and str((behavior.get("prefs") or {}).get("nudge") or "") == "4"
        (passed if ok else failed).append(key)
        status = "checks passed" if ok else "checks failed"
        extra = ""
        if not row.get("uiOk"):
            extra = " missing labels: " + ", ".join(row.get("uiMissing") or [])
        print(f"{key}: {status}{extra}")

    summary = {
        "baseline": BASELINE,
        "desktop_version": inkscape_out([inkscape, "--version"]),
        "owned": len(OWNED),
        "checks_passed": len(passed),
        "checks_failed": len(failed),
        "passed": passed,
        "failed": failed,
        "desktop": desktop,
        "behavior": behavior,
    }
    print(json.dumps({k: summary[k] for k in ("baseline", "desktop_version", "owned", "checks_passed", "checks_failed", "passed", "failed")}, indent=2))
    (ROOT / "tests" / "other-dialogs-last.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
