/* SPDX-License-Identifier: GPL-3.0-or-later
 * Browser filter drawing that follows Inkscape 1.5 Cairo rasterization and
 * the filter primitive math in nr-filter-gaussian.cpp, nr-filter-morphology.cpp,
 * nr-filter-diffuselighting.cpp, and nr-filter-composite.cpp.
 */
#include <cairo/cairo.h>

#include <algorithm>
#include <cmath>
#include <complex>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <map>
#include <string>
#include <vector>

namespace {

struct Surf {
    int w = 0, h = 0, bpp = 4;
    std::vector<uint8_t> px;
    uint8_t *at(int x, int y) { return &px[(y * w + x) * bpp]; }
    const uint8_t *at(int x, int y) const { return &px[(y * w + x) * bpp]; }
};

struct Node {
    std::string name;
    std::map<std::string, std::string> attrs;
    std::vector<Node> children;
};

static int g_x = 0, g_y = 0, g_w = 0, g_h = 0;
static std::vector<uint8_t> g_rgba;

static std::string local_name(const std::string &name) {
    auto i = name.find(':');
    return i == std::string::npos ? name : name.substr(i + 1);
}

static std::string unescape(const std::string &in) {
    std::string out;
    for (size_t i = 0; i < in.size(); i++) {
        if (in[i] == '&') {
            if (in.compare(i, 5, "&amp;") == 0) { out.push_back('&'); i += 4; }
            else if (in.compare(i, 4, "&lt;") == 0) { out.push_back('<'); i += 3; }
            else if (in.compare(i, 4, "&gt;") == 0) { out.push_back('>'); i += 3; }
            else if (in.compare(i, 6, "&quot;") == 0) { out.push_back('"'); i += 5; }
            else out.push_back(in[i]);
        } else out.push_back(in[i]);
    }
    return out;
}

static void parse_attrs(const std::string &text, std::map<std::string, std::string> &attrs) {
    size_t i = 0;
    while (i < text.size()) {
        while (i < text.size() && isspace((unsigned char)text[i])) i++;
        size_t key = i;
        while (i < text.size() && text[i] != '=' && !isspace((unsigned char)text[i])) i++;
        if (i >= text.size() || text[i] != '=') break;
        std::string name = text.substr(key, i - key);
        i++;
        if (i >= text.size()) break;
        char quote = text[i];
        if (quote != '"' && quote != '\'') break;
        i++;
        size_t start = i;
        while (i < text.size() && text[i] != quote) i++;
        attrs[name] = unescape(text.substr(start, i - start));
        if (i < text.size()) i++;
    }
}

static Node parse_xml(const std::string &xml) {
    Node root;
    root.name = "#document";
    std::vector<Node *> stack = {&root};
    size_t i = 0;
    while (i < xml.size()) {
        if (xml[i] != '<') { i++; continue; }
        if (xml.compare(i, 4, "<!--") == 0) {
            auto end = xml.find("-->", i + 4);
            i = end == std::string::npos ? xml.size() : end + 3;
            continue;
        }
        if (xml.compare(i, 2, "<?") == 0) {
            auto end = xml.find("?>", i + 2);
            i = end == std::string::npos ? xml.size() : end + 2;
            continue;
        }
        auto end = xml.find('>', i + 1);
        if (end == std::string::npos) break;
        std::string tok = xml.substr(i + 1, end - i - 1);
        i = end + 1;
        if (!tok.empty() && tok[0] == '/') {
            if (stack.size() > 1) stack.pop_back();
            continue;
        }
        bool self = !tok.empty() && tok.back() == '/';
        if (self) tok.pop_back();
        size_t sp = tok.find_first_of(" \t\r\n");
        Node node;
        node.name = sp == std::string::npos ? tok : tok.substr(0, sp);
        if (sp != std::string::npos) parse_attrs(tok.substr(sp), node.attrs);
        stack.back()->children.push_back(std::move(node));
        if (!self) stack.push_back(&stack.back()->children.back());
    }
    return root;
}

static const Node *find_filter(const Node &node, const std::string &id) {
    if (local_name(node.name) == "filter" && node.attrs.count("id") && node.attrs.at("id") == id) return &node;
    for (const auto &child : node.children) {
        if (const Node *hit = find_filter(child, id)) return hit;
    }
    return nullptr;
}

static double attr_num(const Node &node, const char *key, double fallback) {
    auto it = node.attrs.find(key);
    if (it == node.attrs.end() || it->second.empty()) return fallback;
    return std::strtod(it->second.c_str(), nullptr);
}

static std::string attr_str(const Node &node, const char *key, const char *fallback = "") {
    auto it = node.attrs.find(key);
    return it == node.attrs.end() ? std::string(fallback) : it->second;
}

static void parse_pair(const std::string &text, double fallback, double &x, double &y) {
    if (text.empty()) { x = y = fallback; return; }
    char *end = nullptr;
    x = std::strtod(text.c_str(), &end);
    while (end && (*end == ' ' || *end == ',')) end++;
    if (end && *end) y = std::strtod(end, nullptr);
    else y = x;
}

static bool parse_color(const std::string &text, double &r, double &g, double &b) {
    if (text.empty() || text == "none") return false;
    std::string hex = text;
    if (hex[0] == '#') hex = hex.substr(1);
    if (hex.size() == 3) {
        r = std::strtol(hex.substr(0, 1).c_str(), nullptr, 16) / 15.0;
        g = std::strtol(hex.substr(1, 1).c_str(), nullptr, 16) / 15.0;
        b = std::strtol(hex.substr(2, 1).c_str(), nullptr, 16) / 15.0;
        return true;
    }
    if (hex.size() >= 6) {
        r = std::strtol(hex.substr(0, 2).c_str(), nullptr, 16) / 255.0;
        g = std::strtol(hex.substr(2, 2).c_str(), nullptr, 16) / 255.0;
        b = std::strtol(hex.substr(4, 2).c_str(), nullptr, 16) / 255.0;
        return true;
    }
    return false;
}

static uint32_t lighting_rgba(const Node &node) {
    std::string value = attr_str(node, "lighting-color");
    std::string style = attr_str(node, "style");
    auto pos = style.find("lighting-color:");
    if (value.empty() && pos != std::string::npos) {
        value = style.substr(pos + 15);
        auto cut = value.find(';');
        if (cut != std::string::npos) value = value.substr(0, cut);
    }
    // Inkscape 1.5 leaves an unset diffuse lighting colour as 0.
    if (value.empty()) return 0;
    double r, g, b;
    if (!parse_color(value, r, g, b)) return 0;
    auto u = [](double v) { return (uint32_t)std::lround(v * 255.0); };
    return (u(r) << 24) | (u(g) << 16) | (u(b) << 8) | 0xff;
}

static void add_path(cairo_t *cr, const char *d) {
    const char *p = d;
    double cx = 0, cy = 0, sx = 0, sy = 0;
    char cmd = 0;
    auto skip = [&]() {
        while (*p && (isspace((unsigned char)*p) || *p == ',')) p++;
    };
    auto num = [&]() {
        skip();
        char *end = nullptr;
        double v = std::strtod(p, &end);
        p = end;
        return v;
    };
    while (*p) {
        skip();
        if (!*p) break;
        if (std::isalpha((unsigned char)*p)) cmd = *p++;
        if (!cmd) break;
        bool rel = std::islower((unsigned char)cmd);
        char c = (char)std::toupper((unsigned char)cmd);
        if (c == 'M') {
            double x = num(), y = num();
            if (rel) { x += cx; y += cy; }
            cairo_move_to(cr, x, y);
            cx = sx = x; cy = sy = y;
            cmd = rel ? 'l' : 'L';
        } else if (c == 'L') {
            double x = num(), y = num();
            if (rel) { x += cx; y += cy; }
            cairo_line_to(cr, x, y);
            cx = x; cy = y;
        } else if (c == 'H') {
            double x = num();
            if (rel) x += cx;
            cairo_line_to(cr, x, cy);
            cx = x;
        } else if (c == 'V') {
            double y = num();
            if (rel) y += cy;
            cairo_line_to(cr, cx, y);
            cy = y;
        } else if (c == 'C') {
            double x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
            if (rel) { x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy; }
            cairo_curve_to(cr, x1, y1, x2, y2, x, y);
            cx = x; cy = y;
        } else if (c == 'Q') {
            double x1 = num(), y1 = num(), x = num(), y = num();
            if (rel) { x1 += cx; y1 += cy; x += cx; y += cy; }
            double c1x = cx + 2.0 / 3.0 * (x1 - cx);
            double c1y = cy + 2.0 / 3.0 * (y1 - cy);
            double c2x = x + 2.0 / 3.0 * (x1 - x);
            double c2y = y + 2.0 / 3.0 * (y1 - y);
            cairo_curve_to(cr, c1x, c1y, c2x, c2y, x, y);
            cx = x; cy = y;
        } else if (c == 'Z') {
            cairo_close_path(cr);
            cx = sx; cy = sy;
        } else {
            break;
        }
    }
}

static void path_bbox(const char *d, double &x0, double &y0, double &x1, double &y1) {
    cairo_surface_t *surf = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, 1, 1);
    cairo_t *cr = cairo_create(surf);
    add_path(cr, d);
    cairo_path_extents(cr, &x0, &y0, &x1, &y1);
    cairo_destroy(cr);
    cairo_surface_destroy(surf);
}

