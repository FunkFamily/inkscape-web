# Window system: how Inkscape’s windows can live in a browser

This document answers one question: can the web app show Inkscape’s real windows, dialogs, and docking, and if not, what should we build instead?

The earlier architecture plan said Inkscape’s desktop window system cannot run in a browser. That sentence is now too strong. The desktop window *manager* still cannot run inside a browser tab. The GTK *interface* can. Two independent projects already show a real Inkscape window, with menus, toolbox, canvas, and docked dialogs, running inside Chrome with no application server.

This project should still **not** make that GTK-in-the-browser port the main editor. The recommended main path is a browser-native window and dock manager that copies Inkscape’s layout, plus a later thin GTK-like layer if we want to reuse more of Inkscape’s own dialog code. A Linux virtual machine in the browser can be a separate “run real Inkscape” mode. It should not be the everyday editor.

Research date: 29 December 2026. Live pages were opened in Google Chrome 157. Download sizes below were measured from those live sites on that date.

---

## How to read this

1. Read the next section, **In plain words**. That is the whole finding.
2. Read **Recommendation** if you want the decision and the risks.
3. Read the later sections only if you want the evidence: desktop window systems, each browser approach, and the small docking prototype.

Nothing in this pull request is the finished editor. The prototype only shows docking and floating dialogs.

---

## In plain words

A desktop program does not draw its own title bar onto the raw screen. It asks the operating system for a window. The operating system then:

- gives the program a rectangle of pixels
- sends mouse and keyboard events to the window that should receive them
- stacks windows, including dialogs and menus
- shares the clipboard
- handles drag and drop between programs

On Linux that job is done by X11 or Wayland. On Windows it is done by the Desktop Window Manager. On a Mac it is done by WindowServer. GTK, the toolkit Inkscape uses, sits on top of those systems. Inkscape itself also has its own docking: dialogs such as Fill and Stroke usually sit in a stack on the right, and they can be torn off into floating windows.

A browser tab is already a window. It does not give a web page a second desktop. The page cannot start the real X11 or Wayland system, and it cannot ask Windows or macOS to manage extra native windows for a GTK program, unless the whole Linux desktop is emulated.

That used to be taken to mean “GTK cannot run in a browser.” That is no longer true. GTK has a backend called Broadway that draws GTK windows as HTML. Broadway was designed to talk to a server. Two public projects patched it so the GTK program, the Broadway display, and the web page all run inside the user’s browser:

