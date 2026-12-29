#!/usr/bin/env python3
"""Update only menu, action, and shortcut rows in docs/PARITY.md."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PARITY = ROOT / "docs" / "PARITY.md"
ACTIONS_JS = ROOT / "web" / "js" / "ink-actions.js"

DIALOG_IDS = {
    "FillStroke", "Objects", "AlignDistribute", "Transform", "ObjectProperties",
    "Export", "Swatches", "Text", "Spellcheck", "Find", "SVGFonts", "LivePathEffect",
    "Trace", "FilterGallery", "FilterEffects", "ExtensionsGallery", "CloneTiler",
    "Symbols", "DocumentResources", "Selectors", "XMLEditor", "UndoHistory",
    "IconPreview", "DocumentProperties", "Preferences",
}
DIALOG_BY_LABEL = {
    "Export...": "Export",
    "Document Resources": "DocumentResources",
    "Document Properties...": "DocumentProperties",
    "Undo History...": "UndoHistory",
    "Find/Replace...": "Find",
    "Create Tiled Clones...": "CloneTiler",
    "XML Editor...": "XMLEditor",
    "Preferences": "Preferences",
    "Swatches...": "Swatches",
    "Icon Preview": "IconPreview",
    "Layers and Objects...": "Objects",
    "Fill and Stroke...": "FillStroke",
    "Object Properties...": "ObjectProperties",
    "Symbols...": "Symbols",
    "Selectors and CSS...": "Selectors",
    "Transform...": "Transform",
    "Align and Distribute...": "AlignDistribute",
    "Trace Bitmap...": "Trace",
    "Path Effects...": "LivePathEffect",
    "Text and Font...": "Text",
    "SVG Font Editor...": "SVGFonts",
    "Check Spelling...": "Spellcheck",
    "Filter Gallery...": "FilterGallery",
    "Filter Editor...": "FilterEffects",
    "Extension Gallery...": "ExtensionsGallery",
}
STUBS = {"quit", "document-close", "window-close"}
TOOL_IDS = {
    "Select", "Node", "Booleans", "Marker", "Rect", "Arc", "Star", "3DBox", "Spiral",
    "Pencil", "Pen", "Calligraphic", "Text", "Gradient", "Mesh", "Zoom", "Measure",
    "Dropper", "Tweak", "Spray", "Connector", "PaintBucket", "Eraser", "LPETool",
    "Pages", "Picker",
}


def handler_names() -> set[str]:
    text = ACTIONS_JS.read_text()
    names = set(re.findall(r'^\s+"([^"]+)": async', text, re.M))
    names.update(re.findall(r"^\s+([A-Za-z0-9_-]+): async", text, re.M))
    return names


HANDLERS = handler_names()


def parse_action(raw: str) -> tuple[str, str | None]:
    text = (raw or "").strip().strip("`")
    match = re.match(r"^([^(]+)\((.*)\)$", text)
    if not match:
        return text, None
    arg = match.group(2).strip()
    if (arg.startswith("'") and arg.endswith("'")) or (arg.startswith('"') and arg.endswith('"')):
        arg = arg[1:-1]
    return match.group(1), arg


def short_name(full: str) -> str:
    return re.sub(r"^(app|win|doc|window)\.", "", full)


def is_wired(action: str, target: str | None = None) -> bool:
    name, arg = parse_action(action)
    if target and arg is None:
        arg = target
    short = short_name(name)
    if short == "dialog-open" or name.endswith("dialog-open"):
        return bool(arg) and arg in DIALOG_IDS
    if short == "tool-switch" or name.endswith("tool-switch"):
        return bool(arg) and arg in TOOL_IDS
    if short in STUBS or name in STUBS:
        return False
    if short in HANDLERS or name in HANDLERS:
        return True
    return False


def split_row(line: str) -> list[str]:
    return [part.strip() for part in line.strip().strip("|").split("|")]


def join_row(parts: list[str]) -> str:
    return "| " + " | ".join(parts) + " |"


def note_for(wired: bool, previous_note: str, listed: str) -> str:
    if wired:
        if previous_note and "Not " in previous_note:
            return previous_note
        if previous_note:
            return previous_note
        return listed + " Uses the existing simplified command. Not desktop parity."
    return listed + " The command is not implemented yet."


def update_status_note(status: str, note: str, wired: bool, listed: str) -> tuple[str, str]:
    if status == "parity":
        return status, note
    if wired or status == "simplified":
        return "simplified", note_for(True, note, listed)
    # Listed in the UI, but the command is still missing.
    return "not started", note_for(False, note, listed)


def update_section(lines: list[str], start: str, end: str, kind: str) -> tuple[list[str], dict]:
    out = []
    in_section = False
    counts = {"total": 0, "parity": 0, "simplified": 0, "not_started": 0}
    for line in lines:
        if line.startswith(start):
            in_section = True
            out.append(line)
            continue
        if in_section and line.startswith(end):
            in_section = False
            out.append(line)
            continue
        if not in_section or not line.startswith("|") or line.startswith("|---") or line.startswith("| Menu") or line.startswith("| Action") or line.startswith("| Keys"):
            out.append(line)
            continue
        parts = split_row(line)
        if kind == "menu" and len(parts) >= 4:
            path, item, action, status = parts[0], parts[1], parts[2].strip("`"), parts[3]
            note = parts[4] if len(parts) > 4 else ""
            wired = is_wired(action, DIALOG_BY_LABEL.get(item))
            status, note = update_status_note(status, note, wired, "Listed in the menu.")
            parts = [path, item, parts[2], status, note]
        elif kind == "action" and len(parts) >= 4:
            action, label, shortcuts, status = parts[0].strip("`"), parts[1], parts[2], parts[3]
            note = parts[4] if len(parts) > 4 else ""
            wired = is_wired(action) or is_wired("app." + action) or is_wired("win." + action) or is_wired("doc." + action)
            status, note = update_status_note(status, note, wired, "Listed in the action catalog.")
            parts = [parts[0], label, shortcuts, status, note]
        elif kind == "shortcut" and len(parts) >= 3:
            keys, action, status = parts[0], parts[1].strip("`"), parts[2]
            note = parts[3] if len(parts) > 3 else ""
            wired = is_wired(action)
            listed = "Shortcut is bound." if keys else "This Inkscape shortcut row has no default key."
            status, note = update_status_note(status, note, wired, listed)
            parts = [keys, parts[1], status, note]
        else:
            out.append(line)
            continue
        counts["total"] += 1
        if parts[3 if kind != "menu" else 3] == "parity" or (kind == "menu" and parts[3] == "parity"):
            counts["parity"] += 1
        status_value = parts[3] if kind == "menu" else parts[2] if kind == "shortcut" else parts[3]
        if kind == "shortcut":
            status_value = parts[2]
        elif kind == "action":
            status_value = parts[3]
        else:
            status_value = parts[3]
        if status_value == "parity":
            counts["parity"] += 0
        elif status_value == "simplified":
            counts["simplified"] += 1
        else:
            counts["not_started"] += 1
        if status_value == "parity":
            counts["parity"] += 1
        out.append(join_row(parts))
    return out, counts


def recount_clean(lines: list[str], start: str, end: str, status_index: int) -> dict:
    in_section = False
    counts = {"total": 0, "parity": 0, "simplified": 0, "not_started": 0}
    for line in lines:
        if line.startswith(start):
            in_section = True
            continue
        if in_section and line.startswith(end):
            break
        if not in_section or not line.startswith("| `") and not (line.startswith("| ") and " | " in line):
            continue
        if line.startswith("|---") or line.startswith("| Menu") or line.startswith("| Action") or line.startswith("| Keys") or line.startswith("| Kind"):
            continue
        parts = split_row(line)
        if len(parts) <= status_index:
            continue
        status = parts[status_index]
        if status not in {"parity", "simplified", "not started"}:
            continue
        counts["total"] += 1
        if status == "parity":
            counts["parity"] += 1
        elif status == "simplified":
            counts["simplified"] += 1
        else:
            counts["not_started"] += 1
    return counts


def replace_count_row(text: str, area: str, counts: dict) -> str:
    miss = counts["total"] - counts["parity"]
    row = (
        f"| {area} | {counts['total']} | {counts['parity']} | {miss} | "
        f"{counts['simplified']} | {counts['not_started']} |"
    )
    return re.sub(rf"\| {re.escape(area)} \|.*\|", row, text, count=1)


def main() -> None:
    lines = PARITY.read_text().splitlines()
    lines, _ = update_section(lines, "## Menus", "## Actions", "menu")
    lines, _ = update_section(lines, "## Actions", "## Default shortcuts", "action")
    lines, _ = update_section(lines, "## Default shortcuts", "## Export formats", "shortcut")
    menu = recount_clean(lines, "## Menus", "## Actions", 3)
    action = recount_clean(lines, "## Actions", "## Default shortcuts", 3)
    shortcut = recount_clean(lines, "## Default shortcuts", "## Export formats", 2)
    text = "\n".join(lines) + "\n"
    text = replace_count_row(text, "Menu items", menu)
    text = replace_count_row(text, "Actions", action)
    text = replace_count_row(text, "Shortcuts", shortcut)
    text = text.replace(
        "These counts are for this tools-and-dialogs build, started from the combined GPU canvas and window layout in PR #10. A row counts as a match only when its status is `parity`. Simplified stand-ins do not match desktop Inkscape.",
        "These counts are for this menus-and-shortcuts build, started from the tools-and-dialogs branch in PR #11. A row counts as a match only when its status is `parity`. A menu label or shortcut that is only listed does not match desktop Inkscape.",
    )
    old_note = "- Menus, the commands bar, toolbox, rulers, dock, floating panels, colour palette, and status bar copy Inkscape's layout. They are not the GTK window."
    new_note = (
        "- Menus, the commands bar, toolbox, rulers, dock, floating panels, colour palette, and status bar copy Inkscape's layout. They are not the GTK window.\n"
        "- Every Inkscape menu item, action name, and default shortcut row is now listed. Gray menu items are present, but their commands are not implemented yet.\n"
        "- Duplicate, Union, and Group were compared with desktop Inkscape 1.2.2. The drawings changed in the same general way, but the SVG output was not identical, so those rows stay simplified."
    )
    if old_note in text and "Every Inkscape menu item" not in text:
        text = text.replace(old_note, new_note)
    PARITY.write_text(text)
    print("menus", menu)
    print("actions", action)
    print("shortcuts", shortcut)
    print("handlers", len(HANDLERS))


if __name__ == "__main__":
    main()