static Surf from_cairo(cairo_surface_t *s) {
    cairo_surface_flush(s);
    Surf im;
    im.w = cairo_image_surface_get_width(s);
    im.h = cairo_image_surface_get_height(s);
    im.bpp = cairo_image_surface_get_format(s) == CAIRO_FORMAT_A8 ? 1 : 4;
    int stride = cairo_image_surface_get_stride(s);
    unsigned char *data = cairo_image_surface_get_data(s);
    im.px.resize(im.w * im.h * im.bpp);
    for (int y = 0; y < im.h; y++)
        memcpy(&im.px[y * im.w * im.bpp], data + y * stride, im.w * im.bpp);
    return im;
}

static cairo_surface_t *to_cairo(const Surf &im) {
    cairo_format_t fmt = im.bpp == 1 ? CAIRO_FORMAT_A8 : CAIRO_FORMAT_ARGB32;
    cairo_surface_t *s = cairo_image_surface_create(fmt, im.w, im.h);
    int stride = cairo_image_surface_get_stride(s);
    unsigned char *data = cairo_image_surface_get_data(s);
    for (int y = 0; y < im.h; y++)
        memcpy(data + y * stride, &im.px[y * im.w * im.bpp], im.w * im.bpp);
    cairo_surface_mark_dirty(s);
    return s;
}

