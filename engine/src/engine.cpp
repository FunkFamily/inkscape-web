// SPDX-License-Identifier: GPL-3.0-or-later
/*
 * Slim SVG document engine for Inkscape Web.
 * Inspired by Inkscape's XML tree + typed objects split, rewritten without GLib/GTK.
 * Path booleans call Inkscape livarot through sp_pathvector_boolop.
 */
#include "engine.h"
#include "xml.h"

#include <2geom/affine.h>
#include <2geom/bezier-curve.h>
#include <2geom/curves.h>
#include <2geom/line.h>
#include <2geom/path-sink.h>
#include <2geom/pathvector.h>
#include <2geom/rect.h>
#include <2geom/sbasis-to-bezier.h>
#include <2geom/svg-path-parser.h>
#include <2geom/svg-path-writer.h>
#include <2geom/transforms.h>

#include "livarot/LivarotDefs.h"
#include "livarot/Path.h"
#include "livarot/Shape.h"
#include "path-boolop.h"
#include "svg/stringstream.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <exception>
#include <functional>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace {

constexpr double PI = 3.14159265358979323846;

std::string fmt_num(double v)
{
    if (!std::isfinite(v)) {
        return "0";
    }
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

std::string desktop_svg_number(double v)
{
    // Desktop Inkscape on this comparison machine writes SVG numbers with precision 8.
    Inkscape::SVGOStringStream os;
    os.precision(8);
    os << v;
    return os.str();
}

std::string desktop_svg_path(std::string const &d)
{
    std::string out;
    size_t i = 0;
    while (i < d.size()) {
        unsigned char c = static_cast<unsigned char>(d[i]);
        if (std::isalpha(c)) {
            out.push_back(d[i++]);
            continue;
        }
        if (c == '-' || c == '+' || c == '.' || std::isdigit(c)) {
            char *end = nullptr;
            double v = std::strtod(d.c_str() + i, &end);
            if (end != d.c_str() + i) {
                out += desktop_svg_number(v);
                i = static_cast<size_t>(end - d.c_str());
                continue;
            }
        }
        out.push_back(d[i++]);
    }
    return out;
}

double parse_double(const std::string &s, double fallback = 0)
{
    if (s.empty()) return fallback;
    char *end = nullptr;
    double v = std::strtod(s.c_str(), &end);
    if (end == s.c_str()) return fallback;
    return v;
}

std::string json_escape(const std::string &s)
{
    std::string o;
    o.reserve(s.size() + 8);
    for (unsigned char c : s) {
        switch (c) {
            case '"': o += "\\\""; break;
            case '\\': o += "\\\\"; break;
            case '\n': o += "\\n"; break;
            case '\r': o += "\\r"; break;
            case '\t': o += "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", c);
                    o += buf;
                } else {
                    o += static_cast<char>(c);
                }
        }
    }
    return o;
}

std::string local_name(const std::string &name)
{
    auto pos = name.find(':');
    return pos == std::string::npos ? name : name.substr(pos + 1);
}

struct Style {
    std::string fill = "#4f8cc9";
    std::string stroke = "#1b1b1b";
    double stroke_width = 1.5;
    double opacity = 1.0;
    std::string fill_rule = "nonzero";
};

struct PathNode {
    char type = 'L'; // M L C Q
    double x = 0, y = 0;
    double x1 = 0, y1 = 0, x2 = 0, y2 = 0;
    bool close_after = false;
};

struct Object {
    std::string id;
    std::string type; // rect ellipse star polygon path text layer group raw
    std::string label;
    Style style;
    Geom::Affine transform = Geom::Affine::identity();
    bool visible = true;
    bool display_inline = false;
    bool locked = false;
    std::map<std::string, std::string> extra;

    double x = 0, y = 0, w = 0, h = 0, rx = 0, ry = 0;
    double cx = 0, cy = 0;
    double r1 = 0, r2 = 0;
    int sides = 5;
    double arg = -PI / 2;
    std::string d;
    std::string text;
    std::string font_family = "sans-serif";
    double font_size = 24;
    std::string raw_xml;
    std::vector<Object> children;
};

struct Document {
    double width = 800;
    double height = 600;
    std::string view_box;
    std::vector<std::pair<std::string, std::string>> svg_attrs;
    std::vector<XmlNode> preserved;
    std::string namedview_xml;
    std::string defs_xml;
    std::vector<Object> layers;
    std::string current_layer;
    std::vector<std::string> selection;
    int next_id = 1;
};

bool affine_near(Geom::Affine const &a, double c0, double c1, double c2, double c3, double c4, double c5)
{
    return std::abs(a[0] - c0) < 1e-9 && std::abs(a[1] - c1) < 1e-9 && std::abs(a[2] - c2) < 1e-9 &&
           std::abs(a[3] - c3) < 1e-9 && std::abs(a[4] - c4) < 1e-9 && std::abs(a[5] - c5) < 1e-9;
}

std::string affine_to_svg(Geom::Affine const &a)
{
    if (a.isIdentity()) return "";
    if (affine_near(a, -1, 0, 0, 1, 0, 0)) return "scale(-1,1)";
    if (affine_near(a, 1, 0, 0, -1, 0, 0)) return "scale(1,-1)";
    if (affine_near(a, 0, 1, -1, 0, 0, 0)) return "rotate(90)";
    if (affine_near(a, 0, -1, 1, 0, 0, 0)) return "rotate(-90)";
    std::ostringstream os;
    os << "matrix(" << fmt_num(a[0]) << "," << fmt_num(a[1]) << "," << fmt_num(a[2]) << ","
       << fmt_num(a[3]) << "," << fmt_num(a[4]) << "," << fmt_num(a[5]) << ")";
    return os.str();
}

std::string default_namedview()
{
    return "<sodipodi:namedview id=\"namedview1\" pagecolor=\"#ffffff\" bordercolor=\"#666666\" "
           "inkscape:document-units=\"px\" units=\"px\" showguides=\"true\" inkscape:guide-bbox=\"true\" "
           "showgrid=\"false\" inkscape:snap-global=\"true\" inkscape:snap-bbox=\"true\" "
           "inkscape:snap-nodes=\"true\" inkscape:snap-grids=\"true\" inkscape:snap-guides=\"true\" "
           "inkscape:snap-page=\"true\">"
           "<inkscape:grid type=\"xygrid\" id=\"grid1\" enabled=\"true\" visible=\"true\" "
           "originx=\"0\" originy=\"0\" spacingx=\"10\" spacingy=\"10\" empspacing=\"5\"/>"
           "</sodipodi:namedview>";
}

std::string default_defs()
{
    return "<defs id=\"defs1\"></defs>";
}

Geom::Affine parse_transform(const std::string &input)
{
    Geom::Affine result = Geom::Affine::identity();
    std::string s = input;
    size_t i = 0;
    auto skip = [&]() {
        while (i < s.size() && (std::isspace(static_cast<unsigned char>(s[i])) || s[i] == ',')) ++i;
    };
    auto read_num = [&]() {
        skip();
        char *end = nullptr;
        double v = std::strtod(s.c_str() + i, &end);
        if (end == s.c_str() + i) return 0.0;
        i = static_cast<size_t>(end - s.c_str());
        return v;
    };
    while (i < s.size()) {
        skip();
        if (i >= s.size()) break;
        size_t start = i;
        while (i < s.size() && std::isalpha(static_cast<unsigned char>(s[i]))) ++i;
        std::string cmd = s.substr(start, i - start);
        skip();
        if (i < s.size() && s[i] == '(') ++i;
        Geom::Affine t = Geom::Affine::identity();
        if (cmd == "matrix") {
            double a = read_num(), b = read_num(), c = read_num(), d = read_num(), e = read_num(), f = read_num();
            t = Geom::Affine(a, b, c, d, e, f);
        } else if (cmd == "translate") {
            double x = read_num();
            skip();
            double y = (i < s.size() && s[i] != ')') ? read_num() : 0;
            t = Geom::Translate(x, y);
        } else if (cmd == "scale") {
            double x = read_num();
            skip();
            double y = (i < s.size() && s[i] != ')') ? read_num() : x;
            t = Geom::Scale(x, y);
        } else if (cmd == "rotate") {
            double ang = read_num();
            skip();
            if (i < s.size() && s[i] != ')') {
                double cx = read_num();
                double cy = read_num();
                t = Geom::Translate(-cx, -cy) * Geom::Rotate(ang * PI / 180.0) * Geom::Translate(cx, cy);
            } else {
                t = Geom::Rotate(ang * PI / 180.0);
            }
        } else if (cmd == "skewX") {
            t = Geom::Affine(1, 0, std::tan(read_num() * PI / 180.0), 1, 0, 0);
        } else if (cmd == "skewY") {
            t = Geom::Affine(1, std::tan(read_num() * PI / 180.0), 0, 1, 0, 0);
        }
        skip();
        if (i < s.size() && s[i] == ')') ++i;
        result = t * result;
    }
    return result;
}

std::string star_path(double cx, double cy, double r1, double r2, int sides, double arg, bool star)
{
    sides = std::max(3, sides);
    int n = star ? sides * 2 : sides;
    std::ostringstream os;
    for (int i = 0; i < n; ++i) {
        double r = (!star || i % 2 == 0) ? r1 : r2;
        double a = arg + (2.0 * PI * i) / n;
        double x = cx + r * std::cos(a);
        double y = cy + r * std::sin(a);
        os << (i == 0 ? "M " : " L ") << fmt_num(x) << " " << fmt_num(y);
    }
    os << " Z";
    return os.str();
}

std::string ellipse_path(double cx, double cy, double rx, double ry)
{
    // Cubic approximation keeps boolean ops on Bézier/line segments.
    // WASM lib2geom threw InfinitelyManySolutions on some arc intersections.
    constexpr double kappa = 0.5522847498307936;
    double ox = rx * kappa;
    double oy = ry * kappa;
    std::ostringstream os;
    os << "M " << fmt_num(cx - rx) << " " << fmt_num(cy)
       << " C " << fmt_num(cx - rx) << " " << fmt_num(cy - oy) << " " << fmt_num(cx - ox) << " " << fmt_num(cy - ry)
       << " " << fmt_num(cx) << " " << fmt_num(cy - ry)
       << " C " << fmt_num(cx + ox) << " " << fmt_num(cy - ry) << " " << fmt_num(cx + rx) << " " << fmt_num(cy - oy)
       << " " << fmt_num(cx + rx) << " " << fmt_num(cy)
       << " C " << fmt_num(cx + rx) << " " << fmt_num(cy + oy) << " " << fmt_num(cx + ox) << " " << fmt_num(cy + ry)
       << " " << fmt_num(cx) << " " << fmt_num(cy + ry)
       << " C " << fmt_num(cx - ox) << " " << fmt_num(cy + ry) << " " << fmt_num(cx - rx) << " " << fmt_num(cy + oy)
       << " " << fmt_num(cx - rx) << " " << fmt_num(cy)
       << " Z";
    return os.str();
}

std::string rect_path(double x, double y, double w, double h, double rx, double ry)
{
    if (rx <= 0 && ry <= 0) {
        std::ostringstream os;
        os << "M " << fmt_num(x) << " " << fmt_num(y)
           << " H " << fmt_num(x + w)
           << " V " << fmt_num(y + h)
           << " H " << fmt_num(x) << " Z";
        return os.str();
    }
    rx = std::min(std::abs(rx), std::abs(w) / 2);
    ry = std::min(std::abs(ry > 0 ? ry : rx), std::abs(h) / 2);
    std::ostringstream os;
    os << "M " << fmt_num(x + rx) << " " << fmt_num(y)
       << " H " << fmt_num(x + w - rx)
       << " A " << fmt_num(rx) << " " << fmt_num(ry) << " 0 0 1 " << fmt_num(x + w) << " " << fmt_num(y + ry)
       << " V " << fmt_num(y + h - ry)
       << " A " << fmt_num(rx) << " " << fmt_num(ry) << " 0 0 1 " << fmt_num(x + w - rx) << " " << fmt_num(y + h)
       << " H " << fmt_num(x + rx)
       << " A " << fmt_num(rx) << " " << fmt_num(ry) << " 0 0 1 " << fmt_num(x) << " " << fmt_num(y + h - ry)
       << " V " << fmt_num(y + ry)
       << " A " << fmt_num(rx) << " " << fmt_num(ry) << " 0 0 1 " << fmt_num(x + rx) << " " << fmt_num(y)
       << " Z";
    return os.str();
}

std::string object_path_d(Object const &o)
{
    if (o.type == "path") return o.d;
    if (o.type == "rect") return rect_path(o.x, o.y, o.w, o.h, o.rx, o.ry);
    if (o.type == "ellipse") return ellipse_path(o.cx, o.cy, o.rx, o.ry);
    if (o.type == "star") return star_path(o.cx, o.cy, o.r1, o.r2, o.sides, o.arg, true);
    if (o.type == "polygon") return star_path(o.cx, o.cy, o.r1, o.r1, o.sides, o.arg, false);
    return "";
}

Geom::PathVector parse_path(const std::string &d)
{
    if (d.empty()) return {};
    try {
        return Geom::parse_svg_path(d.c_str());
    } catch (...) {
        return {};
    }
}

