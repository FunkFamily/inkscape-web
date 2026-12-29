#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Write simple PNG icons for the offline editor install."""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "web" / "icons"


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def png(size):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            margin = size // 8
            inset = size // 5
            if margin <= x < size - margin and margin <= y < size - margin:
                if inset <= x < size - inset and inset <= y < size - inset:
                    row.extend((232, 93, 76, 255))
                else:
                    row.extend((79, 140, 201, 255))
            else:
                row.extend((43, 47, 54, 255))
        rows.append(bytes(row))
    raw = b"".join(rows)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for size in (192, 512):
        (OUT / f"icon-{size}.png").write_bytes(png(size))


if __name__ == "__main__":
    main()
