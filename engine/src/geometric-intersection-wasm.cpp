/* SPDX-License-Identifier: LGPL-2.1-only OR MPL-1.1
 * WASM wrapper for lib2geom geometric-intersection.cpp.
 * Emscripten's Boost config sets BOOST_NO_FENV_H, and Boost.Numeric.Interval
 * then refuses to compile. Undefining the macro after boost/config.hpp is the
 * portability workaround recorded in docs/ARCHITECTURE.md. Geometry code is unchanged.
 */
#include <boost/config.hpp>
#ifdef BOOST_NO_FENV_H
#undef BOOST_NO_FENV_H
#endif
#include "../../third_party/lib2geom/src/2geom/geometric-intersection.cpp"
