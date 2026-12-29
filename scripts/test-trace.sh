#!/usr/bin/env bash
# Native Trace Bitmap smoke test. Compares path count and a known curve start
# against the desktop Inkscape 1.5-dev multi-scan result for the sample picture.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NATIVE="$ROOT/build/trace/ink-trace-native"
if [[ ! -x "$NATIVE" ]]; then
  bash "$ROOT/scripts/build-trace.sh"
fi
python3 - <<'PY'
from PIL import Image
im = Image.open("/workspace/web/samples/trace-test.png").convert("RGBA")
open("/tmp/trace-test.rgba", "wb").write(im.tobytes())
print(im.size[0], im.size[1])
PY
read W H < <(python3 - <<'PY'
from PIL import Image
im = Image.open("/workspace/web/samples/trace-test.png")
print(im.size[0], im.size[1])
PY
)
"$NATIVE" "$W" "$H" 4 0 2 0.45 < /tmp/trace-test.rgba > /tmp/trace-native-test.json
python3 - <<'PY'
import json
j = json.load(open("/tmp/trace-native-test.json"))
assert j.get("ok"), j
assert len(j["paths"]) == 2, j
styles = [p["style"] for p in j["paths"]]
assert "fill:#111111" in styles and "fill:#f6f6f6" in styles, styles
dark = next(p["d"] for p in j["paths"] if p["style"] == "fill:#111111")
assert dark.startswith("M 16.9600 38.6973"), dark[:40]
print("native trace smoke test passed")
PY