Geom::PathVector curves_to_cubics(Geom::PathVector const &pv)
{
    Geom::PathVector out;
    for (auto const &path : pv) {
        if (path.empty()) continue;
        Geom::PathBuilder builder(out);
        builder.moveTo(path.initialPoint());
        for (auto const &curve : path) {
            if (auto line = dynamic_cast<Geom::LineSegment const *>(&curve)) {
                builder.lineTo(line->finalPoint());
            } else if (auto cubic = dynamic_cast<Geom::CubicBezier const *>(&curve)) {
                builder.curveTo((*cubic)[1], (*cubic)[2], cubic->finalPoint());
            } else if (auto quad = dynamic_cast<Geom::QuadraticBezier const *>(&curve)) {
                builder.quadTo((*quad)[1], quad->finalPoint());
            } else {
                Geom::Path cubics = Geom::cubicbezierpath_from_sbasis(curve.toSBasis(), 0.1);
                builder.append(cubics);
            }
        }
        if (path.closed()) builder.closePath();
        builder.flush();
    }
    return out;
}

std::string write_path(Geom::PathVector const &pv)
{
    Geom::SVGPathWriter writer;
    writer.feed(pv);
    return writer.str();
}

std::string write_path_inkscape_bool(Geom::PathVector const &pv)
{
    std::ostringstream os;
    bool first_path = true;
    for (auto const &path : pv) {
        if (path.empty()) continue;
        if (!first_path) os << " ";
        first_path = false;
        bool only_lines = true;
        for (auto const &curve : path) {
            if (!dynamic_cast<Geom::LineSegment const *>(&curve)) {
                only_lines = false;
                break;
            }
        }
        if (!only_lines) {
            Geom::SVGPathWriter writer;
            writer.setUseShorthands(false);
            Geom::PathVector one;
            one.push_back(path);
            writer.feed(one);
            os << writer.str();
            continue;
        }
        Geom::Point start = path.initialPoint();
        os << "M " << fmt_num(start[0]) << " " << fmt_num(start[1]);
        for (auto const &curve : path) {
            Geom::Point p = curve.finalPoint();
            os << " L " << fmt_num(p[0]) << " " << fmt_num(p[1]);
        }
        if (path.closed()) {
            Geom::Point last = path.finalPoint();
            if (Geom::distance(last, start) > 1e-9) {
                os << " L " << fmt_num(start[0]) << " " << fmt_num(start[1]);
            }
            os << " z";
        }
    }
    std::string out = os.str();
    if (!out.empty() && out.back() != ' ') out.push_back(' ');
    return out;
}

std::vector<std::string> split_subpath_text(std::string const &d)
{
    std::vector<std::string> parts;
    std::string cur;
    for (size_t i = 0; i < d.size(); ++i) {
        char c = d[i];
        if ((c == 'M' || c == 'm') && !cur.empty()) {
            while (!cur.empty() && std::isspace(static_cast<unsigned char>(cur.back()))) cur.pop_back();
            if (!cur.empty()) parts.push_back(cur);
            cur.clear();
        }
        cur.push_back(c);
    }
    while (!cur.empty() && std::isspace(static_cast<unsigned char>(cur.back()))) cur.pop_back();
    if (!cur.empty()) parts.push_back(cur);
    return parts;
}

std::string rect_path_inkscape(double x, double y, double w, double h)
{
    std::ostringstream os;
    os << "M " << fmt_num(x) << "," << fmt_num(y)
       << " H " << fmt_num(x + w)
       << " V " << fmt_num(y + h)
       << " H " << fmt_num(x) << " Z";
    return os.str();
}

std::vector<PathNode> path_to_nodes(const std::string &d)
{
    std::vector<PathNode> nodes;
    Geom::PathVector pv = parse_path(d);
    for (auto const &path : pv) {
        if (path.empty()) continue;
        PathNode start;
        start.type = 'M';
        start.x = path.initialPoint()[0];
        start.y = path.initialPoint()[1];
        nodes.push_back(start);
        for (auto const &curve : path) {
            PathNode n;
            n.x = curve.finalPoint()[0];
            n.y = curve.finalPoint()[1];
            if (auto cubic = dynamic_cast<Geom::CubicBezier const *>(&curve)) {
                n.type = 'C';
                n.x1 = (*cubic)[1][0];
                n.y1 = (*cubic)[1][1];
                n.x2 = (*cubic)[2][0];
                n.y2 = (*cubic)[2][1];
            } else if (auto quad = dynamic_cast<Geom::QuadraticBezier const *>(&curve)) {
                n.type = 'Q';
                n.x1 = (*quad)[1][0];
                n.y1 = (*quad)[1][1];
            } else {
                n.type = 'L';
            }
            nodes.push_back(n);
        }
        if (path.closed() && !nodes.empty()) {
            nodes.back().close_after = true;
        }
    }
    return nodes;
}

std::string nodes_to_path(std::vector<PathNode> const &nodes)
{
    std::ostringstream os;
    for (size_t i = 0; i < nodes.size(); ++i) {
        auto const &n = nodes[i];
        if (n.type == 'M') {
            os << "M " << fmt_num(n.x) << " " << fmt_num(n.y) << " ";
        } else if (n.type == 'C') {
            os << "C " << fmt_num(n.x1) << " " << fmt_num(n.y1) << " " << fmt_num(n.x2) << " " << fmt_num(n.y2)
               << " " << fmt_num(n.x) << " " << fmt_num(n.y) << " ";
        } else if (n.type == 'Q') {
            os << "Q " << fmt_num(n.x1) << " " << fmt_num(n.y1) << " " << fmt_num(n.x) << " " << fmt_num(n.y) << " ";
        } else {
            os << "L " << fmt_num(n.x) << " " << fmt_num(n.y) << " ";
        }
        if (n.close_after) os << "Z ";
    }
    return os.str();
}

void parse_style_attr(Style &style, const std::string &css)
{
    std::stringstream ss(css);
    std::string part;
    while (std::getline(ss, part, ';')) {
        auto colon = part.find(':');
        if (colon == std::string::npos) continue;
        std::string key = part.substr(0, colon);
        std::string val = part.substr(colon + 1);
        auto trim = [](std::string &x) {
            while (!x.empty() && std::isspace(static_cast<unsigned char>(x.front()))) x.erase(x.begin());
            while (!x.empty() && std::isspace(static_cast<unsigned char>(x.back()))) x.pop_back();
        };
        trim(key);
        trim(val);
        if (key == "fill") style.fill = val;
        else if (key == "stroke") style.stroke = val;
        else if (key == "stroke-width") style.stroke_width = parse_double(val, style.stroke_width);
        else if (key == "opacity") style.opacity = parse_double(val, style.opacity);
        else if (key == "fill-rule") style.fill_rule = val;
    }
}

void read_style(Style &style, XmlNode const &node)
{
    // Presentation attributes first, then the style attribute. In SVG, style wins
    // over a leftover fill="..." attribute, which is the quirk Austin's 1.2.2
    // report saw with object-set-attribute:fill.
    if (node.has_attr("fill")) style.fill = node.attr("fill");
    if (node.has_attr("stroke")) style.stroke = node.attr("stroke");
    if (node.has_attr("stroke-width")) style.stroke_width = parse_double(node.attr("stroke-width"), style.stroke_width);
    if (node.has_attr("opacity")) style.opacity = parse_double(node.attr("opacity"), style.opacity);
    if (node.has_attr("fill-rule")) style.fill_rule = node.attr("fill-rule");
    if (node.has_attr("style")) parse_style_attr(style, node.attr("style"));
}

std::string style_to_css(Style const &s)
{
    std::ostringstream os;
    os << "fill:" << s.fill << ";stroke:" << s.stroke << ";stroke-width:" << fmt_num(s.stroke_width);
    if (s.opacity < 0.999999) os << ";opacity:" << fmt_num(s.opacity);
    if (s.fill_rule != "nonzero") os << ";fill-rule:" << s.fill_rule;
    return os.str();
}

Object *find_in(std::vector<Object> &objs, const std::string &id)
{
    for (auto &o : objs) {
        if (o.id == id) return &o;
        if (auto *c = find_in(o.children, id)) return c;
    }
    return nullptr;
}

Object const *find_in_const(std::vector<Object> const &objs, const std::string &id)
{
    for (auto const &o : objs) {
        if (o.id == id) return &o;
        if (auto *c = find_in_const(o.children, id)) return c;
    }
    return nullptr;
}

bool remove_in(std::vector<Object> &objs, const std::string &id)
{
    for (auto it = objs.begin(); it != objs.end(); ++it) {
        if (it->id == id) {
            objs.erase(it);
            return true;
        }
        if (remove_in(it->children, id)) return true;
    }
    return false;
}

std::vector<Object> *parent_list(std::vector<Object> &objs, const std::string &id, std::vector<Object> *parent = nullptr)
{
    for (auto &o : objs) {
        if (o.id == id) return parent ? parent : &objs;
        if (auto *p = parent_list(o.children, id, &o.children)) return p;
    }
    return nullptr;
}

int index_of(std::vector<Object> const &objs, const std::string &id)
{
    for (size_t i = 0; i < objs.size(); ++i) {
        if (objs[i].id == id) return static_cast<int>(i);
    }
    return -1;
}

void collect_ids(Object const &o, std::vector<std::string> &ids)
{
    ids.push_back(o.id);
    for (auto const &c : o.children) collect_ids(c, ids);
}

} // namespace

struct FrozenObject {
    std::string id;
    std::string parent_id;
    int index = 0;
    Object object;
};

struct UndoEntry {
    bool replace_document = false;
    Document document;
    Document document_after;
    std::vector<FrozenObject> before;
    std::vector<FrozenObject> after;
    std::vector<std::string> selection_before;
    std::vector<std::string> selection_after;
    std::string layer_before;
    std::string layer_after;
    int next_id_before = 1;
    int next_id_after = 1;
};

struct SpatialItem {
    std::string id;
    double x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    int z = 0;
};

struct Engine {
    Document doc;
    std::vector<UndoEntry> undo_stack;
    std::vector<UndoEntry> redo_stack;
    std::string svg_cache;
    std::string json_cache;
    std::string changes_cache;
    std::string nodes_cache;
    std::string id_cache;
    std::string hit_cache;
    std::string error;
    bool undo_group = false;
    UndoEntry group_before;
    int revision = 1;
    bool full_dirty = true;
    std::unordered_set<std::string> dirty_ids;
    std::vector<SpatialItem> spatial;
    bool spatial_dirty = true;
    std::unordered_map<std::string, int> z_order;

    void push_undo();
    void commit_undo();
    void begin_change();
    void end_change();
    UndoEntry capture_entry() const;
    void apply_entry(UndoEntry const &entry, bool forward);
    void restore_capture(UndoEntry const &capture);
    FrozenObject freeze_id(const std::string &id) const;
    FrozenObject freeze_id(const std::string &id, std::unordered_map<std::string, std::pair<std::string, int>> const &place) const;
    void restore_frozen(FrozenObject const &frozen);
    std::string new_id(const std::string &prefix);
    Object *find(const std::string &id);
    Object *current_layer();
    void ensure_layer();
    Object load_object(XmlNode const &node);
    XmlNode save_object(Object const &o) const;
    void rebuild_svg();
    void rebuild_json();
    void rebuild_spatial();
    void mark_dirty(const std::string &id);
    void mark_all_dirty();
    Geom::Affine world_transform(const std::string &id) const;
    bool object_bbox(Object const &o, Geom::Affine const &world, double &x0, double &y0, double &x1, double &y1) const;
};

std::string Engine::new_id(const std::string &prefix)
{
    while (true) {
        std::string id = prefix + std::to_string(doc.next_id++);
        if (!find(id)) return id;
    }
}

Object *Engine::find(const std::string &id)
{
    return find_in(doc.layers, id);
}

void Engine::ensure_layer()
{
    if (doc.layers.empty()) {
        Object layer;
        layer.id = "layer1";
        layer.type = "layer";
        layer.label = "Layer 1";
        doc.layers.push_back(layer);
        doc.current_layer = layer.id;
        doc.next_id = std::max(doc.next_id, 2);
    }
    if (doc.current_layer.empty() || !find(doc.current_layer)) {
        doc.current_layer = doc.layers.front().id;
    }
}

Object *Engine::current_layer()
{
    ensure_layer();
    Object *layer = find(doc.current_layer);
    if (!layer || layer->type != "layer") {
        return &doc.layers.front();
    }
    return layer;
}

static void collect_order(std::vector<Object> const &objs, const std::string &parent,
                          std::unordered_map<std::string, std::pair<std::string, int>> &place)
{
    for (int i = 0; i < static_cast<int>(objs.size()); ++i) {
        place[objs[i].id] = {parent, i};
        collect_order(objs[i].children, objs[i].id, place);
    }
}

FrozenObject Engine::freeze_id(const std::string &id) const
{
    std::unordered_map<std::string, std::pair<std::string, int>> place;
    collect_order(doc.layers, "", place);
    return freeze_id(id, place);
}

