/* SPDX-License-Identifier: GPL-3.0-or-later
 * Portions adapted from Inkscape src/object/sp-star.cpp, sp-spiral.cpp,
 * sp-ellipse.cpp, box3d.cpp, and box3d-side.cpp.
 */
#include "shapes.h"

#include <2geom/bezier-curve.h>
#include <2geom/bezier-utils.h>
#include <2geom/path.h>
#include <2geom/pathvector.h>
#include <2geom/svg-path-writer.h>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <sstream>

namespace {

constexpr double PI = 3.14159265358979323846;
constexpr double SP_EPSILON = 1e-5;
constexpr double SPIRAL_TOLERANCE = 3.0;
constexpr double SAMPLE_STEP = 1.0 / 4.0;
constexpr int SAMPLE_SIZE = 8;
constexpr int BEZIER_SIZE = 4;
constexpr int FITTING_MAX_BEZIERS = 4;

struct Pt {
    double x = 0, y = 0;
};

Pt operator+(Pt a, Pt b) { return {a.x + b.x, a.y + b.y}; }
Pt operator-(Pt a, Pt b) { return {a.x - b.x, a.y - b.y}; }
Pt operator*(double s, Pt a) { return {s * a.x, s * a.y}; }
double L2(Pt a) { return std::hypot(a.x, a.y); }

Pt rot90_rel(Pt o, Pt n)
{
    Pt d = n - o;
    double len = L2(d);
    if (len < 1e-18) return {0, 0};
    return {-d.y / len, d.x / len};
}

uint32_t point_unique_int(Pt o)
{
    int x = static_cast<int>(std::floor(o.x * 64)) % 1024 + static_cast<int>(std::floor(o.x * 1024)) % 64;
    int y = static_cast<int>(std::floor(o.y * 64)) % 1024 + static_cast<int>(std::floor(o.y * 1024)) % 64;
    return static_cast<uint32_t>(65536 * x + y);
}

uint32_t lcg_next(uint32_t prev) { return 69069u * prev + 1u; }

double rnd(uint32_t seed, unsigned steps)
{
    uint32_t lcg = seed;
    for (; steps > 0; --steps) lcg = lcg_next(lcg);
    return (lcg / 4294967296.0) - 0.5;
}

Pt star_xy(ShapeStar const &star, int knot, int index, bool randomized)
{
    double darg = 2.0 * PI / static_cast<double>(star.sides);
    double arg = (knot == 1 ? star.arg1 : star.arg2) + index * darg;
    double r = knot == 1 ? star.r1 : star.r2;
    Pt xy{r * std::cos(arg) + star.cx, r * std::sin(arg) + star.cy};
    if (!randomized || star.randomized == 0) return xy;
    uint32_t seed = point_unique_int(xy);
    double range = 2 * std::max(star.r1, star.r2);
    return {xy.x + star.randomized * range * rnd(seed, 1), xy.y + star.randomized * range * rnd(seed, 2)};
}

Pt star_curvepoint(ShapeStar const &star, int knot, int index, bool previ)
{
    Pt o = star_xy(star, knot, index, false);
    int pi = (index > 0) ? (index - 1) : (star.sides - 1);
    int ni = (index < star.sides - 1) ? (index + 1) : 0;
    int other = (knot == 2) ? 1 : 2;
    Pt prev = star.flatsided ? star_xy(star, knot, pi, false)
                             : star_xy(star, other, knot == 2 ? index : pi, false);
    Pt next = star.flatsided ? star_xy(star, knot, ni, false)
                             : star_xy(star, other, knot == 1 ? index : ni, false);
    Pt mid = 0.5 * (prev + next);
    Pt rel = rot90_rel(mid, next);
    Pt biss = mid + 100000 * rel;
    double prev_len = L2(prev - o);
    double next_len = L2(next - o);
    Pt rot = rot90_rel(o, biss);
    Pt ret = previ ? (star.rounded * prev_len) * rot : (star.rounded * next_len * -1) * rot;
    if (star.randomized == 0) return o + ret;
    uint32_t seed = point_unique_int(o);
    double ang = star.randomized * PI * rnd(seed, 3);
    double cs = std::cos(ang), sn = std::sin(ang);
    Pt rotated{ret.x * cs - ret.y * sn, ret.x * sn + ret.y * cs};
    rotated = (1 + star.randomized * rnd(seed, 4)) * rotated;
    return star_xy(star, knot, index, true) + rotated;
}

Pt spiral_xy(ShapeSpiral const &sp, double t)
{
    double rad = sp.rad * std::pow(t, sp.exp);
    double arg = 2.0 * PI * sp.revo * t + sp.arg;
    return {rad * std::cos(arg) + sp.cx, rad * std::sin(arg) + sp.cy};
}

Pt spiral_tangent(ShapeSpiral const &sp, double t)
{
    double t_scaled = 2.0 * PI * sp.revo * t;
    double arg = t_scaled + sp.arg;
    double s = std::sin(arg), c = std::cos(arg);
    Pt ret{1, 0};
    if (sp.exp == 0.0) {
        ret = {-s, c};
    } else if (t_scaled == 0.0) {
        ret = {c, s};
    } else {
        Pt unrotated{sp.exp, t_scaled};
        double s_len = L2(unrotated);
        if (s_len != 0) unrotated = (1.0 / s_len) * unrotated;
        ret = {unrotated.x * c + unrotated.y * (-s), unrotated.x * s + unrotated.y * c};
        double len = L2(ret);
        if (len != 0) ret = (1.0 / len) * ret;
    }
    return ret;
}

void fit_and_draw(ShapeSpiral const &sp, Geom::Path &c, double dstep, Geom::Point darray[],
                  Geom::Point const &hat1, Geom::Point &hat2, double *t)
{
    Geom::Point bezier[BEZIER_SIZE * FITTING_MAX_BEZIERS];
    int i;
    double d;
    for (d = *t, i = 0; i <= SAMPLE_SIZE; d += dstep, i++) {
        Pt p = spiral_xy(sp, d);
        darray[i] = Geom::Point(p.x, p.y);
        if ((i != 0) && (darray[i] == darray[i - 1]) && (d < 1.0)) {
            i--;
            d += dstep;
        }
    }
    double const next_t = d - 2 * dstep;
    Pt tan = spiral_tangent(sp, next_t);
    hat2 = Geom::Point(-tan.x, -tan.y);
    int depth = Geom::bezier_fit_cubic_full(bezier, nullptr, darray, SAMPLE_SIZE, hat1, hat2,
                                            SPIRAL_TOLERANCE * SPIRAL_TOLERANCE, FITTING_MAX_BEZIERS);
    if (depth != -1) {
        for (i = 0; i < 4 * depth; i += 4) {
            c.appendNew<Geom::CubicBezier>(bezier[i + 1], bezier[i + 2], bezier[i + 3]);
        }
    } else {
        for (i = 1; i < SAMPLE_SIZE; i++) c.appendNew<Geom::LineSegment>(darray[i]);
    }
    *t = next_t;
}

void normalize4(double p[4])
{
    if (std::fabs(p[3]) < 1e-12 || p[3] == 1.0) return;
    p[0] /= p[3];
    p[1] /= p[3];
    p[2] /= p[3];
    p[3] = 1.0;
}

bool solve3(double A[3][3], double b[3], double x[3])
{
    double m[3][4];
    for (int i = 0; i < 3; ++i) {
        for (int j = 0; j < 3; ++j) m[i][j] = A[i][j];
        m[i][3] = b[i];
    }
    for (int col = 0; col < 3; ++col) {
        int piv = col;
        for (int r = col + 1; r < 3; ++r) {
            if (std::fabs(m[r][col]) > std::fabs(m[piv][col])) piv = r;
        }
        if (std::fabs(m[piv][col]) < 1e-14) return false;
        if (piv != col) {
            for (int c = 0; c < 4; ++c) std::swap(m[col][c], m[piv][c]);
        }
        double div = m[col][col];
        for (int c = col; c < 4; ++c) m[col][c] /= div;
        for (int r = 0; r < 3; ++r) {
            if (r == col) continue;
            double f = m[r][col];
            for (int c = col; c < 4; ++c) m[r][c] -= f * m[col][c];
        }
    }
    x[0] = m[0][3];
    x[1] = m[1][3];
    x[2] = m[2][3];
    return true;
}

}  // namespace