static Surf extract_alpha(const Surf &src) {
    if (src.bpp == 1) return src;
    Surf out; out.w = src.w; out.h = src.h; out.bpp = 1;
    out.px.resize(src.w * src.h);
    for (int i = 0; i < src.w * src.h; i++) out.px[i] = src.px[i * 4 + 3];
    return out;
}

static Surf to_argb(const Surf &src) {
    if (src.bpp == 4) return src;
    Surf out; out.w = src.w; out.h = src.h; out.bpp = 4;
    out.px.assign(src.w * src.h * 4, 0);
    for (int i = 0; i < src.w * src.h; i++) out.px[i * 4 + 3] = src.px[i];
    return out;
}

static void morph_pass(const Surf &in, Surf &out, bool dilate, double radius, bool horizontal) {
    int ri = (int)std::lround(radius);
    int wi = 2 * ri + 1;
    int n1 = horizontal ? in.w : in.h;
    int n2 = horizontal ? in.h : in.w;
    auto get = [&](const Surf &s, int c1, int c2, int p) -> uint8_t {
        int x = horizontal ? c1 : c2;
        int y = horizontal ? c2 : c1;
        return s.px[(y * s.w + x) * s.bpp + p];
    };
    auto set = [&](Surf &s, int c1, int c2, int p, uint8_t v) {
        int x = horizontal ? c1 : c2;
        int y = horizontal ? c2 : c1;
        s.px[(y * s.w + x) * s.bpp + p] = v;
    };
    auto better = [&](uint8_t a, uint8_t b) { return dilate ? a > b : a < b; };
    for (int c2 = 0; c2 < n2; c2++) {
        std::vector<std::deque<std::pair<int, unsigned char>>> vals(in.bpp);
        for (int p = 0; p < in.bpp; p++) vals[p].emplace_back(-1, 0);
        for (int j = 0; j < std::min(ri, n1); j++) {
            for (int p = 0; p < in.bpp; p++) {
                if (!vals[p].empty() && vals[p].front().first <= j) vals[p].pop_front();
                uint8_t v = get(in, j, c2, p);
                while (!vals[p].empty() && !better(vals[p].back().second, v)) vals[p].pop_back();
                vals[p].emplace_back(j + wi, v);
            }
        }
        for (int j = ri; j < n1; j++) {
            for (int p = 0; p < in.bpp; p++) {
                if (!vals[p].empty() && vals[p].front().first <= j) vals[p].pop_front();
                uint8_t v = get(in, j, c2, p);
                while (!vals[p].empty() && !better(vals[p].back().second, v)) vals[p].pop_back();
                vals[p].emplace_back(j + wi, v);
                set(out, j - ri, c2, p, vals[p].front().second);
            }
        }
        for (int p = 0; p < in.bpp; p++) {
            while (!vals[p].empty() && !better(vals[p].back().second, 0)) vals[p].pop_back();
            vals[p].emplace_back(n1 + wi, 0);
        }
        for (int j = std::max(n1, ri); j < n1 + ri; j++) {
            for (int p = 0; p < in.bpp; p++) {
                if (!vals[p].empty() && vals[p].front().first <= j) vals[p].pop_front();
                set(out, j - ri, c2, p, vals[p].front().second);
            }
        }
    }
}