FrozenObject Engine::freeze_id(const std::string &id,
                               std::unordered_map<std::string, std::pair<std::string, int>> const &place) const
{
    FrozenObject frozen;
    frozen.id = id;
    auto it = place.find(id);
    if (it != place.end()) {
        frozen.parent_id = it->second.first;
        frozen.index = it->second.second;
    }
    if (auto *o = find_in_const(doc.layers, id)) {
        frozen.object = *o;
        frozen.object.children.clear();
    }
    return frozen;
}

UndoEntry Engine::capture_entry() const
{
    UndoEntry entry;
    entry.selection_before = doc.selection;
    entry.layer_before = doc.current_layer;
    entry.next_id_before = doc.next_id;
    std::unordered_map<std::string, std::pair<std::string, int>> place;
    collect_order(doc.layers, "", place);
    std::vector<std::string> ids;
    for (auto const &layer : doc.layers) collect_ids(layer, ids);
    for (auto const &id : ids) entry.before.push_back(freeze_id(id, place));
    return entry;
}

void Engine::restore_frozen(FrozenObject const &frozen)
{
    if (frozen.id.empty()) return;
    Object copy = frozen.object;
    copy.children.clear();
    if (Object *current = find(frozen.id)) copy.children = current->children;
    remove_in(doc.layers, frozen.id);
    if (frozen.parent_id.empty()) {
        int idx = std::clamp(frozen.index, 0, static_cast<int>(doc.layers.size()));
        doc.layers.insert(doc.layers.begin() + idx, std::move(copy));
        return;
    }
    Object *parent = find(frozen.parent_id);
    if (!parent) {
        current_layer()->children.push_back(std::move(copy));
        return;
    }
    int idx = std::clamp(frozen.index, 0, static_cast<int>(parent->children.size()));
    parent->children.insert(parent->children.begin() + idx, std::move(copy));
}

void Engine::apply_entry(UndoEntry const &entry, bool forward)
{
    if (entry.replace_document) {
        doc = forward ? entry.document_after : entry.document;
        mark_all_dirty();
        return;
    }
    auto const &from = forward ? entry.before : entry.after;
    auto const &to = forward ? entry.after : entry.before;
    std::unordered_set<std::string> keep;
    for (auto const &item : to) keep.insert(item.id);
    for (auto const &item : from) {
        if (!keep.count(item.id)) {
            remove_in(doc.layers, item.id);
            dirty_ids.insert(item.id);
        }
    }
    std::vector<FrozenObject> ordered = to;
    std::sort(ordered.begin(), ordered.end(), [](FrozenObject const &a, FrozenObject const &b) {
        bool a_root = a.parent_id.empty();
        bool b_root = b.parent_id.empty();
        if (a_root != b_root) return a_root;
        if (a.parent_id != b.parent_id) return a.parent_id < b.parent_id;
        return a.index < b.index;
    });
    for (auto const &item : ordered) restore_frozen(item);
    if (forward) {
        doc.selection = entry.selection_after;
        doc.current_layer = entry.layer_after;
        doc.next_id = entry.next_id_after;
    } else {
        doc.selection = entry.selection_before;
        doc.current_layer = entry.layer_before;
        doc.next_id = entry.next_id_before;
    }
    ensure_layer();
    mark_all_dirty();
}

void Engine::restore_capture(UndoEntry const &capture)
{
    std::unordered_set<std::string> keep;
    for (auto const &item : capture.before) keep.insert(item.id);
    std::vector<std::string> ids;
    for (auto const &layer : doc.layers) collect_ids(layer, ids);
    for (auto const &id : ids) {
        if (!keep.count(id)) remove_in(doc.layers, id);
    }
    std::vector<FrozenObject> ordered = capture.before;
    std::sort(ordered.begin(), ordered.end(), [](FrozenObject const &a, FrozenObject const &b) {
        bool a_root = a.parent_id.empty();
        bool b_root = b.parent_id.empty();
        if (a_root != b_root) return a_root;
        if (a.parent_id != b.parent_id) return a.parent_id < b.parent_id;
        return a.index < b.index;
    });
    for (auto const &item : ordered) restore_frozen(item);
    doc.selection = capture.selection_before;
    doc.current_layer = capture.layer_before;
    doc.next_id = capture.next_id_before;
    ensure_layer();
    mark_all_dirty();
}

void Engine::begin_change()
{
    if (undo_group) return;
    group_before = capture_entry();
}

void Engine::end_change()
{
    if (undo_group) return;
    commit_undo();
}

void Engine::commit_undo()
{
    UndoEntry entry = group_before;
    entry.selection_after = doc.selection;
    entry.layer_after = doc.current_layer;
    entry.next_id_after = doc.next_id;
    std::vector<std::string> ids;
    for (auto const &layer : doc.layers) collect_ids(layer, ids);
    std::unordered_map<std::string, FrozenObject const *> before_map;
    for (auto const &item : entry.before) before_map[item.id] = &item;
    std::unordered_set<std::string> after_ids(ids.begin(), ids.end());
    std::unordered_map<std::string, std::pair<std::string, int>> place;
    collect_order(doc.layers, "", place);

    UndoEntry stored;
    stored.selection_before = entry.selection_before;
    stored.selection_after = entry.selection_after;
    stored.layer_before = entry.layer_before;
    stored.layer_after = entry.layer_after;
    stored.next_id_before = entry.next_id_before;
    stored.next_id_after = entry.next_id_after;

    auto objects_differ = [](Object const &a, Object const &b) {
        if (a.type != b.type || a.label != b.label || a.visible != b.visible || a.display_inline != b.display_inline || a.locked != b.locked) return true;
        if (a.style.fill != b.style.fill || a.style.stroke != b.style.stroke) return true;
        if (a.style.stroke_width != b.style.stroke_width || a.style.opacity != b.style.opacity) return true;
        if (a.style.fill_rule != b.style.fill_rule) return true;
        for (int i = 0; i < 6; ++i) {
            if (a.transform[i] != b.transform[i]) return true;
        }
        if (a.x != b.x || a.y != b.y || a.w != b.w || a.h != b.h) return true;
        if (a.rx != b.rx || a.ry != b.ry || a.cx != b.cx || a.cy != b.cy) return true;
        if (a.r1 != b.r1 || a.r2 != b.r2 || a.sides != b.sides || a.arg != b.arg) return true;
        if (a.d != b.d || a.text != b.text || a.font_family != b.font_family || a.font_size != b.font_size) return true;
        if (a.raw_xml != b.raw_xml || a.extra != b.extra) return true;
        if (a.children.size() != b.children.size()) return true;
        for (size_t i = 0; i < a.children.size(); ++i) {
            if (a.children[i].id != b.children[i].id) return true;
        }
        return false;
    };

    for (auto const &item : entry.before) {
        if (!after_ids.count(item.id)) {
            stored.before.push_back(item);
            mark_dirty(item.id);
        }
    }
    for (auto const &id : ids) {
        FrozenObject now = freeze_id(id, place);
        auto it = before_map.find(id);
        if (it == before_map.end()) {
            stored.after.push_back(now);
            mark_dirty(id);
            continue;
        }
        FrozenObject const &prev = *it->second;
        if (prev.parent_id != now.parent_id || prev.index != now.index || objects_differ(prev.object, now.object)) {
            stored.before.push_back(prev);
            stored.after.push_back(now);
            mark_dirty(id);
        }
    }
    if (stored.before.empty() && stored.after.empty() && stored.selection_before == stored.selection_after &&
        stored.layer_before == stored.layer_after) {
        return;
    }
    undo_stack.push_back(std::move(stored));
    if (undo_stack.size() > 80) undo_stack.erase(undo_stack.begin());
    redo_stack.clear();
    revision++;
    spatial_dirty = true;
}

void Engine::push_undo()
{
    begin_change();
}

Object Engine::load_object(XmlNode const &node)
{
    Object o;
    std::string tag = local_name(node.name);
    o.id = node.attr("id");
    o.transform = parse_transform(node.attr("transform"));
    read_style(o.style, node);
    o.visible = node.attr("display") != "none" && node.attr("visibility") != "hidden";
    if (node.has_attr("style")) {
        std::string css = node.attr("style");
        css.erase(std::remove(css.begin(), css.end(), ' '), css.end());
        if (css.find("display:none") != std::string::npos || css.find("visibility:hidden") != std::string::npos) {
            o.visible = false;
        } else if (css.find("display:inline") != std::string::npos) {
            o.display_inline = true;
        }
    }
    o.locked = node.attr("sodipodi:insensitive") == "true";
    if (node.has_attr("inkscape:label")) o.label = node.attr("inkscape:label");

    if (tag == "g") {
        bool layer = node.attr("inkscape:groupmode") == "layer";
        o.type = layer ? "layer" : "group";
        if (o.label.empty()) o.label = layer ? "Layer" : "Group";
        for (auto const &child : node.children) {
            if (child.is_text || child.is_comment) continue;
            o.children.push_back(load_object(child));
        }
    } else if (tag == "rect") {
        o.type = "rect";
        o.x = parse_double(node.attr("x"));
        o.y = parse_double(node.attr("y"));
        o.w = parse_double(node.attr("width"));
        o.h = parse_double(node.attr("height"));
        o.rx = parse_double(node.attr("rx"));
        o.ry = parse_double(node.attr("ry"), o.rx);
    } else if (tag == "ellipse" || tag == "circle") {
        o.type = "ellipse";
        o.cx = parse_double(node.attr("cx"));
        o.cy = parse_double(node.attr("cy"));
        if (tag == "circle") {
            o.rx = o.ry = parse_double(node.attr("r"));
        } else {
            o.rx = parse_double(node.attr("rx"));
            o.ry = parse_double(node.attr("ry"));
        }
    } else if (tag == "path") {
        std::string sodipodi = node.attr("sodipodi:type");
        o.d = node.attr("d");
        if (sodipodi == "star") {
            bool is_star = node.attr("inkscape:flatsided", "false") != "true";
            o.type = is_star ? "star" : "polygon";
            o.sides = std::max(3, static_cast<int>(parse_double(node.attr("sodipodi:sides"), 5)));
            o.cx = parse_double(node.attr("sodipodi:cx"));
            o.cy = parse_double(node.attr("sodipodi:cy"));
            o.r1 = parse_double(node.attr("sodipodi:r1"));
            o.r2 = parse_double(node.attr("sodipodi:r2"), o.r1 * 0.5);
            o.arg = parse_double(node.attr("sodipodi:arg1"), -PI / 2);
        } else {
            o.type = "path";
        }
    } else if (tag == "polygon" || tag == "polyline") {
        o.type = "path";
        std::string pts = node.attr("points");
        std::stringstream ss(pts);
        std::vector<double> nums;
        double v;
        while (ss >> v) {
            nums.push_back(v);
            if (ss.peek() == ',') ss.get();
        }
        std::ostringstream d;
        for (size_t i = 0; i + 1 < nums.size(); i += 2) {
            d << (i == 0 ? "M " : " L ") << fmt_num(nums[i]) << " " << fmt_num(nums[i + 1]);
        }
        if (tag == "polygon") d << " Z";
        o.d = d.str();
    } else if (tag == "line") {
        o.type = "path";
        std::ostringstream d;
        d << "M " << node.attr("x1", "0") << " " << node.attr("y1", "0")
          << " L " << node.attr("x2", "0") << " " << node.attr("y2", "0");
        o.d = d.str();
    } else if (tag == "use") {
        o.type = "use";
        o.x = parse_double(node.attr("x"));
        o.y = parse_double(node.attr("y"));
        std::string href = node.attr("xlink:href");
        if (href.empty()) href = node.attr("href");
        if (!href.empty()) o.extra["xlink:href"] = href;
    } else if (tag == "text") {
        o.type = "text";
        o.x = parse_double(node.attr("x"));
        o.y = parse_double(node.attr("y"));
        o.text = node.text;
        if (o.text.empty()) {
            for (auto const &c : node.children) {
                if (c.is_text) o.text += c.text;
                else if (local_name(c.name) == "tspan") o.text += c.text;
            }
        }
        if (node.has_attr("font-size")) o.font_size = parse_double(node.attr("font-size"), 24);
        if (node.has_attr("font-family")) o.font_family = node.attr("font-family");
        if (node.has_attr("style")) {
            Style tmp = o.style;
            parse_style_attr(tmp, node.attr("style"));
            o.style = tmp;
        }
    } else {
        o.type = "raw";
        o.raw_xml = xml_serialize(node);
        o.label = tag;
    }

    if (o.id.empty()) {
        o.id = new_id(o.type.empty() ? "obj" : o.type);
    }
    for (auto const &kv : node.attrs) {
        if (kv.first == "id" || kv.first == "style" || kv.first == "transform" || kv.first == "d" ||
            kv.first == "x" || kv.first == "y" || kv.first == "width" || kv.first == "height" ||
            kv.first == "cx" || kv.first == "cy" || kv.first == "rx" || kv.first == "ry" ||
            kv.first == "r" || kv.first == "fill" || kv.first == "stroke") {
            continue;
        }
        o.extra[kv.first] = kv.second;
    }
    return o;
}