std::string shape_fmt(double v)
{
    if (!std::isfinite(v)) return "0";
    char buf[64];
    std::snprintf(buf, sizeof(buf), "%.6f", v);
    std::string s(buf);
    auto dot = s.find('.');
    if (dot != std::string::npos) {
        while (!s.empty() && s.back() == '0') s.pop_back();
        if (!s.empty() && s.back() == '.') s.pop_back();
    }
    if (s == "-0") return "0";
    return s.empty() ? "0" : s;
}

std::string shape_star_path(ShapeStar const &in)
{
    ShapeStar star = in;
    star.sides = std::max(star.flatsided ? 3 : 2, star.sides);
    bool not_rounded = std::fabs(star.rounded) < 1e-4;
    std::ostringstream os;
    auto write = [&](Pt p) { os << shape_fmt(p.x) << " " << shape_fmt(p.y); };
    Pt start = star_xy(star, 1, 0, true);
    os << "M " << shape_fmt(start.x) << " " << shape_fmt(start.y);
    auto line = [&](Pt p) { os << " L "; write(p); };
    auto curve = [&](Pt a, Pt b, Pt c) {
        os << " C "; write(a); os << " "; write(b); os << " "; write(c);
    };
    if (!star.flatsided) {
        if (not_rounded) line(star_xy(star, 2, 0, true));
        else curve(star_curvepoint(star, 1, 0, false), star_curvepoint(star, 2, 0, true), star_xy(star, 2, 0, true));
    }
    for (int i = 1; i < star.sides; ++i) {
        if (not_rounded) line(star_xy(star, 1, i, true));
        else if (!star.flatsided) curve(star_curvepoint(star, 2, i - 1, false), star_curvepoint(star, 1, i, true), star_xy(star, 1, i, true));
        else curve(star_curvepoint(star, 1, i - 1, false), star_curvepoint(star, 1, i, true), star_xy(star, 1, i, true));
        if (!star.flatsided) {
            if (not_rounded) line(star_xy(star, 2, i, true));
            else curve(star_curvepoint(star, 1, i, false), star_curvepoint(star, 2, i, true), star_xy(star, 2, i, true));
        }
    }
    if (!not_rounded) {
        if (!star.flatsided) curve(star_curvepoint(star, 2, star.sides - 1, false), star_curvepoint(star, 1, 0, true), star_xy(star, 1, 0, true));
        else curve(star_curvepoint(star, 1, star.sides - 1, false), star_curvepoint(star, 1, 0, true), star_xy(star, 1, 0, true));
    }
    os << " Z";
    return os.str();
}