- [Vectomira](https://vectomira.com/app/) runs Inkscape 1.5 alpha with GTK 4. The first visit is advertised as 16 MB. This research opened it in Chrome 157 and saw the real Inkscape layout: menus, toolbox, canvas, Fill and Stroke, Layers and Objects, colour palette, and status bar.
- [Inkscape Web by Jacob Trock](https://jake.trock.com/inkscape/) runs Inkscape 1.4.4 with GTK 3. This research opened that page too and saw the same kind of real Inkscape window. The uncompressed download is large: about 45 MB of WebAssembly, 11 MB of JavaScript glue, and 49 MB of program data.

So a true one-for-one Inkscape window **can** appear in a browser today. It is not the best main path for this project, for these reasons:

- GTK’s own developers deprecated Broadway in 2025 and plan to remove it in GTK 5. Nobody at GTK is maintaining it.
- Those ports needed thousands of lines of patches. They are not an official GTK or Inkscape product.
- Vectomira currently asks for Chrome or Edge 137 or later, on a computer. Firefox, Safari, and phones are listed as not working yet.
- The GTK canvas is Inkscape’s desktop canvas, not the GPU canvas this project’s architecture plan wants for fast pan and zoom.
- Fonts, PDF import, and some other desktop features are still missing in the public Vectomira build.

The safer main path is the one Figma, Photopea, Google Docs, and VS Code already use: draw the document with a fast canvas, and build the menus, toolbars, and dialogs as ordinary web interface that looks and behaves like Inkscape. A small prototype in this pull request shows that docking and floating dialogs can be done that way.

A Linux virtual machine in the browser, such as WebVM, can run the real desktop Inkscape, windows and all. That is useful as a separate compatibility mode. It is a poor everyday editor: the download is large, the program is slower than native, GPU acceleration is limited, and CheerpX, the engine behind WebVM, is not fully open source.

---

## Recommendation

**Main editor.** Build a browser-native window and dock manager that mirrors Inkscape’s layout:

- menu bar
- tool controls bar
- left toolbox
- canvas in the middle
- dialog dock on the right
- colour palette and status bar
- dialogs that can dock, tab, and float

Keep the drawing canvas on the GPU path already described in [`ARCHITECTURE.md`](ARCHITECTURE.md). Do not put GTK inside the main editor.

**Later reuse.** If rewriting every dialog by hand becomes the bottleneck, add a thin GTK-like layer: windows, widgets, and events with names close to GTK, implemented in the browser. That layer would let more of Inkscape’s real dialog code be reused. It is extra work, not the first step.

**Do not use as the main editor:**

- GTK Broadway on a server. That is remote display, not a program running on the user’s machine.
- A Linux VM as the everyday UI. Keep it, if wanted, as a labelled “run real Inkscape” mode.
- Qt for WebAssembly. Qt is a useful reference design. Inkscape is a GTK program, so a Qt rewrite would throw away the interface we are trying to match.

**GTK-in-WebAssembly.** Treat Vectomira and Inkscape Web as proof that a one-for-one GTK window is possible, and as a source of patches and lessons. Do not adopt either port as this repository’s product without a separate decision. Broadway is deprecated, the ports are unofficial, and they fight the GPU canvas plan.

### Is the earlier “cannot run in a browser” claim still true?

Partly.

Still true:

- The desktop window manager cannot run in a normal browser tab.
- A browser cannot give a GTK program real X11, Wayland, Windows, or macOS windows.
- Native print dialogs, desktop fontconfig, and spawning helper programs are still blocked.

No longer true:

- “GTK itself cannot run in a browser.”
- “Inkscape’s real windows cannot appear in a browser.”

How close we can get:

| Goal | How close |
|---|---|
| Same menus, toolbox, dock, and dialogs | Very close with a browser-native layout. Closest with a GTK WebAssembly port. |
| Same GTK widgets and dialog code | Only with a GTK port, or with a large compatibility layer. |
| Same canvas pixels as desktop Inkscape | Closest with Inkscape’s own Cairo canvas, including a GTK port or a VM. A GPU canvas must be proven against desktop output. |
| Fast pan and zoom on the user’s GPU | Best with a browser-native GPU canvas. Weakest in a VM, and unproven for the GTK ports. |
| Works in current Chrome, Firefox, Safari | Realistic for a browser-native UI. Not true today for the public GTK ports. |

### Rough effort and risks

These are engineering sizes, not calendar promises.

| Path | Size | Main risks |
|---|---|---|
| Browser-native dock and chrome | Medium. The prototype is a few files. Matching every Inkscape dialog is the large part, already listed in [`PARITY.md`](PARITY.md). | The interface can look like Inkscape and still miss shortcuts, docking details, and accessibility. |
| Thin GTK-like layer | Large. | Easy to rebuild GTK badly. Only worth it after the layout and a few real dialogs exist. |
| Adopt or rebuild a GTK WebAssembly port | Large, and ongoing. Vectomira’s own notes list 55 applied patches and a 45-minute library build. | Broadway removal in GTK 5, browser limits, single-thread stalls, large download, unofficial maintenance. |
| VM “real Inkscape” mode | Small to wrap a public demo. Large to ship as a product. | CheerpX licence and self-hosting rules, 32-bit guests, slow graphics, huge disk images. This research did not boot Inkscape inside WebVM. |

---

## 1. How a desktop window system works

### 1.1 The shared idea

Every desktop window system has the same jobs:

1. **Surfaces or windows.** Each window is a rectangle of pixels, sometimes with a title bar.
2. **Stacking and focus.** One window is in front. Keyboard input goes to the focused window.
3. **Input.** Mouse, keyboard, touch, and text composition are routed to the right window.
4. **Clipboard.** Copy and paste go through a system clipboard, not through each program’s private memory.
5. **Drag and drop.** A drag starts in one window and can finish in another.
6. **Popups and dialogs.** Menus, tooltips, and dialogs are windows too, often attached to a parent window.
7. **Compositing.** A compositor takes each window’s pixels and combines them into one screen image, usually with the GPU.

### 1.2 X11

X11 is a client-server system. The X server owns the display and input devices. Programs are clients. A separate window manager decides decorations, placement, and stacking. A compositor can redirect each window to an off-screen buffer and combine the buffers.

Sources: [X.Org concepts](https://www.x.org/guide/concepts/), [Wayland’s comparison of X and Wayland](https://wayland.freedesktop.org/docs/book/Architecture.html).

X11 is still common, but GTK deprecated its X11 backend in GTK 4.17.4 and plans to remove it in GTK 5. See [GTK 4.17.4 news](https://gitlab.gnome.org/GNOME/gtk/-/raw/gtk-4-20/NEWS) and [Phoronix, 1 February 2025](https://www.phoronix.com/news/GTK-X11-Now-Deprecated).

### 1.3 Wayland

In Wayland the compositor **is** the display server. A program draws into a buffer, attaches that buffer to a surface, and commits it. The compositor decides where the surface appears and which surface receives input. Clients do not see each other’s surfaces.

Source: [Wayland architecture](https://wayland.freedesktop.org/docs/book/Architecture.html), [Wayland protocol](https://wayland.freedesktop.org/docs/book/Protocol.html).

### 1.4 Windows Desktop Window Manager

Since Windows Vista, programs do not draw straight to the screen. Drawing is redirected to off-screen surfaces. The Desktop Window Manager combines those surfaces into the desktop image.

Source: [Microsoft, Desktop Window Manager](https://learn.microsoft.com/en-us/windows/win32/dwm/dwm-overview).

### 1.5 macOS WindowServer

WindowServer composites each app’s windows into the display image and routes input to the window under the pointer. Apps draw their own window contents. WindowServer places and stacks them.

Source: [The Eclectic Light Company, WindowServer](https://eclecticlight.co/2020/06/08/windowserver-display-compositor-and-input-event-router/).

### 1.6 How GTK sits on top

GTK is split into three parts:

- **GTK**: widgets such as buttons, menus, and windows
- **GDK**: the window-system layer
- **GSK**: the scene graph and renderers, including Cairo, OpenGL, and Vulkan

GDK backends named in GTK 4 documentation and runtime help include Wayland, X11, Windows, macOS, and Broadway. Android support was added as experimental in GTK 4.17.4.

Sources: [GTK 4 overview](https://docs.gtk.org/gtk4/overview.html), [running GTK applications](https://docs.gtk.org/gtk4/running.html).

Inkscape 1.5 requires GTK 4.14. Its own window layout is documented in the [Inkscape Beginners’ Guide](https://inkscape-manuals.readthedocs.io/en/1.3/interface.html): menu, tool controls, left toolbox, canvas, commands bar, snap controls, palette, status bar, and a dialog dock on the right. Dialogs can be docked or floated. The docking code lives in Inkscape’s `DialogNotebook`, `DialogContainer`, and `DialogWindow` classes.

---

## 2. Ways to put a GTK desktop UI in a browser

For each approach: does it run fully on the user’s machine, how heavy is it, what input and file limits apply, does it use the GPU, what is the licence, how mature is it, and would it give a true one-for-one Inkscape UI?

“Fully client-side” means the drawing work happens in the user’s browser, on the user’s machine. A static download of the program is allowed. A server that runs Inkscape and streams pictures is not.

### 2.1 GTK Broadway, the official way

**What it is.** Broadway is GTK’s HTML5 backend. You start `gtk4-broadwayd`, set `GDK_BACKEND=broadway`, and open a browser at the Broadway port. GTK draws the interface as HTML and sends updates over a websocket.

**Current status.** GTK documentation still describes Broadway, and also says it was an experiment, is not the most actively developed backend, and may lag the rest of GDK. GTK 4.17.4 deprecated the Broadway backend. GTK 4.19.3 deprecated the Broadway renderer. GTK developers plan to remove Broadway in GTK 5. It is still present in GTK 4.

Sources: [GTK 4 Broadway](https://docs.gtk.org/gtk4/broadway.html), [deprecation merge request](https://gitlab.gnome.org/GNOME/gtk/-/merge_requests/8146), [GTK blog, winter 2025](https://blogs.gnome.org/gtk/author/matthiasc-2/).

| Question | Answer |
|---|---|
| Fully client-side? | No. The GTK program and Broadway server run on a machine outside the tab. |
| Performance | Fine for a demo on a local machine. Poor as a product if every click travels to a server. |
| Download size | The browser downloads a page. The heavy program stays on the server. |
| Input, clipboard, files | Limited by both Broadway and the browser. |
| GPU | Broadway is not the GPU path this project wants. |
| Licence | GTK is LGPL. |
| Maturity | Official, but deprecated and unmaintained. |
| One-for-one Inkscape UI? | Yes, if desktop Inkscape is running behind it. That still fails the “runs on the user’s machine” rule. |

### 2.2 GTK compiled to WebAssembly, with Broadway inside the page

**What it is.** Compile GTK and Inkscape to WebAssembly. Patch Broadway so the display server is not a separate process. The page hosts the GTK windows.

This is the approach that changes the earlier plan.

**Vectomira.** Public source: [github.com/vectomira/vectomira](https://github.com/vectomira/vectomira), created 22 December 2026, GPL-3.0. The README says the interface is real GTK: Broadway runs inside the page, with no streaming and no application server. Inkscape tag `INKSCAPE_1_5_ALPHA`, GTK 4.22. The public site says the first visit downloads 16 MB and needs Chrome or Edge 137 or later on a computer.

Measured on 29 December 2026 from the live app page:

| File | Uncompressed | Brotli download |
|---|---:|---:|
| `inkscape.wasm` | 35,309,197 bytes | 7,719,284 bytes |
| `dati.data` | 18,012,421 bytes | 2,813,830 bytes |
| `estensioni.data` | 1,814,522 bytes | 272,644 bytes |

The live editor opened in Chrome 157 and showed a real Inkscape window titled “New document 1 - Vectomira”, with Fill and Stroke and Layers and Objects docked on the right. Vectomira’s own site lists missing first-version features: PDF and CorelDRAW import, the computer’s own fonts, and spell checking. It also says 138 of 161 bundled extensions completed its browser test. Python extensions download about 13 MB more on first use.

Vectomira’s patch list is the real cost of this path. Examples: GLib patches for Emscripten, Broadway client and server in one page, raw pixels instead of PNG frames, clipboard and window titles bridged to the page, drag-and-drop fixes, canvas tiles drawn on the main thread, and background work run on the main loop because the port is single-threaded. A long filter or trace can freeze the page.

**Inkscape Web, Jacob Trock.** Live page: [jake.trock.com/inkscape](https://jake.trock.com/inkscape/). Source: [github.com/JakeTrock/inkscape-wasm](https://github.com/JakeTrock/inkscape-wasm). The repository has no licence file. The findings log describes a GTK 3 Broadway bridge, many GLib and GTK signature patches, and a working GUI that can draw a rectangle and save. This research opened the live page in Chrome 157 and saw a real Inkscape window with Fill and Stroke docked.

Measured uncompressed sizes on 29 December 2026:

| File | Bytes |
|---|---:|
| `inkscape.wasm` | 44,981,855 |
| `inkscape.js` | 10,740,919 |
| `inkscape.data` | 49,394,878 |

**Other GTK WebAssembly forks.** [udevbe/gtk-emscripten](https://github.com/udevbe/gtk-emscripten) is a small GTK fork described as a WebAssembly port. [discere-os/gtk.wasm](https://github.com/discere-os/gtk.wasm) is another GTK fork with WebAssembly topics. Neither is an official GNOME backend. Emscripten maintainers have called a GTK port highly non-trivial. GLib still has no official WebAssembly support; working ports rely on patches.

Sources: [Emscripten issue 13983](https://github.com/emscripten-core/emscripten/issues/13983), [GLib WebAssembly discussion](https://discourse.gnome.org/t/wasm-support-in-glib/26752).

| Question | Answer |
|---|---|
| Fully client-side? | Yes, once the program is downloaded. Vectomira and Inkscape Web both ran in this research without an application server. |
| Performance | Usable for a first look. Vectomira’s patches say canvas tiles and background jobs run on the main thread, so heavy work can stall the page. This research did not measure frame rate. |
| Download size | Vectomira is the smaller public build: about 16 MB advertised, with the three startup files about 10.8 MB brotli. Inkscape Web is much larger uncompressed. |
| Input, clipboard, files | Possible, but only after extra bridges. Vectomira patched clipboard, drag and drop, and file open/save through the page. Browser clipboard and file rules still apply. |
| GPU | These ports reuse GTK and Inkscape’s desktop canvas. They do not give this project’s planned WebGPU canvas. |
| Licence | GTK and GLib are LGPL. A complete Inkscape binary is GPL-3.0-or-later. Serving the WebAssembly to a browser is distribution, so corresponding source must be offered. Jake Trock’s repository currently shows no licence. |
| Maturity | Working public demos, unofficial, heavily patched, tied to deprecated Broadway. |
| One-for-one Inkscape UI? | Closer than any other client-side path. The screenshots show the real GTK layout. It is still not identical: fonts, some imports, and desktop integration differ. |

### 2.3 A Wayland compositor in the browser

**What it is.** [Greenfield](https://github.com/udevbe/greenfield) is a Wayland compositor written for the browser. It can show remote Linux programs, or WebAssembly programs that speak Wayland.

**Current status.** The GitHub repository is active enough to have been pushed on 12 November 2026, with 1,297 stars. Licence: AGPL-3.0. Remote programs still run on a server. Local WebAssembly programs need Greenfield’s SDK and Wayland support. A 2024 FOSDEM talk listed unfinished work: sound, more protocols, a Mesa port, and a Linux kernel port.

Sources: [Greenfield README](https://github.com/udevbe/greenfield), [FOSDEM 2024 slides](https://archive.fosdem.org/2024/events/attachments/fosdem-2024-3219-greenfield-wayland-in-the-browser-an-update/slides/22822/Greenfield_TMiP1VS.pdf).

| Question | Answer |
|---|---|
| Fully client-side? | Only for programs already compiled to WebAssembly or JavaScript. Remote Linux Inkscape is server-side. |
| Performance | The project has claimed remote gaming-class speed. That is not a measurement of Inkscape. |
| Download size | The compositor is modest. A full GTK Inkscape client would still be a large extra download. |
| Input, clipboard, files | Wayland protocols must be reimplemented against browser APIs. |
| GPU | Greenfield uses WebGL. A GTK Wayland client in WebAssembly would still need a working GTK Wayland stack in the browser. |
| Licence | AGPL-3.0. That is compatible with this GPL project only with care, and it is stricter about network use. |
| Maturity | Real research software, not an Inkscape product. |
| One-for-one Inkscape UI? | Possible in theory if GTK and Inkscape were ported as Wayland clients. That port does not exist as a maintained product. |

### 2.4 A Linux virtual machine in the browser

**CheerpX and WebVM.** [WebVM](https://webvm.io) runs a Linux guest in the browser. WebVM 2.0 added Xorg and a small desktop. Graphical output uses a canvas and the Linux KMS API. CheerpX currently supports 32-bit x86 guests. 3D acceleration is not supported yet. Leaning Technologies has said complex programs may run about 5 to 10 times slower than native.

WebVM’s own code is Apache-2.0. CheerpX is proprietary. The community licence allows personal, open-source, and evaluation use, and does **not** allow self-hosting or redistribution. A public product that ships CheerpX needs a commercial licence.

Sources: [WebVM README](https://github.com/leaningtech/webvm), [WebVM 2.0](https://labs.leaningtech.com/blog/webvm-20), [CheerpX 1.0](https://labs.leaningtech.com/blog/cx-10), [CheerpX licensing](https://cheerpx.io/licensing), [cheerpx-meta limitations](https://github.com/leaningtech/cheerpx-meta).

A public kiosk, [xt-ml/inkscape](https://github.com/xt-ml/inkscape), says it runs native X11 Inkscape in an Alpine guest. Its README says the first start downloads and installs Inkscape and can take several minutes. This research did not boot that kiosk or measure Inkscape inside it. The public page loaded as a ShadowClaw assistant shell, not as a measured Inkscape session.

**v86.** [v86](https://copy.sh/v86/) is a BSD-2-Clause x86 emulator. It can boot Linux, but only 32-bit guests, with a CPU around Pentium 4 level and no 64-bit support. Graphical desktops can boot, slowly. It is the fully open-source VM option, and the weaker one for a modern Inkscape.

| Question | CheerpX / WebVM | v86 |
|---|---|---|
| Fully client-side? | Yes, after the disk image is downloaded. Package installs need a network relay. | Yes, after the disk image is downloaded. |
| Performance | Better than older emulators, still well below native. No 3D. | Slow for a desktop GUI. |
| Download size | Large disk images. First graphical boot is heavy. | Large disk images. Desktop boots can take minutes. |
| Input, clipboard, files | The guest sees a virtual PC. Browser clipboard and file sharing need extra bridges. | Same kind of limits. |
| GPU | 2D canvas output. No guest 3D yet. | Emulated VGA. No real GPU for the guest. |
| Licence | WebVM Apache-2.0. CheerpX proprietary, with self-hosting limits. | BSD-2-Clause. |
| Maturity | Real product demos, including an Alpine desktop. | Mature emulator, weak for current desktop Inkscape. |
| One-for-one Inkscape UI? | Yes, because it is real Inkscape. The surrounding experience is a virtual PC, not a web app. | Possible only with an old 32-bit Inkscape, and slowly. |

### 2.5 Qt for WebAssembly, as a reference design

Qt can compile a Qt program to WebAssembly. Each Qt window becomes HTML and a canvas. A compositor paints dirty windows on animation frames. This is the official example of a desktop toolkit growing a browser window system.

Useful lessons from [Qt for WebAssembly, Qt 6.12](https://doc.qt.io/qt-6/wasm.html):

- The browser cannot block the main thread, so nested dialog loops need Asyncify or JSPI.
- Files use a browser picker, not a desktop path.
- Clipboard access needs a secure page and, often, a user gesture.
- Fonts must be bundled.
- Drag out of the application is not supported.
- Printing is not supported.

Qt’s older published sizes were a few megabytes compressed for small examples. A full editor would be larger.

Inkscape is not a Qt program. Using Qt would mean rewriting the interface. That fails the one-for-one GTK goal. Qt is still the best public model for “toolkit windows inside a page.”

### 2.6 Browser apps that built their own window manager

These products did not port a desktop toolkit. They built the document view and the surrounding panels as a web application.

**Figma.** The document and canvas are C++ compiled for the browser. The canvas is drawn with WebGL, and later WebGPU where available. The panels, toolbar, and menus around the canvas are ordinary web UI. Source: [Figma, Building a professional design tool on the web](https://www.figma.com/blog/building-a-professional-design-tool-on-the-web/).

**Photopea.** The workspace is a top menu, left toolbar, central document area, and right-hand panels. Panels can be rearranged inside their group. Photopea’s own issue reply says moving panels between different panel blocks is not supported. Source: [Photopea workspace](https://www.photopea.com/learn/workspace), [Photopea issue 1278](https://github.com/photopea/photopea/issues/1278).

**Google Docs.** Docs draws the document itself rather than relying on ordinary HTML editing. In 2021 Google moved Docs from HTML rendering to canvas rendering, with a hidden accessibility tree beside the canvas. The menus and toolbars remain web UI. Source: [Google Workspace update, May 2021](https://workspaceupdates.googleblog.com/2021/05/Google-Docs-Canvas-Based-Rendering-Update.html).

**VS Code.** The workbench is a layout of parts: title bar, activity bar, side bars, editor, panel, and status bar. Editors can split into groups and, in the desktop and web layouts that support it, move into floating windows. Source: [VS Code user interface](https://code.visualstudio.com/docs/editing/getting-started/userinterface).

| Question | Answer for this family |
|---|---|
| Fully client-side? | The interface can be. Figma’s collaboration uses servers. Photopea says files stay local. |
| Performance | This is the proven path for fast browser editors. |
| Download size | Can stay smaller than a full GTK or VM build, if rare features load later. |
| Input, clipboard, files | These apps already live with browser rules. |
| GPU | Figma uses the GPU for the canvas. Panels stay ordinary page elements. |
| Licence | Product-specific. The design lesson does not require copying their code. |
| Maturity | Production software. |
| One-for-one Inkscape UI? | Not automatically. The layout can match. The widgets will not be GTK unless we rebuild that behaviour. |

---

## 3. Browser limits that every path must face

These limits apply even if GTK or a VM is used. A browser-native UI has to implement them on purpose. A GTK port has to bridge them.

**Clipboard.** The Clipboard API works only in a secure context. Reading and writing usually need a recent user action, and browsers differ on permission prompts. Custom binary formats are restricted. Source: [MDN Clipboard API](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API).

**Text input and IME.** Ordinary text fields get input-method support from the browser. A canvas does not. Canvas editors need a hidden editable element or the EditContext API, plus a separate accessibility tree. Source: [MDN EditContext](https://developer.mozilla.org/en-US/docs/Web/API/EditContext_API).

**Files.** `<input type="file">` and download links work widely. Direct save-back to a chosen file, `showOpenFilePicker()`, is Chromium-only. Firefox and Safari do not support those pickers. Source: [MDN showOpenFilePicker](https://developer.mozilla.org/en-US/docs/Web/API/Window/showOpenFilePicker).

**Dialogs and popups.** A page can draw dialogs inside the tab. It cannot freely create extra operating-system windows. Floating dialogs in this project should be in-page windows, as the prototype does.

**GPU.** The page can use WebGL or WebGPU for the canvas. A VM guest generally cannot use the user’s GPU as a real graphics card. GTK Broadway ports draw through Broadway and canvas uploads, not through this project’s planned WebGPU renderer.

**JSPI.** WebAssembly JavaScript Promise Integration lets compiled C++ wait for browser promises without freezing the page. Chrome 137 shipped it in May 2025. Vectomira requires it. Source: [Chrome 137](https://developer.chrome.com/blog/new-in-chrome-137).

---

## 4. Comparison

| Approach | Fully in the user’s browser | One-for-one Inkscape UI | GPU canvas for this project | Licence fit | Use here |
|---|---|---|---|---|---|
| Official Broadway server | No | Yes, if desktop Inkscape is on the server | No | LGPL GTK | No |
| GTK + Broadway in WebAssembly | Yes | Closest client-side match | No, not without a new canvas | GPL if Inkscape is included; source must be published | Proof and lessons, not the main editor |
| Greenfield Wayland in the browser | Only for Wasm clients | Only after a GTK/Inkscape Wayland port | Possible later | AGPL-3.0 | No |
| CheerpX / WebVM | Yes, with a large guest | Yes, real Inkscape | No real guest GPU | CheerpX proprietary | Optional separate mode only |
| v86 | Yes, with a large guest | Only old 32-bit builds, slowly | No | BSD-2-Clause | No |
| Qt for WebAssembly | Yes, for Qt programs | No, Inkscape is GTK | Possible | Qt LGPL or commercial | Reference only |
| Browser-native dock and panels | Yes | Layout can match; widgets are rebuilt | Yes | Our GPL code | **Main path** |

Approaches that can run fully in the user’s browser, with no application server:

- browser-native window and dock manager
- GTK + Broadway compiled to WebAssembly, as shown by Vectomira and Inkscape Web
- Greenfield, but only for programs already built as WebAssembly or JavaScript clients
- CheerpX / WebVM and v86, as virtual machines

Official Broadway and Greenfield remote mode need a machine outside the tab.

---

## 5. Prototype in this pull request

A docking spike is in [`prototypes/window-dock/`](../prototypes/window-dock/). It is not the editor and not the phase 2 canvas.

It shows an Inkscape-like shell: menu, tool controls, toolbox, canvas placeholder, right dock, and status bar. Fill and Stroke and Layers and Objects start docked. A dialog can float, and a floating dialog can be dropped back on the dock.

How to try it:

```bash
python3 -m http.server 8088 --directory prototypes/window-dock
```

Open http://127.0.0.1:8088/

A WebVM measurement of real Inkscape was not done. Booting a graphical guest, installing Inkscape, and recording startup time and memory would take a long first download and a proprietary engine. The public xt-ml kiosk itself says first start can take several minutes. That measurement can be a later, separate spike if a VM mode is still wanted.

---

## 6. What this means for the architecture plan

[`ARCHITECTURE.md`](ARCHITECTURE.md) section 5 still lists “GTK itself, native windows, and the desktop print dialog” as unable to run in a browser. After this research:

- Native desktop windows and the desktop print dialog are still blocked.
- GTK itself is no longer impossible in a browser.
- The main editor should still use a browser-native window system, because that path can use the GPU canvas, work in more browsers, and avoid a deprecated GTK backend.

The product goal stays the same: a person should be able to do the same work as in desktop Inkscape. The window layout should match. The widgets may be rebuilt. A later GTK-like layer can reuse more of Inkscape’s dialog code if that is cheaper than rewriting every dialog by hand.

---

## Sources checked for this revision

- GTK Broadway: https://docs.gtk.org/gtk4/broadway.html
- GTK overview: https://docs.gtk.org/gtk4/overview.html
- GTK 4.17.4 / Broadway deprecation: https://gitlab.gnome.org/GNOME/gtk/-/raw/gtk-4-20/NEWS
- Wayland architecture: https://wayland.freedesktop.org/docs/book/Architecture.html
- X.Org concepts: https://www.x.org/guide/concepts/
- Windows DWM: https://learn.microsoft.com/en-us/windows/win32/dwm/dwm-overview
- Vectomira: https://vectomira.com/ and https://github.com/vectomira/vectomira
- Inkscape Web: https://jake.trock.com/inkscape/ and https://github.com/JakeTrock/inkscape-wasm
- Greenfield: https://github.com/udevbe/greenfield
- WebVM: https://github.com/leaningtech/webvm
- CheerpX licensing: https://cheerpx.io/licensing
- Qt for WebAssembly: https://doc.qt.io/qt-6/wasm.html
- Figma: https://www.figma.com/blog/building-a-professional-design-tool-on-the-web/
- Photopea: https://www.photopea.com/learn/workspace
- Google Docs canvas: https://workspaceupdates.googleblog.com/2021/05/Google-Docs-Canvas-Based-Rendering-Update.html
- VS Code layout: https://code.visualstudio.com/docs/editing/getting-started/userinterface
- Inkscape window layout: https://inkscape-manuals.readthedocs.io/en/1.3/interface.html
- Clipboard: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API
- File pickers: https://developer.mozilla.org/en-US/docs/Web/API/Window/showOpenFilePicker
- JSPI: https://developer.chrome.com/blog/new-in-chrome-137