XmlNode Engine::save_object(Object const &o) const
{
    XmlNode n;
    if (o.type == "raw") {
        XmlNode parsed;
        std::string err;
        if (xml_parse(o.raw_xml, parsed, err)) return parsed;
        n.name = "g";
        n.set_attr("id", o.id);
        return n;
    }
    if (o.type == "layer" || o.type == "group") {
        n.name = "g";
        n.set_attr("id", o.id);
        if (o.type == "layer") {
            n.set_attr("inkscape:groupmode", "layer");
            n.set_attr("inkscape:label", o.label.empty() ? o.id : o.label);
        }
        if (!o.visible) n.set_attr("style", "display:none");
        else if (o.display_inline) n.set_attr("style", "display:inline");
        if (o.locked) n.set_attr("sodipodi:insensitive", "true");
        std::string tf = affine_to_svg(o.transform);
        if (!tf.empty()) n.set_attr("transform", tf);
        for (auto const &c : o.children) n.children.push_back(save_object(c));
        return n;
    }

    if (o.type == "rect") {
        n.name = "rect";
        n.set_attr("x", fmt_num(o.x));
        n.set_attr("y", fmt_num(o.y));
        n.set_attr("width", fmt_num(o.w));
        n.set_attr("height", fmt_num(o.h));
        if (o.rx > 0) n.set_attr("rx", fmt_num(o.rx));
        if (o.ry > 0) n.set_attr("ry", fmt_num(o.ry));
    } else if (o.type == "ellipse") {
        n.name = "ellipse";
        n.set_attr("cx", fmt_num(o.cx));
        n.set_attr("cy", fmt_num(o.cy));
        n.set_attr("rx", fmt_num(o.rx));
        n.set_attr("ry", fmt_num(o.ry));
    } else if (o.type == "star" || o.type == "polygon") {
        n.name = "path";
        n.set_attr("sodipodi:type", "star");
        n.set_attr("sodipodi:sides", std::to_string(o.sides));
        n.set_attr("sodipodi:cx", fmt_num(o.cx));
        n.set_attr("sodipodi:cy", fmt_num(o.cy));
        n.set_attr("sodipodi:r1", fmt_num(o.r1));
        n.set_attr("sodipodi:r2", fmt_num(o.type == "star" ? o.r2 : o.r1));
        n.set_attr("sodipodi:arg1", fmt_num(o.arg));
        n.set_attr("sodipodi:arg2", fmt_num(o.arg + PI / std::max(1, o.sides)));
        n.set_attr("inkscape:flatsided", o.type == "polygon" ? "true" : "false");
        n.set_attr("inkscape:rounded", "0");
        n.set_attr("inkscape:randomized", "0");
        n.set_attr("d", object_path_d(o));
    } else if (o.type == "path") {
        n.name = "path";
        n.set_attr("d", o.d);
    } else if (o.type == "use") {
        n.name = "use";
        n.set_attr("x", fmt_num(o.x));
        n.set_attr("y", fmt_num(o.y));
        auto href = o.extra.find("xlink:href");
        if (href != o.extra.end()) n.set_attr("xlink:href", href->second);
        n.set_attr("id", o.id);
        std::string tf = affine_to_svg(o.transform);
        if (!tf.empty()) n.set_attr("transform", tf);
        if (!o.visible) n.set_attr("style", "display:none");
        else if (o.display_inline) n.set_attr("style", "display:inline");
        if (o.locked) n.set_attr("sodipodi:insensitive", "true");
        return n;
    } else if (o.type == "text") {
        n.name = "text";
        n.set_attr("x", fmt_num(o.x));
        n.set_attr("y", fmt_num(o.y));
        n.set_attr("font-size", fmt_num(o.font_size));
        n.set_attr("font-family", o.font_family);
        n.text = o.text;
        XmlNode t;
        t.is_text = true;
        t.text = o.text;
        n.children.push_back(t);
    } else {
        n.name = "path";
        n.set_attr("d", o.d);
    }
    n.set_attr("id", o.id);
    std::string css = style_to_css(o.style);
    if (!o.visible) css = "display:none;" + css;
    else if (o.display_inline) css = "display:inline;" + css;
    n.set_attr("style", css);
    std::string tf = affine_to_svg(o.transform);
    if (!tf.empty()) n.set_attr("transform", tf);
    if (o.locked) n.set_attr("sodipodi:insensitive", "true");
    for (auto const &kv : o.extra) {
        if (!n.has_attr(kv.first)) n.set_attr(kv.first, kv.second);
    }
    return n;
}

void Engine::rebuild_svg()
{
    ensure_layer();
    XmlNode svg;
    svg.name = "svg";
    svg.set_attr("xmlns", "http://www.w3.org/2000/svg");
    svg.set_attr("xmlns:inkscape", "http://www.inkscape.org/namespaces/inkscape");
    svg.set_attr("xmlns:sodipodi", "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd");
    svg.set_attr("xmlns:xlink", "http://www.w3.org/1999/xlink");
    svg.set_attr("width", fmt_num(doc.width));
    svg.set_attr("height", fmt_num(doc.height));
    if (!doc.view_box.empty()) svg.set_attr("viewBox", doc.view_box);
    else svg.set_attr("viewBox", "0 0 " + fmt_num(doc.width) + " " + fmt_num(doc.height));
    svg.set_attr("inkscape:version", "1.5-web");
    for (auto const &kv : doc.svg_attrs) {
        if (!svg.has_attr(kv.first)) svg.set_attr(kv.first, kv.second);
    }
    auto append_xml = [&](std::string const &xml) {
        if (xml.empty()) return;
        XmlNode node;
        std::string err;
        if (xml_parse(xml, node, err)) svg.children.push_back(node);
    };
    append_xml(doc.namedview_xml.empty() ? default_namedview() : doc.namedview_xml);
    append_xml(doc.defs_xml.empty() ? default_defs() : doc.defs_xml);
    for (auto const &p : doc.preserved) svg.children.push_back(p);
    for (auto const &layer : doc.layers) svg.children.push_back(save_object(layer));
    svg_cache = xml_serialize_document(svg);
}

static void json_object(std::ostringstream &os, Object const &o, Engine *engine = nullptr)
{
    Style style = o.style;
    std::string path_d = object_path_d(o);
    if (o.type == "use" && engine) {
        std::string href = o.extra.count("xlink:href") ? o.extra.at("xlink:href") : "";
        if (!href.empty() && href[0] == '#') href = href.substr(1);
        if (auto *ref = engine->find(href)) {
            style = ref->style;
            path_d = object_path_d(*ref);
        }
    }
    os << "{\"id\":\"" << json_escape(o.id) << "\",\"type\":\"" << json_escape(o.type)
       << "\",\"label\":\"" << json_escape(o.label) << "\",\"visible\":" << (o.visible ? "true" : "false")
       << ",\"fill\":\"" << json_escape(style.fill) << "\",\"stroke\":\"" << json_escape(style.stroke)
       << "\",\"strokeWidth\":" << fmt_num(style.stroke_width) << ",\"opacity\":" << fmt_num(style.opacity)
       << ",\"transform\":\"" << json_escape(affine_to_svg(o.transform)) << "\""
       << ",\"d\":\"" << json_escape(path_d) << "\""
       << ",\"x\":" << fmt_num(o.x) << ",\"y\":" << fmt_num(o.y)
       << ",\"w\":" << fmt_num(o.w) << ",\"h\":" << fmt_num(o.h)
       << ",\"cx\":" << fmt_num(o.cx) << ",\"cy\":" << fmt_num(o.cy)
       << ",\"rx\":" << fmt_num(o.rx) << ",\"ry\":" << fmt_num(o.ry)
       << ",\"text\":\"" << json_escape(o.text) << "\",\"fontSize\":" << fmt_num(o.font_size)
       << ",\"fontFamily\":\"" << json_escape(o.font_family) << "\""
       << ",\"locked\":" << (o.locked ? "true" : "false")
       << ",\"sides\":" << o.sides << ",\"r1\":" << fmt_num(o.r1) << ",\"r2\":" << fmt_num(o.r2)
       << ",\"raw\":\"" << json_escape(o.raw_xml) << "\",\"children\":[";
    for (size_t i = 0; i < o.children.size(); ++i) {
        if (i) os << ",";
        json_object(os, o.children[i], engine);
    }
    os << "]}";
}

void Engine::rebuild_json()
{
    ensure_layer();
    std::ostringstream os;
    os << "{\"width\":" << fmt_num(doc.width) << ",\"height\":" << fmt_num(doc.height)
       << ",\"revision\":" << revision
       << ",\"namedview\":\"" << json_escape(doc.namedview_xml) << "\""
       << ",\"defs\":\"" << json_escape(doc.defs_xml) << "\""
       << ",\"currentLayer\":\"" << json_escape(doc.current_layer) << "\",\"canUndo\":"
       << (!undo_stack.empty() ? "true" : "false") << ",\"canRedo\":" << (!redo_stack.empty() ? "true" : "false")
       << ",\"selection\":[";
    for (size_t i = 0; i < doc.selection.size(); ++i) {
        if (i) os << ",";
        os << "\"" << json_escape(doc.selection[i]) << "\"";
    }
    os << "],\"layers\":[";
    for (size_t i = 0; i < doc.layers.size(); ++i) {
        if (i) os << ",";
        json_object(os, doc.layers[i], this);
    }
    os << "]}";
    json_cache = os.str();
}

void Engine::mark_dirty(const std::string &id)
{
    if (!id.empty()) dirty_ids.insert(id);
    spatial_dirty = true;
}

void Engine::mark_all_dirty()
{
    full_dirty = true;
    dirty_ids.clear();
    spatial_dirty = true;
    revision++;
}

bool Engine::object_bbox(Object const &o, Geom::Affine const &world, double &x0, double &y0, double &x1, double &y1) const
{
    Geom::OptRect bounds;
    if (o.type == "text") {
        double w = std::max(8.0, static_cast<double>(o.text.size()) * o.font_size * 0.6);
        bounds = Geom::Rect(Geom::Point(o.x, o.y - o.font_size), Geom::Point(o.x + w, o.y + o.font_size * 0.3));
    } else if (o.type == "raw") {
        bounds = Geom::Rect(Geom::Point(0, 0), Geom::Point(doc.width, doc.height));
    } else {
        std::string d = object_path_d(o);
        Geom::PathVector pv = parse_path(d);
        if (pv.empty()) return false;
        bounds = pv.boundsFast();
        if (!bounds) bounds = pv.boundsExact();
    }
    if (!bounds) return false;
    Geom::Rect r = *bounds * world;
    x0 = r.left();
    y0 = r.top();
    x1 = r.right();
    y1 = r.bottom();
    double pad = std::max(1.0, o.style.stroke_width);
    x0 -= pad;
    y0 -= pad;
    x1 += pad;
    y1 += pad;
    return true;
}

void Engine::rebuild_spatial()
{
    spatial.clear();
    z_order.clear();
    int z = 0;
    std::function<void(std::vector<Object> const &, Geom::Affine, bool)> walk =
        [&](std::vector<Object> const &objs, Geom::Affine parent, bool visible) {
            for (auto const &o : objs) {
                Geom::Affine world = o.transform * parent;
                bool vis = visible && o.visible;
                z_order[o.id] = z++;
                if (o.type == "layer" || o.type == "group") {
                    walk(o.children, world, vis);
                    continue;
                }
                if (!vis) continue;
                SpatialItem item;
                item.id = o.id;
                item.z = z_order[o.id];
                if (!object_bbox(o, world, item.x0, item.y0, item.x1, item.y1)) continue;
                spatial.push_back(item);
            }
        };
    walk(doc.layers, Geom::Affine::identity(), true);
    spatial_dirty = false;
}

Geom::Affine Engine::world_transform(const std::string &id) const
{
    std::function<bool(std::vector<Object> const &, Geom::Affine, Geom::Affine &)> walk =
        [&](std::vector<Object> const &objs, Geom::Affine parent, Geom::Affine &out) {
            for (auto const &o : objs) {
                Geom::Affine here = o.transform * parent;
                if (o.id == id) {
                    out = here;
                    return true;
                }
                if (walk(o.children, here, out)) return true;
            }
            return false;
        };
    Geom::Affine out = Geom::Affine::identity();
    walk(doc.layers, Geom::Affine::identity(), out);
    return out;
}