static Surf morphology(const Surf &in, bool dilate, double radius) {
    if (radius == 0) {
        Surf clear = in;
        clear.px.assign(in.px.size(), 0);
        return clear;
    }
    Surf mid = in; mid.px.assign(in.px.size(), 0);
    morph_pass(in, mid, dilate, radius, true);
    Surf out = in; out.px.assign(in.px.size(), 0);
    morph_pass(mid, out, dilate, radius, false);
    return out;
}

static void make_kernel(double deviation, std::vector<uint32_t> &kernel, int &scr_len) {
    scr_len = (int)std::ceil(std::fabs(deviation) * 3.0);
    double d_sq = deviation * deviation * 2;
    std::vector<double> k(scr_len + 1);
    double sum = 0;
    for (int i = scr_len; i >= 0; i--) {
        k[i] = std::exp(-(double)(i * i) / d_sq);
        if (i > 0) sum += k[i];
    }
    sum = 2 * sum + k[0];
    kernel.assign(scr_len + 1, 0);
    double ksum = 0;
    uint32_t kernelsum = 0;
    for (int i = scr_len; i >= 1; i--) {
        ksum += k[i] / sum;
        kernel[i] = (uint32_t)(ksum * 65536.0) - kernelsum;
        kernelsum += kernel[i];
    }
    kernel[0] = 65536 - 2 * kernelsum;
}

static void fir_pass(Surf &im, bool horizontal, const std::vector<uint32_t> &kernel, int scr_len) {
    int n1 = horizontal ? im.w : im.h;
    int n2 = horizontal ? im.h : im.w;
    Surf src = im;
    auto pix = [&](int c1, int c2) -> const uint8_t * {
        int x = horizontal ? c1 : c2;
        int y = horizontal ? c2 : c1;
        return src.at(x, y);
    };
    for (int c2 = 0; c2 < n2; c2++) {
        std::vector<uint8_t> history((scr_len + 1) * im.bpp);
        for (int i = 0; i < scr_len; i++) memcpy(&history[i * im.bpp], pix(0, c2), im.bpp);
        for (int c1 = 0; c1 < n1; c1++) {
            for (int i = scr_len; i > 0; i--) memcpy(&history[i * im.bpp], &history[(i - 1) * im.bpp], im.bpp);
            memcpy(&history[0], pix(c1, c2), im.bpp);
            int x = horizontal ? c1 : c2;
            int y = horizontal ? c2 : c1;
            uint8_t *dst = im.at(x, y);
            for (int b = 0; b < im.bpp; b++) {
                uint64_t sum = (uint64_t)history[b] * kernel[0];
                for (int i = 1; i <= scr_len; i++) {
                    sum += (uint64_t)history[i * im.bpp + b] * kernel[i];
                    int fwd = std::min(n1 - 1, c1 + i);
                    sum += (uint64_t)pix(fwd, c2)[b] * kernel[i];
                }
                int v = (int)(sum / 65536.0 + 0.5);
                dst[b] = (uint8_t)std::min(255, v);
            }
        }
    }
}

static void calc_filter(double sigma, double b[3]) {
    std::complex<double> d1_org(1.40098, 1.00236);
    double d3_org = 1.85132;
    double qbeg = 1, qend = 2 * sigma;
    double sigmasqr = sigma * sigma;
    do {
        double q = (qbeg + qend) / 2;
        std::complex<double> d1 = std::pow(d1_org, 1.0 / q);
        double d3 = std::pow(d3_org, 1.0 / q);
        double ssqr = 2 * (2 * (d1 / ((d1 - 1.0) * (d1 - 1.0))).real() + d3 / ((d3 - 1) * (d3 - 1)));
        if (ssqr < sigmasqr) qbeg = q; else qend = q;
    } while (qend - qbeg > (sigma / (1 << 30)));
    double q = (qbeg + qend) / 2;
    std::complex<double> d1 = std::pow(d1_org, 1.0 / q);
    double d3 = std::pow(d3_org, 1.0 / q);
    double absd1sqr = std::norm(d1);
    double re2d1 = 2 * d1.real();
    double bscale = 1.0 / (absd1sqr * d3);
    b[2] = -bscale;
    b[1] = bscale * (d3 + re2d1);
    b[0] = -bscale * (absd1sqr + d3 * re2d1);
}

