/* SPDX-License-Identifier: GPL-2.0-or-later
 * Autotrace, centreline, pixel-art, and SIOX helpers for browser Trace Bitmap.
 *
 * Autotrace glue follows Inkscape src/trace/autotrace/inkscape-autotrace.cpp.
 * Pixel-art glue follows Inkscape src/trace/depixelize/inkscape-depixelize.cpp.
 * SIOX follows Inkscape src/trace/siox.cpp and src/trace/trace.cpp.
 */
#ifndef INK_TRACE_NO_AUTOTRACE
#include <glib.h>
#include "autotrace.h"
#include "spline.h"
#endif
#include "depixelize/depixelize.h"

#include <2geom/pathvector.h>
#include <2geom/svg-path-writer.h>
#include <2geom/curve.h>

#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define INK_TRACE_API EMSCRIPTEN_KEEPALIVE
#else
#define INK_TRACE_API
#endif

namespace {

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

void addPath(std::string &json, bool &first, std::string const &style, std::string const &d)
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

void rgbaToRgbPacked(unsigned char const *rgba, int width, int height, std::vector<unsigned char> &rgb)
{
    rgb.resize((size_t)width * (size_t)height * 3);
    for (int i = 0; i < width * height; i++) {
        unsigned char const *p = rgba + i * 4;
        int alpha = p[3];
        int white = 255 - alpha;
        rgb[i * 3 + 0] = (unsigned char)((int)p[0] * alpha / 256 + white);
        rgb[i * 3 + 1] = (unsigned char)((int)p[1] * alpha / 256 + white);
        rgb[i * 3 + 2] = (unsigned char)((int)p[2] * alpha / 256 + white);
    }
}

std::string pathVectorToD(Geom::PathVector const &pv)
{
    Geom::SVGPathWriter writer;
    writer.setPrecision(4);
    writer.feed(pv);
    return writer.str();
}

} // namespace

extern "C" {

#ifndef INK_TRACE_NO_AUTOTRACE
INK_TRACE_API char const *ink_trace_autotrace(
    unsigned char const *rgba, int width, int height,
    int colorCount, int centerline, int filterIterations, double errorThreshold)
{
    static std::string result;
    result = "{\"ok\":false,\"paths\":[]}";
    if (!rgba || width <= 0 || height <= 0) return result.c_str();

    std::vector<unsigned char> rgb;
    rgbaToRgbPacked(rgba, width, height, rgb);

    autotrace_init();
    at_fitting_opts_type *opts = at_fitting_opts_new();
    opts->background_color = at_color_new(255, 255, 255);
    opts->color_count = colorCount > 0 ? (unsigned)colorCount : 2;
    opts->centerline = centerline ? TRUE : FALSE;
    opts->preserve_width = centerline ? TRUE : FALSE;
    if (filterIterations > 0) opts->filter_iterations = (unsigned)filterIterations;
    if (errorThreshold > 0) opts->error_threshold = (gfloat)errorThreshold;

    at_bitmap bitmap;
    bitmap.width = (unsigned)width;
    bitmap.height = (unsigned)height;
    bitmap.bitmap = rgb.data();
    bitmap.np = 3;

    at_splines_type *splines = at_splines_new(&bitmap, opts, nullptr, nullptr);
    std::string json = "{\"ok\":true,\"width\":";
    json += std::to_string(width);
    json += ",\"height\":";
    json += std::to_string(height);
    json += ",\"paths\":[";
    bool first = true;

    if (splines) {
        int const n = (int)SPLINE_LIST_ARRAY_LENGTH(*splines);
        std::string style;
        std::string d;
        at_color last = {0, 0, 0};
        bool open = false;
        for (int list_i = 0; list_i < n; list_i++) {
            auto list = SPLINE_LIST_ARRAY_ELT(*splines, list_i);
            if (list_i == 0 || list.color.r != last.r || list.color.g != last.g || list.color.b != last.b) {
                if (list_i > 0) {
                    if (!(splines->centerline || open)) d += " Z";
                    addPath(json, first, style, d);
                    d.clear();
                }
                std::string color = "#" + twohex(list.color.r) + twohex(list.color.g) + twohex(list.color.b);
                if (splines->centerline || list.open) style = "fill:none;stroke:" + color;
                else style = "fill:" + color + ";stroke:none";
            }
            if (SPLINE_LIST_LENGTH(list) > 0) {
                auto firstSpline = SPLINE_LIST_ELT(list, 0);
                auto start = START_POINT(firstSpline);
                char buf[80];
                std::snprintf(buf, sizeof(buf), "%sM %.4f %.4f", d.empty() ? "" : " ", start.x, height - start.y);
                d += buf;
                for (int spline_i = 0; spline_i < (int)SPLINE_LIST_LENGTH(list); spline_i++) {
                    auto spline = SPLINE_LIST_ELT(list, spline_i);
                    if (SPLINE_DEGREE(spline) == AT_LINEARTYPE) {
                        auto end = END_POINT(spline);
                        std::snprintf(buf, sizeof(buf), " L %.4f %.4f", end.x, height - end.y);
                        d += buf;
                    } else {
                        auto c1 = CONTROL1(spline);
                        auto c2 = CONTROL2(spline);
                        auto end = END_POINT(spline);
                        std::snprintf(buf, sizeof(buf), " C %.4f %.4f %.4f %.4f %.4f %.4f",
                                      c1.x, height - c1.y, c2.x, height - c2.y, end.x, height - end.y);
                        d += buf;
                    }
                    last = list.color;
                    open = list.open;
                }
            }
        }
        if (n > 0) {
            if (!(splines->centerline || open)) d += " Z";
            addPath(json, first, style, d);
        }
        at_splines_free(splines);
    }

    json += "]}";
    at_fitting_opts_free(opts);
    result = json;
    return result.c_str();
}
#endif

INK_TRACE_API char const *ink_trace_depixelize(
    unsigned char const *rgba, int width, int height,
    int voronoi, double curves, int islands, int sparsePixels, double sparseMultiplier, int optimize)
{
    static std::string result;
    result = "{\"ok\":false,\"paths\":[]}";
    if (!rgba || width <= 0 || height <= 0) return result.c_str();

    Depixelize::Image img;
    img.pixels = rgba;
    img.n_channels = 4;
    img.width = width;
    img.height = height;
    img.rowstride = width * 4;

    Depixelize::Options opts;
    opts.curves_multiplier = curves;
    opts.islands_weight = islands;
    opts.sparse_pixels_radius = sparsePixels;
    opts.sparse_pixels_multiplier = sparseMultiplier;
    opts.optimize = optimize != 0;

    Depixelize::Splines splines = voronoi ? Depixelize::to_voronoi(img, opts) : Depixelize::to_splines(img, opts);

    std::string json = "{\"ok\":true,\"width\":";
    json += std::to_string(width);
    json += ",\"height\":";
    json += std::to_string(height);
    json += ",\"paths\":[";
    bool first = true;
    for (auto const &it : splines) {
        char opacity[32];
        std::snprintf(opacity, sizeof(opacity), "%.3f", it.rgba[3] / 255.0);
        std::string style = "fill:#" + twohex(it.rgba[0]) + twohex(it.rgba[1]) + twohex(it.rgba[2])
            + ";fill-opacity:" + opacity;
        addPath(json, first, style, pathVectorToD(it.pathVector));
    }
    json += "]}";
    result = json;
    return result.c_str();
}

} // extern "C"