extern "C" {

void *ink_engine_create(void)
{
    auto *e = new Engine();
    ink_engine_new_document(e, 800, 600);
    return e;
}

void ink_engine_destroy(void *engine)
{
    delete static_cast<Engine *>(engine);
}

int ink_engine_new_document(void *engine, double width, double height)
{
    auto *e = static_cast<Engine *>(engine);
    e->doc = Document();
    e->doc.width = width > 0 ? width : 800;
    e->doc.height = height > 0 ? height : 600;
    e->doc.namedview_xml = default_namedview();
    e->doc.defs_xml = default_defs();
    e->undo_stack.clear();
    e->redo_stack.clear();
    e->ensure_layer();
    e->error.clear();
    e->mark_all_dirty();
    return 1;
}

int ink_engine_load_svg(void *engine, const char *svg)
{
    auto *e = static_cast<Engine *>(engine);
    XmlNode root;
    std::string err;
    if (!svg || !xml_parse(svg, root, err)) {
        e->error = err.empty() ? "could not parse SVG" : err;
        return 0;
    }
    if (local_name(root.name) != "svg") {
        e->error = "root element is not svg";
        return 0;
    }
    e->doc = Document();
    e->doc.width = parse_double(root.attr("width"), 800);
    e->doc.height = parse_double(root.attr("height"), 600);
    e->doc.view_box = root.attr("viewBox");
    if ((root.attr("width").find('%') != std::string::npos || e->doc.width <= 0) && !e->doc.view_box.empty()) {
        std::stringstream ss(e->doc.view_box);
        double x, y, w, h;
        if (ss >> x >> y >> w >> h) {
            e->doc.width = w;
            e->doc.height = h;
        }
    }
    for (auto const &kv : root.attrs) e->doc.svg_attrs.push_back(kv);

    std::vector<Object> loose;
    for (auto const &child : root.children) {
        if (child.is_comment || child.is_text) continue;
        std::string tag = local_name(child.name);
        if (tag == "defs") {
            e->doc.defs_xml = xml_serialize(child);
            continue;
        }
        if (tag == "namedview" || child.name.find("sodipodi:namedview") != std::string::npos) {
            e->doc.namedview_xml = xml_serialize(child);
            continue;
        }
        if (tag == "metadata" || tag == "title" || tag == "desc") {
            e->doc.preserved.push_back(child);
            continue;
        }
        Object o = e->load_object(child);
        if (o.type == "layer") e->doc.layers.push_back(std::move(o));
        else loose.push_back(std::move(o));
    }
    if (!loose.empty()) {
        Object layer;
        layer.id = e->new_id("layer");
        layer.type = "layer";
        layer.label = "Layer 1";
        layer.children = std::move(loose);
        e->doc.layers.insert(e->doc.layers.begin(), std::move(layer));
    }
    e->ensure_layer();
    if (e->doc.namedview_xml.empty()) e->doc.namedview_xml = default_namedview();
    if (e->doc.defs_xml.empty()) e->doc.defs_xml = default_defs();
    e->error.clear();
    e->mark_all_dirty();
    return 1;
}

const char *ink_engine_save_svg(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    e->rebuild_svg();
    return e->svg_cache.c_str();
}

const char *ink_engine_state_json(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    e->rebuild_json();
    return e->json_cache.c_str();
}

const char *ink_engine_last_error(void *engine)
{
    return static_cast<Engine *>(engine)->error.c_str();
}

static const char *remember_id(Engine *e, const std::string &id)
{
    e->id_cache = id;
    return e->id_cache.c_str();
}

static void apply_default_style(Object &o)
{
    o.style.fill = "#4f8cc9";
    o.style.stroke = "#1b1b1b";
    o.style.stroke_width = 1.5;
}

const char *ink_engine_add_rect(void *engine, double x, double y, double w, double h)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object o;
    o.id = e->new_id("rect");
    o.type = "rect";
    o.x = std::min(x, x + w);
    o.y = std::min(y, y + h);
    o.w = std::abs(w);
    o.h = std::abs(h);
    apply_default_style(o);
    e->current_layer()->children.push_back(o);
    e->doc.selection = {o.id};
    e->end_change();
    return remember_id(e, o.id);
}

const char *ink_engine_add_ellipse(void *engine, double cx, double cy, double rx, double ry)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object o;
    o.id = e->new_id("ellipse");
    o.type = "ellipse";
    o.cx = cx;
    o.cy = cy;
    o.rx = std::abs(rx);
    o.ry = std::abs(ry);
    apply_default_style(o);
    e->current_layer()->children.push_back(o);
    e->doc.selection = {o.id};
    e->end_change();
    return remember_id(e, o.id);
}

const char *ink_engine_add_star(void *engine, double cx, double cy, double r1, double r2, int sides)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object o;
    o.id = e->new_id("star");
    o.type = "star";
    o.cx = cx;
    o.cy = cy;
    o.r1 = std::abs(r1);
    o.r2 = std::abs(r2);
    o.sides = std::max(3, sides);
    apply_default_style(o);
    e->current_layer()->children.push_back(o);
    e->doc.selection = {o.id};
    e->end_change();
    return remember_id(e, o.id);
}

const char *ink_engine_add_polygon(void *engine, double cx, double cy, double r, int sides)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object o;
    o.id = e->new_id("polygon");
    o.type = "polygon";
    o.cx = cx;
    o.cy = cy;
    o.r1 = std::abs(r);
    o.r2 = o.r1;
    o.sides = std::max(3, sides);
    apply_default_style(o);
    e->current_layer()->children.push_back(o);
    e->doc.selection = {o.id};
    e->end_change();
    return remember_id(e, o.id);
}

const char *ink_engine_add_path(void *engine, const char *d)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object o;
    o.id = e->new_id("path");
    o.type = "path";
    o.d = d ? d : "";
    apply_default_style(o);
    o.style.fill = "none";
    e->current_layer()->children.push_back(o);
    e->doc.selection = {o.id};
    e->end_change();
    return remember_id(e, o.id);
}

const char *ink_engine_add_text(void *engine, double x, double y, const char *text)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object o;
    o.id = e->new_id("text");
    o.type = "text";
    o.x = x;
    o.y = y;
    o.text = text ? text : "Text";
    apply_default_style(o);
    o.style.stroke = "none";
    o.style.fill = "#1b1b1b";
    e->current_layer()->children.push_back(o);
    e->doc.selection = {o.id};
    e->end_change();
    return remember_id(e, o.id);
}

int ink_engine_select(void *engine, const char *ids_csv, int additive)
{
    auto *e = static_cast<Engine *>(engine);
    if (!additive) e->doc.selection.clear();
    if (!ids_csv) return 1;
    std::stringstream ss(ids_csv);
    std::string id;
    while (std::getline(ss, id, ',')) {
        if (id.empty()) continue;
        if (std::find(e->doc.selection.begin(), e->doc.selection.end(), id) == e->doc.selection.end()) {
            e->doc.selection.push_back(id);
        }
    }
    return 1;
}

int ink_engine_clear_selection(void *engine)
{
    static_cast<Engine *>(engine)->doc.selection.clear();
    return 1;
}

int ink_engine_delete_selection(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->doc.selection.empty()) return 0;
    e->push_undo();
    for (auto const &id : e->doc.selection) remove_in(e->doc.layers, id);
    e->doc.selection.clear();
    e->ensure_layer();
    e->end_change();
    return 1;
}

int ink_engine_translate_selection(void *engine, double dx, double dy)
{
    auto *e = static_cast<Engine *>(engine);
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) {
            o->transform = o->transform * Geom::Translate(dx, dy);
            e->mark_dirty(id);
        }
    }
    e->revision++;
    return 1;
}

int ink_engine_scale_selection(void *engine, double sx, double sy, double ox, double oy)
{
    auto *e = static_cast<Engine *>(engine);
    if (std::abs(sx) < 1e-6) sx = 1e-6;
    if (std::abs(sy) < 1e-6) sy = 1e-6;
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) {
            o->transform = o->transform * Geom::Translate(-ox, -oy) * Geom::Scale(sx, sy) * Geom::Translate(ox, oy);
            e->mark_dirty(id);
        }
    }
    e->revision++;
    return 1;
}

int ink_engine_rotate_selection(void *engine, double degrees, double ox, double oy)
{
    auto *e = static_cast<Engine *>(engine);
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) {
            o->transform = o->transform * Geom::Translate(-ox, -oy) * Geom::Rotate(degrees * PI / 180.0) *
                           Geom::Translate(ox, oy);
            e->mark_dirty(id);
        }
    }
    e->revision++;
    return 1;
}

int ink_engine_set_fill(void *engine, const char *fill)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) o->style.fill = fill ? fill : "none";
    }
    e->end_change();
    return 1;
}

int ink_engine_set_stroke(void *engine, const char *stroke)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) o->style.stroke = stroke ? stroke : "none";
    }
    e->end_change();
    return 1;
}

int ink_engine_set_stroke_width(void *engine, double width)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) o->style.stroke_width = std::max(0.0, width);
    }
    e->end_change();
    return 1;
}

int ink_engine_set_opacity(void *engine, double opacity)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) o->style.opacity = std::clamp(opacity, 0.0, 1.0);
    }
    e->end_change();
    return 1;
}

int ink_engine_set_text(void *engine, const char *text)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id); o && o->type == "text") o->text = text ? text : "";
    }
    e->end_change();
    return 1;
}

static void convert_object_to_path(Object &o)
{
    if (o.type == "path" || o.type == "layer" || o.type == "group" || o.type == "raw" || o.type == "text") return;
    if (o.type == "rect" && o.rx <= 0 && o.ry <= 0) o.d = rect_path_inkscape(o.x, o.y, o.w, o.h);
    else o.d = object_path_d(o);
    o.type = "path";
}

int ink_engine_convert_to_path(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    for (auto const &id : e->doc.selection) {
        if (auto *o = e->find(id)) convert_object_to_path(*o);
    }
    e->end_change();
    return 1;
}

