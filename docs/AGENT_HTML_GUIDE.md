# Agent HTML drawing guide

This guide tells an agent how to draw with the Inkscape Web MCP server. The `apply_html` tool turns HTML into editable vector objects. The rules below match the current server. Features that the tool still cannot keep exactly are listed as limited.

Read the short version from the MCP initialize `instructions` field. Read this full guide as the MCP prompt `html_drawing_guide` or the resource `guide://html-drawing`. The same text lives in `docs/AGENT_HTML_GUIDE.md`.

## What the server can export today

The MCP server can return or save:

- **SVG**, from `get_svg` and `save_document`
- **PNG**, from `export_png`

`export_png` is a picture of the SVG made by the shared drawing engine. The engine itself does not yet draw PNG files. The browser editor still makes its own SVG and PNG in the browser.

The full Inkscape export list, including PDF and the other desktop formats, is a later task. This server does not export those formats today.

## How `apply_html` works

1. The HTML is cleaned. Scripts, click handlers, frames, and outside addresses are removed or blocked.
2. The cleaned page is laid out in a hidden Chrome page. Page JavaScript stays off. Network and file access stay blocked.
3. The server walks the laid-out boxes, text, images, and inline SVG.
4. Those items become objects in the shared drawing engine.

The result is a list of created object ids, warnings, blocked addresses, limits, and the SVG.

`apply_html` arguments:

| Argument | Meaning |
| --- | --- |
| `html` | HTML fragment or full page. Required. |
| `width` | Page width in pixels. Default `800`. |
| `height` | Page height in pixels. Default `600`. |
| `mode` | `replace` or `append`. Default `replace`. |
| `target` | `current` or `new`. Default `current` when a document is open, otherwise `new`. |

`mode: "replace"` always starts a new empty drawing at the given width and height, even if a document is already open. Existing objects are discarded.

`mode: "append"` with `target: "current"` keeps the open drawing and adds the new objects. Pass the open document's width and height so the HTML page is laid out at the same size.

`target: "current"` with no open document fails with `No document is open. Call create_document or set target to new.`

## Page size, units, and coordinates

- The page is a rectangle. Origin `(0, 0)` is the top-left corner.
- `x` increases to the right. `y` increases downward.
- Units are CSS pixels. The layout browser converts `in`, `cm`, `mm`, `pt`, and `%` into pixels before objects are created.
- `create_document` and `apply_html` both default to `800` by `600` pixels.
- Set `body` width and height to the page size, and set `margin: 0` on `html` and `body`, so the drawing fills the page.
- A box is placed from its laid-out border box, including padding and border.
- Text `y` is an approximate baseline. After `apply_html`, check the PNG if a line of text sits too high or too low.

## Supported HTML, CSS, and SVG

Use this subset. Each item becomes a real object you can list and edit.

| You write | The drawing gets |
| --- | --- |
| A visible element with a background color | A rectangle, or a path when the outline is not a simple rounded rectangle |
| A visible border | A stroke on that box. Width and color come from the top border. |
| The same corner radius on each corner | Rectangle `rx` and `ry` |
| A different corner radius on each corner | A path with a separate arc for each corner |
| `linear-gradient(...)` or `radial-gradient(...)` | A gradient definition and a fill of `url(#...)` |
| `conic-gradient(...)` | 48 clipped wedge paths. A pie chart can use this. |
| An outward `box-shadow` | A shadow shape behind the box, offset by the shadow distance and spread |
| A shadow blur | An SVG blur filter attached to the shadow shape |
| An inset `box-shadow` | A clipped even-odd path inside the box |
| CSS filters `blur`, `grayscale`, `saturate`, `hue-rotate`, `brightness`, `contrast`, `invert`, `opacity`, `sepia`, and `drop-shadow` | An SVG filter on the box |
| `background-image` that is a linear, radial, or conic gradient | A gradient fill or conic wedges |
| `background-image` that is a `data:image/...` URL | An image clipped to the box. Size, position, and repeat are kept. `cover` and `contain` use the picture's natural size. Repeat uses an SVG pattern. |
| `<img src="data:image/...">` | An image object |
| Text | A text object with font size, the first font family, and text color |
| Inline `<svg>` | Objects loaded by the same engine SVG loader. A `<circle>` becomes an ellipse. |
| 2D CSS transforms, including rotation | An SVG transform, when the untransformed box can be measured |
| A 3D CSS transform, including a parent `perspective` | The flat outline visible on the page, plus a warning. SVG cannot store a live 3D transform. |
| Flexbox, grid, padding, and absolute positioning | Used for layout. The objects keep the laid-out positions. |
| `data:` URLs and fragment `#` URLs | Allowed |
| Body background color or gradient | A page-sized rectangle |

