/* SPDX-License-Identifier: GPL-2.0-or-later
 * Browser Trace Bitmap using Inkscape's Potrace filters and libpotrace.
 *
 * Filter math comes from Inkscape 1.5.0-dev commit
 * 4c39eccb3adaa568a8b535c4a522058c57405a65:
 *   src/trace/imagemap-gdk.cpp, inkscape-potrace.cpp, filterset, quantize.
 * Potrace is Peter Selinger's potracelib 1.16.
 */
#include "filterset.h"
#include "imagemap.h"
#include "quantize.h"
#include "potracelib.h"
#include "bitmap.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <unordered_set>
#include <vector>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define INK_TRACE_API EMSCRIPTEN_KEEPALIVE
#else
#define INK_TRACE_API
#endif

namespace {

enum TraceKind {
    TRACE_BRIGHTNESS = 0,
    TRACE_CANNY = 1,
    TRACE_QUANT = 2,
    TRACE_BRIGHTNESS_MULTI = 3,
    TRACE_QUANT_COLOR = 4,
    TRACE_QUANT_MONO = 5
};

struct TraceOptions {
    int kind = TRACE_BRIGHTNESS;
    int invert = 0;
    int colors = 8;
    double brightness = 0.45;
    double brightnessFloor = 0.0;
    double cannyHigh = 0.65;
    int scans = 8;
    int stack = 1;
    int smooth = 1;
    int removeBackground = 0;
    int turdsize = 2;
    double alphamax = 1.0;
    int opticurve = 1;
    double opttolerance = 0.2;
};

std::string g_result;

Inkscape::Trace::GrayMap rgbaToGrayMap(const unsigned char *rgba, int width, int height)
{
    Inkscape::Trace::GrayMap map(width, height);
    for (int y = 0; y < height; y++) {
        for (int x = 0; x < width; x++) {
            const unsigned char *p = rgba + (y * width + x) * 4;
            int alpha = p[3];
            int white = 3 * (255 - alpha);
            unsigned long sample = (int)p[0] + (int)p[1] + (int)p[2];
            unsigned long bright = sample * alpha / 256 + white;
            map.setPixel(x, y, bright);
        }
    }
    return map;
}

Inkscape::Trace::RgbMap rgbaToRgbMap(const unsigned char *rgba, int width, int height)
{
    Inkscape::Trace::RgbMap map(width, height);
    for (int y = 0; y < height; y++) {
        for (int x = 0; x < width; x++) {
            const unsigned char *p = rgba + (y * width + x) * 4;
            int alpha = p[3];
            int white = 255 - alpha;
            Inkscape::Trace::RGB rgb;
            rgb.r = (unsigned char)((int)p[0] * alpha / 256 + white);
            rgb.g = (unsigned char)((int)p[1] * alpha / 256 + white);
            rgb.b = (unsigned char)((int)p[2] * alpha / 256 + white);
            map.setPixel(x, y, rgb);
        }
    }
    return map;
}

void invertGray(Inkscape::Trace::GrayMap &map)
{
    for (int y = 0; y < map.height; y++) {
        for (int x = 0; x < map.width; x++) {
            auto brightness = map.getPixel(x, y);
            map.setPixel(x, y, Inkscape::Trace::GrayMap::WHITE - brightness);
        }
    }
}

Inkscape::Trace::GrayMap filterBrightness(Inkscape::Trace::GrayMap const &gm, double floor, double cutoff, bool invert)
{
    Inkscape::Trace::GrayMap map(gm.width, gm.height);
    double floorV = 3.0 * floor * 256.0;
    double cutoffV = 3.0 * cutoff * 256.0;
    for (int y = 0; y < gm.height; y++) {
        for (int x = 0; x < gm.width; x++) {
            double brightness = gm.getPixel(x, y);
            bool black = brightness >= floorV && brightness < cutoffV;
            map.setPixel(x, y, black ? Inkscape::Trace::GrayMap::BLACK : Inkscape::Trace::GrayMap::WHITE);
        }
    }
    if (invert) invertGray(map);
    return map;
}

void appendPoint(std::string &d, double x, double y)
{
    char buf[64];
    std::snprintf(buf, sizeof(buf), "%.4f %.4f", x, y);
    d += buf;
}

void writePaths(potrace_path_t *paths, std::string &d, std::unordered_set<std::string> &points)
{
    for (auto path = paths; path; path = path->sibling) {
        auto const &curve = path->curve;
        if (curve.n == 0) continue;
        auto seg = curve.c[curve.n - 1];
        char key[64];
        std::snprintf(key, sizeof(key), "%.5f,%.5f", seg[2].x, seg[2].y);
        if (!points.insert(key).second) continue;
        if (!d.empty()) d += " ";
        d += "M ";
        appendPoint(d, seg[2].x, seg[2].y);
        for (int i = 0; i < curve.n; i++) {
            auto s = curve.c[i];
            if (curve.tag[i] == POTRACE_CORNER) {
                d += " L ";
                appendPoint(d, s[1].x, s[1].y);
                d += " L ";
                appendPoint(d, s[2].x, s[2].y);
            } else if (curve.tag[i] == POTRACE_CURVETO) {
                d += " C ";
                appendPoint(d, s[0].x, s[0].y);
                d += " ";
                appendPoint(d, s[1].x, s[1].y);
                d += " ";
                appendPoint(d, s[2].x, s[2].y);
            }
        }
        d += " Z";
        for (auto child = path->childlist; child; child = child->sibling) {
            writePaths(child, d, points);
        }
    }
}

std::string grayMapToPath(Inkscape::Trace::GrayMap const &grayMap, TraceOptions const &opt)
{
    potrace_bitmap_t *bm = bm_new(grayMap.width, grayMap.height);
    if (!bm) return "";
    bm_clear(bm, 0);
    for (int y = 0; y < grayMap.height; y++) {
        for (int x = 0; x < grayMap.width; x++) {
            BM_UPUT(bm, x, y, grayMap.getPixel(x, y) ? 0 : 1);
        }
    }
    potrace_param_t *param = potrace_param_default();
    param->turdsize = opt.turdsize;
    param->alphamax = opt.alphamax;
    param->opticurve = opt.opticurve;
    param->opttolerance = opt.opttolerance;
    potrace_state_t *st = potrace_trace(param, bm);
    std::string d;
    std::unordered_set<std::string> points;
    if (st && st->plist) writePaths(st->plist, d, points);
    if (st) potrace_state_free(st);
    potrace_param_free(param);
    bm_free(bm);
    return d;
}

std::string jsonEscape(std::string const &s)
{
    std::string o;
    o.reserve(s.size() + 8);
    for (char c : s) {
        if (c == '"' || c == '\\') {
            o += '\\';
            o += c;
        } else if (c == '\n') {
            o += "\\n";
        } else {
            o += c;
        }
    }
    return o;
}

void addResult(std::string &json, bool &first, std::string const &style, std::string const &d)
{
    if (d.empty()) return;
    if (!first) json += ",";
    first = false;
    json += "{\"style\":\"";
    json += jsonEscape(style);
    json += "\",\"d\":\"";
    json += jsonEscape(d);
    json += "\"}";
}

std::string twohex(int value)
{
    char buf[8];
    std::snprintf(buf, sizeof(buf), "%02x", value & 0xff);
    return buf;
}

Inkscape::Trace::IndexedMap filterIndexed(Inkscape::Trace::RgbMap map, TraceOptions const &opt)
{
    if (opt.smooth) map = Inkscape::Trace::rgbMapGaussian(map);
    auto imap = Inkscape::Trace::rgbMapQuantize(map, opt.scans);
    if (opt.kind == TRACE_QUANT_MONO || opt.kind == TRACE_BRIGHTNESS_MULTI) {
        for (auto &c : imap.clut) {
            unsigned char s = (unsigned char)(((int)c.r + (int)c.g + (int)c.b) / 3);
            c = {s, s, s};
        }
    }
    return imap;
}

} // namespace