int ink_engine_boolean(void *engine, const char *op)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->doc.selection.size() < 2) {
        e->error = "select at least two objects";
        return 0;
    }
    BooleanOp bop = bool_op_union;
    std::string name = op ? op : "union";
    if (name == "difference") bop = bool_op_diff;
    else if (name == "intersection") bop = bool_op_inters;
    else if (name == "union") bop = bool_op_union;
    else if (name == "exclusion") bop = bool_op_symdiff;
    else if (name == "cut") bop = bool_op_slice;
    else if (name == "division") bop = bool_op_cut;
    else {
        e->error = "unknown boolean operation";
        return 0;
    }

    struct Item {
        std::string id;
        int order;
        Object *obj;
    };
    std::vector<Item> items;
    int order = 0;
    std::function<void(std::vector<Object> &)> walk = [&](std::vector<Object> &objs) {
        for (auto &o : objs) {
            if (std::find(e->doc.selection.begin(), e->doc.selection.end(), o.id) != e->doc.selection.end()) {
                items.push_back({o.id, order, &o});
            }
            ++order;
            walk(o.children);
        }
    };
    walk(e->doc.layers);
    if (items.size() < 2) {
        e->error = "boolean operations need path-like objects";
        return 0;
    }
    std::sort(items.begin(), items.end(), [](Item const &a, Item const &b) { return a.order < b.order; });

    auto world_pv = [&](Object &o) {
        convert_object_to_path(o);
        Geom::PathVector pv = curves_to_cubics(parse_path(object_path_d(o)));
        pv *= e->world_transform(o.id);
        return pv;
    };

    e->push_undo();
    if (bop == bool_op_cut || bop == bool_op_slice) {
        if (items.size() != 2) {
            e->error = "select exactly two objects";
            e->restore_capture(e->group_before);
            return 0;
        }
        Object &bottom = *items.front().obj;
        Object &top = *items.back().obj;
        Geom::PathVector path_bottom = world_pv(bottom);
        Geom::PathVector path_top = world_pv(top);
        FillRule fill_bottom = bottom.style.fill_rule == "evenodd" ? fill_oddEven : fill_nonZero;

        std::vector<Geom::PathVectorTime> cuts_bottom, cuts_top;
        distribute_intersection_times(cuts_top, cuts_bottom, path_top.intersect(path_bottom));
        distribute_intersection_times(cuts_bottom, cuts_bottom, path_bottom.intersectSelf());
        distribute_intersection_times(cuts_top, cuts_top, path_top.intersectSelf());
        sort_and_clean_intersection_times(cuts_bottom);
        sort_and_clean_intersection_times(cuts_top);

        Path liv_bottom, liv_top, result;
        liv_bottom.LoadPathVector(path_bottom, cuts_bottom);
        liv_top.LoadPathVector(path_top, cuts_top);
        liv_bottom.ConvertWithBackData(RELATIVE_THRESHOLD, true);
        liv_top.ConvertWithBackData(RELATIVE_THRESHOLD, true);

        int nest_count = 0;
        int *nesting = nullptr;
        int *conts = nullptr;
        try {
            if (bop == bool_op_cut) {
                Shape shape_a, shape_b, shape;
                liv_bottom.Fill(&shape, 0);
                shape_a.ConvertToShape(&shape, fill_bottom);
                liv_top.Fill(&shape, 1, false, is_line(liv_top), false);
                shape_b.ConvertToShape(&shape, fill_justDont);
                shape.Booleen(&shape_b, &shape_a, bool_op_cut, 1);
                Path *sources[2] = {&liv_bottom, &liv_top};
                shape.ConvertToFormeNested(&result, 2, sources, nest_count, nesting, conts, true);
            } else {
                Shape shape_a, shape;
                liv_bottom.Fill(&shape_a, 0, false, false, false);
                liv_top.Fill(&shape_a, 1, true, false, false);
                shape.ConvertToShape(&shape_a, fill_justDont);
                std::vector<Path::cut_position> to_cut;
                if (shape.hasBackData()) {
                    for (int i = 0; i < shape.numberOfPoints(); ++i) {
                        if (shape.getPoint(i).totalDegree() <= 2) continue;
                        int edge = shape.getPoint(i).incidentEdge[FIRST];
                        int from_source = 0, from_cut = 0, piece = -1;
                        float t = 0;
                        while (edge >= 0 && edge < shape.numberOfEdges()) {
                            if (shape.ebData[edge].pathID == 0) {
                                piece = shape.ebData[edge].pieceID;
                                t = shape.getEdge(edge).st == i ? shape.ebData[edge].tSt : shape.ebData[edge].tEn;
                                from_source++;
                            }
                            if (shape.ebData[edge].pathID == 1) from_cut++;
                            edge = shape.NextAt(i, edge);
                        }
                        if (from_source > 0 && from_cut > 0) to_cut.push_back({piece, t});
                    }
                }
                result.Copy(&liv_bottom);
                result.ConvertPositionsToMoveTo(static_cast<int>(to_cut.size()), to_cut.data());
            }
        } catch (...) {
            free(nesting);
            free(conts);
            e->error = "boolean operation failed";
            e->restore_capture(e->group_before);
            return 0;
        }

        int piece_count = 0;
        Path **pieces = (bop == bool_op_slice)
            ? result.SubPaths(piece_count, false)
            : result.SubPathsWithNesting(piece_count, true, nest_count, nesting, conts);
        free(nesting);
        free(conts);
        if (!pieces || piece_count < 1) {
            e->error = "boolean operation produced no path";
            e->restore_capture(e->group_before);
            return 0;
        }

        Style style = bottom.style;
        if (bop == bool_op_slice) style.fill = "none";
        std::string keep_id = items.front().id;
        auto *list = parent_list(e->doc.layers, keep_id);
        int insert_at = list ? index_of(*list, keep_id) : -1;
        for (auto const &item : items) remove_in(e->doc.layers, item.id);
        if (!list) list = &e->current_layer()->children;
        if (insert_at < 0 || insert_at > static_cast<int>(list->size())) insert_at = static_cast<int>(list->size());

        std::vector<std::string> created;
        // Inkscape inserts each piece at the original position, so the last piece keeps the source id
        // and ends up first in the drawing.
        for (int i = 0; i < piece_count; ++i) {
            Object out;
            out.id = (i + 1 == piece_count) ? keep_id : e->new_id("path");
            out.type = "path";
            out.d = desktop_svg_path(pieces[i]->svg_dump_path());
            out.style = style;
            list->insert(list->begin() + insert_at, out);
            created.push_back(out.id);
            delete pieces[i];
        }
        free(pieces);
        e->doc.selection = created;
        e->error.clear();
        e->end_change();
        return 1;
    }

    // Inkscape Difference subtracts the top object from the bottom object.
    // Livarot's difference is ordered the other way, so start from the top for that op.
    size_t start = (bop == bool_op_diff) ? items.size() - 1 : 0;
    Geom::PathVector acc = world_pv(*items[start].obj);
    FillRule fr = items[start].obj->style.fill_rule == "evenodd" ? fill_oddEven : fill_nonZero;
    if (bop == bool_op_diff) {
        for (size_t i = items.size() - 1; i-- > 0;) {
            Geom::PathVector next = world_pv(*items[i].obj);
            FillRule frb = items[i].obj->style.fill_rule == "evenodd" ? fill_oddEven : fill_nonZero;
            try {
                acc = sp_pathvector_boolop(acc, next, bop, fr, frb);
            } catch (std::exception const &ex) {
                e->error = std::string("boolean operation failed: ") + ex.what();
                e->restore_capture(e->group_before);
                return 0;
            } catch (...) {
                e->error = "boolean operation failed";
                e->restore_capture(e->group_before);
                return 0;
            }
        }
    } else for (size_t i = 1; i < items.size(); ++i) {
        Geom::PathVector next = world_pv(*items[i].obj);
        FillRule frb = items[i].obj->style.fill_rule == "evenodd" ? fill_oddEven : fill_nonZero;
        try {
            acc = sp_pathvector_boolop(acc, next, bop, fr, frb);
        } catch (std::exception const &ex) {
            e->error = std::string("boolean operation failed: ") + ex.what();
            e->restore_capture(e->group_before);
            return 0;
        } catch (...) {
            e->error = "boolean operation failed";
            e->restore_capture(e->group_before);
            return 0;
        }
    }

    // Inkscape keeps the bottom object's id and style, and writes absolute line commands.
    Style style = items.front().obj->style;
    if (bop == bool_op_cut) style.fill = "none";
    std::string keep_id = items.front().id;
    auto *list = parent_list(e->doc.layers, keep_id);
    int insert_at = list ? index_of(*list, keep_id) : -1;
    for (auto const &item : items) remove_in(e->doc.layers, item.id);
    if (!list) list = &e->current_layer()->children;
    if (insert_at < 0 || insert_at > static_cast<int>(list->size())) insert_at = static_cast<int>(list->size());

    auto emit_path = [&](std::string const &id, Geom::PathVector const &pv, Style const &st) {
        Object result;
        result.id = id;
        result.type = "path";
        result.d = write_path_inkscape_bool(pv);
        result.style = st;
        list->insert(list->begin() + insert_at, result);
        insert_at++;
        return result.id;
    };

    std::vector<std::string> created;
    if ((bop == bool_op_slice || bop == bool_op_cut) && acc.size() > 1) {
        bool first = true;
        for (auto const &path : acc) {
            Geom::PathVector one;
            one.push_back(path);
            std::string id = first ? keep_id : e->new_id("path");
            first = false;
            created.push_back(emit_path(id, one, style));
        }
    } else {
        created.push_back(emit_path(keep_id, acc, style));
    }
    e->doc.selection = created;
    e->error.clear();
    e->end_change();
    return 1;
}

const char *ink_engine_nodes_json(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    std::ostringstream os;
    os << "[";
    if (e->doc.selection.size() == 1) {
        Object *o = e->find(e->doc.selection.front());
        if (o) {
            convert_object_to_path(*o);
            o->d = write_path(curves_to_cubics(parse_path(o->d)));
            auto nodes = path_to_nodes(o->d);
            Geom::Affine t = e->world_transform(o->id);
            for (size_t i = 0; i < nodes.size(); ++i) {
                auto n = nodes[i];
                Geom::Point p = Geom::Point(n.x, n.y) * t;
                if (i) os << ",";
                os << "{\"i\":" << i << ",\"type\":\"" << n.type << "\",\"x\":" << fmt_num(p[0]) << ",\"y\":" << fmt_num(p[1]);
                if (n.type == 'C' || n.type == 'Q') {
                    Geom::Point h1 = Geom::Point(n.x1, n.y1) * t;
                    os << ",\"x1\":" << fmt_num(h1[0]) << ",\"y1\":" << fmt_num(h1[1]);
                }
                if (n.type == 'C') {
                    Geom::Point h2 = Geom::Point(n.x2, n.y2) * t;
                    os << ",\"x2\":" << fmt_num(h2[0]) << ",\"y2\":" << fmt_num(h2[1]);
                }
                os << "}";
            }
        }
    }
    os << "]";
    e->nodes_cache = os.str();
    return e->nodes_cache.c_str();
}

static bool world_to_local(Engine *e, Object *o, double x, double y, double &lx, double &ly)
{
    Geom::Affine t = e->world_transform(o->id);
    try {
        Geom::Affine inv = t.inverse();
        Geom::Point p = Geom::Point(x, y) * inv;
        lx = p[0];
        ly = p[1];
        return true;
    } catch (...) {
        return false;
    }
}

int ink_engine_move_node(void *engine, int node_index, double x, double y)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->doc.selection.size() != 1) return 0;
    Object *o = e->find(e->doc.selection.front());
    if (!o) return 0;
    convert_object_to_path(*o);
    auto nodes = path_to_nodes(o->d);
    if (node_index < 0 || node_index >= static_cast<int>(nodes.size())) return 0;
    double lx, ly;
    if (!world_to_local(e, o, x, y, lx, ly)) return 0;
    double dx = lx - nodes[node_index].x;
    double dy = ly - nodes[node_index].y;
    nodes[node_index].x = lx;
    nodes[node_index].y = ly;
    if (nodes[node_index].type == 'C' || nodes[node_index].type == 'Q') {
        nodes[node_index].x2 += dx;
        nodes[node_index].y2 += dy;
    }
    if (node_index + 1 < static_cast<int>(nodes.size()) &&
        (nodes[node_index + 1].type == 'C' || nodes[node_index + 1].type == 'Q')) {
        nodes[node_index + 1].x1 += dx;
        nodes[node_index + 1].y1 += dy;
    }
    o->d = nodes_to_path(nodes);
    o->type = "path";
    e->mark_dirty(o->id);
    e->revision++;
    return 1;
}

int ink_engine_move_handle(void *engine, int node_index, int handle, double x, double y)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->doc.selection.size() != 1) return 0;
    Object *o = e->find(e->doc.selection.front());
    if (!o) return 0;
    convert_object_to_path(*o);
    auto nodes = path_to_nodes(o->d);
    double lx, ly;
    if (!world_to_local(e, o, x, y, lx, ly)) return 0;
    if (handle == 1) {
        if (node_index + 1 >= static_cast<int>(nodes.size())) return 0;
        nodes[node_index + 1].x1 = lx;
        nodes[node_index + 1].y1 = ly;
    } else {
        if (node_index < 0 || node_index >= static_cast<int>(nodes.size())) return 0;
        nodes[node_index].x2 = lx;
        nodes[node_index].y2 = ly;
    }
    o->d = nodes_to_path(nodes);
    e->mark_dirty(o->id);
    e->revision++;
    return 1;
}

static int reorder(Engine *e, int mode)
{
    if (e->doc.selection.size() != 1) return 0;
    std::string id = e->doc.selection.front();
    auto *list = parent_list(e->doc.layers, id);
    if (!list) return 0;
    int idx = index_of(*list, id);
    if (idx < 0) return 0;
    e->push_undo();
    Object obj = (*list)[idx];
    list->erase(list->begin() + idx);
    int dest = idx;
    if (mode == 1) dest = std::min(idx + 1, static_cast<int>(list->size()));
    else if (mode == -1) dest = std::max(idx - 1, 0);
    else if (mode == 2) dest = static_cast<int>(list->size());
    else if (mode == -2) dest = 0;
    list->insert(list->begin() + dest, obj);
    e->end_change();
    return 1;
}

int ink_engine_raise(void *engine) { return reorder(static_cast<Engine *>(engine), 1); }
int ink_engine_lower(void *engine) { return reorder(static_cast<Engine *>(engine), -1); }
int ink_engine_raise_to_front(void *engine) { return reorder(static_cast<Engine *>(engine), 2); }
int ink_engine_lower_to_back(void *engine) { return reorder(static_cast<Engine *>(engine), -2); }

const char *ink_engine_add_layer(void *engine, const char *label)
{
    auto *e = static_cast<Engine *>(engine);
    e->push_undo();
    Object layer;
    layer.id = e->new_id("layer");
    layer.type = "layer";
    layer.label = (label && *label) ? label : ("Layer " + std::to_string(e->doc.layers.size() + 1));
    e->doc.layers.push_back(layer);
    e->doc.current_layer = layer.id;
    e->end_change();
    return remember_id(e, layer.id);
}

int ink_engine_set_current_layer(void *engine, const char *id)
{
    auto *e = static_cast<Engine *>(engine);
    if (!id || !e->find(id)) return 0;
    e->doc.current_layer = id;
    return 1;
}

int ink_engine_rename_layer(void *engine, const char *id, const char *label)
{
    auto *e = static_cast<Engine *>(engine);
    Object *o = id ? e->find(id) : nullptr;
    if (!o || o->type != "layer") return 0;
    e->push_undo();
    o->label = label ? label : o->label;
    e->end_change();
    return 1;
}

int ink_engine_delete_layer(void *engine, const char *id)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->doc.layers.size() <= 1) return 0;
    e->push_undo();
    remove_in(e->doc.layers, id ? id : "");
    e->ensure_layer();
    e->end_change();
    return 1;
}

int ink_engine_toggle_layer_visibility(void *engine, const char *id)
{
    auto *e = static_cast<Engine *>(engine);
    Object *o = id ? e->find(id) : nullptr;
    if (!o) return 0;
    e->push_undo();
    if (o->visible) {
        o->visible = false;
        o->display_inline = false;
    } else {
        o->visible = true;
        o->display_inline = true;
    }
    e->end_change();
    return 1;
}

int ink_engine_undo(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->undo_stack.empty()) return 0;
    UndoEntry entry = e->undo_stack.back();
    e->undo_stack.pop_back();
    e->apply_entry(entry, false);
    e->redo_stack.push_back(std::move(entry));
    return 1;
}

int ink_engine_redo(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->redo_stack.empty()) return 0;
    UndoEntry entry = e->redo_stack.back();
    e->redo_stack.pop_back();
    e->apply_entry(entry, true);
    e->undo_stack.push_back(std::move(entry));
    return 1;
}

int ink_engine_begin_undo_group(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    if (!e->undo_group) {
        e->undo_group = true;
        e->group_before = e->capture_entry();
    }
    return 1;
}

int ink_engine_end_undo_group(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->undo_group) {
        e->undo_group = false;
        e->commit_undo();
    }
    return 1;
}

int ink_engine_revision(void *engine)
{
    return static_cast<Engine *>(engine)->revision;
}

const char *ink_engine_hit_test(void *engine, double x, double y)
{
    auto *e = static_cast<Engine *>(engine);
    if (e->spatial_dirty) e->rebuild_spatial();
    e->hit_cache.clear();
    int best_z = -1;
    for (auto const &item : e->spatial) {
        if (x < item.x0 || y < item.y0 || x > item.x1 || y > item.y1) continue;
        if (item.z >= best_z) {
            best_z = item.z;
            e->hit_cache = item.id;
        }
    }
    return e->hit_cache.c_str();
}

