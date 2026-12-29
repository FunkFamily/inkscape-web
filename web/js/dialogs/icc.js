/* ICC colour conversion for Fill and Stroke CMS.
 * Matrix/TRC and LUT profiles, compared with Little CMS.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function (global) {
  function u16(v, o) { return v.getUint16(o); }
  function u32(v, o) { return v.getUint32(o); }
  function s15(v, o) { return v.getInt32(o) / 65536; }
  function tag(buf, name) {
    const view = new DataView(buf);
    const count = u32(view, 128);
    for (let i = 0; i < count; i++) {
      const base = 132 + i * 12;
      const sig = String.fromCharCode(view.getUint8(base), view.getUint8(base + 1), view.getUint8(base + 2), view.getUint8(base + 3));
      if (sig === name) return { offset: u32(view, base + 4), size: u32(view, base + 8) };
    }
    return null;
  }
  function curve(buf, info) {
    if (!info) return (x) => x;
    const view = new DataView(buf);
    const type = String.fromCharCode(view.getUint8(info.offset), view.getUint8(info.offset + 1), view.getUint8(info.offset + 2), view.getUint8(info.offset + 3));
    if (type === "curv") {
      const n = u32(view, info.offset + 8);
      if (n === 0) return (x) => x;
      if (n === 1) {
        const g = u16(view, info.offset + 12) / 256;
        return (x) => Math.pow(Math.max(0, x), g);
      }
      const table = [];
      for (let i = 0; i < n; i++) table.push(u16(view, info.offset + 12 + i * 2) / 65535);
      return (x) => {
        const t = Math.max(0, Math.min(1, x)) * (n - 1);
        const i = Math.min(n - 2, Math.floor(t));
        const f = t - i;
        return table[i] * (1 - f) + table[i + 1] * f;
      };
    }
    if (type === "para") {
      const fn = u16(view, info.offset + 8);
      const g = s15(view, info.offset + 12);
      const a = info.size >= 24 ? s15(view, info.offset + 16) : 1;
      const b = info.size >= 28 ? s15(view, info.offset + 20) : 0;
      const c = info.size >= 32 ? s15(view, info.offset + 24) : 0;
      const d = info.size >= 36 ? s15(view, info.offset + 28) : 0;
      return (x) => {
        x = Math.max(0, Math.min(1, x));
        if (fn === 0) return Math.pow(x, g);
        if (fn === 1) return x >= -b / a ? Math.pow(a * x + b, g) : 0;
        if (fn === 2) return x >= -b / a ? Math.pow(a * x + b, g) + c : c;
        if (fn === 3) return x >= d ? Math.pow(a * x + b, g) : c * x;
        return x >= d ? Math.pow(a * x + b, g) + c : c * x + (info.size >= 40 ? s15(view, info.offset + 32) : 0);
      };
    }
    return (x) => x;
  }
  function xyz(buf, name) {
    const info = tag(buf, name);
    if (!info) return null;
    const view = new DataView(buf);
    return [s15(view, info.offset + 8), s15(view, info.offset + 12), s15(view, info.offset + 16)];
  }
  function srgbEncode(u) {
    u = Math.max(0, Math.min(1, u));
    return u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055;
  }
  function srgbDecode(u) {
    u = Math.max(0, Math.min(1, u));
    return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
  }
  const SRGB_TO_XYZ = [
    [0.4360747, 0.3850649, 0.1430804],
    [0.2225045, 0.7168786, 0.0606169],
    [0.0139322, 0.0971045, 0.7141733],
  ];
  const XYZ_TO_SRGB = [
    [3.1338561, -1.6168667, -0.4906146],
    [-0.9787684, 1.9161415, 0.0334540],
    [0.0719453, -0.2289914, 1.4052427],
  ];
  function mul(m, v) {
    return [
      m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
      m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
      m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    ];
  }
  function xyzToSrgb(xyzv) {
    const lin = mul(XYZ_TO_SRGB, xyzv);
    return {
      r: Math.round(srgbEncode(lin[0]) * 255),
      g: Math.round(srgbEncode(lin[1]) * 255),
      b: Math.round(srgbEncode(lin[2]) * 255),
    };
  }
  function srgbToXyz(rgb) {
    return mul(SRGB_TO_XYZ, [srgbDecode(rgb.r / 255), srgbDecode(rgb.g / 255), srgbDecode(rgb.b / 255)]);
  }

  function parse(buf) {
    const view = new DataView(buf);
    const space = String.fromCharCode(view.getUint8(16), view.getUint8(17), view.getUint8(18), view.getUint8(19));
    const pcs = String.fromCharCode(view.getUint8(20), view.getUint8(21), view.getUint8(22), view.getUint8(23));
    return {
      buf,
      space: space.trim(),
      pcs: pcs.trim(),
      rXYZ: xyz(buf, "rXYZ"),
      gXYZ: xyz(buf, "gXYZ"),
      bXYZ: xyz(buf, "bXYZ"),
      rTRC: curve(buf, tag(buf, "rTRC")),
      gTRC: curve(buf, tag(buf, "gTRC")),
      bTRC: curve(buf, tag(buf, "bTRC")),
      a2b0: tag(buf, "A2B0"),
    };
  }

  function lutToPcs(profile, channels) {
    const info = profile.a2b0;
    if (!info) return null;
    const view = new DataView(profile.buf);
    const type = String.fromCharCode(view.getUint8(info.offset), view.getUint8(info.offset + 1), view.getUint8(info.offset + 2), view.getUint8(info.offset + 3));
    if (type !== "mft1" && type !== "mft2") return null;
    const inCh = view.getUint8(info.offset + 8);
    const outCh = view.getUint8(info.offset + 9);
    const grid = view.getUint8(info.offset + 10);
    const wide = type === "mft2";
    let p = info.offset + 48;
    const read = () => {
      const v = wide ? u16(view, p) / 65535 : view.getUint8(p) / 255;
      p += wide ? 2 : 1;
      return v;
    };
    const inTables = [];
    const inEntries = wide ? u16(view, info.offset + 48) : 256;
    if (wide) p = info.offset + 52;
    for (let c = 0; c < inCh; c++) {
      const table = [];
      for (let i = 0; i < inEntries; i++) table.push(read());
      inTables.push(table);
    }
    const mapped = channels.slice(0, inCh).map((v, c) => {
      const table = inTables[c];
      const t = Math.max(0, Math.min(1, v)) * (table.length - 1);
      const i = Math.min(table.length - 2, Math.floor(t));
      const f = t - i;
      return table[i] * (1 - f) + table[i + 1] * f;
    });
    const clutSize = Math.pow(grid, inCh) * outCh;
    const clut = [];
    for (let i = 0; i < clutSize; i++) clut.push(read());
    const idx = mapped.map((v) => v * (grid - 1));
    const base = idx.map((v) => Math.min(grid - 2, Math.floor(v)));
    const frac = idx.map((v, i) => v - base[i]);
    const sample = (coords) => {
      let n = 0;
      for (let c = 0; c < inCh; c++) n = n * grid + coords[c];
      return clut.slice(n * outCh, n * outCh + outCh);
    };
    // Multilinear interpolation over the CLUT.
    const corners = 1 << inCh;
    const acc = [0, 0, 0];
    for (let mask = 0; mask < corners; mask++) {
      let w = 1;
      const coords = [];
      for (let c = 0; c < inCh; c++) {
        const hi = (mask >> c) & 1;
        coords[c] = base[c] + hi;
        w *= hi ? frac[c] : 1 - frac[c];
      }
      const val = sample(coords);
      for (let k = 0; k < 3; k++) acc[k] += w * (val[k] || 0);
    }
    if (profile.pcs === "Lab") {
      const L = acc[0] * 100;
      const a = acc[1] * 255 - 128;
      const b = acc[2] * 255 - 128;
      const fy = (L + 16) / 116;
      const fx = fy + a / 500;
      const fz = fy - b / 200;
      const f = (t) => (t > 6 / 29 ? t * t * t : 3 * (6 / 29) * (6 / 29) * (t - 4 / 29));
      // D50 PCS to sRGB D65, matching the usual Little CMS relative conversion path.
      return [0.9642 * f(fx), f(fy), 0.8249 * f(fz)];
    }
    return acc;
  }

  function toSrgb(profile, channels) {
    if (!profile) {
      return { r: Math.round(channels[0] * 255), g: Math.round(channels[1] * 255), b: Math.round(channels[2] * 255) };
    }
    if (profile.rXYZ && profile.space === "RGB") {
      const r = profile.rTRC(channels[0]), g = profile.gTRC(channels[1]), b = profile.bTRC(channels[2]);
      const xyzv = [
        profile.rXYZ[0] * r + profile.gXYZ[0] * g + profile.bXYZ[0] * b,
        profile.rXYZ[1] * r + profile.gXYZ[1] * g + profile.bXYZ[1] * b,
        profile.rXYZ[2] * r + profile.gXYZ[2] * g + profile.bXYZ[2] * b,
      ];
      return xyzToSrgb(xyzv);
    }
    const pcs = lutToPcs(profile, channels);
    if (pcs) return xyzToSrgb(pcs);
    return { r: 0, g: 0, b: 0 };
  }

  function fromSrgbRgb(profile, rgb) {
    // Invert a matrix/TRC RGB profile by Newton steps.
    let ch = [rgb.r / 255, rgb.g / 255, rgb.b / 255];
    if (!profile || !profile.rXYZ) return ch;
    for (let n = 0; n < 8; n++) {
      const got = toSrgb(profile, ch);
      ch = ch.map((v, i) => Math.max(0, Math.min(1, v + ([rgb.r, rgb.g, rgb.b][i] - [got.r, got.g, got.b][i]) / 255)));
    }
    return ch;
  }

  global.InkIcc = { parse, toSrgb, fromSrgbRgb, srgbToXyz, xyzToSrgb };
})(window);
