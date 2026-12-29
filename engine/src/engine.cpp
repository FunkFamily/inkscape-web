// SPDX-License-Identifier: GPL-3.0-or-later
/*
 * Slim SVG document engine for Inkscape Web.
 * Inspired by Inkscape's XML tree + typed objects split, rewritten without GLib/GTK.
 * Path booleans call Inkscape livarot through sp_pathvector_boolop.
 */
#include "engine.h"
#include "xml.h"
#include "shapes.h"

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
#include "path-boolop.h"

#include <algorithm>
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

std::string precise_num(double v)
{
    if (!std::isfinite(v)) return "0";
    char buf[64];
    std::snprintf(buf, sizeof(buf), "%.12g", v);
    return buf;
}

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
    bool locked = false;
    std::map<std::string, std::string> extra;

    double x = 0, y = 0, w = 0, h = 0, rx = 0, ry = 0;
    double cx = 0, cy = 0;
    double r1 = 0, r2 = 0;
    int sides = 5;
    double arg = -PI / 2;
    double arg2 = 0;
    double rounded = 0;
    double randomized = 0;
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

std::string affine_to_svg(Geom::Affine const &a)
{
    if (a.isIdentity()) return "";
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
    if (o.type == "star" || o.type == "polygon") {
        ShapeStar star;
        star.cx = o.cx;
        star.cy = o.cy;
        star.r1 = o.r1;
        star.r2 = o.type == "polygon" ? o.r1 : o.r2;
        star.sides = o.sides;
        star.arg1 = o.arg;
        star.arg2 = o.arg2 != 0 || o.extra.count("sodipodi:arg2") ? o.arg2 : o.arg + PI / std::max(1, o.sides);
        star.flatsided = o.type == "polygon";
        star.rounded = o.rounded;
        star.randomized = o.randomized;
        return shape_star_path(star);
    }
    if (o.type == "arc") {
        ShapeArc arc;
        arc.cx = o.cx;
        arc.cy = o.cy;
        arc.rx = o.rx;
        arc.ry = o.ry;
        arc.start = parse_double(o.extra.count("sodipodi:start") ? o.extra.at("sodipodi:start") : "0");
        arc.end = parse_double(o.extra.count("sodipodi:end") ? o.extra.at("sodipodi:end") : "6.283185307179586", 6.283185307179586);
        arc.arc_type = o.extra.count("sodipodi:arc-type") ? o.extra.at("sodipodi:arc-type") : "slice";
        return shape_arc_path(arc);
    }
    if (o.type == "spiral") {
        ShapeSpiral sp;
        sp.cx = o.cx;
        sp.cy = o.cy;
        sp.rad = o.r1;
        sp.revo = o.extra.count("sodipodi:revolution") ? parse_double(o.extra.at("sodipodi:revolution"), 3) : 3;
        sp.exp = o.extra.count("sodipodi:expansion") ? parse_double(o.extra.at("sodipodi:expansion"), 1) : 1;
        sp.arg = o.arg;
        sp.t0 = o.extra.count("sodipodi:t0") ? parse_double(o.extra.at("sodipodi:t0")) : 0;
        return shape_spiral_path(sp);
    }
    if (o.type == "path") return o.d;
    return o.d;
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
    os << "fill:" << s.fill << ";stroke:" << s.stroke << ";stroke-width:" << fmt_num(s.stroke_width)
       << ";opacity:" << fmt_num(s.opacity);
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
    std::string node_target = "object";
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
    if (!layer || (layer->type != "layer" && layer->type != "group")) {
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
        if (a.type != b.type || a.label != b.label || a.visible != b.visible || a.locked != b.locked) return true;
        if (a.style.fill != b.style.fill || a.style.stroke != b.style.stroke) return true;
        if (a.style.stroke_width != b.style.stroke_width || a.style.opacity != b.style.opacity) return true;
        if (a.style.fill_rule != b.style.fill_rule) return true;
        for (int i = 0; i < 6; ++i) {
            if (a.transform[i] != b.transform[i]) return true;
        }
        if (a.x != b.x || a.y != b.y || a.w != b.w || a.h != b.h) return true;
        if (a.rx != b.rx || a.ry != b.ry || a.cx != b.cx || a.cy != b.cy) return true;
        if (a.r1 != b.r1 || a.r2 != b.r2 || a.sides != b.sides || a.arg != b.arg) return true;
        if (a.arg2 != b.arg2 || a.rounded != b.rounded || a.randomized != b.randomized) return true;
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
    o.locked = node.attr("sodipodi:insensitive") == "true";
    if (node.has_attr("inkscape:label")) o.label = node.attr("inkscape:label");

    if (tag == "g") {
        bool layer = node.attr("inkscape:groupmode") == "layer";
        bool box = node.attr("sodipodi:type") == "inkscape:box3d";
        o.type = layer ? "layer" : (box ? "box3d" : "group");
        if (o.label.empty()) o.label = layer ? "Layer" : (box ? "3D Box" : "Group");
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
            o.sides = std::max(is_star ? 2 : 3, static_cast<int>(parse_double(node.attr("sodipodi:sides"), 5)));
            o.cx = parse_double(node.attr("sodipodi:cx"));
            o.cy = parse_double(node.attr("sodipodi:cy"));
            o.r1 = parse_double(node.attr("sodipodi:r1"));
            o.r2 = parse_double(node.attr("sodipodi:r2"), o.r1 * 0.5);
            o.arg = parse_double(node.attr("sodipodi:arg1"), -PI / 2);
            o.arg2 = parse_double(node.attr("sodipodi:arg2"), o.arg + PI / std::max(1, o.sides));
            o.rounded = parse_double(node.attr("inkscape:rounded"));
            o.randomized = parse_double(node.attr("inkscape:randomized"));
        } else if (sodipodi == "arc") {
            o.type = "arc";
            o.cx = parse_double(node.attr("sodipodi:cx"));
            o.cy = parse_double(node.attr("sodipodi:cy"));
            o.rx = parse_double(node.attr("sodipodi:rx"));
            o.ry = parse_double(node.attr("sodipodi:ry"), o.rx);
        } else if (sodipodi == "spiral") {
            o.type = "spiral";
            o.cx = parse_double(node.attr("sodipodi:cx"));
            o.cy = parse_double(node.attr("sodipodi:cy"));
            o.r1 = parse_double(node.attr("sodipodi:radius"), 1);
            o.arg = parse_double(node.attr("sodipodi:argument"));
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
    if (o.type == "layer" || o.type == "group" || o.type == "box3d") {
        n.name = "g";
        n.set_attr("id", o.id);
        if (o.type == "layer") {
            n.set_attr("inkscape:groupmode", "layer");
            n.set_attr("inkscape:label", o.label.empty() ? o.id : o.label);
        }
        if (o.type == "box3d") n.set_attr("sodipodi:type", "inkscape:box3d");
        if (!o.visible) n.set_attr("display", "none");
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
        n.set_attr("sodipodi:cx", shape_fmt(o.cx));
        n.set_attr("sodipodi:cy", shape_fmt(o.cy));
        n.set_attr("sodipodi:r1", shape_fmt(o.r1));
        n.set_attr("sodipodi:r2", shape_fmt(o.type == "star" ? o.r2 : o.r1));
        n.set_attr("sodipodi:arg1", precise_num(o.arg));
        n.set_attr("sodipodi:arg2", precise_num(o.arg2 != 0 || o.extra.count("sodipodi:arg2") ? o.arg2 : o.arg + PI / std::max(1, o.sides)));
        n.set_attr("inkscape:flatsided", o.type == "polygon" ? "true" : "false");
        n.set_attr("inkscape:rounded", precise_num(o.rounded));
        n.set_attr("inkscape:randomized", precise_num(o.randomized));
        n.set_attr("d", object_path_d(o));
    } else if (o.type == "arc") {
        n.name = "path";
        n.set_attr("sodipodi:type", "arc");
        n.set_attr("sodipodi:cx", fmt_num(o.cx));
        n.set_attr("sodipodi:cy", fmt_num(o.cy));
        n.set_attr("sodipodi:rx", fmt_num(o.rx));
        n.set_attr("sodipodi:ry", fmt_num(o.ry));
        n.set_attr("d", object_path_d(o));
    } else if (o.type == "spiral") {
        n.name = "path";
        n.set_attr("sodipodi:type", "spiral");
        n.set_attr("sodipodi:cx", fmt_num(o.cx));
        n.set_attr("sodipodi:cy", fmt_num(o.cy));
        n.set_attr("sodipodi:radius", fmt_num(o.r1));
        n.set_attr("sodipodi:argument", fmt_num(o.arg));
        if (!o.extra.count("sodipodi:revolution")) n.set_attr("sodipodi:revolution", "3");
        if (!o.extra.count("sodipodi:expansion")) n.set_attr("sodipodi:expansion", "1");
        if (!o.extra.count("sodipodi:t0")) n.set_attr("sodipodi:t0", "0");
        n.set_attr("d", object_path_d(o));
    } else if (o.type == "path") {
        n.name = "path";
        n.set_attr("d", o.d);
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
    n.set_attr("style", style_to_css(o.style));
    std::string tf = affine_to_svg(o.transform);
    if (!tf.empty()) n.set_attr("transform", tf);
    if (!o.visible) n.set_attr("display", "none");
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

static void json_object(std::ostringstream &os, Object const &o)
{
    os << "{\"id\":\"" << json_escape(o.id) << "\",\"type\":\"" << json_escape(o.type)
       << "\",\"label\":\"" << json_escape(o.label) << "\",\"visible\":" << (o.visible ? "true" : "false")
       << ",\"fill\":\"" << json_escape(o.style.fill) << "\",\"stroke\":\"" << json_escape(o.style.stroke)
       << "\",\"strokeWidth\":" << fmt_num(o.style.stroke_width) << ",\"opacity\":" << fmt_num(o.style.opacity)
       << ",\"transform\":\"" << json_escape(affine_to_svg(o.transform)) << "\""
       << ",\"d\":\"" << json_escape(object_path_d(o)) << "\""
       << ",\"x\":" << fmt_num(o.x) << ",\"y\":" << fmt_num(o.y)
       << ",\"w\":" << fmt_num(o.w) << ",\"h\":" << fmt_num(o.h)
       << ",\"cx\":" << fmt_num(o.cx) << ",\"cy\":" << fmt_num(o.cy)
       << ",\"rx\":" << fmt_num(o.rx) << ",\"ry\":" << fmt_num(o.ry)
       << ",\"text\":\"" << json_escape(o.text) << "\",\"fontSize\":" << fmt_num(o.font_size)
       << ",\"fontFamily\":\"" << json_escape(o.font_family) << "\""
       << ",\"locked\":" << (o.locked ? "true" : "false")
       << ",\"sides\":" << o.sides << ",\"r1\":" << fmt_num(o.r1) << ",\"r2\":" << fmt_num(o.r2)
       << ",\"arg\":" << fmt_num(o.arg) << ",\"arg2\":" << fmt_num(o.arg2)
       << ",\"rounded\":" << fmt_num(o.rounded) << ",\"randomized\":" << fmt_num(o.randomized)
       << ",\"clipPath\":\"" << json_escape(o.extra.count("clip-path") ? o.extra.at("clip-path") : "") << "\""
       << ",\"mask\":\"" << json_escape(o.extra.count("mask") ? o.extra.at("mask") : "") << "\""
       << ",\"pathEffect\":\"" << json_escape(o.extra.count("inkscape:path-effect") ? o.extra.at("inkscape:path-effect") : "") << "\""
       << ",\"originalD\":\"" << json_escape(o.extra.count("inkscape:original-d") ? o.extra.at("inkscape:original-d") : "") << "\""
       << ",\"raw\":\"" << json_escape(o.raw_xml) << "\",\"children\":[";
    for (size_t i = 0; i < o.children.size(); ++i) {
        if (i) os << ",";
        json_object(os, o.children[i]);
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
        json_object(os, doc.layers[i]);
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
                if (o.type == "layer" || o.type == "group" || o.type == "box3d") {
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

static std::string xml_attr_value(std::string const &xml, std::string const &key)
{
    std::string pat = key + "=\"";
    auto pos = xml.find(pat);
    if (pos == std::string::npos) return "";
    pos += pat.size();
    auto end = xml.find('"', pos);
    if (end == std::string::npos) return "";
    return xml.substr(pos, end - pos);
}

static void parse_proj_pt(std::string const &text, double out[3], double dx, double dy, double dw)
{
    out[0] = dx; out[1] = dy; out[2] = dw;
    if (text.empty()) return;
    std::stringstream ss(text);
    char colon;
    if (ss >> out[0] >> colon >> out[1] >> colon >> out[2]) return;
}

static void parse_proj_pt4(std::string const &text, double out[4])
{
    out[0] = out[1] = out[2] = 0;
    out[3] = 1;
    if (text.empty()) return;
    std::stringstream ss(text);
    char colon;
    ss >> out[0] >> colon >> out[1] >> colon >> out[2] >> colon >> out[3];
}

static ShapePersp perspective_from_defs(Engine *e)
{
    ShapePersp persp = shape_default_perspective(e->doc.width, e->doc.height);
    std::string defs = e->doc.defs_xml;
    if (defs.find("inkscape:perspective") == std::string::npos) return persp;
    parse_proj_pt(xml_attr_value(defs, "inkscape:vp_x"), persp.vpx, 0, e->doc.height / 2, 1);
    parse_proj_pt(xml_attr_value(defs, "inkscape:vp_y"), persp.vpy, 0, 1000, 0);
    parse_proj_pt(xml_attr_value(defs, "inkscape:vp_z"), persp.vpz, e->doc.width, e->doc.height / 2, 1);
    parse_proj_pt(xml_attr_value(defs, "inkscape:persp3d-origin"), persp.origin, e->doc.width / 2, e->doc.height / 3, 1);
    return persp;
}

static void refresh_box3d_object(Object &o, ShapePersp const &persp, double height)
{
    if (o.type == "box3d") {
        ShapeBox box;
        parse_proj_pt4(o.extra["inkscape:corner0"], box.corner0);
        parse_proj_pt4(o.extra["inkscape:corner7"], box.corner7);
        auto faces = shape_box_face_paths(box, persp, height);
        auto types = shape_box_face_types();
        for (size_t i = 0; i < o.children.size() && i < faces.size(); ++i) {
            o.children[i].d = faces[i];
            o.children[i].type = "path";
            o.children[i].extra["sodipodi:type"] = "inkscape:box3dside";
            o.children[i].extra["inkscape:box3dsidetype"] = std::to_string(types[i]);
        }
    }
    for (auto &child : o.children) refresh_box3d_object(child, persp, height);
}

static void refresh_box3d_document(Engine *e)
{
    ShapePersp persp = perspective_from_defs(e);
    for (auto &layer : e->doc.layers) refresh_box3d_object(layer, persp, e->doc.height);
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
    refresh_box3d_document(e);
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
    if (o.type == "path" || o.type == "layer" || o.type == "group" || o.type == "box3d" || o.type == "raw" || o.type == "text") return;
    o.d = object_path_d(o);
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
    else if (name == "cut") bop = bool_op_cut;
    else if (name == "division") bop = bool_op_slice;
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
    Geom::PathVector acc = world_pv(*items.front().obj);
    FillRule fr = items.front().obj->style.fill_rule == "evenodd" ? fill_oddEven : fill_nonZero;
    for (size_t i = 1; i < items.size(); ++i) {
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

    Style style = items.back().obj->style;
    std::string keep_layer_parent;
    // Place result in the top object's parent list.
    std::string top_id = items.back().id;
    for (auto const &item : items) remove_in(e->doc.layers, item.id);

    Object result;
    result.id = e->new_id("path");
    result.type = "path";
    result.d = write_path(acc);
    result.style = style;
    e->current_layer()->children.push_back(result);
    e->doc.selection = {result.id};
    e->error.clear();
    (void)keep_layer_parent;
    (void)top_id;
    e->end_change();
    return 1;
}

static std::string href_id(std::string const &ref)
{
    auto start = ref.find('#');
    if (start == std::string::npos) return ref;
    std::string id = ref.substr(start + 1);
    if (!id.empty() && id.back() == ')') id.pop_back();
    return id;
}

static std::string defs_child_path(std::string const &defs, std::string const &id)
{
    if (id.empty()) return "";
    auto pos = defs.find("id=\"" + id + "\"");
    if (pos == std::string::npos) return "";
    auto dpos = defs.find(" d=\"", pos);
    auto end = defs.find('>', pos);
    if (dpos != std::string::npos && (end == std::string::npos || dpos < end + 400)) {
        dpos += 4;
        auto dend = defs.find('"', dpos);
        if (dend != std::string::npos) return defs.substr(dpos, dend - dpos);
    }
    auto child = defs.find("<path", pos);
    if (child == std::string::npos) child = defs.find("<rect", pos);
    if (child == std::string::npos) return "";
    auto cd = defs.find(" d=\"", child);
    if (cd == std::string::npos) return "";
    cd += 4;
    auto cend = defs.find('"', cd);
    return cend == std::string::npos ? "" : defs.substr(cd, cend - cd);
}

static bool write_defs_child_path(std::string &defs, std::string const &id, std::string const &d)
{
    if (id.empty()) return false;
    auto pos = defs.find("id=\"" + id + "\"");
    if (pos == std::string::npos) return false;
    auto dpos = defs.find(" d=\"", pos);
    if (dpos == std::string::npos) {
        auto child = defs.find("<path", pos);
        if (child == std::string::npos) return false;
        dpos = defs.find(" d=\"", child);
    }
    if (dpos == std::string::npos) return false;
    dpos += 4;
    auto dend = defs.find('"', dpos);
    if (dend == std::string::npos) return false;
    defs.replace(dpos, dend - dpos, d);
    return true;
}

static std::string editable_path_d(Engine *e, Object *o)
{
    if (!o) return "";
    if (e->node_target == "clip" && o->extra.count("clip-path")) {
        return defs_child_path(e->doc.defs_xml, href_id(o->extra["clip-path"]));
    }
    if (e->node_target == "mask" && o->extra.count("mask")) {
        return defs_child_path(e->doc.defs_xml, href_id(o->extra["mask"]));
    }
    if (o->extra.count("inkscape:original-d") && !o->extra["inkscape:original-d"].empty()) {
        return o->extra["inkscape:original-d"];
    }
    convert_object_to_path(*o);
    return o->d;
}

static void store_editable_path_d(Engine *e, Object *o, std::string const &d)
{
    if (!o) return;
    if (e->node_target == "clip" && o->extra.count("clip-path")) {
        write_defs_child_path(e->doc.defs_xml, href_id(o->extra["clip-path"]), d);
        return;
    }
    if (e->node_target == "mask" && o->extra.count("mask")) {
        write_defs_child_path(e->doc.defs_xml, href_id(o->extra["mask"]), d);
        return;
    }
    o->d = d;
    o->type = "path";
    if (o->extra.count("inkscape:path-effect")) o->extra["inkscape:original-d"] = d;
}

static Object *node_edit_object(Engine *e, std::string const &id)
{
    if (!id.empty()) return e->find(id);
    if (e->doc.selection.size() == 1) return e->find(e->doc.selection.front());
    return nullptr;
}

static void append_object_nodes(Engine *e, Object *o, std::ostringstream &os, bool &first)
{
    if (!o) return;
    std::string d = editable_path_d(e, o);
    if (d.empty() && e->node_target == "object") {
        convert_object_to_path(*o);
        d = o->d;
    }
    if (d.empty()) return;
    d = write_path(curves_to_cubics(parse_path(d)));
    auto nodes = path_to_nodes(d);
    Geom::Affine t = e->world_transform(o->id);
    for (size_t i = 0; i < nodes.size(); ++i) {
        auto n = nodes[i];
        Geom::Point p = Geom::Point(n.x, n.y) * t;
        if (!first) os << ",";
        first = false;
        os << "{\"id\":\"" << json_escape(o->id) << "\",\"i\":" << i << ",\"type\":\"" << n.type
           << "\",\"x\":" << fmt_num(p[0]) << ",\"y\":" << fmt_num(p[1])
           << ",\"close\":" << (n.close_after ? "true" : "false");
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

const char *ink_engine_nodes_json(void *engine)
{
    auto *e = static_cast<Engine *>(engine);
    std::ostringstream os;
    os << "[";
    bool first = true;
    for (auto const &id : e->doc.selection) {
        append_object_nodes(e, e->find(id), os, first);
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

static int move_node_on(Engine *e, Object *o, int node_index, double x, double y)
{
    if (!o) return 0;
    auto nodes = path_to_nodes(editable_path_d(e, o));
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
    store_editable_path_d(e, o, nodes_to_path(nodes));
    e->mark_dirty(o->id);
    e->revision++;
    return 1;
}

int ink_engine_move_node(void *engine, int node_index, double x, double y)
{
    auto *e = static_cast<Engine *>(engine);
    return move_node_on(e, node_edit_object(e, ""), node_index, x, y);
}

static int move_handle_on(Engine *e, Object *o, int node_index, int handle, double x, double y)
{
    if (!o) return 0;
    auto nodes = path_to_nodes(editable_path_d(e, o));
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
    store_editable_path_d(e, o, nodes_to_path(nodes));
    e->mark_dirty(o->id);
    e->revision++;
    return 1;
}

int ink_engine_move_handle(void *engine, int node_index, int handle, double x, double y)
{
    auto *e = static_cast<Engine *>(engine);
    return move_handle_on(e, node_edit_object(e, ""), node_index, handle, x, y);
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
    o->visible = !o->visible;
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
            json_object(os, e->doc.layers[i]);
        }
        os << "],\"layers\":[";
        for (size_t i = 0; i < e->doc.layers.size(); ++i) {
            if (i) os << ",";
            json_object(os, e->doc.layers[i]);
        }
    } else {
        bool first = true;
        for (auto const &id : e->dirty_ids) {
            Object *o = e->find(id);
            if (!o) continue;
            if (!first) os << ",";
            first = false;
            json_object(os, *o);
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
        if (o.type == "layer" || o.type == "group" || o.type == "box3d") collect_drawables(o.children, out);
        else out.push_back(&o);
    }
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
        json_object(os, *o);
        e->id_cache = os.str();
        return e->id_cache.c_str();
    }
    if (name == "spiralPath") {
        ShapeSpiral sp;
        std::stringstream ss(a ? a : "");
        char comma;
        ss >> sp.cx >> comma >> sp.cy >> comma >> sp.rad >> comma >> sp.revo >> comma >> sp.exp >> comma >> sp.arg >> comma >> sp.t0;
        if (sp.revo <= 0) sp.revo = 3;
        e->id_cache = shape_spiral_path(sp);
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

    if (name == "setNodeTarget") {
        e->node_target = sa.empty() ? "object" : sa;
        return remember_id(e, e->node_target);
    }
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
    if (name == "duplicate" || name == "clone") {
        if (e->doc.selection.empty()) return remember_id(e, "");
        e->push_undo();
        std::vector<std::string> created;
        for (auto const &id : e->doc.selection) {
            Object *src = e->find(id);
            if (!src) continue;
            Object copy = clone_tree(e, *src);
            if (name == "clone") copy.extra["inkscape:connection-start"] = id;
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
        group.label = "Group";
        auto *layer = e->current_layer();
        for (auto const &id : e->doc.selection) {
            Object *o = e->find(id);
            if (!o || o->type == "layer") continue;
            group.children.push_back(*o);
            remove_in(e->doc.layers, id);
        }
        layer = e->current_layer();
        layer->children.push_back(group);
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
    if (name == "invertSelection") {
        std::unordered_set<std::string> cur(e->doc.selection.begin(), e->doc.selection.end());
        std::vector<Object *> objs;
        collect_drawables(e->doc.layers, objs);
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
                o->visible = sb != "false" && sb != "0";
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
            o->arg2 = n4 + PI / std::max(1, o->sides);
            if (!sb.empty()) {
                std::stringstream ss(sb);
                char comma;
                ss >> o->rounded >> comma >> o->randomized >> comma >> o->arg2;
            }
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
        refresh_box3d_document(e);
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
        for (auto *o : selected()) {
            double x0, y0, x1, y1;
            if (!e->object_bbox(*o, e->world_transform(o->id), x0, y0, x1, y1)) continue;
            double cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
            if (sa == "vertical") {
                o->transform = o->transform * Geom::Translate(-cx, -cy) * Geom::Scale(1, -1) * Geom::Translate(cx, cy);
            } else {
                o->transform = o->transform * Geom::Translate(-cx, -cy) * Geom::Scale(-1, 1) * Geom::Translate(cx, cy);
            }
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "moveNodeOn") {
        return remember_id(e, move_node_on(e, node_edit_object(e, sa), static_cast<int>(n1), n2, n3) ? sa : "");
    }
    if (name == "moveHandleOn") {
        return remember_id(e, move_handle_on(e, node_edit_object(e, sa), static_cast<int>(n1), static_cast<int>(n2), n3, n4) ? sa : "");
    }
    if (name == "insertNode" || name == "deleteNode") {
        Object *o = node_edit_object(e, sa);
        if (!o) return remember_id(e, "");
        e->push_undo();
        auto nodes = path_to_nodes(editable_path_d(e, o));
        int idx = static_cast<int>(n1);
        if (name == "deleteNode") {
            if (idx >= 0 && idx < static_cast<int>(nodes.size()) && nodes.size() > 2) {
                nodes.erase(nodes.begin() + idx);
                if (!nodes.empty()) nodes.front().type = 'M';
            }
        } else if (idx >= 0 && idx < static_cast<int>(nodes.size())) {
            int next = idx + 1;
            if (next >= static_cast<int>(nodes.size()) || nodes[next].type == 'M') {
                PathNode n;
                n.type = 'L';
                n.x = n2;
                n.y = n3;
                nodes.insert(nodes.begin() + idx + 1, n);
            } else {
                PathNode &a = nodes[idx];
                PathNode &b = nodes[next];
                PathNode mid;
                mid.x = n2;
                mid.y = n3;
                if (b.type == 'C') {
                    // de Casteljau split so the inserted node keeps the original curve.
                    double t = 0.5;
                    if (n2 != 0 || n3 != 0) {
                        double dx = b.x - a.x, dy = b.y - a.y;
                        double len2 = dx * dx + dy * dy;
                        if (len2 > 1e-12) t = std::clamp(((n2 - a.x) * dx + (n3 - a.y) * dy) / len2, 0.05, 0.95);
                    }
                    auto lerp = [](double p, double q, double u) { return p + (q - p) * u; };
                    double x01 = lerp(a.x, b.x1, t), y01 = lerp(a.y, b.y1, t);
                    double x12 = lerp(b.x1, b.x2, t), y12 = lerp(b.y1, b.y2, t);
                    double x23 = lerp(b.x2, b.x, t), y23 = lerp(b.y2, b.y, t);
                    double x012 = lerp(x01, x12, t), y012 = lerp(y01, y12, t);
                    double x123 = lerp(x12, x23, t), y123 = lerp(y12, y23, t);
                    mid.type = 'C';
                    mid.x = lerp(x012, x123, t);
                    mid.y = lerp(y012, y123, t);
                    mid.x1 = x01;
                    mid.y1 = y01;
                    mid.x2 = x012;
                    mid.y2 = y012;
                    b.x1 = x123;
                    b.y1 = y123;
                    b.x2 = x23;
                    b.y2 = y23;
                } else if (b.type == 'Q') {
                    mid.type = 'Q';
                    mid.x = (a.x + 2 * b.x1 + b.x) / 4;
                    mid.y = (a.y + 2 * b.y1 + b.y) / 4;
                    mid.x1 = (a.x + b.x1) / 2;
                    mid.y1 = (a.y + b.y1) / 2;
                    b.x1 = (b.x1 + b.x) / 2;
                    b.y1 = (b.y1 + b.y) / 2;
                } else {
                    mid.type = 'L';
                    if (n2 == 0 && n3 == 0) {
                        mid.x = (a.x + b.x) / 2;
                        mid.y = (a.y + b.y) / 2;
                    }
                }
                nodes.insert(nodes.begin() + idx + 1, mid);
            }
        }
        store_editable_path_d(e, o, nodes_to_path(nodes));
        e->end_change();
        return remember_id(e, o->id);
    }
    if (name == "joinNodes") {
        Object *o = node_edit_object(e, sa);
        if (!o) return remember_id(e, "");
        e->push_undo();
        auto nodes = path_to_nodes(editable_path_d(e, o));
        int i = static_cast<int>(n1);
        int j = static_cast<int>(n2);
        if (i >= 0 && j >= 0 && i < static_cast<int>(nodes.size()) && j < static_cast<int>(nodes.size()) && i != j) {
            if (i > j) std::swap(i, j);
            bool i_end = (i == 0) || nodes[i].close_after || (i + 1 < static_cast<int>(nodes.size()) && nodes[i + 1].type == 'M');
            bool j_end = (j == 0) || nodes[j].close_after || (j + 1 < static_cast<int>(nodes.size()) && nodes[j + 1].type == 'M') || j + 1 == static_cast<int>(nodes.size());
            if (i == 0 && (j + 1 == static_cast<int>(nodes.size()) || nodes[j].close_after)) {
                nodes[j].close_after = true;
                nodes[j].x = (nodes[i].x + nodes[j].x) / 2;
                nodes[j].y = (nodes[i].y + nodes[j].y) / 2;
                nodes[i].x = nodes[j].x;
                nodes[i].y = nodes[j].y;
            } else if (i_end || j_end) {
                PathNode join;
                join.type = 'L';
                join.x = nodes[j].x;
                join.y = nodes[j].y;
                nodes.push_back(join);
            }
        }
        store_editable_path_d(e, o, nodes_to_path(nodes));
        e->end_change();
        return remember_id(e, o->id);
    }
    if (name == "breakNode") {
        Object *o = node_edit_object(e, sa);
        if (!o) return remember_id(e, "");
        e->push_undo();
        auto nodes = path_to_nodes(editable_path_d(e, o));
        int idx = static_cast<int>(n1);
        if (idx >= 0 && idx < static_cast<int>(nodes.size())) {
            if (nodes.back().close_after || (idx < static_cast<int>(nodes.size()) && nodes[idx].close_after)) {
                for (auto &n : nodes) n.close_after = false;
                if (idx != 0) {
                    std::rotate(nodes.begin(), nodes.begin() + idx, nodes.end());
                    nodes.front().type = 'M';
                    PathNode end = nodes.front();
                    end.type = 'L';
                    nodes.push_back(end);
                }
            } else if (idx > 0 && idx + 1 < static_cast<int>(nodes.size())) {
                PathNode copy = nodes[idx];
                copy.type = 'M';
                copy.close_after = false;
                nodes[idx].close_after = false;
                nodes.insert(nodes.begin() + idx + 1, copy);
            }
        }
        store_editable_path_d(e, o, nodes_to_path(nodes));
        e->end_change();
        return remember_id(e, o->id);
    }
    if (name == "reversePath") {
        e->push_undo();
        for (auto *o : selected()) {
            auto nodes = path_to_nodes(editable_path_d(e, o));
            if (nodes.size() < 2) continue;
            std::vector<PathNode> out;
            out.reserve(nodes.size());
            PathNode start;
            start.type = 'M';
            start.x = nodes.back().x;
            start.y = nodes.back().y;
            start.close_after = nodes.back().close_after;
            out.push_back(start);
            for (int i = static_cast<int>(nodes.size()) - 1; i > 0; --i) {
                PathNode n;
                n.x = nodes[i - 1].x;
                n.y = nodes[i - 1].y;
                if (nodes[i].type == 'C') {
                    n.type = 'C';
                    n.x1 = nodes[i].x2;
                    n.y1 = nodes[i].y2;
                    n.x2 = nodes[i].x1;
                    n.y2 = nodes[i].y1;
                } else if (nodes[i].type == 'Q') {
                    n.type = 'Q';
                    n.x1 = nodes[i].x1;
                    n.y1 = nodes[i].y1;
                } else {
                    n.type = 'L';
                }
                out.push_back(n);
            }
            if (!out.empty()) out.back().close_after = nodes.back().close_after;
            store_editable_path_d(e, o, nodes_to_path(out));
            e->mark_dirty(o->id);
        }
        e->end_change();
        return remember_id(e, "");
    }
    if (name == "deleteSegment") {
        Object *o = node_edit_object(e, sa);
        if (!o) return remember_id(e, "");
        e->push_undo();
        auto nodes = path_to_nodes(editable_path_d(e, o));
        int idx = static_cast<int>(n1);
        if (idx >= 0 && idx + 1 < static_cast<int>(nodes.size()) && nodes[idx + 1].type != 'M') {
            PathNode copy = nodes[idx + 1];
            copy.type = 'M';
            nodes[idx + 1] = copy;
        }
        store_editable_path_d(e, o, nodes_to_path(nodes));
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
        for (auto const &id : e->doc.selection) {
            Object *o = e->find(id);
            if (!o) continue;
            convert_object_to_path(*o);
            Geom::PathVector pv = parse_path(object_path_d(*o));
            pv *= e->world_transform(o->id);
            d += write_path(pv);
            if (first) {
                style = o->style;
                first = false;
            }
        }
        for (auto const &id : e->doc.selection) remove_in(e->doc.layers, id);
        Object result;
        result.id = e->new_id("path");
        result.type = "path";
        result.d = d;
        result.style = style;
        e->current_layer()->children.push_back(result);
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
            Geom::PathVector pv = parse_path(o->d);
            if (pv.size() <= 1) {
                created.push_back(id);
                continue;
            }
            Style style = o->style;
            Geom::Affine tf = o->transform;
            remove_in(e->doc.layers, id);
            for (auto const &path : pv) {
                Object part;
                part.id = e->new_id("path");
                part.type = "path";
                Geom::PathVector one;
                one.push_back(path);
                part.d = write_path(one);
                part.style = style;
                part.transform = tf;
                e->current_layer()->children.push_back(part);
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

    e->error = "unknown command";
    return remember_id(e, "");
}

} // extern "C"
