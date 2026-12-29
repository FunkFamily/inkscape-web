/* Minimal GLib C shim for compiling Inkscape livarot without GLib.
 * Livarot only needs allocation, asserts, warnings, and a random helper.
 * This is not a GLib replacement for the rest of Inkscape.
 */
#ifndef INKSCAPE_WEB_GLIB_SHIM_H
#define INKSCAPE_WEB_GLIB_SHIM_H

#include <assert.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef int gboolean;
typedef char gchar;
typedef unsigned int guint;
typedef int gint;

#ifndef TRUE
#define TRUE 1
#endif
#ifndef FALSE
#define FALSE 0
#endif

static inline void *g_malloc(size_t n) { return malloc(n ? n : 1); }
static inline void *g_malloc0(size_t n) { return calloc(1, n ? n : 1); }
static inline void *g_realloc(void *p, size_t n) { return realloc(p, n ? n : 1); }
static inline void g_free(void *p) { free(p); }

#define g_assert(expr) assert(expr)
#define g_assert_not_reached() assert(0 && "g_assert_not_reached")

static inline void g_warning(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    fputs("livarot warning: ", stderr);
    vfprintf(stderr, fmt, ap);
    va_end(ap);
}

static inline void g_error(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    fputs("livarot error: ", stderr);
    vfprintf(stderr, fmt, ap);
    va_end(ap);
    abort();
}

static inline double g_random_double_range(double begin, double end)
{
    double t = (double)rand() / ((double)RAND_MAX + 1.0);
    return begin + t * (end - begin);
}

#ifdef __cplusplus
}
#endif

#endif
