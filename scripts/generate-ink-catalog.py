#!/usr/bin/env python3
"""Build browser catalogs from vendored Inkscape menus, keys, and PARITY action rows."""
from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHARE = ROOT / "third_party" / "inkscape-share"
DATA = ROOT / "web" / "data"
PARITY = ROOT / "docs" / "PARITY.md"
COMMIT = "4c39eccb3adaa568a8b535c4a522058c57405a65"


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


def parse_menu_node(node: ET.Element) -> list[dict]:
    children: list[dict] = []
    for child in list(node):
        if child.tag == "section":
            if children and children[-1].get("type") != "sep":
                children.append({"type": "sep"})
            children.extend(parse_menu_node(child))
            if children and children[-1].get("type") != "sep":
                children.append({"type": "sep"})
        elif child.tag == "submenu":
            label = None
            for attr in child:
                if attr.tag == "attribute" and attr.get("name") == "label":
                    label = strip_mnemonic(attr.text)
            children.append(
                {
                    "type": "submenu",
                    "id": child.get("id"),
                    "label": label,
                    "children": parse_menu_node(child),
                }
            )
        elif child.tag == "item":
            item = {"type": "item", "label": "", "action": "", "target": None}
            for attr in child:
                if attr.tag == "attribute" and attr.get("name") == "label":
                    item["label"] = strip_mnemonic(attr.text)
                elif attr.tag == "attribute" and attr.get("name") == "action":
                    item["action"] = attr.text or ""
                elif attr.tag == "attribute" and attr.get("name") == "target":
                    item["target"] = attr.text
            children.append(item)
    cleaned: list[dict] = []
    for item in children:
        if item.get("type") == "sep":
            if not cleaned or cleaned[-1].get("type") == "sep":
                continue
        cleaned.append(item)
    if cleaned and cleaned[-1].get("type") == "sep":
        cleaned.pop()
    return cleaned


def count_items(nodes: list[dict]) -> int:
    total = 0
    for node in nodes:
        if node["type"] == "item":
            total += 1
        elif node["type"] == "submenu":
            total += count_items(node["children"])
    return total


def parse_menus() -> dict:
    root = ET.parse(SHARE / "menus.ui").getroot()
    menu = root.find("menu")
    menus = []
    item_count = 0
    for child in menu:
        if child.tag != "submenu":
            continue
        label = None
        for attr in child:
            if attr.tag == "attribute" and attr.get("name") == "label":
                label = strip_mnemonic(attr.text)
        entry = {
            "id": (label or "").lower(),
            "label": label,
            "children": parse_menu_node(child),
        }
        menus.append(entry)
        item_count += count_items(entry["children"])
    return {
        "source": "share/ui/menus.ui",
        "commit": COMMIT,
        "itemCount": item_count,
        "menus": menus,
    }


def parse_shortcuts() -> dict:
    root = ET.parse(SHARE / "inkscape.xml").getroot()
    binds = []
    for el in root:
        if el.tag != "bind":
            continue
        keys_raw = el.get("keys") or ""
        keys = [k.strip() for k in keys_raw.split(",") if k.strip()]
        binds.append({"gaction": el.get("gaction") or "", "keys": keys, "keysRaw": keys_raw})
    return {
        "source": "share/keys/inkscape.xml",
        "commit": COMMIT,
        "bindCount": len(binds),
        "binds": binds,
    }


def parse_actions() -> dict:
    actions = []
    in_actions = False
    for line in PARITY.read_text().splitlines():
        if line.startswith("## Actions"):
            in_actions = True
            continue
        if in_actions and line.startswith("## "):
            break
        if in_actions and line.startswith("| `"):
            parts = [p.strip() for p in line.strip("|").split("|")]
            if len(parts) >= 3:
                actions.append(
                    {
                        "name": parts[0].strip("`"),
                        "label": parts[1],
                        "shortcuts": parts[2],
                    }
                )
    return {
        "source": "src/actions/*.cpp via docs/PARITY.md",
        "commit": COMMIT,
        "actionCount": len(actions),
        "actions": actions,
    }


def main() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    menus = parse_menus()
    shortcuts = parse_shortcuts()
    actions = parse_actions()
    (DATA / "ink-menus.json").write_text(json.dumps(menus, indent=2) + "\n")
    (DATA / "ink-shortcuts.json").write_text(json.dumps(shortcuts, indent=2) + "\n")
    (DATA / "ink-actions.json").write_text(json.dumps(actions, indent=2) + "\n")
    print(
        f"menus={menus['itemCount']} shortcuts={shortcuts['bindCount']} actions={actions['actionCount']}"
    )


if __name__ == "__main__":
    main()