std::string shape_arc_path(ShapeArc const &arc)
{
    double rx = std::fabs(arc.rx), ry = std::fabs(arc.ry);
    if (rx <= 1e-12 || ry <= 1e-12) return "";
    double start = arc.start, end = arc.end;
    double ext = end - start;
    while (ext < 0) ext += 2 * PI;
    while (ext >= 2 * PI) ext -= 2 * PI;
    bool slice = !(std::fabs(ext) < 1e-9 || std::fabs(ext - 2 * PI) < 1e-9);
    if (!slice) {
        start = 0;
        end = 2 * PI;
    }
    double incr = end - start;
    if (incr < 0) incr += 2 * PI;
    int numsegs = 1 + static_cast<int>(incr * 2.0 / PI);
    if (numsegs > 4) numsegs = 4;
    incr = incr / numsegs;
    auto pt = [&](double a) { return Pt{arc.cx + rx * std::cos(a), arc.cy + ry * std::sin(a)}; };
    Pt p0 = pt(start);
    std::ostringstream os;
    os << "M " << shape_fmt(p0.x) << " " << shape_fmt(p0.y);
    for (int seg = 0; seg < numsegs; ++seg) {
        double a1 = start + (seg + 1) * incr;
        int large = incr > PI ? 1 : 0;
        Pt p1 = pt(a1);
        os << " A " << shape_fmt(rx) << " " << shape_fmt(ry) << " 0 " << large << " 1 "
           << shape_fmt(p1.x) << " " << shape_fmt(p1.y);
    }
    if (slice && arc.arc_type == "slice") os << " L " << shape_fmt(arc.cx) << " " << shape_fmt(arc.cy);
    if (!slice || arc.arc_type != "arc") os << " Z";
    return os.str();
}

std::string shape_spiral_path(ShapeSpiral const &sp)
{
    Geom::Point darray[SAMPLE_SIZE + 1];
    Geom::Path c;
    Pt start = spiral_xy(sp, sp.t0);
    c.start(Geom::Point(start.x, start.y));
    double const tstep = SAMPLE_STEP / sp.revo;
    double const dstep = tstep / (SAMPLE_SIZE - 1);
    Pt hat = spiral_tangent(sp, sp.t0);
    Geom::Point hat1(hat.x, hat.y);
    Geom::Point hat2;
    double t;
    for (t = sp.t0; t < (1.0 - tstep);) {
        fit_and_draw(sp, c, dstep, darray, hat1, hat2, &t);
        hat1 = -hat2;
    }
    if (1.0 - t > SP_EPSILON) {
        fit_and_draw(sp, c, (1.0 - t) / (SAMPLE_SIZE - 1.0), darray, hat1, hat2, &t);
    }
    Geom::PathVector pv;
    pv.push_back(c);
    Geom::SVGPathWriter writer;
    writer.feed(pv);
    return writer.str();
}