extern "C" {

INK_TRACE_API const char *ink_trace_rgba(
    const unsigned char *rgba, int width, int height,
    int kind, int invert, int colors,
    double brightness, double brightnessFloor, double cannyHigh,
    int scans, int stack, int smooth, int removeBackground,
    int turdsize, double alphamax, int opticurve, double opttolerance)
{
    g_result = "{\"ok\":false,\"paths\":[]}";
    if (!rgba || width <= 0 || height <= 0) {
        g_result = "{\"ok\":false,\"error\":\"empty image\",\"paths\":[]}";
        return g_result.c_str();
    }

    TraceOptions opt;
    opt.kind = kind;
    opt.invert = invert;
    opt.colors = colors > 0 ? colors : 8;
    opt.brightness = brightness;
    opt.brightnessFloor = brightnessFloor;
    opt.cannyHigh = cannyHigh;
    opt.scans = scans > 0 ? scans : 8;
    opt.stack = stack;
    opt.smooth = smooth;
    opt.removeBackground = removeBackground;
    opt.turdsize = turdsize;
    opt.alphamax = alphamax;
    opt.opticurve = opticurve;
    opt.opttolerance = opttolerance;

    auto gray = rgbaToGrayMap(rgba, width, height);
    auto rgb = rgbaToRgbMap(rgba, width, height);

    std::string json = "{\"ok\":true,\"width\":";
    json += std::to_string(width);
    json += ",\"height\":";
    json += std::to_string(height);
    json += ",\"paths\":[";
    bool first = true;

    if (opt.kind == TRACE_QUANT_COLOR || opt.kind == TRACE_QUANT_MONO) {
        auto imap = filterIndexed(rgb, opt);
        Inkscape::Trace::GrayMap gm(imap.width, imap.height);
        for (int row = 0; row < gm.height; row++) {
            for (int col = 0; col < gm.width; col++) {
                gm.setPixel(col, row, Inkscape::Trace::GrayMap::WHITE);
            }
        }
        std::vector<std::pair<std::string, std::string>> traces;
        for (int colorIndex = 0; colorIndex < imap.nrColors; colorIndex++) {
            for (int row = 0; row < imap.height; row++) {
                for (int col = 0; col < imap.width; col++) {
                    int index = imap.getPixel(col, row);
                    if (index == colorIndex) gm.setPixel(col, row, Inkscape::Trace::GrayMap::BLACK);
                    else if (!opt.stack) gm.setPixel(col, row, Inkscape::Trace::GrayMap::WHITE);
                }
            }
            auto d = grayMapToPath(gm, opt);
            if (!d.empty()) {
                auto c = imap.clut[colorIndex];
                std::string style = "fill:#" + twohex(c.r) + twohex(c.g) + twohex(c.b);
                traces.emplace_back(style, std::move(d));
            }
        }
        if (traces.size() > 1 && opt.removeBackground) traces.pop_back();
        for (auto const &t : traces) addResult(json, first, t.first, t.second);
    } else if (opt.kind == TRACE_BRIGHTNESS_MULTI) {
        double constexpr low = 0.2;
        double constexpr high = 0.9;
        double const delta = (high - low) / opt.scans;
        double floor = 0.0;
        std::vector<std::pair<std::string, std::string>> traces;
        for (int i = 0; i < opt.scans; i++) {
            double threshold = low + delta * i;
            auto gm = filterBrightness(gray, floor, threshold, opt.invert);
            auto d = grayMapToPath(gm, opt);
            if (!d.empty()) {
                int grayVal = (int)(256.0 * threshold);
                std::string style = "fill-opacity:1.0;fill:#" + twohex(grayVal) + twohex(grayVal) + twohex(grayVal);
                traces.emplace_back(style, std::move(d));
            }
            if (!opt.stack) floor = threshold;
        }
        if (traces.size() > 1 && opt.removeBackground) traces.pop_back();
        for (auto const &t : traces) addResult(json, first, t.first, t.second);
    } else {
        Inkscape::Trace::GrayMap gm(width, height);
        if (opt.kind == TRACE_QUANT) {
            gm = Inkscape::Trace::quantizeBand(rgb, opt.colors);
            if (opt.invert) invertGray(gm);
        } else if (opt.kind == TRACE_CANNY) {
            gm = Inkscape::Trace::grayMapCanny(gray, 0.1, opt.cannyHigh);
            if (opt.invert) invertGray(gm);
        } else {
            gm = filterBrightness(gray, 0.0, opt.brightness, opt.invert);
        }
        auto d = grayMapToPath(gm, opt);
        addResult(json, first, "fill:#000000", d);
    }

    json += "]}";
    g_result = json;
    return g_result.c_str();
}

} // extern "C"

#ifndef __EMSCRIPTEN__
int main(int argc, char **argv)
{
    if (argc < 3) {
        std::fprintf(stderr, "usage: ink-trace-native WIDTH HEIGHT [kind invert colors brightness]\n");
        return 2;
    }
    int width = std::atoi(argv[1]);
    int height = std::atoi(argv[2]);
    int kind = argc > 3 ? std::atoi(argv[3]) : 0;
    int invert = argc > 4 ? std::atoi(argv[4]) : 0;
    int colors = argc > 5 ? std::atoi(argv[5]) : 8;
    double brightness = argc > 6 ? std::atof(argv[6]) : 0.45;
    std::vector<unsigned char> rgba((size_t)width * (size_t)height * 4);
    if (std::fread(rgba.data(), 1, rgba.size(), stdin) != rgba.size()) {
        std::fprintf(stderr, "could not read RGBA pixels\n");
        return 1;
    }
    const char *json = ink_trace_rgba(
        rgba.data(), width, height,
        kind, invert, colors,
        brightness, 0.0, 0.65,
        colors, 1, 1, 0,
        2, 1.0, 1, 0.2);
    std::fputs(json, stdout);
    std::fputc('\n', stdout);
    return 0;
}
#endif