static int undo_entry_bytes(UndoEntry const &entry)
{
    int n = static_cast<int>(entry.before.size() + entry.after.size()) * 128;
    for (auto const &item : entry.before) n += static_cast<int>(item.object.d.size() + item.object.raw_xml.size());
    for (auto const &item : entry.after) n += static_cast<int>(item.object.d.size() + item.object.raw_xml.size());
    if (entry.replace_document) n += 1024;
    return n;
}

int ink_engine_undo_depth(void *engine)
{
    return static_cast<int>(static_cast<Engine *>(engine)->undo_stack.size());
}

int ink_engine_undo_bytes(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    int n = 0;
    for (auto const &entry : e->undo_stack) n += undo_entry_bytes(entry);
    return n;
}

const char *ink_engine_changes_json(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    e->ensure_layer();
    std::ostringstream os;
    os << "{\"revision\":" << e->revision << ",\"full\":" << (e->full_dirty ? "true" : "false")
       << ",\"width\":" << fmt_num(e->doc.width) << ",\"height\":" << fmt_num(e->doc.height)
       << ",\"namedview\":\"" << json_escape(e->doc.namedview_xml) << "\""
       << ",\"defs\":\"" << json_escape(e->doc.defs_xml) << "\""
       << ",\"currentLayer\":\"" << json_escape(e->doc.current_layer) << "\",\"canUndo\":"
       << (!e->undo_stack.empty() ? "true" : "false") << ",\"canRedo\":" << (!e->redo_stack.empty() ? "true" : "false")
       << ",\"selection\":[";
    for (size_t i = 0; i < e->doc.selection.size(); ++i) {
        if (i) os << ",";
        os << "\"" << json_escape(e->doc.selection[i]) << "\"";
    }
    os << "],\"dirty\":[";
    if (e->full_dirty) {
        for (size_t i = 0; i < e->doc.layers.size(); ++i) {
            if (i) os << ",";
            json_object(os, e->doc.layers[i], e);
        }
        os << "],\"layers\":[";
        for (size_t i = 0; i < e->doc.layers.size(); ++i) {
            if (i) os << ",";
            json_object(os, e->doc.layers[i], e);
        }
    } else {
        bool first = true;
        for (auto const &id : e->dirty_ids) {
            Object *o = e->find(id);
            if (!o) continue;
            if (!first) os << ",";
            first = false;
            json_object(os, *o, e);
        }
        os << "],\"removed\":[";
        first = true;
        for (auto const &id : e->dirty_ids) {
            if (e->find(id)) continue;
            if (!first) os << ",";
            first = false;
            os << "\"" << json_escape(id) << "\"";
        }
    }
    os << "]}";
    e->full_dirty = false;
    e->dirty_ids.clear();
    e->changes_cache = os.str();
    return e->changes_cache.c_str();
}

static void push_document_undo(Engine *e, Document const &before)
{
    UndoEntry entry;
    entry.replace_document = true;
    entry.document = before;
    entry.document_after = e->doc;
    e->undo_stack.push_back(std::move(entry));
    if (e->undo_stack.size() > 80) e->undo_stack.erase(e->undo_stack.begin());
    e->redo_stack.clear();
    e->mark_all_dirty();
}

static Object clone_tree(Engine *e, Object const &src)
{
    Object o = src;
    o.id = e->new_id(src.type.empty() ? "obj" : src.type);
    o.children.clear();
    for (auto const &c : src.children) o.children.push_back(clone_tree(e, c));
    return o;
}

static void collect_drawables(std::vector<Object> const &objs, std::vector<Object *> &out)
{
    for (auto &o : const_cast<std::vector<Object> &>(objs)) {
        if (o.type == "layer" || o.type == "group") collect_drawables(o.children, out);
        else out.push_back(&o);
    }
}

static void show_object(Object &o)
{
    if (!o.visible) {
        o.visible = true;
        o.display_inline = true;
    }
}

static void walk_objects(std::vector<Object> &objs, const std::function<void(Object &)> &fn)
{
    for (auto &o : objs) {
        fn(o);
        walk_objects(o.children, fn);
    }
}

static std::string swapped_paint(std::string const &paint)
{
    if (paint.empty() || paint == "none") return paint.empty() ? "none" : paint;
    if (paint.size() == 7 && paint[0] == '#') return paint + "ff";
    return paint;
}

const char *ink_engine_query(void *engine, const char *op, const char *a)
{
    auto *e = static_cast<Engine *>(engine);
    std::string name = op ? op : "";
    if (name == "namedview") {
        e->id_cache = e->doc.namedview_xml.empty() ? default_namedview() : e->doc.namedview_xml;
        return e->id_cache.c_str();
    }
    if (name == "defs") {
        e->id_cache = e->doc.defs_xml.empty() ? default_defs() : e->doc.defs_xml;
        return e->id_cache.c_str();
    }
    if (name == "svg") {
        e->rebuild_svg();
        return e->svg_cache.c_str();
    }
    if (name == "object" && a) {
        Object *o = e->find(a);
        if (!o) {
            e->id_cache = "";
            return e->id_cache.c_str();
        }
        std::ostringstream os;
        json_object(os, *o, e);
        e->id_cache = os.str();
        return e->id_cache.c_str();
    }
    if (name == "history") {
        std::ostringstream os;
        os << "{\"undo\":" << e->undo_stack.size() << ",\"redo\":" << e->redo_stack.size() << "}";
        e->id_cache = os.str();
        return e->id_cache.c_str();
    }
    e->id_cache = "";
    return e->id_cache.c_str();
}

