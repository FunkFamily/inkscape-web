/* Same declarations as Inkscape src/trace/filterset.h, without GdkPixbuf. */
#ifndef INKSCAPE_TRACE_FILTERSET_H
#define INKSCAPE_TRACE_FILTERSET_H

#include "imagemap.h"

namespace Inkscape {
namespace Trace {

GrayMap grayMapGaussian(GrayMap const &gmap);
RgbMap rgbMapGaussian(RgbMap const &rgbmap);
GrayMap grayMapCanny(GrayMap const &gmap, double lowThreshold, double highThreshold);
GrayMap quantizeBand(RgbMap const &rgbmap, int nrColors);

} // namespace Trace
} // namespace Inkscape

#endif
