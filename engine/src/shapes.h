/* SPDX-License-Identifier: GPL-3.0-or-later
 * Shape geometry matching desktop Inkscape star, spiral, arc, and 3D box code.
 */
#ifndef INKSCAPE_WEB_SHAPES_H
#define INKSCAPE_WEB_SHAPES_H

#include <string>
#include <vector>

struct ShapeStar {
    double cx = 0, cy = 0, r1 = 1, r2 = 0.5;
    int sides = 5;
    double arg1 = 0, arg2 = 0;
    bool flatsided = false;
    double rounded = 0, randomized = 0;
};

struct ShapeArc {
    double cx = 0, cy = 0, rx = 1, ry = 1;
    double start = 0, end = 6.283185307179586;
    std::string arc_type = "slice";
};

struct ShapeSpiral {
    double cx = 0, cy = 0;
    double exp = 1, revo = 3, rad = 1, arg = 0, t0 = 0;
};

struct ShapePersp {
    double vpx[3] = {0, 300, 1};
    double vpy[3] = {0, 1000, 0};
    double vpz[3] = {800, 300, 1};
    double origin[3] = {400, 200, 1};
};

struct ShapeBox {
    double corner0[4] = {0, 0, 0, 1};
    double corner7[4] = {1, 1, 0.25, 1};
};

std::string shape_star_path(ShapeStar const &star);
std::string shape_arc_path(ShapeArc const &arc);
std::string shape_spiral_path(ShapeSpiral const &spiral);
ShapePersp shape_default_perspective(double width, double height);
std::vector<std::string> shape_box_face_paths(ShapeBox const &box, ShapePersp const &persp, double height);
std::vector<int> shape_box_face_types();
void shape_preimage(ShapePersp const &persp, double svg_x, double svg_y, double coord, int axis,
                    double height, double out[4]);
std::string shape_fmt(double v);

#endif