Give text an explicit `font-family`, such as `sans-serif`. If you omit it, the layout browser may use its default serif font.

A cone gradient creates many wedge objects. Count those wedges against the 1500-object limit.

A 1×1 PNG as a `data:` URL, for tests and tiny marks:

```
data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==
```

## What is blocked, and why

These are removed or refused so a drawing page cannot run code or fetch files:

- `<script>` and `javascript:` URLs
- Event handler attributes such as `onclick`
- `<iframe>`, `<object>`, `<embed>`, `<frame>`, and `<foreignObject>`
- External `http:`, `https:`, and `file:` fetches
- Page JavaScript
- Network and file access from the render page
- Images and background images that are not `data:` URIs

A blocked picture is skipped. The rest of the page can still become objects. Check the `warnings` and `blocked` lists in the `apply_html` result.

## What is still limited

These CSS or HTML features still do not become a matching live effect:

- A live 3D transform. The saved drawing keeps the flat outline visible on the page, including parent `perspective`, and the tool warns `A 3D transform was saved as the flat outline visible on the page, because SVG cannot store a 3D transform.`
- A CSS filter name the tool does not know. That filter is skipped, and a warning such as `CSS filter url cannot become a vector object.` is returned.
- Repeating gradients such as `repeating-linear-gradient(...)`. Use a plain `linear-gradient`, `radial-gradient`, or `conic-gradient`.
- Borders that differ by side. The top border is used for the stroke.
- Bold, italic, and letter spacing. The text stays regular.
- Multi-line wrapping is approximate. Prefer short lines, or one text block per line.
- CSS rotation on an `<img>`. The image is placed on its laid-out box, without the CSS turn.
- HTML `id`, `class`, and `data-*` on ordinary elements. Those names are not copied onto the created rectangles and text.

If a requested look needs one of these, rebuild it with supported shapes, inline SVG, or the direct drawing tools.

## Naming with id, class, and data attributes

You may put `id`, `class`, and `data-*` on HTML so you can plan the page. `apply_html` does not copy those names onto rectangles, text, or images made from HTML. After the call, run `list_objects` and use the ids the engine assigned, such as `rect2` or `text4`.

Inline SVG is different. An `id` on an SVG element is kept when that element becomes an object. In the logo example, `mark-tile` and `mark-dot` stay as object ids. A `<circle id="mark-dot">` is listed as an ellipse with id `mark-dot`.

Use `list_objects` to find objects by type, fill, and text. Then pass those ids to `set_style`, `transform`, `group`, or `boolean_op`.

## Layers and groups

A new drawing starts with one layer, `Layer 1`. `apply_html` puts every new object on the current layer as a flat list of siblings. Nested HTML does not become groups.

The MCP server has `group` and `ungroup`. It does not yet have tools to add, rename, or switch layers. To keep a logo, card, or icon together:

1. Call `apply_html`.
2. Call `list_objects`.
3. Collect the ids that belong together. Skip the layer itself.
4. Call `group` with those ids. The objects must share one parent.

## Multi-step workflow

1. **Plan.** Choose the page size. Decide which parts are HTML and which parts need direct tools. List the pictures you will embed as `data:` URLs.
2. **Create the document.** Call `create_document` with the planned width and height.
3. **Apply HTML in sections.** Send the first section with `apply_html`, `mode: "replace"` or `target: "new"`, and the page size. Send later sections with `mode: "append"`, `target: "current"`, and the same width and height.
4. **List objects.** Call `list_objects`. Match ids by type, fill, and text.
5. **Edit.** Use `set_style`, `transform`, `add_text`, `add_shape`, `add_path`, `group`, `ungroup`, or `boolean_op`.
6. **Export a PNG and self-check.** Call `export_png`. Look at the picture. Fix spacing, missing fills, skipped images, and text that wrapped badly.
7. **Save.** Call `save_document` with a simple name such as `logo.svg`. You can also call `get_svg`.

