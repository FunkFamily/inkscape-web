/* SPDX-License-Identifier: GPL-2.0-or-later
 * Browser SIOX foreground extraction using Inkscape's SIOX engine.
 */
#include "siox.h"

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define INK_TRACE_API EMSCRIPTEN_KEEPALIVE
#else
#define INK_TRACE_API
#endif

extern "C" {

INK_TRACE_API int ink_siox_rgba(
    unsigned char *rgba, int width, int height,
    unsigned char const *mask)
{
    if (!rgba || !mask || width <= 0 || height <= 0) return 0;
    Inkscape::Trace::SioxImage image(rgba, width, height);
    for (int y = 0; y < height; y++) {
        for (int x = 0; x < width; x++) {
            unsigned char const *p = mask + (y * width + x) * 4;
            float a = p[3] / 255.0f;
            float cm = Inkscape::Trace::Siox::CERTAIN_BACKGROUND_CONFIDENCE
                + (Inkscape::Trace::Siox::UNKNOWN_REGION_CONFIDENCE
                   - Inkscape::Trace::Siox::CERTAIN_BACKGROUND_CONFIDENCE) * a;
            image.setConfidence(x, y, cm);
        }
    }
    Inkscape::Async::Progress<double> progress;
    try {
        auto result = Inkscape::Trace::Siox(progress).extractForeground(image, 0xffffff);
        result.writeRgba(rgba);
        return 1;
    } catch (...) {
        return 0;
    }
}

} // extern "C"
