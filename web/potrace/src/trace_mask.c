/* SPDX-License-Identifier: GPL-2.0-or-later
 * Trace a filled mask with Potrace, the same library Inkscape uses in
 * src/ui/tools/flood-tool.cpp and src/trace/potrace/inkscape-potrace.cpp.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "potracelib.h"

#define BM_WORDSIZE ((int)sizeof(potrace_word))
#define BM_WORDBITS (8 * BM_WORDSIZE)
#define BM_HIBIT (((potrace_word)1) << (BM_WORDBITS - 1))
#define bm_scanline(bm, y) ((bm)->map + (y) * (bm)->dy)
#define bm_index(bm, x, y) (&bm_scanline(bm, y)[(x) / BM_WORDBITS])
#define bm_mask(x) (BM_HIBIT >> ((x) & (BM_WORDBITS - 1)))
#define BM_USET(bm, x, y) (*bm_index(bm, x, y) |= bm_mask(x))

static potrace_bitmap_t *bm_new(int w, int h) {
  potrace_bitmap_t *bm = (potrace_bitmap_t *)malloc(sizeof(potrace_bitmap_t));
  if (!bm) return NULL;
  bm->w = w;
  bm->h = h;
  bm->dy = (w + BM_WORDBITS - 1) / BM_WORDBITS;
  bm->map = (potrace_word *)calloc((size_t)h, (size_t)bm->dy * BM_WORDSIZE);
  if (!bm->map) {
    free(bm);
    return NULL;
  }
  return bm;
}

static void append_path(char **out, size_t *len, size_t *cap, const char *chunk) {
  size_t n = strlen(chunk);
  if (*len + n + 1 > *cap) {
    size_t next = (*cap ? *cap * 2 : 4096);
    while (next < *len + n + 1) next *= 2;
    char *grown = (char *)realloc(*out, next);
    if (!grown) return;
    *out = grown;
    *cap = next;
  }
  memcpy(*out + *len, chunk, n);
  *len += n;
  (*out)[*len] = 0;
}

static void write_paths(potrace_path_t *path, char **out, size_t *len, size_t *cap, double ox, double oy, int height) {
  for (; path; path = path->sibling) {
    const potrace_curve_t *curve = &path->curve;
    if (curve->n == 0) continue;
    char buf[160];
    potrace_dpoint_t start = curve->c[curve->n - 1][2];
    snprintf(buf, sizeof(buf), "M %.3f %.3f", ox + start.x, oy + (height - start.y));
    append_path(out, len, cap, buf);
    for (int i = 0; i < curve->n; i++) {
      potrace_dpoint_t *seg = curve->c[i];
      if (curve->tag[i] == POTRACE_CORNER) {
        snprintf(buf, sizeof(buf), " L %.3f %.3f L %.3f %.3f",
                 ox + seg[1].x, oy + (height - seg[1].y),
                 ox + seg[2].x, oy + (height - seg[2].y));
      } else {
        snprintf(buf, sizeof(buf), " C %.3f %.3f %.3f %.3f %.3f %.3f",
                 ox + seg[0].x, oy + (height - seg[0].y),
                 ox + seg[1].x, oy + (height - seg[1].y),
                 ox + seg[2].x, oy + (height - seg[2].y));
      }
      append_path(out, len, cap, buf);
    }
    append_path(out, len, cap, " Z");
    if (path->childlist) write_paths(path->childlist, out, len, cap, ox, oy, height);
  }
}

/* mask is row-major, 1 = filled. Returns a malloc'd SVG path, or NULL. */
char *potrace_mask(const unsigned char *mask, int w, int h, int minx, int miny, int maxx, int maxy) {
  if (!mask || maxx < minx || maxy < miny) return NULL;
  int tw = maxx - minx + 1;
  int th = maxy - miny + 1;
  potrace_bitmap_t *bm = bm_new(tw, th);
  if (!bm) return NULL;
  for (int y = 0; y < th; y++) {
    for (int x = 0; x < tw; x++) {
      int sx = minx + x;
      int sy = miny + y;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      if (!mask[sy * w + sx]) continue;
      /* Potrace's y axis grows upward. Store the mask flipped so the
       * traced outline lands back in SVG coordinates after the flip below. */
      BM_USET(bm, x, th - 1 - y);
    }
  }
  potrace_param_t *param = potrace_param_default();
  if (!param) {
    free(bm->map);
    free(bm);
    return NULL;
  }
  param->turdsize = 0;
  potrace_state_t *st = potrace_trace(param, bm);
  free(bm->map);
  free(bm);
  if (!st || st->status != POTRACE_STATUS_OK) {
    if (st) potrace_state_free(st);
    potrace_param_free(param);
    return NULL;
  }
  char *out = NULL;
  size_t len = 0, cap = 0;
  write_paths(st->plist, &out, &len, &cap, minx, miny, th);
  potrace_state_free(st);
  potrace_param_free(param);
  return out;
}

void potrace_free(char *p) {
  free(p);
}
