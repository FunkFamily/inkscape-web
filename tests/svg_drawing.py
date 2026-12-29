"""Compare the drawing tree of two SVG files, ignoring page settings and XML formatting."""
from __future__ import annotations

import xml.etree.ElementTree as ET


def _local(tag: str) -> str:
    return tag.split("}")[-1].split(":")[-1]


def drawing_tree(svg_text: str):
    root = ET.fromstring(svg_text)
    layers = []
    for child in list(root):
        name = _local(child.tag)
        if name in ("defs", "namedview", "metadata", "title", "desc"):
            continue
        layers.append(child)

    def node_sig(el):
        attrs = {_local(key): value for key, value in el.attrib.items()}
        kids = [node_sig(child) for child in list(el)]
        return (_local(el.tag), tuple(sorted(attrs.items())), tuple(kids))

    return tuple(node_sig(el) for el in layers)


def drawings_match(left: str, right: str) -> bool:
    return drawing_tree(left) == drawing_tree(right)