const char *ink_engine_run(void *engine, const char *op, const char *a, const char *b,
                           double n1, double n2, double n3, double n4)
{
    auto *e = static_cast<Engine *>(engine);
    std::string name = op ? op : "";
    std::string sa = a ? a : "";
    std::string sb = b ? b : "";
    e->error.clear();

    auto selected = [&]() {
        std::vector<Object *> objs;
        for (auto const &id : e->doc.selection) {
            if (auto *o = e->find(id)) objs.push_back(o);
        }
        return objs;
    };

    if (name == "setNamedview") {
        Document before = e->doc;
        e->doc.namedview_xml = sa.empty() ? default_namedview() : sa;
        push_document_undo(e, before);
        return remember_id(e, "namedview");
    }
    if (name == "setDefs") {
        Document before = e->doc;
        e->doc.defs_xml = sa.empty() ? default_defs() : sa;
        push_document_undo(e, before);
        return remember_id(e, "defs");
    }
    if (name == "setDocumentSize") {
        Document before = e->doc;
        e->doc.width = n1 > 0 ? n1 : e->doc.width;
        e->doc.height = n2 > 0 ? n2 : e->doc.height;
        e->doc.view_box = "0 0 " + fmt_num(e->doc.width) + " " + fmt_num(e->doc.height);
        push_document_undo(e, before);
        return remember_id(e, "document");
    }
    if (name == "clone") {
        if (e->doc.selection.empty()) return remember_id(e, "");
        e->push_undo();
        std::vector<std::string> created;
        for (auto const &id : e->doc.selection) {
            if (!e->find(id)) continue;
            Object copy;
            copy.id = e->new_id("use");
            copy.type = "use";
            copy.x = 0;
            copy.y = 0;
            copy.extra["xlink:href"] = "#" + id;
            auto *list = parent_list(e->doc.layers, id);
            if (!list) list = &e->current_layer()->children;
            list->push_back(copy);
            created.push_back(copy.id);
        }
        e->doc.selection = created;
        e->end_change();
        return remember_id(e, created.empty() ? "" : created.front());
    }
    if (name == "duplicate") {
        if (e->doc.selection.empty()) return remember_id(e, "");
        e->push_undo();
        std::vector<std::string> created;
        for (auto const &id : e->doc.selection) {
            Object *src = e->find(id);
            if (!src) continue;
            Object copy = clone_tree(e, *src);
            auto *list = parent_list(e->doc.layers, id);
            if (!list) list = &e->current_layer()->children;
            list->push_back(copy);
            created.push_back(copy.id);
        }
        e->doc.selection = created;
        e->end_change();
        return remember_id(e, created.empty() ? "" : created.front());
    }
    if (name == "group") {
        if (e->doc.selection.size() < 1) return remember_id(e, "");
        e->push_undo();
        Object group;
        group.id = e->new_id("g");
        group.type = "group";
        std::vector<std::string> ordered_ids;
        std::function<void(std::vector<Object> &)> walk = [&](std::vector<Object> &objs) {
            for (auto &o : objs) {
                if (std::find(e->doc.selection.begin(), e->doc.selection.end(), o.id) != e->doc.selection.end() &&
                    o.type != "layer") {
                    ordered_ids.push_back(o.id);
                }
                walk(o.children);
            }
        };
        walk(e->doc.layers);
        auto *layer = e->current_layer();
        int insert_at = static_cast<int>(layer->children.size());
        if (!ordered_ids.empty()) {
            auto *plist = parent_list(e->doc.layers, ordered_ids.front());
            if (plist) insert_at = index_of(*plist, ordered_ids.front());
        }
        for (auto const &id : ordered_ids) {
            if (auto *o = e->find(id)) group.children.push_back(*o);
        }
        for (auto const &id : ordered_ids) remove_in(e->doc.layers, id);
        layer = e->current_layer();
        if (insert_at < 0 || insert_at > static_cast<int>(layer->children.size())) {
            insert_at = static_cast<int>(layer->children.size());
        }
        layer->children.insert(layer->children.begin() + insert_at, group);
        e->doc.selection = {group.id};
        e->end_change();
        return remember_id(e, group.id);
    }
    if (name == "ungroup") {
        e->push_undo();
        std::vector<std::string> next;
        auto ids = e->doc.selection;
        for (auto const &id : ids) {
            Object *o = e->find(id);
            if (!o || o->type != "group") {
                next.push_back(id);
                continue;
            }
            auto *list = parent_list(e->doc.layers, id);
            int idx = list ? index_of(*list, id) : -1;
            auto children = o->children;
            remove_in(e->doc.layers, id);
            if (!list) list = &e->current_layer()->children;
            if (idx < 0) idx = static_cast<int>(list->size());
            for (auto &c : children) {
                list->insert(list->begin() + idx, c);
                next.push_back(c.id);
                idx++;
            }
        }
        e->doc.selection = next;
        e->end_change();
        return remember_id(e, next.empty() ? "" : next.front());
    }
    if (name == "selectAll" || name == "selectAllLayers") {
        e->doc.selection.clear();
        std::vector<Object *> objs;
        if (name == "selectAllLayers") collect_drawables(e->doc.layers, objs);
        else if (auto *layer = e->current_layer()) collect_drawables(layer->children, objs);
        for (auto *o : objs) {
            if (o->visible && !o->locked) e->doc.selection.push_back(o->id);
        }
        return remember_id(e, "");
    }
    if (name == "invertSelection" || name == "invertSelectionAll") {
        std::unordered_set<std::string> cur(e->doc.selection.begin(), e->doc.selection.end());
        std::vector<Object *> objs;
        if (name == "invertSelectionAll") collect_drawables(e->doc.layers, objs);
        else if (auto *layer = e->current_layer()) collect_drawables(layer->children, objs);
        e->doc.selection.clear();
        for (auto *o : objs) {
            if (o->visible && !o->locked && !cur.count(o->id)) e->doc.selection.push_back(o->id);
        }
        return remember_id(e, "");
    }
    if (name == "setAttr") {
        e->push_undo();
        for (auto *o : selected()) {
            if (sa == "id" && !sb.empty()) {
                // Keep the original id. Inkscape can rename, but ids are used as keys here.
                o->extra["inkscape:label"] = sb;
            } else if (sa == "label") {
                o->label = sb;
            } else if (sa == "locked") {
                o->locked = sb == "true" || sb == "1";
            } else if (sa == "visible") {
                bool next = sb != "false" && sb != "0";
                if (!next) {
                    o->visible = false;
                    o->display_inline = false;
                } else if (!o->visible) {
                    o->visible = true;
                    o->display_inline = true;
                }
            } else if (sa == "fill") {
                o->style.fill = sb;
            } else if (sa == "stroke") {
                o->style.stroke = sb;
            } else if (sa == "fill-rule") {
                o->style.fill_rule = sb;
            } else if (!sa.empty()) {
                o->extra[sa] = sb;
            }
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "setFont") {
        e->push_undo();
        for (auto *o : selected()) {
            if (o->type != "text") continue;
            if (!sa.empty()) o->font_family = sa;
            if (n1 > 0) o->font_size = n1;
            if (!sb.empty()) o->text = sb;
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "setRect") {
        e->push_undo();
        for (auto *o : selected()) {
            if (o->type != "rect") continue;
            o->x = n1;
            o->y = n2;
            o->w = std::abs(n3);
            o->h = std::abs(n4);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "setRectRadius") {
        e->push_undo();
        for (auto *o : selected()) {
            if (o->type != "rect") continue;
            o->rx = std::max(0.0, n1);
            o->ry = std::max(0.0, n2 > 0 ? n2 : n1);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "setEllipse") {
        e->push_undo();
        for (auto *o : selected()) {
            if (o->type != "ellipse") continue;
            o->cx = n1;
            o->cy = n2;
            o->rx = std::abs(n3);
            o->ry = std::abs(n4);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "setStar") {
        e->push_undo();
        for (auto *o : selected()) {
            if (o->type != "star" && o->type != "polygon") continue;
            o->sides = std::max(3, static_cast<int>(n1));
            if (n2 > 0) o->r1 = n2;
            if (n3 > 0) o->r2 = n3;
            o->arg = n4;
            if (sa == "polygon") o->type = "polygon";
            if (sa == "star") o->type = "star";
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "setPath") {
        e->push_undo();
        for (auto *o : selected()) {
            convert_object_to_path(*o);
            o->d = sa;
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "addFilledPath") {
        e->push_undo();
        Object o;
        o.id = e->new_id("path");
        o.type = "path";
        o.d = sa;
        apply_default_style(o);
        if (!sb.empty()) o.style.fill = sb;
        e->current_layer()->children.push_back(o);
        e->doc.selection = {o.id};
        e->end_change();
        return remember_id(e, o.id);
    }
    if (name == "addRaw") {
        XmlNode node;
        std::string err;
        if (!xml_parse(sa, node, err)) {
            e->error = err.empty() ? "could not parse object XML" : err;
            return remember_id(e, "");
        }
        e->push_undo();
        Object o = e->load_object(node);
        e->current_layer()->children.push_back(o);
        e->doc.selection = {o.id};
        e->end_change();
        return remember_id(e, o.id);
    }
    if (name == "replaceXml") {
        XmlNode root;
        std::string err;
        std::string wrapped = sa;
        if (wrapped.find("<svg") == std::string::npos) {
            wrapped = "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:inkscape=\"http://www.inkscape.org/namespaces/inkscape\" xmlns:sodipodi=\"http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd\">" + sa + "</svg>";
        }
        if (!xml_parse(wrapped, root, err) && !xml_parse(sa, root, err)) {
            e->error = err.empty() ? "could not parse XML" : err;
            return remember_id(e, "");
        }
        Document before = e->doc;
        // Reload through the SVG loader so the tree stays consistent.
        e->rebuild_svg();
        std::string svg = sa.find("<svg") != std::string::npos ? sa : e->svg_cache;
        if (sa.find("<svg") != std::string::npos) {
            ink_engine_load_svg(e, sa.c_str());
            e->doc.selection = before.selection;
            push_document_undo(e, before);
        }
        return remember_id(e, "xml");
    }
    if (name == "skew") {
        e->push_undo();
        for (auto *o : selected()) {
            o->transform = o->transform * Geom::Translate(-n3, -n4) *
                           Geom::Affine(1, n2, n1, 1, 0, 0) * Geom::Translate(n3, n4);
            e->mark_dirty(o->id);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "flip") {
        e->push_undo();
        double sx0 = 0, sy0 = 0, sx1 = 0, sy1 = 0;
        bool have = false;
        for (auto *o : selected()) {
            double x0, y0, x1, y1;
            if (!e->object_bbox(*o, e->world_transform(o->id), x0, y0, x1, y1)) continue;
            if (!have) {
                sx0 = x0; sy0 = y0; sx1 = x1; sy1 = y1; have = true;
            } else {
                sx0 = std::min(sx0, x0); sy0 = std::min(sy0, y0);
                sx1 = std::max(sx1, x1); sy1 = std::max(sy1, y1);
            }
        }
        double cx = (sx0 + sx1) / 2, cy = (sy0 + sy1) / 2;
        for (auto *o : selected()) {
            if (o->type == "rect") {
                if (sa == "vertical") o->y = o->y - 2 * cy;
                else o->x = o->x - 2 * cx;
                o->transform = (sa == "vertical") ? Geom::Scale(1, -1) : Geom::Scale(-1, 1);
            } else {
                double x0, y0, x1, y1;
                if (!e->object_bbox(*o, e->world_transform(o->id), x0, y0, x1, y1)) continue;
                if (sa == "vertical") {
                    o->transform = o->transform * Geom::Translate(-cx, -cy) * Geom::Scale(1, -1) * Geom::Translate(cx, cy);
                } else {
                    o->transform = o->transform * Geom::Translate(-cx, -cy) * Geom::Scale(-1, 1) * Geom::Translate(cx, cy);
                }
            }
            e->mark_dirty(o->id);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "rotate90") {
        e->push_undo();
        double sx0 = 0, sy0 = 0, sx1 = 0, sy1 = 0;
        bool have = false;
        for (auto *o : selected()) {
            double x0, y0, x1, y1;
            if (!e->object_bbox(*o, e->world_transform(o->id), x0, y0, x1, y1)) continue;
            if (!have) {
                sx0 = x0; sy0 = y0; sx1 = x1; sy1 = y1; have = true;
            } else {
                sx0 = std::min(sx0, x0); sy0 = std::min(sy0, y0);
                sx1 = std::max(sx1, x1); sy1 = std::max(sy1, y1);
            }
        }
        double cx = (sx0 + sx1) / 2, cy = (sy0 + sy1) / 2;
        bool cw = sa != "ccw";
        for (auto *o : selected()) {
            if (o->type == "rect") {
                double dx = o->x - cx, dy = o->y - cy;
                if (cw) {
                    // SVG rotate(90) around the selection center, then store the inverse of rotate(90).
                    double vx = cx - dy;
                    double vy = cy + dx;
                    o->x = vy;
                    o->y = -vx;
                    o->transform = Geom::Rotate(PI / 2);
                } else {
                    // SVG rotate(-90) around the selection center, then store the inverse of rotate(-90).
                    double vx = cx + dy;
                    double vy = cy - dx;
                    o->x = -vy;
                    o->y = vx;
                    o->transform = Geom::Rotate(-PI / 2);
                }
            } else {
                o->transform = o->transform * Geom::Translate(-cx, -cy) * Geom::Rotate(cw ? PI / 2 : -PI / 2) *
                               Geom::Translate(cx, cy);
            }
            e->mark_dirty(o->id);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "insertNode" || name == "deleteNode") {
        if (e->doc.selection.size() != 1) return remember_id(e, "");
        Object *o = e->find(e->doc.selection.front());
        if (!o) return remember_id(e, "");
        e->push_undo();
        convert_object_to_path(*o);
        auto nodes = path_to_nodes(o->d);
        int idx = static_cast<int>(n1);
        if (name == "deleteNode") {
            if (idx >= 0 && idx < static_cast<int>(nodes.size()) && nodes.size() > 2) {
                nodes.erase(nodes.begin() + idx);
                if (!nodes.empty()) nodes.front().type = 'M';
            }
        } else if (idx >= 0 && idx < static_cast<int>(nodes.size())) {
            PathNode n;
            n.type = 'L';
            n.x = n2;
            n.y = n3;
            nodes.insert(nodes.begin() + idx + 1, n);
        }
        o->d = nodes_to_path(nodes);
        e->end_change();
        return remember_id(e, o->id);
    }
    if (name == "combine") {
        if (e->doc.selection.size() < 2) {
            e->error = "select at least two objects";
            return remember_id(e, "");
        }
        e->push_undo();
        std::string d;
        Style style;
        bool first = true;
        std::vector<Object *> ordered;
        std::function<void(std::vector<Object> &)> walk = [&](std::vector<Object> &objs) {
            for (auto &o : objs) {
                if (std::find(e->doc.selection.begin(), e->doc.selection.end(), o.id) != e->doc.selection.end()) {
                    ordered.push_back(&o);
                }
                walk(o.children);
            }
        };
        walk(e->doc.layers);
        // Inkscape Combine keeps the top object id and style, and writes the top path first.
        for (auto it = ordered.rbegin(); it != ordered.rend(); ++it) {
            Object *o = *it;
            convert_object_to_path(*o);
            Geom::PathVector pv = parse_path(object_path_d(*o));
            pv *= e->world_transform(o->id);
            if (!d.empty()) d += " ";
            d += o->d;
            if (first) {
                style = o->style;
                first = false;
            }
        }
        std::string keep_id = ordered.empty() ? e->new_id("path") : ordered.back()->id;
        auto *list = parent_list(e->doc.layers, keep_id);
        int insert_at = list ? index_of(*list, keep_id) : -1;
        for (auto const &id : e->doc.selection) remove_in(e->doc.layers, id);
        if (!list) list = &e->current_layer()->children;
        if (insert_at < 0 || insert_at > static_cast<int>(list->size())) insert_at = static_cast<int>(list->size());
        Object result;
        result.id = keep_id;
        result.type = "path";
        result.d = d;
        result.style = style;
        list->insert(list->begin() + insert_at, result);
        e->doc.selection = {result.id};
        e->end_change();
        return remember_id(e, result.id);
    }
    if (name == "breakApart") {
        e->push_undo();
        std::vector<std::string> created;
        auto ids = e->doc.selection;
        for (auto const &id : ids) {
            Object *o = e->find(id);
            if (!o) continue;
            convert_object_to_path(*o);
            auto parts = split_subpath_text(o->d);
            if (parts.size() <= 1) {
                created.push_back(id);
                continue;
            }
            Style style = o->style;
            Geom::Affine tf = o->transform;
            auto *list = parent_list(e->doc.layers, id);
            int insert_at = list ? index_of(*list, id) : -1;
            remove_in(e->doc.layers, id);
            if (!list) list = &e->current_layer()->children;
            if (insert_at < 0 || insert_at > static_cast<int>(list->size())) insert_at = static_cast<int>(list->size());
            for (size_t i = 0; i < parts.size(); ++i) {
                Object part;
                part.id = (i == 0) ? id : e->new_id("path");
                part.type = "path";
                part.d = parts[i];
                part.style = style;
                part.transform = tf;
                list->insert(list->begin() + insert_at, part);
                created.push_back(part.id);
            }
        }
        e->doc.selection = created;
        e->end_change();
        return remember_id(e, created.empty() ? "" : created.front());
    }
    if (name == "raise" || name == "lower" || name == "front" || name == "back") {
        int mode = name == "raise" ? 1 : name == "lower" ? -1 : name == "front" ? 2 : -2;
        // Reorder every selected object, last selected last for raise.
        auto ids = e->doc.selection;
        e->push_undo();
        for (auto const &id : ids) {
            auto *list = parent_list(e->doc.layers, id);
            if (!list) continue;
            int idx = index_of(*list, id);
            if (idx < 0) continue;
            Object obj = (*list)[idx];
            list->erase(list->begin() + idx);
            int dest = idx;
            if (mode == 1) dest = std::min(idx + 1, static_cast<int>(list->size()));
            else if (mode == -1) dest = std::max(idx - 1, 0);
            else if (mode == 2) dest = static_cast<int>(list->size());
            else dest = 0;
            list->insert(list->begin() + dest, obj);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "moveToLayer") {
        Object *layer = e->find(sa);
        if (!layer || layer->type != "layer") return remember_id(e, "");
        e->push_undo();
        auto ids = e->doc.selection;
        std::vector<Object> moved;
        for (auto const &id : ids) {
            Object *o = e->find(id);
            if (!o || o->type == "layer") continue;
            moved.push_back(*o);
            remove_in(e->doc.layers, id);
        }
        layer = e->find(sa);
        if (layer) {
            for (auto &o : moved) layer->children.push_back(o);
        }
        e->end_change();
        return remember_id(e, sa);
    }
    if (name == "duplicateLayer") {
        Object *layer = e->find(sa.empty() ? e->doc.current_layer : sa);
        if (!layer || layer->type != "layer") return remember_id(e, "");
        e->push_undo();
        Object copy = clone_tree(e, *layer);
        copy.label = layer->label + " copy";
        e->doc.layers.push_back(copy);
        e->doc.current_layer = copy.id;
        e->end_change();
        return remember_id(e, copy.id);
    }
    if (name == "lockLayer") {
        Object *layer = e->find(sa.empty() ? e->doc.current_layer : sa);
        if (!layer) return remember_id(e, "");
        e->push_undo();
        layer->locked = !layer->locked;
        e->end_change();
        return remember_id(e, layer->id);
    }
    if (name == "unhideAll") {
        e->push_undo();
        walk_objects(e->doc.layers, [](Object &o) { show_object(o); });
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "unlockAll") {
        e->push_undo();
        walk_objects(e->doc.layers, [](Object &o) { o.locked = false; });
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "unhideBelow") {
        e->push_undo();
        for (auto *o : selected()) {
            show_object(*o);
            walk_objects(o->children, [](Object &child) { show_object(child); });
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "unlockBelow") {
        e->push_undo();
        for (auto *o : selected()) {
            o->locked = false;
            walk_objects(o->children, [](Object &child) { child.locked = false; });
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "swapFillStroke") {
        e->push_undo();
        for (auto *o : selected()) {
            std::string fill = swapped_paint(o->style.fill);
            std::string stroke = swapped_paint(o->style.stroke);
            o->style.fill = stroke;
            o->style.stroke = fill;
        }
        e->end_change();
        return remember_id(e, "");
    }

    e->error = "unknown command";
    return remember_id(e, "");
}

} // extern "C"
