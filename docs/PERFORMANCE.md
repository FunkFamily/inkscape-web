# Performance baselines

These are measured numbers from this phase. They are not promises.

Nobody should read this file as a claim of 60 fps. The pan numbers below are frame times from one headless run. Some frames were under 16.7 ms and some were not.

## How the numbers were measured

- Date: 2026-12-29
- Machine: Linux cloud VM, headless Google Chrome 157.0.8103.50
- Page: `http://127.0.0.1:8080/` served by `bash scripts/serve.sh`
- Harness: open the editor, then either reload until the status line says Ready, or open `?bench=1`
- Drawing used for large-file tests: a generated SVG grid of filled rectangles with a 1 px stroke. 10,000 objects means 10,000 rectangles, not a filtered Inkscape illustration
- Canvas backend in this run: **WebGL2**. The editor asks for WebGPU first. In this headless Chrome, WebGPU started and then failed to present (`A valid external Instance reference no longer exists`), so the page fell back to WebGL2
- Graphics in this run used Chrome’s software GL path (SwiftShader / ANGLE). A desktop GPU can be faster or slower. These numbers describe this measurement, not every computer

### What is CPU and what is GPU

- **CPU, main thread:** tile raster with Canvas 2D, Path2D hit-testing, overlay handles, and the benchmark timer
- **CPU, worker:** SVG load/save, the in-memory scene graph, undo diffs, and Livarot/lib2geom booleans
- **GPU:** compositing already-rasterized 256×256 tiles onto the screen with WebGL2, or WebGPU when that backend can present
- Object shapes are **not** tessellated into GPU triangles in this phase. The GPU moves tile images. The CPU draws the vectors into those tiles
- PNG export still rasterizes the SVG in the browser with an image element and a 2D canvas. That is a CPU path. It is not desktop Inkscape’s Cairo PNG writer

## Measured baselines

| Check | Result | How |
|---|---|---|
| Startup, navigation to Ready | 237, 245, 270, 443, 503 ms. Median **270 ms** | Five fresh Chrome launches. Timer started at reload and stopped when the status line said Ready. Local storage was cleared first |
| Startup inside the editor boot | **130 ms** | `performance.now()` from canvas/engine boot to Ready, one `?bench=1` run |
| Open 1,000-object SVG | **103 ms** | Worker `loadSvg` plus scene-graph sync and first paint |
| Open 5,000-object SVG | **211 ms** | Same method |
| Open 10,000-object SVG | **425 ms** | Same method. File size 1,090,140 bytes. 10,000 objects were present after load |
| Pan a 10,000-object drawing | 40 frames. Median **0.5 ms**. 95th percentile **12.7 ms**. Slowest frame **111.1 ms** | Zoom 35%. Each step moved the view by 8×3 CSS pixels, called paint, then waited for `requestAnimationFrame`. The last recorded frame spent 0 ms in new tile raster and 0.4 ms in GPU composite, because those tiles were already cached |
| Boolean union | **8 ms** | Two overlapping 80×80 rectangles, worker round trip included |
| Export SVG, 10,000 objects | **71 ms** | Worker `saveSvg`. Output 1,250,277 bytes |
| Export PNG, 10,000-object document | **586 ms** | Browser SVG image decode plus canvas `toBlob`. Download click was included in the timer |

The 10,000-object pan test did run. It is a rectangle grid, so it does not stand in for text, filters, or markers.

## What these numbers do not say

- They do not say the editor holds 60 fps on every pan frame. The slowest measured pan frame was 111 ms
- They do not say WebGPU was the backend that produced the pan numbers. This run used WebGL2 after WebGPU present failed in headless Chrome
- They do not say GPU pixels match desktop Inkscape. Export identity is still a later phase
- Undo storage after the small boolean drawing was 683 estimated bytes across 3 undo steps. That check only shows the undo stack is no longer keeping a full SVG copy of that tiny document

## Repeat the measurement

```bash
bash scripts/serve.sh
```

Then open `http://127.0.0.1:8080/?bench=1` and read the JSON block at the bottom of the page. Or time a normal reload until the status line says Ready.