static void calc_m(const double b[3], double M[9]) {
    double a1 = b[0], a2 = b[1], a3 = b[2];
    double Mscale = 1.0 / ((1 + a1 - a2 + a3) * (1 - a1 - a2 - a3) * (1 + a2 + (a1 - a3) * a3));
    M[0] = 1 - a2 - a1 * a3 - a3 * a3;
    M[1] = (a1 + a3) * (a2 + a1 * a3);
    M[2] = a3 * (a1 + a2 * a3);
    M[3] = a1 + a2 * a3;
    M[4] = (1 - a2) * (a2 + a1 * a3);
    M[5] = a3 * (1 - a2 - a1 * a3 - a3 * a3);
    M[6] = a1 * (a1 + a3) + a2 * (1 - a2);
    M[7] = a1 * (a2 - a3 * a3) + a3 * (1 + a2 * (a2 - 1) - a3 * a3);
    M[8] = a3 * (a1 + a2 * a3);
    for (int i = 0; i < 9; i++) M[i] *= Mscale;
}

static uint8_t clip_round(double v) {
    if (v < 0) return 0;
    if (v > 255) return 255;
    return (uint8_t)(v + 0.5);
}
static uint8_t clip_round_max(double v, uint8_t maxv) {
    if (v < 0) return 0;
    if (v > maxv) return maxv;
    return (uint8_t)(v + 0.5);
}

static void iir_pass(Surf &im, bool horizontal, double deviation) {
    double bf[3];
    calc_filter(deviation, bf);
    for (double &v : bf) v = -v;
    double b[4];
    b[0] = 1;
    for (int i = 0; i < 3; i++) { b[i + 1] = bf[i]; b[0] -= b[i + 1]; }
    double M[9];
    calc_m(bf, M);
    int n1 = horizontal ? im.w : im.h;
    int n2 = horizontal ? im.h : im.w;
    int PC = im.bpp;
    Surf src = im;
    auto pix = [&](int c1, int c2) -> const uint8_t * {
        int x = horizontal ? c1 : c2;
        int y = horizontal ? c2 : c1;
        return src.at(x, y);
    };
    std::vector<double> tmp(n1 * PC);
    for (int c2 = 0; c2 < n2; c2++) {
        double imin[4], iplus[4];
        for (int c = 0; c < PC; c++) { imin[c] = pix(0, c2)[c]; iplus[c] = pix(n1 - 1, c2)[c]; }
        double u[4][4];
        for (int i = 0; i < 3; i++) for (int c = 0; c < PC; c++) u[i][c] = imin[c];
        for (int c1 = 0; c1 < n1; c1++) {
            for (int i = 3; i > 0; i--) for (int c = 0; c < PC; c++) u[i][c] = u[i - 1][c];
            for (int c = 0; c < PC; c++) u[0][c] = pix(c1, c2)[c];
            for (int c = 0; c < PC; c++) u[0][c] *= b[0];
            for (int i = 1; i < 4; i++) for (int c = 0; c < PC; c++) u[0][c] += u[i][c] * b[i];
            for (int c = 0; c < PC; c++) tmp[c1 * PC + c] = u[0][c];
        }
        double vold[3][4];
        for (int c = 0; c < PC; c++) {
            double uminp[3];
            for (int i = 0; i < 3; i++) uminp[i] = u[i][c] - iplus[c];
            for (int i = 0; i < 3; i++) {
                double voldf = 0;
                for (int j = 0; j < 3; j++) voldf += uminp[j] * M[i * 3 + j];
                vold[i][c] = voldf * b[0] + iplus[c];
            }
        }
        double v[4][4];
        for (int i = 0; i < 3; i++) for (int c = 0; c < PC; c++) v[i][c] = vold[i][c];
        auto store = [&](int c1) {
            int x = horizontal ? c1 : c2;
            int y = horizontal ? c2 : c1;
            uint8_t *dst = im.at(x, y);
            if (PC == 4) {
                dst[3] = clip_round(v[0][3]);
                for (int c = 0; c < 3; c++) dst[c] = clip_round_max(v[0][c], dst[3]);
            } else {
                for (int c = 0; c < PC; c++) dst[c] = clip_round(v[0][c]);
            }
        };
        store(n1 - 1);
        for (int c1 = n1 - 2; c1 >= 0; c1--) {
            for (int i = 3; i > 0; i--) for (int c = 0; c < PC; c++) v[i][c] = v[i - 1][c];
            for (int c = 0; c < PC; c++) v[0][c] = tmp[c1 * PC + c];
            for (int c = 0; c < PC; c++) v[0][c] *= b[0];
            for (int i = 1; i < 4; i++) for (int c = 0; c < PC; c++) v[0][c] += v[i][c] * b[i];
            store(c1);
        }
    }
}

static Surf gaussian(const Surf &in, double dx, double dy) {
    Surf out = in;
    auto pass = [&](bool horizontal, double deviation) {
        if (deviation <= 0) return;
        if (deviation > 3) iir_pass(out, horizontal, deviation);
        else {
            std::vector<uint32_t> kernel; int scr = 0;
            make_kernel(deviation, kernel, scr);
            if (scr > 0) fir_pass(out, horizontal, kernel, scr);
        }
    };
    pass(true, dx);
    pass(false, dy);
    return out;
}