## When to use HTML versus direct tools

Use `apply_html` when the drawing is a laid-out page: a logo lockup, a flyer, a card, a pie or bar chart, or a row of icons. HTML is the faster way to place boxes, text, gradients, filters, and inline SVG.

Use the direct tools when you need exact geometry or a later edit:

- `add_shape` for a star, polygon, ellipse, or rectangle at known coordinates
- `add_path` for a custom outline
- `boolean_op` to union, subtract, or intersect shapes
- `set_style` and `transform` to change objects that already exist
- `group` after `list_objects`, because HTML nesting does not create groups

A common mix: draw the page with `apply_html`, then use direct tools to recolor, move, or group the objects.

## Limits, error messages, and recovery

Limits:

- HTML size: 262144 bytes
- Render timeout: 8000 ms
- Maximum objects: 1500
- Request body: 1 MiB

| Message | What to do |
| --- | --- |
| `HTML is empty.` | Send a real HTML fragment or page. |
| `HTML is larger than 262144 bytes.` | Split the page into sections and append them. Shrink embedded `data:` images. |
| `HTML rendering timed out after 8000 ms.` | Simplify the page. Remove huge images and very deep nesting. |
| `HTML produced more than 1500 objects.` | Split the drawing. Avoid one element per letter or per tiny decoration. A cone gradient adds 48 wedges. |
| `HTML layout did not return drawable objects.` | Check that the page has visible boxes, text, images, or inline SVG. |
| `SVG still contained script or event handlers after sanitizing.` | Remove scripts and `on*` attributes from inline SVG and try again. |
| `No document is open. Call create_document or open_document first.` | Create or open a drawing, then retry the tool. |
| `No document is open. Call create_document or set target to new.` | Call `create_document`, or call `apply_html` with `target: "new"`. |

Also read `warnings`. Typical warnings:

- `A 3D transform was saved as the flat outline visible on the page, because SVG cannot store a 3D transform.`
- `CSS filter <name> cannot become a vector object.`
- `A background image was skipped because it was not a data: URI or a CSS gradient.`
- `An image was skipped because it was not a data: URI.`

If an outside image, repeating gradient, or unknown filter was requested, rebuild that part with a supported fill, a `data:` image, or a direct tool, then export a PNG again. If a 3D turn was requested, check the PNG of the saved outline.

## Worked examples

Each example below is valid for the current `apply_html` tool. Pass the listed width and height. The same HTML is stored in `mcp/examples/`.

### 1. Logo

Page: `480` by `240`. The dark page becomes a rectangle. The inline SVG keeps the ids `mark-tile` and `mark-dot`. The circle becomes an ellipse. The words become text objects. HTML ids such as `logo-lockup` are not copied.

Call:

```json
{
  "html": "<the logo HTML>",
  "mode": "replace",
  "target": "new",
  "width": 480,
  "height": 240
}
```

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    html, body { margin: 0; padding: 0; }
    body { width: 480px; height: 240px; background: #1b1b1b; font-family: sans-serif; }
    .lockup { display: flex; align-items: center; gap: 20px; padding: 48px 40px; }
    .word { color: #f4f1ea; font-size: 36px; line-height: 1; }
    .tag { color: #c8c2b4; font-size: 14px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="lockup" id="logo-lockup" data-role="logo">
    <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" id="logo-mark">
      <rect id="mark-tile" x="4" y="4" width="88" height="88" rx="20" fill="#e85d4c"></rect>
      <circle id="mark-dot" cx="48" cy="48" r="18" fill="#f4f1ea"></circle>
    </svg>
    <div>
      <div class="word">NORTHLINE</div>
      <div class="tag">Field studio</div>
    </div>
  </div>
</body>
</html>
```

After `apply_html`, `list_objects` should include `NORTHLINE`, `Field studio`, `mark-tile`, and `mark-dot`. Then `export_png` and `save_document`.

### 2. Business flyer

Page: `600` by `800`. The header uses a linear gradient. The offer card uses a uniform corner radius and an outward hard shadow.

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    html, body { margin: 0; padding: 0; }
    body { width: 600px; height: 800px; background: #f4f1ea; font-family: sans-serif; color: #1b1b1b; }
    .hero {
      margin: 0;
      padding: 36px 32px 28px 32px;
      background: linear-gradient(180deg, #1b1b1b, #3a332c);
      color: #f4f1ea;
    }
    .hero h1 { margin: 0 0 8px 0; font-size: 36px; color: #f4f1ea; }
    .hero p { margin: 0; font-size: 16px; color: #c8c2b4; }
    .body { padding: 28px 32px; }
    .body h2 { margin: 0 0 12px 0; font-size: 20px; }
    .body p { margin: 0 0 16px 0; font-size: 15px; line-height: 1.4; }
    .offer {
      margin: 8px 0 0 0;
      padding: 16px 18px;
      background: #ffffff;
      border: 2px solid #1b1b1b;
      border-radius: 12px;
      box-shadow: 6px 8px 0 #1b1b1b;
    }
    .offer strong { font-size: 18px; }
    .foot {
      margin: 28px 32px 0 32px;
      padding: 16px 18px;
      background: #e85d4c;
      color: #ffffff;
      border-radius: 12px;
    }
    .foot p { margin: 0; font-size: 15px; color: #ffffff; }
  </style>
</head>
<body>
  <div class="hero" id="flyer-hero" data-section="hero">
    <h1>Harbor Repair Co.</h1>
    <p>Same-week gutter and downspout service</p>
  </div>
  <div class="body" id="flyer-body" data-section="body">
    <h2>What we fix</h2>
    <p>Clogged gutters, loose hangers, and leaking corners on homes and small shops.</p>
    <div class="offer" id="flyer-offer" data-section="offer">
      <strong>Spring visit: $89</strong>
      <p>Includes a photo report after the work.</p>
    </div>
  </div>
  <div class="foot" id="flyer-foot" data-section="contact">
    <p>Call 555-0148 for a visit this week</p>
  </div>
</body>
</html>
```

Use `width: 600` and `height: 800`. The SVG should contain `Harbor Repair Co.`, a `linearGradient`, and the offer text.

### 3. Icon set

Page: `400` by `140`. Each icon is inline SVG plus a caption. SVG ids such as `home-bg` are kept. The search ring is a circle in SVG and becomes an ellipse.

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    html, body { margin: 0; padding: 0; }
    body { width: 400px; height: 140px; background: #f4f1ea; font-family: sans-serif; }
    .row { display: flex; gap: 16px; padding: 20px; }
    .icon { width: 80px; text-align: center; }
    .icon span { display: block; margin-top: 8px; font-size: 12px; color: #1b1b1b; }
  </style>
</head>
<body>
  <div class="row" id="icon-set" data-role="icons">
    <div class="icon" id="icon-home">
      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
        <rect id="home-bg" x="2" y="2" width="44" height="44" rx="10" fill="#1b1b1b"></rect>
        <path id="home-roof" d="M10 24 L24 12 L38 24 L34 24 L34 36 L14 36 L14 24 Z" fill="#f4f1ea"></path>
      </svg>
      <span>Home</span>
    </div>
    <div class="icon" id="icon-search">
      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
        <rect id="search-bg" x="2" y="2" width="44" height="44" rx="10" fill="#4f8cc9"></rect>
        <circle id="search-ring" cx="22" cy="22" r="8" fill="none" stroke="#f4f1ea" stroke-width="3"></circle>
        <path id="search-handle" d="M28 28 L36 36" fill="none" stroke="#f4f1ea" stroke-width="3"></path>
      </svg>
      <span>Search</span>
    </div>
    <div class="icon" id="icon-plus">
      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
        <rect id="plus-bg" x="2" y="2" width="44" height="44" rx="10" fill="#e85d4c"></rect>
        <path id="plus-mark" d="M24 14 L24 34 M14 24 L34 24" fill="none" stroke="#f4f1ea" stroke-width="3"></path>
      </svg>
      <span>Add</span>
    </div>
    <div class="icon" id="icon-check">
      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
        <rect id="check-bg" x="2" y="2" width="44" height="44" rx="10" fill="#2f6f4e"></rect>
        <path id="check-mark" d="M14 25 L21 32 L34 16" fill="none" stroke="#f4f1ea" stroke-width="3"></path>
      </svg>
      <span>Done</span>
    </div>
  </div>
</body>
</html>
```

Use `width: 400` and `height: 140`. After listing, you can group each icon's objects if you want them to move together.

### 4. Infographic chart

Page: `640` by `400`. This pie uses a cone gradient. The tool turns that gradient into clipped wedge paths. A live 3D transform is still not stored; this chart stays flat.

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    html, body { margin: 0; padding: 0; }
    body { width: 640px; height: 400px; background: #ffffff; font-family: sans-serif; color: #1b1b1b; }
    h1 { margin: 24px 28px 8px 28px; font-size: 22px; }
    .note { margin: 0 28px 20px 28px; font-size: 13px; color: #555555; }
    .row { display: flex; align-items: center; gap: 36px; padding: 0 28px; }
    .pie {
      width: 180px;
      height: 180px;
      border-radius: 90px;
      background: conic-gradient(#4f8cc9 0 40%, #2f6f4e 40% 70%, #e85d4c 70% 100%);
    }
    .legend { font-size: 15px; }
    .legend div { margin: 0 0 10px 0; }
    .swatch { display: inline-block; width: 12px; height: 12px; margin-right: 8px; }
  </style>
</head>
<body>
  <h1>Jobs closed by quarter</h1>
  <p class="note">Share of closed jobs across the first three quarters.</p>
  <div class="row" id="jobs-chart" data-role="chart">
    <div class="pie" id="jobs-pie"></div>
    <div class="legend">
      <div><span class="swatch" style="background:#4f8cc9"></span>Q1 · 40%</div>
      <div><span class="swatch" style="background:#2f6f4e"></span>Q2 · 30%</div>
      <div><span class="swatch" style="background:#e85d4c"></span>Q3 · 30%</div>
    </div>
  </div>
</body>
</html>
```

Use `width: 640` and `height: 400`. The SVG should contain the title, the legend text, clipped wedge paths, and no leftover `conic-gradient` CSS.

### 5. Editing an existing drawing

Start with this card. Page: `420` by `260`.

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    html, body { margin: 0; padding: 0; }
    body { width: 420px; height: 260px; background: #f4f1ea; font-family: sans-serif; }
    .card {
      margin: 28px;
      padding: 20px;
      background: #ffffff;
      border: 2px solid #1b1b1b;
      border-radius: 16px;
    }
    h1 { margin: 0 0 8px 0; font-size: 24px; color: #1b1b1b; }
    p { margin: 0; font-size: 14px; color: #333333; }
  </style>
</head>
<body>
  <div class="card" id="shop-card" data-role="card">
    <h1>Open today</h1>
    <p>Walk-in repairs until 6 pm.</p>
  </div>
</body>
</html>
```

Then edit with direct tools:

1. `create_document` with `width: 420` and `height: 260`.
2. `apply_html` with the card HTML, `mode: "replace"`, `target: "current"`, `width: 420`, `height: 260`.
3. `list_objects`. Find the white card rectangle by its fill and stroke, and find the text `Open today`. The HTML id `shop-card` will not be in that list.
4. `set_style` on the card: `fill: "#fff7e8"`, `stroke: "#e85d4c"`, `stroke_width: 3`.
5. `set_style` on the title text: `fill: "#e85d4c"`.
6. `group` the card objects if they should move together.
7. `export_png` and check the picture.
8. `save_document` with `name: "shop-card.svg"`.

To add a second section later, keep the drawing open and call `apply_html` with `mode: "append"`, `target: "current"`, and the same page size.