ShapePersp shape_default_perspective(double width, double height)
{
    ShapePersp p;
    p.vpx[0] = 0; p.vpx[1] = height / 2; p.vpx[2] = 1;
    p.vpy[0] = 0; p.vpy[1] = 1000; p.vpy[2] = 0;
    p.vpz[0] = width; p.vpz[1] = height / 2; p.vpz[2] = 1;
    p.origin[0] = width / 2; p.origin[1] = height / 3; p.origin[2] = 1;
    return p;
}

std::vector<int> shape_box_face_types()
{
    return {6, 5, 3, 14, 13, 11};
}

static void face_corner_ids(int type, unsigned corners[4])
{
    int rear = type & 8;
    int plane = type & 7;
    int dir1, dir2, orth;
    if (plane == 3) { dir1 = 1; dir2 = 2; orth = 4; }
    else if (plane == 5) { dir1 = 1; dir2 = 4; orth = 2; }
    else { dir1 = 2; dir2 = 4; orth = 1; }
    corners[0] = rear ? orth : 0;
    corners[1] = corners[0] ^ dir1;
    corners[2] = corners[0] ^ dir1 ^ dir2;
    corners[3] = corners[0] ^ dir2;
}

std::vector<std::string> shape_box_face_paths(ShapeBox const &box, ShapePersp const &persp, double height)
{
    double c0[4] = {box.corner0[0], box.corner0[1], box.corner0[2], box.corner0[3]};
    double c7[4] = {box.corner7[0], box.corner7[1], box.corner7[2], box.corner7[3]};
    normalize4(c0);
    normalize4(c7);
    double cols[4][3];
    for (int i = 0; i < 3; ++i) {
        cols[0][i] = persp.vpx[i];
        cols[1][i] = persp.vpy[i];
        cols[2][i] = persp.vpz[i];
        cols[3][i] = persp.origin[i];
    }
    Pt screen[8];
    for (int id = 0; id < 8; ++id) {
        double p[4] = {
            (id & 1) ? c7[0] : c0[0],
            (id & 2) ? c7[1] : c0[1],
            (id & 4) ? c7[2] : c0[2],
            1.0,
        };
        double x = cols[0][0] * p[0] + cols[1][0] * p[1] + cols[2][0] * p[2] + cols[3][0] * p[3];
        double y = cols[0][1] * p[0] + cols[1][1] * p[1] + cols[2][1] * p[2] + cols[3][1] * p[3];
        double w = cols[0][2] * p[0] + cols[1][2] * p[1] + cols[2][2] * p[2] + cols[3][2] * p[3];
        screen[id] = {x / w, height - y / w};
    }
    std::vector<std::string> out;
    for (int type : shape_box_face_types()) {
        unsigned ids[4];
        face_corner_ids(type, ids);
        std::ostringstream os;
        os << "M " << shape_fmt(screen[ids[0]].x) << " " << shape_fmt(screen[ids[0]].y);
        for (int i = 1; i < 4; ++i) os << " L " << shape_fmt(screen[ids[i]].x) << " " << shape_fmt(screen[ids[i]].y);
        os << " Z";
        out.push_back(os.str());
    }
    return out;
}

void shape_preimage(ShapePersp const &persp, double svg_x, double svg_y, double coord, int axis,
                    double height, double out[4])
{
    double pt_x = svg_x;
    double pt_y = height - svg_y;
    double tmat[3][4] = {
        {persp.vpx[0], persp.vpy[0], persp.vpz[0], persp.origin[0]},
        {persp.vpx[1], persp.vpy[1], persp.vpz[1], persp.origin[1]},
        {persp.vpx[2], persp.vpy[2], persp.vpz[2], persp.origin[2]},
    };
    int free[3], n = 0;
    for (int i = 0; i < 4; ++i) if (i != axis) free[n++] = i;
    double A[3][3], b[3], x[3];
    double rhs0[3] = {pt_x, pt_y, 1};
    for (int r = 0; r < 3; ++r) {
        b[r] = rhs0[r] - tmat[r][axis] * coord;
        for (int c = 0; c < 3; ++c) A[r][c] = tmat[r][free[c]];
    }
    out[0] = out[1] = out[2] = 0;
    out[3] = 1;
    if (!solve3(A, b, x)) return;
    out[axis] = coord;
    for (int i = 0; i < 3; ++i) out[free[i]] = x[i];
    normalize4(out);
}