static uint32_t alpha_at(const Surf &im, int x, int y) {
    if (x < 0) x = 0; if (y < 0) y = 0;
    if (x >= im.w) x = im.w - 1; if (y >= im.h) y = im.h - 1;
    return im.bpp == 1 ? im.at(x, y)[0] : im.at(x, y)[3];
}

static void normal_at(const Surf &im, int x, int y, double scale, double n[3]) {
    double fx = -scale / 255.0, fy = -scale / 255.0;
    n[2] = 1.0;
    auto A = [&](int xx, int yy) { return (double)alpha_at(im, xx, yy); };
    int w = im.w, h = im.h;
    if (x == 0) {
        if (y == 0) {
            fx *= 2.0 / 3.0; fy *= 2.0 / 3.0;
            double p00 = A(x,y), p10 = A(x+1,y), p01 = A(x,y+1), p11 = A(x+1,y+1);
            n[0] = -2*p00 + 2*p10 - p01 + p11;
            n[1] = -2*p00 - p10 + 2*p01 + p11;
        } else if (y == h - 1) {
            fx *= 2.0 / 3.0; fy *= 2.0 / 3.0;
            double p00 = A(x,y-1), p10 = A(x+1,y-1), p01 = A(x,y), p11 = A(x+1,y);
            n[0] = -p00 + p10 - 2*p01 + 2*p11;
            n[1] = -2*p00 - p10 + 2*p01 + p11;
        } else {
            fx *= 1.0 / 2.0; fy *= 1.0 / 3.0;
            double p00 = A(x,y-1), p10 = A(x+1,y-1), p01 = A(x,y), p11 = A(x+1,y), p02 = A(x,y+1), p12 = A(x+1,y+1);
            n[0] = -p00 + p10 - 2*p01 + 2*p11 - p02 + p12;
            n[1] = -2*p00 - p10 + 2*p02 + p12;
        }
    } else if (x == w - 1) {
        if (y == 0) {
            fx *= 2.0 / 3.0; fy *= 2.0 / 3.0;
            double p00 = A(x-1,y), p10 = A(x,y), p01 = A(x-1,y+1), p11 = A(x,y+1);
            n[0] = -2*p00 + 2*p10 - p01 + p11;
            n[1] = -p00 - 2*p10 + p01 + 2*p11;
        } else if (y == h - 1) {
            fx *= 2.0 / 3.0; fy *= 2.0 / 3.0;
            double p00 = A(x-1,y-1), p10 = A(x,y-1), p01 = A(x-1,y), p11 = A(x,y);
            n[0] = -p00 + p10 - 2*p01 + 2*p11;
            n[1] = -p00 - 2*p10 + p01 + 2*p11;
        } else {
            fx *= 1.0 / 2.0; fy *= 1.0 / 3.0;
            double p00 = A(x-1,y-1), p10 = A(x,y-1), p01 = A(x-1,y), p11 = A(x,y), p02 = A(x-1,y+1), p12 = A(x,y+1);
            n[0] = -p00 + p10 - 2*p01 + 2*p11 - p02 + p12;
            n[1] = -p00 - 2*p10 + p02 + 2*p12;
        }
    } else if (y == 0) {
        fx *= 1.0 / 3.0; fy *= 1.0 / 2.0;
        double p00 = A(x-1,y), p10 = A(x,y), p20 = A(x+1,y), p01 = A(x-1,y+1), p11 = A(x,y+1), p21 = A(x+1,y+1);
        n[0] = -2*p00 + 2*p20 - p01 + p21;
        n[1] = -p00 - 2*p10 - p20 + p01 + 2*p11 + p21;
    } else if (y == h - 1) {
        fx *= 1.0 / 3.0; fy *= 1.0 / 2.0;
        double p00 = A(x-1,y-1), p10 = A(x,y-1), p20 = A(x+1,y-1), p01 = A(x-1,y), p11 = A(x,y), p21 = A(x+1,y);
        n[0] = -p00 + p20 - 2*p01 + 2*p21;
        n[1] = -p00 - 2*p10 - p20 + p01 + 2*p11 + p21;
    } else {
        fx *= 1.0 / 4.0; fy *= 1.0 / 4.0;
        double p00 = A(x-1,y-1), p10 = A(x,y-1), p20 = A(x+1,y-1);
        double p01 = A(x-1,y), p21 = A(x+1,y);
        double p02 = A(x-1,y+1), p12 = A(x,y+1), p22 = A(x+1,y+1);
        n[0] = -p00 + p20 - 2*p01 + 2*p21 - p02 + p22;
        n[1] = -p00 - 2*p10 - p20 + p02 + 2*p12 + p22;
    }
    n[0] *= fx; n[1] *= fy;
    double len = std::sqrt(n[0]*n[0] + n[1]*n[1] + n[2]*n[2]);
    if (len == 0) { n[0] = 0; n[1] = 0; n[2] = 1; return; }
    n[0] /= len; n[1] /= len; n[2] /= len;
}

static uint8_t clamp_u8(double v) {
    int i = (int)std::lround(v);
    if (i < 0) i = 0;
    if (i > 255) i = 255;
    return (uint8_t)i;
}

static Surf diffuse(const Surf &bump, double surface_scale, double kd, double azimuth, double elevation, uint32_t color) {
    Surf out; out.w = bump.w; out.h = bump.h; out.bpp = 4;
    out.px.resize(out.w * out.h * 4);
    double az = M_PI / 180.0 * azimuth;
    double el = M_PI / 180.0 * elevation;
    double L[3] = { std::cos(az) * std::cos(el), std::sin(az) * std::cos(el), std::sin(el) };
    uint8_t lr = (color >> 24) & 255, lg = (color >> 16) & 255, lb = (color >> 8) & 255;
    for (int y = 0; y < out.h; y++) {
        for (int x = 0; x < out.w; x++) {
            double n[3];
            normal_at(bump, x, y, surface_scale, n);
            double k = kd * (n[0]*L[0] + n[1]*L[1] + n[2]*L[2]);
            uint8_t *p = out.at(x, y);
            p[2] = clamp_u8(k * lr);
            p[1] = clamp_u8(k * lg);
            p[0] = clamp_u8(k * lb);
            p[3] = 255;
        }
    }
    return out;
}

static Surf composite(const Surf &in1, const Surf &in2, const std::string &op) {
    Surf a = to_argb(in1);
    Surf b = to_argb(in2);
    cairo_surface_t *sa = to_cairo(a);
    cairo_surface_t *sb = to_cairo(b);
    cairo_surface_t *out = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, a.w, a.h);
    cairo_t *cr = cairo_create(out);
    cairo_set_source_surface(cr, sb, 0, 0);
    cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE);
    cairo_paint(cr);
    cairo_set_source_surface(cr, sa, 0, 0);
    if (op == "in") cairo_set_operator(cr, CAIRO_OPERATOR_IN);
    else if (op == "out") cairo_set_operator(cr, CAIRO_OPERATOR_OUT);
    else if (op == "atop") cairo_set_operator(cr, CAIRO_OPERATOR_ATOP);
    else if (op == "xor") cairo_set_operator(cr, CAIRO_OPERATOR_XOR);
    else if (op == "lighter") cairo_set_operator(cr, CAIRO_OPERATOR_ADD);
    else cairo_set_operator(cr, CAIRO_OPERATOR_OVER);
    cairo_paint(cr);
    cairo_destroy(cr);
    Surf result = from_cairo(out);
    cairo_surface_destroy(sa); cairo_surface_destroy(sb); cairo_surface_destroy(out);
    return result;
}

static bool supported(const Node &prim) {
    std::string name = local_name(prim.name);
    return name == "feGaussianBlur" || name == "feMorphology" || name == "feDiffuseLighting" || name == "feComposite";
}

} // namespace

extern "C" {

int ink_filter_render(const char *path, const char *fill, const char *stroke, double stroke_width,
                      double opacity, const char *filter_xml, const char *filter_id) {
    g_rgba.clear();
    if (!path || !filter_xml || !filter_id) return 1;
    Node doc = parse_xml(filter_xml);
    const Node *filter = find_filter(doc, filter_id);
    if (!filter) return 2;
    std::string cis = attr_str(*filter, "style");
    if (cis.find("linearRGB") != std::string::npos) return 3;
    std::vector<const Node *> prims;
    for (const auto &child : filter->children) {
        if (child.name.empty() || child.name[0] == '#') continue;
        if (!supported(child)) return 4;
        prims.push_back(&child);
    }
    if (prims.empty()) return 5;

    double bx0, by0, bx1, by1;
    path_bbox(path, bx0, by0, bx1, by1);
    double bw = bx1 - bx0, bh = by1 - by0;
    if (!(bw > 0) || !(bh > 0)) return 6;
    double fx = attr_num(*filter, "x", -0.1);
    double fy = attr_num(*filter, "y", -0.1);
    double fw = attr_num(*filter, "width", 1.2);
    double fh = attr_num(*filter, "height", 1.2);
    std::string units = attr_str(*filter, "filterUnits", "objectBoundingBox");
    double rx, ry, rw, rh;
    if (units == "userSpaceOnUse") {
        rx = fx; ry = fy; rw = fw; rh = fh;
    } else {
        rx = bx0 + fx * bw;
        ry = by0 + fy * bh;
        rw = fw * bw;
        rh = fh * bh;
    }
    int x0 = (int)std::floor(rx);
    int y0 = (int)std::floor(ry);
    int x1 = (int)std::ceil(rx + rw);
    int y1 = (int)std::ceil(ry + rh);
    int w = std::max(1, x1 - x0);
    int h = std::max(1, y1 - y0);

    cairo_surface_t *surf = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
    cairo_t *cr = cairo_create(surf);
    cairo_translate(cr, -x0, -y0);
    add_path(cr, path);
    double r, g, b;
    if (parse_color(fill ? fill : "", r, g, b)) {
        cairo_set_source_rgba(cr, r, g, b, opacity);
        cairo_fill_preserve(cr);
    }
    if (parse_color(stroke ? stroke : "", r, g, b) && stroke_width > 0) {
        cairo_set_source_rgba(cr, r, g, b, opacity);
        cairo_set_line_width(cr, stroke_width);
        cairo_stroke(cr);
    } else {
        cairo_new_path(cr);
    }
    cairo_destroy(cr);
    Surf graphic = from_cairo(surf);
    cairo_surface_destroy(surf);
    Surf alpha = extract_alpha(graphic);

    std::map<std::string, Surf> slots;
    slots["SourceGraphic"] = graphic;
    slots["SourceAlpha"] = alpha;
    Surf previous = graphic;
    for (const Node *prim : prims) {
        std::string name = local_name(prim->name);
        std::string in_name = attr_str(*prim, "in");
        Surf input = in_name.empty() ? previous : (in_name == "SourceAlpha" ? alpha : in_name == "SourceGraphic" ? graphic : slots.count(in_name) ? slots[in_name] : previous);
        Surf output = input;
        if (name == "feGaussianBlur") {
            double dx, dy;
            parse_pair(attr_str(*prim, "stdDeviation"), 0, dx, dy);
            output = gaussian(input, dx, dy);
        } else if (name == "feMorphology") {
            double rxr, ryr;
            parse_pair(attr_str(*prim, "radius"), 0, rxr, ryr);
            output = morphology(input, attr_str(*prim, "operator", "erode") == "dilate", rxr);
        } else if (name == "feDiffuseLighting") {
            double azimuth = 0, elevation = 0;
            for (const auto &child : prim->children) {
                if (local_name(child.name) == "feDistantLight") {
                    azimuth = attr_num(child, "azimuth", 0);
                    elevation = attr_num(child, "elevation", 0);
                }
            }
            output = diffuse(input, attr_num(*prim, "surfaceScale", 1), attr_num(*prim, "diffuseConstant", 1),
                             azimuth, elevation, lighting_rgba(*prim));
        } else if (name == "feComposite") {
            std::string in2 = attr_str(*prim, "in2");
            Surf second = in2.empty() ? previous : (in2 == "SourceAlpha" ? alpha : in2 == "SourceGraphic" ? graphic : slots.count(in2) ? slots[in2] : previous);
            output = composite(input, second, attr_str(*prim, "operator", "over"));
        }
        previous = output;
        std::string result = attr_str(*prim, "result");
        if (!result.empty()) slots[result] = output;
    }

    Surf argb = to_argb(previous);
    g_x = x0; g_y = y0; g_w = w; g_h = h;
    g_rgba.resize(w * h * 4);
    for (int i = 0; i < w * h; i++) {
        uint8_t bb = argb.px[i * 4], gg = argb.px[i * 4 + 1], rr = argb.px[i * 4 + 2], aa = argb.px[i * 4 + 3];
        uint8_t R = rr, G = gg, B = bb;
        if (aa == 0) { R = G = B = 255; }
        else if (aa != 255) {
            R = (uint8_t)std::min(255, (rr * 255 + aa / 2) / aa);
            G = (uint8_t)std::min(255, (gg * 255 + aa / 2) / aa);
            B = (uint8_t)std::min(255, (bb * 255 + aa / 2) / aa);
        }
        g_rgba[i * 4] = R; g_rgba[i * 4 + 1] = G; g_rgba[i * 4 + 2] = B; g_rgba[i * 4 + 3] = aa;
    }
    return 0;
}

int ink_filter_x() { return g_x; }
int ink_filter_y() { return g_y; }
int ink_filter_w() { return g_w; }
int ink_filter_h() { return g_h; }
uint8_t *ink_filter_pixels() { return g_rgba.data(); }

}
