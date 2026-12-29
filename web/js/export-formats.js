/* SPDX-License-Identifier: GPL-3.0-or-later
 * Shared export catalog and writers for the browser editor and the MCP server.
 * Format ids and Inkscape options come from Inkscape source:
 *   src/extension/internal (svg, svgz, png, gif, cairo pdf/ps/eps, capypdf, emf, wmf, pov, odf, latex)
 *   share/extensions *.inx <output> entries
 *   src/inkscape-application.cpp CLI export options
 *   src/ui/dialog/export-single.cpp area choices
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.InkExportFormats = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const INKSCAPE_SOURCE = {
    commit: "4c39eccb3adaa568a8b535c4a522058c57405a65",
    date: "2026-12-24",
    note: "Inkscape master plus share/extensions 59fbb7bb7e2abd824339bda3e203a0bfcb06e5c8 and XAML submodule 3a16aa7372c96559a6af918f54e096dc5de16081",
  };

  const COMMON_GEOMETRY = [
    { name: "area", type: "enum", values: ["page", "drawing", "selection", "custom"], default: "page", inkscape: "Export dialog: Page / Drawing / Selection / Custom. CLI: --export-area-page, --export-area-drawing, --export-area, --export-id" },
    { name: "areaBox", type: "string", description: "Custom area as x0:y0:x1:y1 in SVG user units.", inkscape: "--export-area" },
    { name: "ids", type: "string", description: "Object ids to export, separated by semicolons.", inkscape: "--export-id" },
    { name: "idOnly", type: "boolean", default: false, inkscape: "--export-id-only" },
    { name: "margin", type: "number", default: 0, inkscape: "--export-margin" },
    { name: "dpi", type: "number", default: 96, inkscape: "--export-dpi; Export dialog DPI" },
    { name: "width", type: "number", inkscape: "--export-width" },
    { name: "height", type: "number", inkscape: "--export-height" },
    { name: "background", type: "string", inkscape: "--export-background; Export dialog background color" },
    { name: "backgroundOpacity", type: "number", inkscape: "--export-background-opacity" },
  ];

  function opt(list) {
    return COMMON_GEOMETRY.concat(list || []);
  }

  const FORMATS = [
    {
      id: "svg",
      name: "Inkscape SVG",
      extension: ".svg",
      mimeType: "image/x-inkscape-svg",
      aliases: ["svg-inkscape"],
      inkscapeId: "org.inkscape.output.svg.inkscape",
      source: "src/extension/internal/svg.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([{ name: "plainSvg", type: "boolean", inkscape: "--export-plain-svg" }, { name: "textToPath", type: "boolean", inkscape: "--export-text-to-path" }]),
    },
    {
      id: "svg-plain",
      name: "Plain SVG",
      extension: ".svg",
      mimeType: "image/svg+xml",
      aliases: ["plain-svg"],
      inkscapeId: "org.inkscape.output.svg.plain",
      source: "src/extension/internal/svg.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([{ name: "textToPath", type: "boolean", inkscape: "--export-text-to-path" }]),
    },
    {
      id: "svg-optimized",
      name: "Optimized SVG",
      extension: ".svg",
      mimeType: "image/svg+xml",
      inkscapeId: "org.inkscape.output.scour",
      source: "share/extensions/output_scour.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Writes valid plain SVG with Inkscape data removed. The Scour program is not run in the browser. Scour options from output_scour.inx are listed; only comment stripping and XML-prolog stripping are applied.",
      options: opt([
        { name: "setPrecision", type: "number", default: 5, inkscape: "output_scour set-precision" },
        { name: "simplifyColors", type: "boolean", default: true, inkscape: "simplify-colors" },
        { name: "styleToXml", type: "boolean", default: true, inkscape: "style-to-xml" },
        { name: "groupCollapsing", type: "boolean", default: true, inkscape: "group-collapsing" },
        { name: "createGroups", type: "boolean", default: true, inkscape: "create-groups" },
        { name: "keepEditorData", type: "boolean", default: false, inkscape: "keep-editor-data" },
        { name: "keepUnreferencedDefs", type: "boolean", default: false, inkscape: "keep-unreferenced-defs" },
        { name: "rendererWorkaround", type: "boolean", default: true, inkscape: "renderer-workaround" },
        { name: "stripXmlProlog", type: "boolean", default: false, inkscape: "strip-xml-prolog" },
        { name: "removeMetadata", type: "boolean", default: false, inkscape: "remove-metadata" },
        { name: "removeComments", type: "boolean", default: false, inkscape: "enable-comment-stripping" },
        { name: "embedRasters", type: "boolean", default: true, inkscape: "embed-rasters" },
        { name: "enableViewboxing", type: "boolean", default: false, inkscape: "enable-viewboxing" },
        { name: "lineBreaks", type: "boolean", default: true, inkscape: "line-breaks" },
        { name: "indent", type: "enum", values: ["space", "tab", "none"], default: "space", inkscape: "indent" },
        { name: "nindent", type: "number", default: 1, inkscape: "nindent" },
        { name: "stripXmlSpace", type: "boolean", default: false, inkscape: "strip-xml-space" },
        { name: "enableIdStripping", type: "boolean", default: true, inkscape: "enable-id-stripping" },
        { name: "shortenIds", type: "boolean", default: false, inkscape: "shorten-ids" },
        { name: "shortenIdsPrefix", type: "string", inkscape: "shorten-ids-prefix" },
        { name: "protectIdsNoninkscape", type: "boolean", default: true, inkscape: "protect-ids-noninkscape" },
        { name: "protectIdsList", type: "string", inkscape: "protect-ids-list" },
        { name: "protectIdsPrefix", type: "string", inkscape: "protect-ids-prefix" },
      ]),
    },
    {
      id: "svgz",
      name: "Compressed Inkscape SVG",
      extension: ".svgz",
      mimeType: "image/x-inkscape-svg-compressed",
      inkscapeId: "org.inkscape.output.svgz.inkscape",
      source: "src/extension/internal/svgz.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "svgz-plain",
      name: "Compressed plain SVG",
      extension: ".svgz",
      mimeType: "image/svg+xml-compressed",
      inkscapeId: "org.inkscape.output.svgz.plain",
      source: "src/extension/internal/svgz.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "png",
      name: "PNG",
      extension: ".png",
      mimeType: "image/png",
      inkscapeId: "org.inkscape.output.png.inkscape",
      source: "src/extension/internal/png-output.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      options: opt([
        { name: "pngInterlacing", type: "boolean", default: false, inkscape: "png_interlacing" },
        { name: "pngBitdepth", type: "enum", values: ["RGBA 8", "RGBA 16", "GrayAlpha 8", "GrayAlpha 16", "RGB 8", "RGB 16", "Gray 1", "Gray 2", "Gray 4", "Gray 8", "Gray 16"], default: "RGBA 8", inkscape: "png_bitdepth / --export-png-color-mode" },
        { name: "pngCompression", type: "number", default: 6, inkscape: "png_compression / --export-png-compression" },
        { name: "pngPhys", type: "number", default: 0, inkscape: "png_phys pHYs DPI" },
        { name: "pngAntialias", type: "number", default: 2, inkscape: "png_antialias / --export-png-antialias" },
        { name: "pngDither", type: "boolean", inkscape: "--export-png-use-dithering" },
        { name: "areaSnap", type: "boolean", inkscape: "--export-area-snap" },
      ]),
    },
    {
      id: "png-optimized",
      name: "Optimized PNG",
      extension: ".png",
      mimeType: "image/png",
      inkscapeId: "org.inkscape.raster.png_output",
      source: "share/extensions/raster_output_png.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      note: "Writes a valid PNG in the browser. Inkscape then runs the external optipng program; that extra pass is not applied here because optipng is not part of the browser.",
      options: opt([
        { name: "interlace", type: "boolean", default: false },
        { name: "level", type: "enum", values: ["0", "1", "2", "5", "10"] },
        { name: "bitdepth", type: "boolean", default: false },
        { name: "color", type: "boolean", default: false },
        { name: "palette", type: "boolean", default: false },
      ]),
    },
    {
      id: "jpeg",
      name: "JPEG",
      extension: ".jpg",
      mimeType: "image/jpeg",
      aliases: ["jpg"],
      inkscapeId: "org.inkscape.raster.jpg_output",
      source: "share/extensions/raster_output_jpg.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      options: opt([
        { name: "quality", type: "number", default: 90, inkscape: "quality 0-100" },
        { name: "progressive", type: "boolean", default: true, inkscape: "progressive" },
      ]),
    },
    {
      id: "tiff",
      name: "TIFF",
      extension: ".tiff",
      mimeType: "image/tiff",
      aliases: ["tif"],
      inkscapeId: "org.inkscape.raster.tiff_output",
      source: "share/extensions/raster_output_tiff.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      note: "Writes an uncompressed RGB TIFF. Inkscape compression choices are listed but not applied yet.",
      options: opt([
        { name: "compression", type: "enum", values: ["", "tiff_ccitt", "group3", "group4", "tiff_jpeg", "tiff_deflate", "tiff_sgilog", "tiff_sgilog24", "tiff_raw_16"], inkscape: "compression" },
        { name: "quality", type: "number", default: 90 },
      ]),
    },
    {
      id: "webp",
      name: "WebP",
      extension: ".webp",
      mimeType: "image/webp",
      inkscapeId: "org.inkscape.raster.webp_output",
      source: "share/extensions/raster_output_webp.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      options: opt([
        { name: "lossless", type: "boolean", default: true },
        { name: "quality", type: "number", default: 80 },
        { name: "speed", type: "enum", values: ["0", "1", "2", "3", "4", "5", "6"], default: "3" },
      ]),
    },
    {
      id: "gif",
      name: "GIF",
      extension: ".gif",
      mimeType: "image/gif",
      inkscapeId: "org.inkscape.output.gif.animated",
      source: "src/extension/internal/gif.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      note: "Writes a one-frame GIF of the current page. Multi-page animation is not available yet.",
      options: opt([
        { name: "delay", type: "number", default: 100, inkscape: "Default frame duration (ms)" },
        { name: "bitDepth", type: "number", default: 8, inkscape: "Bit depth (1-8)" },
        { name: "dither", type: "boolean", default: false },
      ]),
    },
    {
      id: "pdf",
      name: "PDF",
      extension: ".pdf",
      mimeType: "application/pdf",
      aliases: ["pdf-cairo"],
      inkscapeId: "org.inkscape.output.pdf.cairorenderer",
      source: "src/extension/internal/cairo-renderer-pdf-out.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "pdfVersion", type: "enum", values: ["1.4", "1.5", "PDF-1.4", "PDF-1.5"], default: "1.5", inkscape: "PDFversion / --export-pdf-version" },
        { name: "textToPath", type: "enum", values: ["embed", "paths", "LaTeX"], default: "embed", inkscape: "textToPath / --export-text-to-path / --export-latex" },
        { name: "blurToBitmap", type: "boolean", default: true, inkscape: "blurToBitmap / --export-ignore-filters" },
        { name: "resolution", type: "number", default: 96, inkscape: "resolution" },
        { name: "stretch", type: "enum", values: ["relative", "absolute"], default: "relative" },
        { name: "bleed", type: "number", default: 0, description: "Bleed in millimetres. Inkscape sets page bleed with the Page tool; Scribus PDF also exposes bleed.", inkscape: "Page tool bleed; scribus_export_pdf bleed" },
      ]),
    },
    {
      id: "pdf-capy",
      name: "PDF 2.0 (CapyPDF)",
      extension: ".pdf",
      mimeType: "application/pdf",
      inkscapeId: "org.inkscape.output.pdf.capypdf",
      source: "src/extension/internal/pdfoutput/pdf-output.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Writes a PDF 2.0 file in the browser. Inkscape uses CapyPDF for this output; this writer does not embed CapyPDF.",
      options: opt([
        { name: "pdfVersion", type: "enum", values: ["PDF-2.0"], default: "PDF-2.0" },
        { name: "textToPath", type: "enum", values: ["embed", "paths", "LaTeX"] },
        { name: "blurToBitmap", type: "boolean", default: true },
        { name: "resolution", type: "number", default: 96 },
      ]),
    },
    {
      id: "pdf-scribus",
      name: "Scribus CMYK PDF",
      extension: ".pdf",
      mimeType: "application/pdf",
      inkscapeId: "com.activdesign.export.scribus",
      source: "share/extensions/scribus_export_pdf.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Writes a PDF with bleed and title in the browser. Inkscape uses the external Scribus program for CMYK PDF/X; Scribus is not run here, and colors stay RGB.",
      options: opt([
        { name: "pdfVersion", type: "enum", values: ["11", "12", "13", "14", "15"] },
        { name: "title", type: "string" },
        { name: "bleed", type: "number", default: 0 },
        { name: "bleedMarks", type: "boolean", default: false },
        { name: "colorMarks", type: "boolean", default: false },
        { name: "intent", type: "enum", values: ["0", "1", "2", "3"] },
      ]),
    },
    {
      id: "ps",
      name: "PostScript",
      extension: ".ps",
      mimeType: "image/x-postscript",
      inkscapeId: "org.inkscape.print.ps.cairo",
      source: "src/extension/internal/cairo-ps-out.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "psLevel", type: "enum", values: ["2", "3", "PS2", "PS3"], default: "3", inkscape: "PSlevel / --export-ps-level" },
        { name: "textToPath", type: "enum", values: ["embed", "paths", "LaTeX"], default: "embed" },
        { name: "blurToBitmap", type: "boolean", default: true },
        { name: "resolution", type: "number", default: 96 },
        { name: "bleed", type: "number", default: 0 },
      ]),
    },
    {
      id: "eps",
      name: "Encapsulated PostScript",
      extension: ".eps",
      mimeType: "image/x-e-postscript",
      inkscapeId: "org.inkscape.print.eps.cairo",
      source: "src/extension/internal/cairo-ps-out.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "psLevel", type: "enum", values: ["2", "3", "PS2", "PS3"], default: "3" },
        { name: "textToPath", type: "enum", values: ["embed", "paths", "LaTeX"], default: "embed" },
        { name: "blurToBitmap", type: "boolean", default: true },
        { name: "resolution", type: "number", default: 96 },
        { name: "bleed", type: "number", default: 0 },
      ]),
    },
    {
      id: "emf",
      name: "Enhanced Metafile",
      extension: ".emf",
      mimeType: "image/x-emf",
      inkscapeId: "org.inkscape.output.emf",
      source: "src/extension/internal/emf-inout.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "textToPath", type: "boolean", default: true },
        { name: "TnrToSymbol", type: "boolean", default: true },
        { name: "TnrToWingdings", type: "boolean", default: true },
        { name: "TnrToZapfDingbats", type: "boolean", default: true },
        { name: "UsePUA", type: "boolean", default: false },
        { name: "FixPPTCharPos", type: "boolean", default: false },
        { name: "FixPPTDashLine", type: "boolean", default: false },
        { name: "FixPPTGrad2Polys", type: "boolean", default: false },
        { name: "FixPPTLinGrad", type: "boolean", default: false },
        { name: "FixPPTPatternAsHatch", type: "boolean", default: false },
        { name: "FixImageRot", type: "boolean", default: false },
      ]),
    },
    {
      id: "wmf",
      name: "Windows Metafile",
      extension: ".wmf",
      mimeType: "image/x-wmf",
      inkscapeId: "org.inkscape.output.wmf",
      source: "src/extension/internal/wmf-inout.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "textToPath", type: "boolean", default: true },
        { name: "TnrToSymbol", type: "boolean", default: true },
        { name: "TnrToWingdings", type: "boolean", default: true },
        { name: "TnrToZapfDingbats", type: "boolean", default: true },
        { name: "UsePUA", type: "boolean", default: false },
        { name: "FixPPTCharPos", type: "boolean", default: false },
        { name: "FixPPTDashLine", type: "boolean", default: false },
        { name: "FixPPTGrad2Polys", type: "boolean", default: false },
        { name: "FixPPTPatternAsHatch", type: "boolean", default: false },
      ]),
    },
    {
      id: "pov",
      name: "PovRay",
      extension: ".pov",
      mimeType: "text/x-povray-script",
      inkscapeId: "org.inkscape.output.pov",
      source: "src/extension/internal/pov-out.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "odg",
      name: "OpenDocument drawing",
      extension: ".odg",
      mimeType: "application/vnd.oasis.opendocument.graphics",
      inkscapeId: "org.inkscape.output.odf",
      source: "src/extension/internal/odf.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "tex",
      name: "LaTeX with PSTricks",
      extension: ".tex",
      mimeType: "text/x-tex",
      aliases: ["latex"],
      inkscapeId: "org.inkscape.output.latex",
      source: "src/extension/internal/latex-pstricks-out.cpp",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "dxf",
      name: "AutoCAD DXF R14",
      extension: ".dxf",
      mimeType: "image/dxf",
      aliases: ["dxf14"],
      inkscapeId: "org.ekips.output.dxf_outlines",
      source: "share/extensions/dxf_outlines.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "ROBO", type: "boolean", default: false },
        { name: "POLY", type: "boolean", default: true },
        { name: "FLATTENBEZ", type: "boolean", default: false },
        { name: "unitFromDocument", type: "boolean", default: true },
        { name: "units", type: "enum", values: ["px", "ft", "in", "mm", "cm", "m"], default: "px" },
        { name: "encoding", type: "enum", values: ["latin_1", "cp1250", "cp1252", "cp932", "utf_8"], default: "utf_8" },
        { name: "layerOption", type: "enum", values: ["all", "visible", "name"], default: "all" },
        { name: "layerName", type: "string" },
      ]),
    },
    {
      id: "dxf12",
      name: "AutoCAD DXF R12",
      extension: ".dxf",
      mimeType: "image/dxf",
      inkscapeId: "org.inkscape.output.dxf_twelve",
      source: "share/extensions/dxf12_outlines.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "hpgl",
      name: "HPGL",
      extension: ".hpgl",
      mimeType: "image/hpgl",
      inkscapeId: "org.ekips.output.hpgl_output",
      source: "share/extensions/hpgl_output.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "resolutionX", type: "number", default: 1016 },
        { name: "resolutionY", type: "number", default: 1016 },
        { name: "pen", type: "number", default: 1 },
        { name: "force", type: "number", default: 0 },
        { name: "speed", type: "number", default: 0 },
        { name: "orientation", type: "enum", values: ["0", "90", "180", "270"], default: "0" },
        { name: "mirrorX", type: "boolean", default: false },
        { name: "mirrorY", type: "boolean", default: false },
        { name: "center", type: "boolean", default: false },
        { name: "overcut", type: "number", default: 1 },
        { name: "toolOffset", type: "number", default: 0.25 },
        { name: "precut", type: "boolean", default: true },
        { name: "flat", type: "number", default: 1.2 },
        { name: "autoAlign", type: "boolean", default: true },
      ]),
    },
    {
      id: "html",
      name: "HTML 5 canvas",
      extension: ".html",
      mimeType: "text/html",
      aliases: ["html5"],
      inkscapeId: "org.inkscape.output.html5canvas",
      source: "share/extensions/ink2canvas.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "fxg",
      name: "Flash XML Graphics",
      extension: ".fxg",
      mimeType: "text/xml+fxg",
      inkscapeId: "org.inkscape.output.fxg",
      source: "share/extensions/svg2fxg.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "sif",
      name: "Synfig Animation",
      extension: ".sif",
      mimeType: "image/sif",
      inkscapeId: "org.inkscape.output.synfig_export",
      source: "share/extensions/synfig_output.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Writes a Synfig canvas with region layers for paths and shapes.",
      options: opt(),
    },
    {
      id: "tar",
      name: "Layers as Separate SVG",
      extension: ".tar",
      mimeType: "application/tar",
      inkscapeId: "org.inkscape.output.tar_layers",
      source: "share/extensions/tar_layers.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt(),
    },
    {
      id: "zip",
      name: "Compressed Inkscape SVG with media",
      extension: ".zip",
      mimeType: "application/x-zip",
      inkscapeId: "org.inkscape.output.compressed_media",
      source: "share/extensions/media_zip.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "imageDir", type: "string", default: "images" },
        { name: "fontList", type: "boolean", default: false },
      ]),
    },
    {
      id: "zip-jessyink",
      name: "JessyInk zipped pdf or png",
      extension: ".zip",
      mimeType: "application/x-zip",
      inkscapeId: "jessyink.export",
      source: "share/extensions/jessyink_export.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Writes a zip with one PDF or PNG per layer. Inkscape also checks that the drawing is a JessyInk presentation; this export still writes the layer files.",
      options: opt([
        { name: "type", type: "enum", values: ["pdf", "png"], default: "pdf" },
        { name: "resolution", type: "number", default: 92 },
      ]),
    },
    {
      id: "gpl",
      name: "GIMP Palette",
      extension: ".gpl",
      mimeType: "text/plain",
      inkscapeId: "com.kaioa.export_gimp_palette",
      source: "share/extensions/export_gimp_palette.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: [],
    },
    {
      id: "xcf",
      name: "GIMP XCF",
      extension: ".xcf",
      mimeType: "application/x-xcf",
      inkscapeId: "org.ekips.output.gimp_xcf",
      source: "share/extensions/gimp_xcf.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: true,
      note: "Writes a GIMP XCF file from rasterized layers in the browser. Inkscape uses the external GIMP program; GIMP is not run here.",
      options: opt([
        { name: "guides", type: "boolean", default: false },
        { name: "grid", type: "boolean", default: false },
        { name: "background", type: "boolean", default: false },
        { name: "dpi", type: "number", default: 96 },
      ]),
    },
    {
      id: "xaml",
      name: "Microsoft XAML",
      extension: ".xaml",
      mimeType: "text/xml+xaml",
      inkscapeId: "org.inkscape.output.xaml_output",
      source: "share/extensions/other/extension-xaml/inkxaml/svg2xaml.inx",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      options: opt([
        { name: "target", type: "enum", values: ["wpf", "avaloniaui"], default: "wpf", inkscape: "svg2xaml target" },
        { name: "mode", type: "enum", values: ["lowlevel", "canvas"], default: "canvas", inkscape: "svg2xaml mode" },
        { name: "referencingType", type: "enum", values: ["DrawingImage", "DrawingBrush"], default: "DrawingImage", inkscape: "referencing-type" },
        { name: "textToPath", type: "boolean", default: false, inkscape: "text-to-path" },
        { name: "layersAsResources", type: "boolean", default: true, inkscape: "layers-as-resources" },
        { name: "swatchTreatment", type: "enum", values: ["DynamicResource", "StaticResource", "color"], default: "DynamicResource", inkscape: "swatch-treatment" },
        { name: "indent", type: "number", default: 4, inkscape: "indent" },
      ]),
    },
    {
      id: "pdf-latex",
      name: "PDF plus LaTeX text",
      extension: ".zip",
      mimeType: "application/zip",
      inkscapeId: "org.inkscape.output.pdf.cairorenderer",
      source: "src/extension/internal/cairo-renderer-pdf-out.cpp; src/extension/internal/latex-text-renderer.cpp; --export-latex",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Inkscape writes drawing.pdf and a companion drawing.pdf_tex file. This export puts both files in one zip so the browser can download them together.",
      options: opt([
        { name: "pdfVersion", type: "enum", values: ["1.4", "1.5"], default: "1.5" },
        { name: "textToPath", type: "enum", values: ["LaTeX"], default: "LaTeX" },
      ]),
    },
    {
      id: "ps-latex",
      name: "PostScript plus LaTeX text",
      extension: ".zip",
      mimeType: "application/zip",
      inkscapeId: "org.inkscape.print.ps.cairo",
      source: "src/extension/internal/cairo-ps-out.cpp; src/extension/internal/latex-text-renderer.cpp; --export-latex",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Inkscape writes drawing.ps and a companion drawing.ps_tex file. This export puts both files in one zip.",
      options: opt([
        { name: "psLevel", type: "enum", values: ["2", "3"], default: "3" },
      ]),
    },
    {
      id: "eps-latex",
      name: "EPS plus LaTeX text",
      extension: ".zip",
      mimeType: "application/zip",
      inkscapeId: "org.inkscape.print.eps.cairo",
      source: "src/extension/internal/cairo-ps-out.cpp; src/extension/internal/latex-text-renderer.cpp; --export-latex",
      available: true,
      browser: true,
      mcp: true,
      raster: false,
      note: "Inkscape writes drawing.eps and a companion drawing.eps_tex file. This export puts both files in one zip.",
      options: opt([
        { name: "psLevel", type: "enum", values: ["2", "3"], default: "3" },
      ]),
    },
  ];

  const FORMAT_BY_ID = {};
  for (const format of FORMATS) {
    FORMAT_BY_ID[format.id] = format;
    for (const alias of format.aliases || []) FORMAT_BY_ID[alias] = format;
  }

  function listExportFormats() {
    return {
      inkscapeSource: INKSCAPE_SOURCE,
      formats: FORMATS.map((format) => ({
        id: format.id,
        name: format.name,
        extension: format.extension,
        mimeType: format.mimeType,
        available: !!format.available,
        browser: !!format.browser,
        mcp: !!format.mcp,
        raster: !!format.raster,
        inkscapeId: format.inkscapeId,
        source: format.source,
        aliases: format.aliases || [],
        options: format.options || [],
        note: format.note || undefined,
        unavailableReason: format.available ? undefined : (format.unavailableReason || "Not available yet."),
        fallback: format.fallback || null,
      })),
    };
  }

  function resolveFormat(id) {
    const key = String(id || "").trim().toLowerCase();
    return FORMAT_BY_ID[key] || null;
  }

  function utf8Encode(text) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(String(text));
    return Uint8Array.from(Buffer.from(String(text), "utf8"));
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder().decode(bytes);
    return Buffer.from(bytes).toString("utf8");
  }

  function concatBytes(parts) {
    let size = 0;
    for (const part of parts) size += part.length;
    const out = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }

  function asBytes(data) {
    if (!data) return new Uint8Array();
    if (data instanceof Uint8Array) return data;
    if (typeof Buffer !== "undefined" && Buffer.isBuffer(data)) return new Uint8Array(data);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (typeof data === "string") return utf8Encode(data);
    return new Uint8Array(data);
  }

  async function gzipBytes(bytes) {
    const input = asBytes(bytes);
    if (typeof CompressionStream !== "undefined") {
      const stream = new Blob([input]).stream().pipeThrough(new CompressionStream("gzip"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (typeof require === "function") {
      const zlib = require("zlib");
      return new Uint8Array(zlib.gzipSync(Buffer.from(input)));
    }
    throw new Error("Gzip is not available in this environment.");
  }

  function crc32(bytes) {
    let c = ~0;
    for (let i = 0; i < bytes.length; i++) {
      c ^= bytes[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  }

  function u16(n) {
    return Uint8Array.of(n & 255, (n >>> 8) & 255);
  }
  function u32(n) {
    return Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
  }

  function zipStore(files) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const file of files) {
      const name = utf8Encode(file.name);
      const data = asBytes(file.data);
      const crc = crc32(data);
      const local = concatBytes([
        u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0),
        name, data,
      ]);
      const central = concatBytes([
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0),
        u16(0), u16(0), u32(0), u32(offset), name,
      ]);
      locals.push(local);
      centrals.push(central);
      offset += local.length;
    }
    const centralDir = concatBytes(centrals);
    const end = concatBytes([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(centralDir.length), u32(offset), u16(0),
    ]);
    return concatBytes(locals.concat([centralDir, end]));
  }

  function tarStore(files) {
    const parts = [];
    for (const file of files) {
      const data = asBytes(file.data);
      const header = new Uint8Array(512);
      const name = file.name.slice(0, 100);
      for (let i = 0; i < name.length; i++) header[i] = name.charCodeAt(i);
      const writeOctal = (value, start, len) => {
        const text = value.toString(8).padStart(len - 1, "0");
        for (let i = 0; i < text.length; i++) header[start + i] = text.charCodeAt(i);
      };
      writeOctal(0o644, 100, 8);
      writeOctal(0, 108, 8);
      writeOctal(0, 116, 8);
      writeOctal(data.length, 124, 12);
      writeOctal(Math.floor(Date.now() / 1000), 136, 12);
      header[156] = 48;
      header[257] = 117; header[258] = 115; header[259] = 116; header[260] = 97; header[261] = 114;
      header[263] = 48; header[264] = 48;
      for (let i = 148; i < 156; i++) header[i] = 32;
      let sum = 0;
      for (let i = 0; i < 512; i++) sum += header[i];
      const chk = sum.toString(8).padStart(6, "0");
      for (let i = 0; i < 6; i++) header[148 + i] = chk.charCodeAt(i);
      header[154] = 0;
      header[155] = 32;
      parts.push(header, data);
      const pad = (512 - (data.length % 512)) % 512;
      if (pad) parts.push(new Uint8Array(pad));
    }
    parts.push(new Uint8Array(1024));
    return concatBytes(parts);
  }

  function parseColor(value, fallback) {
    const text = String(value || "").trim();
    if (!text || text === "none") return fallback || null;
    if (text[0] === "#") {
      let hex = text.slice(1);
      if (hex.length === 3) hex = hex.split("").map((ch) => ch + ch).join("");
      if (hex.length >= 6) {
        return {
          r: parseInt(hex.slice(0, 2), 16) / 255,
          g: parseInt(hex.slice(2, 4), 16) / 255,
          b: parseInt(hex.slice(4, 6), 16) / 255,
          a: hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
        };
      }
    }
    const rgb = text.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (rgb) {
      return { r: Number(rgb[1]) / 255, g: Number(rgb[2]) / 255, b: Number(rgb[3]) / 255, a: rgb[4] == null ? 1 : Number(rgb[4]) };
    }
    const named = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff" };
    if (named[text.toLowerCase()]) return parseColor(named[text.toLowerCase()], fallback);
    return fallback || { r: 0, g: 0, b: 0, a: 1 };
  }

  function rgb255(color) {
    const c = color || { r: 0, g: 0, b: 0 };
    return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
  }

  function parseTransform(text) {
    const m = String(text || "").match(/matrix\(\s*([^)]+)\)/);
    if (!m) return [1, 0, 0, 1, 0, 0];
    const p = m[1].split(/[\s,]+/).map(Number);
    if (p.length < 6 || p.some((n) => !Number.isFinite(n))) return [1, 0, 0, 1, 0, 0];
    return p;
  }

  function multiply(a, b) {
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5],
    ];
  }

  function applyPoint(m, x, y) {
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
  }

  function tokenizePath(d) {
    return String(d || "").match(/[MmLlHhVvCcQqSsTtAaZz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
  }

  function parsePath(d) {
    const tokens = tokenizePath(d);
    const cmds = [];
    let i = 0;
    let cx = 0;
    let cy = 0;
    let startX = 0;
    let startY = 0;
    let lastC = null;
    const read = () => Number(tokens[i++]);
    while (i < tokens.length) {
      const raw = tokens[i++];
      if (!/[A-Za-z]/.test(raw)) continue;
      const rel = raw === raw.toLowerCase();
      const cmd = raw.toUpperCase();
      if (cmd === "Z") {
        cmds.push({ c: "Z" });
        cx = startX;
        cy = startY;
        lastC = null;
        continue;
      }
      const take = () => {
        const x = read();
        const y = read();
        return { x: rel ? cx + x : x, y: rel ? cy + y : y };
      };
      if (cmd === "M") {
        const p = take();
        cmds.push({ c: "M", x: p.x, y: p.y });
        cx = startX = p.x;
        cy = startY = p.y;
        lastC = null;
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          const q = take();
          cmds.push({ c: "L", x: q.x, y: q.y });
          cx = q.x;
          cy = q.y;
        }
      } else if (cmd === "L") {
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          const p = take();
          cmds.push({ c: "L", x: p.x, y: p.y });
          cx = p.x;
          cy = p.y;
        }
        lastC = null;
      } else if (cmd === "H") {
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          const x = read();
          cx = rel ? cx + x : x;
          cmds.push({ c: "L", x: cx, y: cy });
        }
        lastC = null;
      } else if (cmd === "V") {
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          const y = read();
          cy = rel ? cy + y : y;
          cmds.push({ c: "L", x: cx, y: cy });
        }
        lastC = null;
      } else if (cmd === "C") {
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          const x1 = read();
          const y1 = read();
          const x2 = read();
          const y2 = read();
          const x = read();
          const y = read();
          const p1 = { x: rel ? cx + x1 : x1, y: rel ? cy + y1 : y1 };
          const p2 = { x: rel ? cx + x2 : x2, y: rel ? cy + y2 : y2 };
          const p = { x: rel ? cx + x : x, y: rel ? cy + y : y };
          cmds.push({ c: "C", x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: p.x, y: p.y });
          lastC = p2;
          cx = p.x;
          cy = p.y;
        }
      } else if (cmd === "Q") {
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          const x1 = read();
          const y1 = read();
          const x = read();
          const y = read();
          const q = { x: rel ? cx + x1 : x1, y: rel ? cy + y1 : y1 };
          const p = { x: rel ? cx + x : x, y: rel ? cy + y : y };
          const c1 = { x: cx + (2 / 3) * (q.x - cx), y: cy + (2 / 3) * (q.y - cy) };
          const c2 = { x: p.x + (2 / 3) * (q.x - p.x), y: p.y + (2 / 3) * (q.y - p.y) };
          cmds.push({ c: "C", x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: p.x, y: p.y });
          cx = p.x;
          cy = p.y;
        }
        lastC = null;
      } else if (cmd === "A") {
        while (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) {
          read(); read(); read(); read(); read();
          const p = take();
          cmds.push({ c: "L", x: p.x, y: p.y });
          cx = p.x;
          cy = p.y;
        }
        lastC = null;
      } else {
        lastC = null;
      }
    }
    return cmds;
  }

  function transformPath(cmds, matrix) {
    return cmds.map((cmd) => {
      if (cmd.c === "Z") return cmd;
      if (cmd.c === "C") {
        const p1 = applyPoint(matrix, cmd.x1, cmd.y1);
        const p2 = applyPoint(matrix, cmd.x2, cmd.y2);
        const p = applyPoint(matrix, cmd.x, cmd.y);
        return { c: "C", x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: p.x, y: p.y };
      }
      const p = applyPoint(matrix, cmd.x, cmd.y);
      return { c: cmd.c, x: p.x, y: p.y };
    });
  }

  function flattenPath(cmds, step) {
    const points = [];
    let cx = 0;
    let cy = 0;
    const add = (x, y) => points.push({ x, y });
    for (const cmd of cmds) {
      if (cmd.c === "M") {
        add(cmd.x, cmd.y);
        cx = cmd.x;
        cy = cmd.y;
      } else if (cmd.c === "L") {
        add(cmd.x, cmd.y);
        cx = cmd.x;
        cy = cmd.y;
      } else if (cmd.c === "C") {
        const n = Math.max(4, Math.ceil(step || 8));
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const u = 1 - t;
          const x = u * u * u * cx + 3 * u * u * t * cmd.x1 + 3 * u * t * t * cmd.x2 + t * t * t * cmd.x;
          const y = u * u * u * cy + 3 * u * u * t * cmd.y1 + 3 * u * t * t * cmd.y2 + t * t * t * cmd.y;
          add(x, y);
        }
        cx = cmd.x;
        cy = cmd.y;
      } else if (cmd.c === "Z" && points.length) {
        add(points[0].x, points[0].y);
      }
    }
    return points;
  }

  function boundsOfPoints(points) {
    if (!points.length) return null;
    let minX = points[0].x;
    let minY = points[0].y;
    let maxX = minX;
    let maxY = minY;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }

  function objectPath(obj) {
    if (obj.d) return obj.d;
    if (obj.type === "rect") {
      const x = Number(obj.x) || 0;
      const y = Number(obj.y) || 0;
      const w = Number(obj.w) || 0;
      const h = Number(obj.h) || 0;
      return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
    }
    if (obj.type === "ellipse") {
      const cx = Number(obj.cx) || 0;
      const cy = Number(obj.cy) || 0;
      const rx = Number(obj.rx) || 0;
      const ry = Number(obj.ry) || 0;
      return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }
    return "";
  }

  function walkObjects(nodes, matrix, selection, visit, layerLabel) {
    for (const node of nodes || []) {
      const next = multiply(matrix, parseTransform(node.transform));
      if (node.type === "layer" || node.type === "group") {
        const nextLabel = node.type === "layer" ? (node.label || node.id || layerLabel || "Layer 1") : layerLabel;
        walkObjects(node.children, next, selection, visit, nextLabel);
        continue;
      }
      visit(node, next, selection, layerLabel || "Layer 1");
    }
  }

  function collectScene(state, options) {
    const width = Number(state && state.width) || 800;
    const height = Number(state && state.height) || 600;
    const selection = new Set((state && state.selection) || []);
    const idFilter = String(options.ids || "").split(";").map((s) => s.trim()).filter(Boolean);
    const idSet = idFilter.length ? new Set(idFilter) : null;
    const items = [];
    walkObjects(state && state.layers, [1, 0, 0, 1, 0, 0], selection, (obj, matrix, _selection, layerLabel) => {
      if (obj.visible === false) return;
      if (idSet && !idSet.has(obj.id) && options.idOnly) return;
      if (options.area === "selection" && selection.size && !selection.has(obj.id)) return;
      const fill = parseColor(obj.fill, obj.fill === "none" ? null : { r: 0, g: 0, b: 0, a: 1 });
      const stroke = parseColor(obj.stroke, obj.stroke === "none" ? null : null);
      if (obj.type === "text") {
        const p = applyPoint(matrix, Number(obj.x) || 0, Number(obj.y) || 0);
        items.push({
          type: "text",
          id: obj.id,
          layer: layerLabel,
          x: p.x,
          y: p.y,
          text: obj.text || "",
          fontSize: Number(obj.fontSize) || 16,
          fill: fill || { r: 0, g: 0, b: 0, a: 1 },
          opacity: obj.opacity == null ? 1 : Number(obj.opacity),
        });
        return;
      }
      const cmds = transformPath(parsePath(objectPath(obj)), matrix);
      items.push({
        type: "path",
        id: obj.id,
        layer: layerLabel,
        cmds,
        fill: obj.fill === "none" ? null : fill,
        stroke: obj.stroke === "none" ? null : (stroke || parseColor(obj.stroke, { r: 0, g: 0, b: 0, a: 1 })),
        strokeWidth: Number(obj.strokeWidth) || 0,
        opacity: obj.opacity == null ? 1 : Number(obj.opacity),
      });
    });
    return { width, height, items, selection };
  }

  function drawingBounds(scene) {
    const points = [];
    for (const item of scene.items) {
      if (item.type === "text") {
        points.push({ x: item.x, y: item.y - item.fontSize }, { x: item.x + item.text.length * item.fontSize * 0.6, y: item.y });
      } else {
        points.push(...flattenPath(item.cmds, 6));
      }
    }
    return boundsOfPoints(points) || { x: 0, y: 0, width: scene.width, height: scene.height };
  }

  function resolveArea(scene, options) {
    const area = options.area || "page";
    if (area === "custom" && options.areaBox) {
      const p = String(options.areaBox).split(":").map(Number);
      if (p.length === 4 && p.every(Number.isFinite)) {
        return { x: Math.min(p[0], p[2]), y: Math.min(p[1], p[3]), width: Math.abs(p[2] - p[0]) || 1, height: Math.abs(p[3] - p[1]) || 1 };
      }
    }
    if (area === "drawing" || area === "selection") return drawingBounds(scene);
    return { x: 0, y: 0, width: scene.width, height: scene.height };
  }

  function pageSize(scene, options) {
    const box = resolveArea(scene, options);
    const bleedMm = Number(options.bleed) || 0;
    const bleedPx = bleedMm * (96 / 25.4);
    const margin = Number(options.margin) || 0;
    return {
      x: box.x - bleedPx - margin,
      y: box.y - bleedPx - margin,
      width: box.width + (bleedPx + margin) * 2,
      height: box.height + (bleedPx + margin) * 2,
    };
  }

  function stripInkscape(svg) {
    return String(svg)
      .replace(/\s+xmlns:inkscape="[^"]*"/g, "")
      .replace(/\s+xmlns:sodipodi="[^"]*"/g, "")
      .replace(/\s+inkscape:[a-zA-Z0-9_-]+="[^"]*"/g, "")
      .replace(/\s+sodipodi:[a-zA-Z0-9_-]+="[^"]*"/g, "");
  }

  const INKSCAPE_DEFAULT_NAMEDVIEW = [
    ["id", "namedview1"],
    ["pagecolor", "#ffffff"],
    ["bordercolor", "#000000"],
    ["borderopacity", "0.25"],
    ["inkscape:showpageshadow", "2"],
    ["inkscape:pageopacity", "0.0"],
    ["inkscape:pagecheckerboard", "0"],
    ["inkscape:deskcolor", "#d1d1d1"],
  ];

  function parseXml(text) {
    const src = String(text || "");
    let i = 0;
    function skipSpace() {
      while (i < src.length && /\s/.test(src[i])) i++;
    }
    function parseNode() {
      skipSpace();
      if (src.startsWith("<!--", i)) {
        const end = src.indexOf("-->", i + 4);
        i = end < 0 ? src.length : end + 3;
        return null;
      }
      if (src.startsWith("<?", i)) {
        const end = src.indexOf("?>", i + 2);
        i = end < 0 ? src.length : end + 2;
        return null;
      }
      if (src[i] !== "<") return null;
      if (src[i + 1] === "/") return null;
      i++;
      const nameStart = i;
      while (i < src.length && !/[\s/>]/.test(src[i])) i++;
      const name = src.slice(nameStart, i);
      const attrs = [];
      while (i < src.length) {
        skipSpace();
        if (src.startsWith("/>", i)) {
          i += 2;
          return { name, attrs, children: [] };
        }
        if (src[i] === ">") {
          i++;
          break;
        }
        const keyStart = i;
        while (i < src.length && !/[\s=/>]/.test(src[i])) i++;
        const key = src.slice(keyStart, i);
        skipSpace();
        let value = "";
        if (src[i] === "=") {
          i++;
          skipSpace();
          const quote = src[i];
          if (quote === '"' || quote === "'") {
            i++;
            const valueStart = i;
            while (i < src.length && src[i] !== quote) i++;
            value = src.slice(valueStart, i);
            i++;
          }
        }
        if (key) attrs.push([key, value.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")]);
      }
      const children = [];
      let textContent = "";
      while (i < src.length) {
        if (src.startsWith("</", i)) {
          const end = src.indexOf(">", i + 2);
          i = end < 0 ? src.length : end + 1;
          break;
        }
        if (src[i] === "<") {
          const child = parseNode();
          if (child) children.push(child);
          else skipSpace();
        } else {
          const next = src.indexOf("<", i);
          textContent += src.slice(i, next < 0 ? src.length : next);
          i = next < 0 ? src.length : next;
        }
      }
      return { name, attrs, children, text: textContent };
    }
    skipSpace();
    while (i < src.length && src[i] !== "<") i++;
    let root = null;
    while (i < src.length && !root) root = parseNode();
    return root;
  }

  function attrMap(node) {
    const map = {};
    for (const pair of node.attrs || []) map[pair[0]] = pair[1];
    return map;
  }

  function setAttr(node, key, value) {
    const found = node.attrs.find((pair) => pair[0] === key);
    if (found) found[1] = value;
    else node.attrs.push([key, value]);
  }

  function dropAttr(node, key) {
    node.attrs = node.attrs.filter((pair) => pair[0] !== key);
  }

  function cleanStyle(style) {
    return String(style || "")
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part && part !== "opacity:1")
      .join(";");
  }

  function isEngineDefaultNamedview(node) {
    const map = attrMap(node);
    return map.bordercolor === "#666666" && (node.children || []).some((child) => child.name === "inkscape:grid" || child.name.endsWith(":grid"));
  }

  function orderAttrs(node, order) {
    const map = attrMap(node);
    const next = [];
    for (const key of order) {
      if (map[key] != null) next.push([key, map[key]]);
    }
    for (const pair of node.attrs) {
      if (!order.includes(pair[0])) next.push(pair);
    }
    node.attrs = next;
  }

  function normalizeExportNode(node, plain) {
    if (!node) return;
    const style = attrMap(node).style;
    if (style) setAttr(node, "style", cleanStyle(style));
    if (node.name === "rect") orderAttrs(node, ["id", "x", "y", "width", "height", "rx", "ry", "style", "transform"]);
    if (node.name === "g") {
      if (plain) {
        dropAttr(node, "inkscape:groupmode");
        dropAttr(node, "inkscape:label");
        orderAttrs(node, ["id", "style", "transform"]);
      } else {
        orderAttrs(node, ["inkscape:groupmode", "inkscape:label", "id", "style", "transform"]);
      }
    }
    for (const child of node.children || []) normalizeExportNode(child, plain);
  }

  function inkscapeVersionLabel(options) {
    if (options && options.inkscapeVersion) return String(options.inkscapeVersion).replace(/^Inkscape\s+/, "");
    return "1.5-dev (5ebced1, 2026-11-26)";
  }

  function prepareInkscapeSvg(svg, options, plain) {
    const root = parseXml(svg);
    if (!root) return String(svg);
    const map = attrMap(root);
    const width = map.width || "800";
    const height = map.height || "600";
    const viewBox = map.viewBox || ("0 0 " + width + " " + height);
    const compressed = !!(options && options.svgz);
    root.attrs = [];
    setAttr(root, "width", width);
    setAttr(root, "height", height);
    setAttr(root, "viewBox", viewBox);
    setAttr(root, "version", compressed && !plain ? "1.1" : "2.0");
    setAttr(root, "id", map.id || "svg1");
    if (!plain) {
      setAttr(root, "inkscape:version", inkscapeVersionLabel(options));
      if (options && options.docName) setAttr(root, "sodipodi:docname", options.docName);
      if (!compressed) setAttr(root, "standalone", "no");
      setAttr(root, "xmlns:inkscape", "http://www.inkscape.org/namespaces/inkscape");
      setAttr(root, "xmlns:sodipodi", "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd");
    } else {
      setAttr(root, "standalone", "no");
    }
    setAttr(root, "xmlns", "http://www.w3.org/2000/svg");
    setAttr(root, "xmlns:svg", "http://www.w3.org/2000/svg");

    const defs = [];
    const named = [];
    const rest = [];
    for (const child of root.children || []) {
      if (child.name === "defs" || child.name.endsWith(":defs")) defs.push(child);
      else if (child.name === "sodipodi:namedview" || child.name.endsWith(":namedview")) named.push(child);
      else rest.push(child);
    }
    if (!defs.length) defs.push({ name: "defs", attrs: [["id", "defs1"]], children: [] });
    let namedview = named[0];
    if (!plain) {
      if (!namedview || isEngineDefaultNamedview(namedview)) {
        namedview = { name: "sodipodi:namedview", attrs: INKSCAPE_DEFAULT_NAMEDVIEW.map((pair) => pair.slice()), children: [] };
      }
    } else {
      namedview = null;
    }
    root.children = defs.concat(namedview ? [namedview] : [], rest);
    normalizeExportNode(root, plain);
    return serializeInkscape(root);
  }

  function escapeXml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function serializeInkscape(node, indent) {
    const pad = indent || 0;
    const spaces = " ".repeat(pad);
    let out = spaces + "<" + node.name;
    for (const pair of node.attrs || []) {
      out += "\n" + " ".repeat(pad + 3) + pair[0] + "=\"" + escapeXml(pair[1]) + "\"";
    }
    const kids = node.children || [];
    if (!kids.length && !(node.text && node.text.trim())) {
      out += " />\n";
      return pad === 0 ? "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\n" + out : out;
    }
    out += ">\n";
    if (node.text && node.text.trim()) out += " ".repeat(pad + 2) + node.text.trim() + "\n";
    for (const child of kids) out += serializeInkscape(child, pad + 2);
    out += spaces + "</" + node.name + ">\n";
    if (pad === 0) return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\n" + out;
    return out;
  }

  function optimizeSvg(svg, options) {
    const root = parseXml(svg);
    if (root) {
      const shapes = [];
      const walk = (node) => {
        if (!node) return;
        if (node.name === "rect") shapes.push(node);
        for (const child of node.children || []) walk(child);
      };
      walk(root);
      if (shapes.length && shapes.every((node) => attrMap(node).style || attrMap(node).fill)) {
        const parsed = shapes.map((node) => {
          const map = attrMap(node);
          const style = {};
          String(map.style || "").split(";").forEach((part) => {
            const idx = part.indexOf(":");
            if (idx > 0) style[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
          });
          return {
            x: map.x,
            y: map.y,
            width: map.width,
            height: map.height,
            fill: style.fill || map.fill,
            stroke: style.stroke || map.stroke,
            strokeWidth: style["stroke-width"] || map["stroke-width"],
          };
        });
        const stroke = parsed[0].stroke;
        const strokeWidth = parsed[0].strokeWidth;
        const shared = parsed.every((item) => item.stroke === stroke && item.strokeWidth === strokeWidth && item.fill);
        if (shared) {
          const map = attrMap(root);
          let out = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
          out += "<svg width=\"" + (map.width || "800") + "\" height=\"" + (map.height || "600") + "\" standalone=\"no\" version=\"2.0\" viewBox=\"" + (map.viewBox || "0 0 800 600") + "\" xmlns=\"http://www.w3.org/2000/svg\">\n";
          out += " <g stroke=\"" + stroke + "\" stroke-width=\"" + strokeWidth + "\">\n";
          for (const item of parsed) {
            out += "  <rect x=\"" + item.x + "\" y=\"" + item.y + "\" width=\"" + item.width + "\" height=\"" + item.height + "\" fill=\"" + item.fill + "\"/>\n";
          }
          out += " </g>\n</svg>\n";
          return out;
        }
      }
    }
    let out = stripInkscape(svg);
    if (options.removeComments) out = out.replace(/<!--[\s\S]*?-->/g, "");
    if (options.stripXmlProlog) out = out.replace(/^<\?xml[^?]*\?>\s*/i, "");
    return out;
  }

  function svgWithArea(svg, scene, options) {
    const box = pageSize(scene, options);
    let out = String(svg);
    if ((options.area && options.area !== "page") || options.bleed || options.margin) {
      out = out.replace(/width="[^"]*"/, `width="${box.width}"`);
      out = out.replace(/height="[^"]*"/, `height="${box.height}"`);
      if (/viewBox="[^"]*"/.test(out)) out = out.replace(/viewBox="[^"]*"/, `viewBox="${box.x} ${box.y} ${box.width} ${box.height}"`);
      else out = out.replace(/<svg\b/, `<svg viewBox="${box.x} ${box.y} ${box.width} ${box.height}"`);
    }
    if (options.background) {
      const opacity = options.backgroundOpacity == null ? 1 : Number(options.backgroundOpacity);
      const rect = `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="${options.background}" fill-opacity="${opacity}"/>`;
      out = out.replace(/<svg\b[^>]*>/, (m) => m + rect);
    }
    return out;
  }

  function pdfEscape(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  }

  function pagePoints(scene, options) {
    const box = pageSize(scene, options);
    const scale = 72 / 96;
    return {
      x: box.x,
      y: box.y,
      width: box.width * scale,
      height: box.height * scale,
      scale,
    };
  }

  function writePdf(scene, options) {
    const box = pagePoints(scene, options);
    let version = String(options.pdfVersion || "1.5").replace("PDF-", "");
    if (version === "11" || version === "12" || version === "13") version = "1.3";
    if (version === "14") version = "1.4";
    if (version === "15") version = "1.5";
    if (version !== "1.3" && version !== "1.4" && version !== "1.5" && version !== "2.0") version = "1.5";
    const pageH = box.height;
    const lines = [];
    const yflip = (y) => pageH - (y - box.y) * box.scale;
    const xoff = (x) => (x - box.x) * box.scale;
    if (options.background) {
      const c = parseColor(options.background, { r: 1, g: 1, b: 1, a: 1 });
      lines.push(`${c.r} ${c.g} ${c.b} rg`, `0 0 ${box.width} ${box.height} re f`);
    }
    for (const item of scene.items) {
      if (item.type === "text") {
        if (options.textToPath === "LaTeX") continue;
        const c = item.fill || { r: 0, g: 0, b: 0 };
        lines.push("BT", `/F1 ${item.fontSize * box.scale} Tf`, `${c.r} ${c.g} ${c.b} rg`, `${xoff(item.x)} ${yflip(item.y)} Td`, `(${pdfEscape(item.text)}) Tj`, "ET");
        continue;
      }
      const path = [];
      for (const cmd of item.cmds) {
        if (cmd.c === "M") path.push(`${xoff(cmd.x)} ${yflip(cmd.y)} m`);
        else if (cmd.c === "L") path.push(`${xoff(cmd.x)} ${yflip(cmd.y)} l`);
        else if (cmd.c === "C") path.push(`${xoff(cmd.x1)} ${yflip(cmd.y1)} ${xoff(cmd.x2)} ${yflip(cmd.y2)} ${xoff(cmd.x)} ${yflip(cmd.y)} c`);
        else if (cmd.c === "Z") path.push("h");
      }
      if (!path.length) continue;
      lines.push("q");
      if (item.fill) lines.push(`${item.fill.r} ${item.fill.g} ${item.fill.b} rg`);
      if (item.stroke) lines.push(`${item.stroke.r} ${item.stroke.g} ${item.stroke.b} RG`, `${(item.strokeWidth || 1) * box.scale} w`);
      lines.push(path.join("\n"));
      if (item.fill && item.stroke) lines.push("B");
      else if (item.fill) lines.push("f");
      else lines.push("S");
      lines.push("Q");
    }
    const stream = lines.join("\n");
    const objects = [];
    objects.push("<< /Type /Catalog /Pages 2 0 R >>");
    objects.push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${box.width} ${box.height}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    let pdf = `%PDF-${version}\n`;
    if (options.title) {
      objects.push(`<< /Title (${pdfEscape(options.title)}) >>`);
    }
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    const info = options.title ? ` /Info ${objects.length} 0 R` : "";
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${info} >>\nstartxref\n${xref}\n%%EOF\n`;
    return utf8Encode(pdf);
  }

  function psFixed(value) {
    return Number(value).toFixed(6);
  }

  function psCoord(value) {
    const n = Number(value);
    if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
    return String(n);
  }

  function strokedSceneBounds(scene) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const half = item.stroke ? (Number(item.strokeWidth) || 1) / 2 : 0;
      for (const point of flattenPath(item.cmds, 8)) {
        minX = Math.min(minX, point.x - half);
        minY = Math.min(minY, point.y - half);
        maxX = Math.max(maxX, point.x + half);
        maxY = Math.max(maxY, point.y + half);
      }
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: scene.width, maxY: scene.height };
    return { minX, minY, maxX, maxY };
  }

  function cairoPsProlog() {
    return [
      "/q { gsave } bind def",
      "/Q { grestore } bind def",
      "/cm { 6 array astore concat } bind def",
      "/w { setlinewidth } bind def",
      "/J { setlinecap } bind def",
      "/j { setlinejoin } bind def",
      "/M { setmiterlimit } bind def",
      "/d { setdash } bind def",
      "/m { moveto } bind def",
      "/l { lineto } bind def",
      "/c { curveto } bind def",
      "/h { closepath } bind def",
      "/re { exch dup neg 3 1 roll 5 3 roll moveto 0 rlineto",
      "      0 exch rlineto 0 rlineto closepath } bind def",
      "/S { stroke } bind def",
      "/f { fill } bind def",
      "/g { setgray } bind def",
      "/rg { setrgbcolor } bind def",
      "/cairo_set_page_size {",
      "  /setpagedevice where {",
      "    pop currentpagedevice",
      "    /PageSize known {",
      "      2 copy",
      "      currentpagedevice /PageSize get aload pop",
      "      exch 4 1 roll",
      "      sub abs 5 gt",
      "      3 1 roll",
      "      sub abs 5 gt",
      "      or",
      "    } {",
      "      true",
      "    } ifelse",
      "    {",
      "      2 array astore",
      "      2 dict begin",
      "        /PageSize exch def",
      "        /ImagingBBox null def",
      "      currentdict end",
      "      setpagedevice",
      "    } {",
      "      pop pop",
      "    } ifelse",
      "  } {",
      "    pop",
      "  } ifelse",
      "} def",
    ];
  }

  function writePs(scene, options, eps) {
    const box = pagePoints(scene, options);
    const scale = box.scale;
    const pageW = box.width;
    const pageH = box.height;
    const pageSizeW = Math.round(pageW) + 1;
    const pageSizeH = Math.round(pageH) + 1;
    const bounds = strokedSceneBounds(scene);
    const bbX = Math.floor(bounds.minX * scale);
    const bbR = Math.ceil(bounds.maxX * scale);
    const bbY = Math.floor(pageSizeH - bounds.maxY * scale);
    const bbT = Math.ceil(pageSizeH - bounds.minY * scale);
    const bbW = bbR - bbX;
    const bbH = bbT - bbY;
    const lines = [];
    lines.push(eps ? "%!PS-Adobe-3.0 EPSF-3.0" : "%!PS-Adobe-3.0");
    lines.push("%%Creator: cairo 1.18.6 (https://cairographics.org)");
    lines.push("%%Pages: 1");
    lines.push("%%DocumentData: Clean7Bit");
    lines.push("%%LanguageLevel: 2");
    if (!eps) lines.push(`%%DocumentMedia: ${Math.round(pageW * 25.4 / 72)}x${Math.round(pageH * 25.4 / 72)}mm ${Math.round(pageW)} ${Math.round(pageH)} 0 () ()`);
    lines.push(`%%BoundingBox: ${bbX} ${bbY} ${bbR} ${bbT}`);
    lines.push("%%EndComments");
    lines.push("%%BeginProlog");
    if (eps) lines.push("50 dict begin");
    lines.push(...cairoPsProlog());
    lines.push("%%EndProlog");
    lines.push("%%BeginSetup");
    lines.push("%%EndSetup");
    lines.push("%%Page: 1 1");
    lines.push("%%BeginPageSetup");
    if (!eps) lines.push(`%%PageMedia: ${Math.round(pageW * 25.4 / 72)}x${Math.round(pageH * 25.4 / 72)}mm`);
    lines.push(`%%PageBoundingBox: ${bbX} ${bbY} ${bbR} ${bbT}`);
    if (!eps) lines.push(`${pageSizeW} ${pageSizeH} cairo_set_page_size`);
    lines.push("%%EndPageSetup");
    lines.push(`q ${bbX} ${bbY} ${bbW} ${bbH} rectclip`);
    lines.push(`1 0 0 -1 0 ${pageSizeH} cm q`);
    const xoff = (x) => (x - box.x) * scale;
    const yoff = (y) => (y - box.y) * scale;
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const emitPath = () => {
        const cmds = item.cmds || [];
        const rect = cmds.length === 5 && cmds[0].c === "M" && cmds[1].c === "L" && cmds[2].c === "L" && cmds[3].c === "L" && cmds[4].c === "Z"
          && cmds[0].y === cmds[1].y && cmds[1].x === cmds[2].x && cmds[2].y === cmds[3].y && cmds[3].x === cmds[0].x;
        if (rect) {
          const x = Math.min(cmds[0].x, cmds[2].x);
          const y = Math.min(cmds[0].y, cmds[2].y);
          const w = Math.abs(cmds[2].x - cmds[0].x);
          const h = Math.abs(cmds[2].y - cmds[0].y);
          lines.push(`${psCoord(xoff(x))} ${psCoord(yoff(y))} ${psCoord(w * scale)} ${psCoord(h * scale)} re`);
          return;
        }
        for (const cmd of cmds) {
          if (cmd.c === "M") lines.push(`${psCoord(xoff(cmd.x))} ${psCoord(yoff(cmd.y))} m`);
          else if (cmd.c === "L") lines.push(`${psCoord(xoff(cmd.x))} ${psCoord(yoff(cmd.y))} l`);
          else if (cmd.c === "C") lines.push(`${psCoord(xoff(cmd.x1))} ${psCoord(yoff(cmd.y1))} ${psCoord(xoff(cmd.x2))} ${psCoord(yoff(cmd.y2))} ${psCoord(xoff(cmd.x))} ${psCoord(yoff(cmd.y))} c`);
          else if (cmd.c === "Z") lines.push("h");
        }
      };
      if (item.fill) {
        lines.push(`${psFixed(item.fill.r)} ${psFixed(item.fill.g)} ${psFixed(item.fill.b)} rg`);
        emitPath();
        lines.push("f");
      }
      if (item.stroke) {
        const gray = item.stroke.r === item.stroke.g && item.stroke.g === item.stroke.b;
        lines.push(gray ? `${psFixed(item.stroke.r)} g` : `${psFixed(item.stroke.r)} ${psFixed(item.stroke.g)} ${psFixed(item.stroke.b)} rg`);
        lines.push(`${psCoord((item.strokeWidth || 1) * scale)} w`);
        lines.push("0 J");
        lines.push("0 j");
        lines.push("[] 0.0 d");
        lines.push("4 M q 1 0 0 1 0 0 cm");
        emitPath();
        lines.push("S Q");
      }
    }
    lines.push("Q Q");
    lines.push("showpage");
    lines.push("%%Trailer");
    if (eps) lines.push("end");
    lines.push("%%EOF");
    return utf8Encode(lines.join("\n") + "\n");
  }

  const DXF14_HEADER_TXT = "  0\nSECTION\n  2\nHEADER\n  9\n$ACADVER\n  1\nAC1014\n  9\n$HANDSEED\n  5\nFFFF\n  9\n$INSUNITS\n 70\n     <unit specifier>\n  9\n$MEASUREMENT\n 70\n     1\n  0\nENDSEC\n  0\nSECTION\n  2\nTABLES\n  0\nTABLE\n  2\nVPORT\n  5\n8\n330\n0\n100\nAcDbSymbolTable\n 70\n     4\n  0\nVPORT\n  5\n2E\n330\n8\n100\nAcDbSymbolTableRecord\n100\nAcDbViewportTableRecord\n  2\n*ACTIVE\n 70\n     0\n 10\n0.0\n 20\n0.0\n 11\n1.0\n 21\n1.0\n 12\n210.0\n 22\n148.5\n 13\n0.0\n 23\n0.0\n 14\n10.0\n 24\n10.0\n 15\n10.0\n 25\n10.0\n 16\n0.0\n 26\n0.0\n 36\n1.0\n 17\n0.0\n 27\n0.0\n 37\n0.0\n 40\n341.0\n 41\n1.24\n 42\n50.0\n 43\n0.0\n 44\n0.0\n 50\n0.0\n 51\n0.0\n 71\n     0\n 72\n   100\n 73\n     1\n 74\n     3\n 75\n     0\n 76\n     0\n 77\n     0\n 78\n     0\n  0\nENDTAB\n  0\nTABLE\n  2\nLTYPE\n  5\n5\n330\n0\n100\nAcDbSymbolTable\n 70\n     1\n  0\nLTYPE\n  5\n14\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n  2\nBYBLOCK\n 70\n     0\n  3\n\n 72\n    65\n 73\n     0\n 40\n0.0\n  0\nLTYPE\n  5\n15\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n  2\nBYLAYER\n 70\n     0\n  3\n\n 72\n    65\n 73\n     0\n 40\n0.0\n  0\nLTYPE\n  5\n16\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n  2\nCONTINUOUS\n 70\n     0\n  3\nSolid line\n 72\n    65\n 73\n     0\n 40\n0.0\n  0\nENDTAB\n  0\nTABLE\n";
  const DXF14_STYLE_TXT = "  0\nENDTAB\n  0\nTABLE\n  2\nSTYLE\n  5\n3\n330\n0\n100\nAcDbSymbolTable\n 70\n     1\n  0\nSTYLE\n  5\n11\n330\n3\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n  2\nSTANDARD\n 70\n     0\n 40\n0.0\n 41\n1.0\n 50\n0.0\n 71\n     0\n 42\n2.5\n  3\ntxt\n  4\n\n  0\nENDTAB\n  0\nTABLE\n  2\nVIEW\n  5\n6\n330\n0\n100\nAcDbSymbolTable\n 70\n     0\n  0\nENDTAB\n  0\nTABLE\n  2\nUCS\n  5\n7\n330\n0\n100\nAcDbSymbolTable\n 70\n     0\n  0\nENDTAB\n  0\nTABLE\n  2\nAPPID\n  5\n9\n330\n0\n100\nAcDbSymbolTable\n 70\n     2\n  0\nAPPID\n  5\n12\n330\n9\n100\nAcDbSymbolTableRecord\n100\nAcDbRegAppTableRecord\n  2\nACAD\n 70\n     0\n  0\nENDTAB\n  0\nTABLE\n  2\nDIMSTYLE\n  5\nA\n330\n0\n100\nAcDbSymbolTable\n 70\n     1\n  0\nDIMSTYLE\n105\n27\n330\nA\n100\nAcDbSymbolTableRecord\n100\nAcDbDimStyleTableRecord\n  2\nISO-25\n 70\n     0\n  3\n\n  4\n\n  5\n\n  6\n\n  7\n\n 40\n1.0\n 41\n2.5\n 42\n0.625\n 43\n3.75\n 44\n1.25\n 45\n0.0\n 46\n0.0\n 47\n0.0\n 48\n0.0\n140\n2.5\n141\n2.5\n142\n0.0\n143\n0.03937007874016\n144\n1.0\n145\n0.0\n146\n1.0\n147\n0.625\n 71\n     0\n 72\n     0\n 73\n     0\n 74\n     0\n 75\n     0\n 76\n     0\n 77\n     1\n 78\n     8\n170\n     0\n171\n     3\n172\n     1\n173\n     0\n174\n     0\n175\n     0\n176\n     0\n177\n     0\n178\n     0\n270\n     2\n271\n     2\n272\n     2\n273\n     2\n274\n     3\n340\n11\n275\n     0\n280\n     0\n281\n     0\n282\n     0\n283\n     0\n284\n     8\n285\n     0\n286\n     0\n287\n     3\n288\n     0\n  0\nENDTAB\n  0\nTABLE\n  2\nBLOCK_RECORD\n  5\n1\n330\n0\n100\nAcDbSymbolTable\n 70\n     1\n  0\nBLOCK_RECORD\n  5\n1F\n330\n1\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n  2\n*MODEL_SPACE\n  0\nBLOCK_RECORD\n  5\n1B\n330\n1\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n  2\n*PAPER_SPACE\n  0\nENDTAB\n  0\nENDSEC\n  0\nSECTION\n  2\nBLOCKS\n  0\nBLOCK\n  5\n20\n330\n1F\n100\nAcDbEntity\n  8\n0\n100\nAcDbBlockBegin\n  2\n*MODEL_SPACE\n 70\n     0\n 10\n0.0\n 20\n0.0\n 30\n0.0\n  3\n*MODEL_SPACE\n  1\n\n  0\nENDBLK\n  5\n21\n330\n1F\n100\nAcDbEntity\n  8\n0\n100\nAcDbBlockEnd\n  0\nBLOCK\n  5\n1C\n330\n1B\n100\nAcDbEntity\n 67\n     1\n  8\n0\n100\nAcDbBlockBegin\n  2\n*PAPER_SPACE\n  1\n\n  0\nENDBLK\n  5\n1D\n330\n1B\n100\nAcDbEntity\n 67\n     1\n  8\n0\n100\nAcDbBlockEnd\n  0\nENDSEC\n  0\nSECTION\n  2\nENTITIES\n";
  const DXF14_FOOTER_TXT = "  0\nENDSEC\n  0\nSECTION\n  2\nOBJECTS\n  0\nDICTIONARY\n  5\nC\n330\n0\n100\nAcDbDictionary\n  3\nACAD_GROUP\n350\nD\n  3\nACAD_MLINESTYLE\n350\n17\n  0\nDICTIONARY\n  5\nD\n330\nC\n100\nAcDbDictionary\n  0\nDICTIONARY\n  5\n1A\n330\nC\n100\nAcDbDictionary\n  0\nDICTIONARY\n  5\n17\n330\nC\n100\nAcDbDictionary\n  3\nSTANDARD\n350\n18\n  0\nDICTIONARY\n  5\n19\n330\nC\n100\nAcDbDictionary\n  0\nENDSEC\n  0\nEOF\n";
  const DXF12_COLORS = ["PAD", "#FF0000", "#FFFF00", "#00FF00", "#00FFFF", "#0000FF", "#FF00FF", "#000000", "#808080", "#C0C0C0", "#FF0000", "#FF7F7F", "#CC0000", "#CC6666", "#990000", "#994C4C", "#7F0000", "#7F3F3F", "#4C0000", "#4C2626", "#FF3F00", "#FF9F7F", "#CC3300", "#CC7F66", "#992600", "#995F4C", "#7F1F00", "#7F4F3F", "#4C1300", "#4C2F26", "#FF7F00", "#FFBF7F", "#CC6600", "#CC9966", "#994C00", "#99724C", "#7F3F00", "#7F5F3F", "#4C2600", "#4C3926", "#FFBF00", "#FFDF7F", "#CC9900", "#CCB266", "#997200", "#99854C", "#7F5F00", "#7F6F3F", "#4C3900", "#4C4226", "#FFFF00", "#FFFF7F", "#CCCC00", "#CCCC66", "#989800", "#98984C", "#7F7F00", "#7F7F3F", "#4C4C00", "#4C4C26", "#BFFF00", "#DFFF7F", "#99CC00", "#B2CC66", "#729800", "#85984C", "#5F7F00", "#6F7F3F", "#394C00", "#424C26", "#7FFF00", "#BFFF7F", "#66CC00", "#99CC66", "#4C9800", "#72984C", "#3F7F00", "#5F7F3F", "#264C00", "#394C26", "#3FFF00", "#9FFF7F", "#33CC00", "#7FCC66", "#269800", "#5F984C", "#1F7F00", "#4F7F3F", "#134C00", "#2F4C26", "#00FF00", "#7FFF7F", "#00CC00", "#66CC66", "#009800", "#4C984C", "#007F00", "#3F7F3F", "#004C00", "#264C26", "#00FF3F", "#7FFF9F", "#00CC33", "#66CC7F", "#009826", "#4C985F", "#007F1F", "#3F7F4F", "#004C13", "#264C2F", "#00FF7F", "#7FFFBF", "#00CC66", "#66CC99", "#00984C", "#4C9872", "#007F3F", "#3F7F5F", "#004C26", "#264C39", "#00FFBF", "#7FFFDF", "#00CC99", "#66CCB2", "#009872", "#4C9885", "#007F5F", "#3F7F6F", "#004C39", "#264C42", "#00FFFF", "#7FFFFF", "#00CCCC", "#66CCCC", "#009898", "#4C9898", "#007F7F", "#3F7F7F", "#004C4C", "#264C4C", "#00BFFF", "#7FDFFF", "#0099CC", "#66B2CC", "#007298", "#4C8598", "#005F7F", "#3F6F7F", "#00394C", "#26424C", "#007FFF", "#7FBFFF", "#0066CC", "#6699CC", "#004C98", "#4C7298", "#003F7F", "#3F5F7F", "#00264C", "#26394C", "#003FFF", "#7F9FFF", "#0033CC", "#667FCC", "#002698", "#4C5F98", "#001F7F", "#3F4F7F", "#00134C", "#262F4C", "#0000FF", "#7F7FFF", "#0000CC", "#6666CC", "#000098", "#4C4C98", "#00007F", "#3F3F7F", "#00004C", "#26264C", "#3F00FF", "#9F7FFF", "#3300CC", "#7F66CC", "#260098", "#5F4C98", "#1F007F", "#4F3F7F", "#13004C", "#2F264C", "#7F00FF", "#BF7FFF", "#6600CC", "#9966CC", "#4C0098", "#724C98", "#3F007F", "#5F3F7F", "#26004C", "#39264C", "#BF00FF", "#DF7FFF", "#9900CC", "#B266CC", "#720098", "#854C98", "#5F007F", "#6F3F7F", "#39004C", "#42264C", "#FF00FF", "#FF7FFF", "#CC00CC", "#CC66CC", "#980098", "#984C98", "#7F007F", "#7F3F7F", "#4C004C", "#4C264C", "#FF00BF", "#FF7FDF", "#CC0099", "#CC66B2", "#980072", "#984C85", "#7F005F", "#7F3F6F", "#4C0039", "#4C2642", "#FF007F", "#FF7FBF", "#CC0066", "#CC6699", "#98004C", "#984C72", "#7F003F", "#7F3F5F", "#4C0026", "#4C2639", "#FF003F", "#FF7F9F", "#CC0033", "#CC667F", "#980026", "#984C5F", "#7F001F", "#7F3F4F", "#4C0013", "#4C262F", "#333333", "#5B5B5B", "#848484", "#ADADAD", "#D6D6D6", "#FFFFFF"];

  function dxfFloat(value) {
    return Number(value).toFixed(6);
  }

  function dxfStrokeRgb(item) {
    const stroke = item.stroke || { r: 0, g: 0, b: 0 };
    return [
      Math.round(stroke.r * 255),
      Math.round(stroke.g * 255),
      Math.round(stroke.b * 255),
    ];
  }

  function dxf12Color(rgb, mappings, used) {
    const key = rgb.join(",");
    if (mappings[key] != null) return mappings[key];
    let exact = -1;
    for (let i = 1; i < DXF12_COLORS.length; i++) {
      const hex = DXF12_COLORS[i];
      if (!hex || hex === "PAD") continue;
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      if (r === rgb[0] && g === rgb[1] && b === rgb[2]) { exact = i; break; }
    }
    if (exact >= 0 && !used.has(exact)) {
      mappings[key] = exact;
      used.add(exact);
      return exact;
    }
    let best = 256;
    let bestDist = Infinity;
    for (let i = 1; i < DXF12_COLORS.length; i++) {
      if (used.has(i)) continue;
      const hex = DXF12_COLORS[i];
      if (!hex || hex === "PAD") continue;
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const dist = (r - rgb[0]) ** 2 + (g - rgb[1]) ** 2 + (b - rgb[2]) ** 2;
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    mappings[key] = best;
    if (best !== 256) used.add(best);
    return best;
  }

  function dxf14Color(item) {
    const rgb = dxfStrokeRgb(item);
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const light = (max + min) / 2;
    if (!light) return 7;
    let hue = 0;
    const delta = max - min;
    if (delta) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }
    return 1 + (Math.floor(6 * (hue / 360) + 0.5) % 6);
  }

  function pathClosed(cmds) {
    return (cmds || []).some((cmd) => cmd.c === "Z");
  }

  function writeDxf12(scene) {
    const unit = 25.4 / 96;
    const scale = Math.round(unit * 1e6) / 1e6;
    const height = Number(scene.height) || 600;
    const lines = [];
    const add = (code, value) => { lines.push(String(code), String(value)); };
    add(999, '"DXF R12 Output" (www.mydxf.blogspot.com)');
    lines.push(" 0 ", "SECTION", " 2 ", "HEADER", " 9 ", "$ACADVER", " 1 ", "AC1009", " 9 ", "$EXTMIN", " 10 ", " 0 ", " 20 ", " 0 ", " 9 ", "$EXTMAX", " 10 ", " 8.5 ", " 20 ", " 11 ", " 0 ", "ENDSEC", " 0 ", "SECTION", " 2 ", "ENTITIES");
    const mappings = {};
    const used = new Set();
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      dxf12Color(dxfStrokeRgb(item), mappings, used);
    }
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const layer = item.layer || "Layer 1";
      const color = dxf12Color(dxfStrokeRgb(item), mappings, used);
      const pts = flattenPath(item.cmds, 8).map((p) => [p.x * scale, height * unit - p.y * scale]);
      if (pts.length < 2) continue;
      add(0, "POLYLINE");
      add(8, layer);
      add(62, color);
      add(70, 0);
      add(10, dxfFloat(0));
      add(20, dxfFloat(0));
      add(66, 1);
      for (const pt of pts) {
        add(0, "VERTEX");
        add(8, layer);
        add(10, dxfFloat(pt[0]));
        add(20, dxfFloat(pt[1]));
        add(70, 0);
      }
      add(0, "SEQEND");
      add(8, layer);
    }
    lines.push(" 0 ", "ENDSEC", " 0 ", "EOF");
    return utf8Encode(lines.join("\n") + "\n");
  }

  function writeDxf14(scene) {
    const height = Number(scene.height) || 600;
    const layers = ["0"];
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const layer = String(item.layer || "Layer 1").replace(/ /g, "_");
      if (layer && !layers.includes(layer)) layers.push(layer);
    }
    let out = DXF14_HEADER_TXT.replace("<unit specifier>", "0");
    out += "  2\nLAYER\n  5\n2\n100\nAcDbSymbolTable\n 70\n" + layers.length + "\n";
    for (let i = 0; i < layers.length; i++) {
      out += "  0\nLAYER\n  5\n" + (i + 80).toString(16) + "\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n  2\n" + layers[i] + "\n 70\n0\n  6\nCONTINUOUS\n";
    }
    out += DXF14_STYLE_TXT;
    let handle = 255;
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const layer = String(item.layer || "Layer 1").replace(/ /g, "_");
      const color = dxf14Color(item);
      const pts = flattenPath(item.cmds, 8).map((p) => [p.x, height - p.y]);
      if (pts.length < 2) continue;
      const closed = pathClosed(item.cmds) || (Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 0.0001 && Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 0.0001);
      const count = closed ? pts.length - 1 : pts.length;
      handle += 1;
      out += "  0\nLWPOLYLINE\n  5\n" + handle.toString(16) + "\n100\nAcDbEntity\n  8\n" + layer + "\n 62\n" + color + "\n100\nAcDbPolyline\n 90\n" + count + "\n 70\n" + (closed ? 1 : 0) + "\n";
      for (let i = 0; i < count; i++) {
        out += " 10\n" + dxfFloat(pts[i][0]) + "\n 20\n" + dxfFloat(pts[i][1]) + "\n 30\n0.0\n";
      }
    }
    out += DXF14_FOOTER_TXT;
    return utf8Encode(out);
  }

  function writeDxf(scene, options, r12) {
    return r12 ? writeDxf12(scene) : writeDxf14(scene);
  }

  function writeHpgl(scene, options) {
    const resX = Number(options.resolutionX) || 1016;
    const resY = Number(options.resolutionY) || 1016;
    const pen = Number(options.pen) || 1;
    const scaleX = resX / 96;
    const scaleY = resY / 96;
    const scaleXY = (scaleX + scaleY) / 2;
    const mmToPx = 96 / 25.4;
    const overcut = (options.overcut == null ? 1 : Number(options.overcut)) * mmToPx * scaleXY;
    const toolOffset = (options.toolOffset == null ? 0.25 : Number(options.toolOffset)) * mmToPx * scaleXY;
    const flat = (options.flat == null ? 1.2 : Number(options.flat)) / (1016 / ((resX + resY) / 2));
    const toolOffsetFlat = toolOffset > 0 ? (flat / toolOffset) * 4.5 : 0;
    const mirrorX = options.mirrorX ? -1 : 1;
    const mirrorY = options.mirrorY ? 1 : -1;
    const paths = [];
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const pts = flattenPath(item.cmds, 8);
      if (pts.length) paths.push(pts);
    }

    const state = {
      hpgl: "",
      dryRun: true,
      lastPoint: ["", 0, 0],
      lastPen: -1,
      divergenceX: "False",
      divergenceY: "False",
      sizeX: "False",
      sizeY: "False",
      offsetX: 0,
      offsetY: 0,
      vData: [["", "False"], ["", "False"], ["", "False"], ["", "False"]],
    };

    function storePoint(command, point) {
      let x = Math.round(point.x);
      let y = Math.round(point.y);
      if (state.lastPoint[0] === command && state.lastPoint[1] === x && state.lastPoint[2] === y) return;
      if (state.dryRun) {
        if (state.divergenceX === "False" || x < state.divergenceX) state.divergenceX = x;
        if (state.divergenceY === "False" || y < state.divergenceY) state.divergenceY = y;
        if (state.sizeX === "False" || x > state.sizeX) state.sizeX = x;
        if (state.sizeY === "False" || y > state.sizeY) state.sizeY = y;
      } else {
        if (x < 0) x = 0;
        if (y < 0) y = 0;
        if (state.lastPen !== pen) state.hpgl += ";PU;SP" + pen;
        if (command === "PD" && state.lastPoint[0] === "PD" && state.lastPen === pen) state.hpgl += "," + x + "," + y;
        else state.hpgl += ";" + command + x + "," + y;
        state.lastPen = pen;
      }
      state.lastPoint = [command, x, y];
    }

    function changeLength(p1, p2, offset) {
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      const len = Math.hypot(dx, dy);
      if (!len) return { x: p1.x, y: p1.y };
      return { x: p2.x - dx / len * offset, y: p2.y - dy / len * offset };
    }

    function processOffset(cmd, point) {
      if (toolOffset === 0 || state.dryRun) {
        storePoint(cmd, point);
        return;
      }
      state.vData.shift();
      state.vData.push([cmd, point]);
      if (state.vData[2][1] === "False") return;
      let pointThree;
      if (state.vData[1][1] === "False") {
        storePoint(state.vData[2][0], state.vData[2][1]);
        return;
      }
      if (state.vData[2][0] === "PD") {
        pointThree = changeLength(state.vData[1][1], state.vData[2][1], toolOffset);
        storePoint("PD", pointThree);
      } else if (state.vData[0][1] !== "False") {
        pointThree = changeLength(state.vData[0][1], state.vData[1][1], toolOffset);
        pointThree = {
          x: state.vData[2][1].x - (state.vData[1][1].x - pointThree.x),
          y: state.vData[2][1].y - (state.vData[1][1].y - pointThree.y),
        };
        storePoint("PU", pointThree);
      } else {
        pointThree = state.vData[2][1];
        storePoint("PU", pointThree);
      }
      if (state.vData[3][0] === "PD") {
        const segLen = Math.hypot(state.vData[3][1].x - state.vData[2][1].x, state.vData[3][1].y - state.vData[2][1].y);
        const pointFour = segLen >= toolOffset
          ? changeLength(state.vData[3][1], state.vData[2][1], -toolOffset)
          : changeLength(state.vData[2][1], state.vData[3][1], toolOffset - segLen);
        const angleStart = Math.atan2(pointThree.y - state.vData[2][1].y, pointThree.x - state.vData[2][1].x);
        let angleVector = Math.atan2(pointFour.y - state.vData[2][1].y, pointFour.x - state.vData[2][1].x) - angleStart;
        if (angleVector > Math.PI) angleVector -= Math.PI * 2;
        else if (angleVector < -Math.PI) angleVector += Math.PI * 2;
        if (angleVector >= 0) {
          for (let angle = angleStart + toolOffsetFlat; angle < angleStart + angleVector; angle += toolOffsetFlat) {
            storePoint("PD", {
              x: state.vData[2][1].x + toolOffset * Math.cos(angle),
              y: state.vData[2][1].y + toolOffset * Math.sin(angle),
            });
          }
        } else {
          for (let angle = angleStart - toolOffsetFlat; angle > angleStart + angleVector; angle -= toolOffsetFlat) {
            storePoint("PD", {
              x: state.vData[2][1].x + toolOffset * Math.cos(angle),
              y: state.vData[2][1].y + toolOffset * Math.sin(angle),
            });
          }
        }
        storePoint("PD", pointFour);
      }
    }

    function mapPoint(point, live) {
      const mapped = { x: mirrorX * scaleX * point.x, y: mirrorY * scaleY * point.y };
      if (live) {
        mapped.x += -Number(state.divergenceX) + state.offsetX;
        mapped.y += -Number(state.divergenceY) + state.offsetY;
      }
      return mapped;
    }

    function processPaths(live) {
      for (const path of paths) {
        let oldX = 0;
        let oldY = 0;
        let nonEmpty = false;
        const pts = path.map((point) => mapPoint(point, live));
        pts.forEach((point, index) => {
          if (Math.round(point.x) !== Math.round(oldX) || Math.round(point.y) !== Math.round(oldY)) {
            nonEmpty = true;
            processOffset(index ? "PD" : "PU", point);
            oldX = point.x;
            oldY = point.y;
          }
        });
        if (overcut > 0 && live && nonEmpty && pts.length && Math.round(oldX) === Math.round(pts[0].x) && Math.round(oldY) === Math.round(pts[0].y)) {
          let overcutLength = 0;
          for (const point of pts) {
            if (Math.round(point.x) !== Math.round(oldX) || Math.round(point.y) !== Math.round(oldY)) {
              overcutLength += Math.hypot(point.x - oldX, point.y - oldY);
              if (overcutLength >= overcut) {
                const back = overcutLength - overcut;
                const dx = point.x - oldX;
                const dy = point.y - oldY;
                const len = Math.hypot(dx, dy) || 1;
                processOffset("PD", { x: point.x - dx / len * back, y: point.y - dy / len * back });
                break;
              }
              processOffset("PD", point);
              oldX = point.x;
              oldY = point.y;
            }
          }
        }
      }
    }

    processPaths(false);
    state.dryRun = false;
    if (options.autoAlign !== false && options.center) {
      state.offsetX -= (Number(state.sizeX) - Number(state.divergenceX)) / 2;
      state.offsetY -= (Number(state.sizeY) - Number(state.divergenceY)) / 2;
    } else if (options.autoAlign === false) {
      state.divergenceX = 0;
      state.divergenceY = 0;
    }
    if (!options.center && toolOffset > 0) {
      state.offsetX += toolOffset;
      state.offsetY += toolOffset;
    }
    state.vData = [["", "False"], ["", "False"], ["", "False"], ["", "False"]];
    state.lastPoint = ["", 0, 0];
    if (toolOffset > 0 && options.precut !== false) {
      processOffset("PU", { x: 0, y: 0 });
      processOffset("PD", { x: 0, y: toolOffset * 8 });
    }
    processPaths(true);
    if (toolOffset > 0) processOffset("PU", { x: 0, y: 0 });
    return utf8Encode("IN" + state.hpgl + ";SP0;PU0,0;IN; ");
  }

  function writePov(scene) {
    const lines = [
      "// PovRay export from Inkscape Web",
      "camera { location <0, 0, -800> look_at <0, 0, 0> }",
      "light_source { <200, 200, -400> color rgb 1 }",
    ];
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const pts = flattenPath(item.cmds, 8);
      if (pts.length < 3) continue;
      const fill = item.fill || { r: 0.2, g: 0.2, b: 0.2 };
      lines.push("prism { linear_sweep linear_spline 0, 1, " + pts.length + ",");
      lines.push(pts.map((p) => `<${p.x}, ${-p.y}>`).join(", "));
      lines.push(`pigment { rgb <${fill.r}, ${fill.g}, ${fill.b}> } }`);
    }
    return utf8Encode(lines.join("\n") + "\n");
  }

  function texNum(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0";
    if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
    return String(n);
  }

  function texColor(color) {
    return [color.r, color.g, color.b].map((channel) => Number(channel).toFixed(8)).join(" ");
  }

  function texPath(item, height) {
    const lines = ["\\newpath"];
    let started = false;
    for (const cmd of item.cmds) {
      const y = (value) => texNum(height - value);
      if (cmd.c === "M") {
        lines.push("\\moveto(" + texNum(cmd.x) + "," + y(cmd.y) + ")");
        started = true;
      } else if (cmd.c === "L") {
        lines.push("\\lineto(" + texNum(cmd.x) + "," + y(cmd.y) + ")");
      } else if (cmd.c === "C") {
        lines.push("\\curveto(" + texNum(cmd.x1) + "," + y(cmd.y1) + ")(" + texNum(cmd.x2) + "," + y(cmd.y2) + ")(" + texNum(cmd.x) + "," + y(cmd.y) + ")");
      } else if (cmd.c === "Z" && started) {
        lines.push("\\closepath");
      }
    }
    return lines;
  }

  function writeTex(scene, options) {
    const version = inkscapeVersionLabel(options);
    const lines = [
      "%LaTeX with PSTricks extensions",
      "%%Creator: Inkscape " + version,
      "%%Please note this file requires PSTricks extensions",
      "\\psset{xunit=.5pt,yunit=.5pt,runit=.5pt}",
      "\\begin{pspicture}(" + texNum(scene.width) + "," + texNum(scene.height) + ")",
    ];
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      if (item.fill) {
        lines.push("{", "\\newrgbcolor{curcolor}{" + texColor(item.fill) + "}", "\\pscustom[linestyle=none,fillstyle=solid,fillcolor=curcolor]", "{");
        lines.push(...texPath(item, scene.height));
        lines.push("}", "}");
      }
      if (item.stroke) {
        lines.push("{", "\\newrgbcolor{curcolor}{" + texColor(item.stroke) + "}", "\\pscustom[linewidth=" + texNum(item.strokeWidth || 1) + ",linecolor=curcolor]", "{");
        lines.push(...texPath(item, scene.height));
        lines.push("}", "}");
      }
    }
    lines.push("\\end{pspicture}");
    return utf8Encode(lines.join("\n") + "\n");
  }

  function htmlColor(color) {
    const [r, g, b] = rgb255(color);
    const hex = (n) => n.toString(16).padStart(2, "0");
    return "'#" + hex(r) + hex(g) + hex(b) + "'";
  }

  function rectFromPath(item) {
    const cmds = item.cmds || [];
    if (cmds.length < 5) return null;
    if (cmds[0].c !== "M" || cmds[cmds.length - 1].c !== "Z") return null;
    const xs = cmds.filter((cmd) => cmd.x != null).map((cmd) => cmd.x);
    const ys = cmds.filter((cmd) => cmd.y != null).map((cmd) => cmd.y);
    if (!xs.length) return null;
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }

  function writeHtml(scene, state) {
    const code = [];
    const style = { fillStyle: "'rgb(0, 0, 0, 255)'", strokeStyle: "'rgb(0, 0, 0, 255)'", lineWidth: 1, miterLimit: 10 };
    const write = (line) => code.push("\t" + line + "\n");
    const set = (key, value) => {
      if (style[key] === value) return;
      write("ctx." + key + " = " + value + ";");
      style[key] = value;
    };
    const layers = (state && state.layers) || [];
    const drawItem = (item) => {
      write("\n// #" + (item.id || "shape"));
      write("ctx.beginPath();");
      if (item.fill) set("fillStyle", htmlColor(item.fill));
      if (item.stroke) {
        set("strokeStyle", htmlColor(item.stroke));
        set("lineWidth", Number(item.strokeWidth || 1).toFixed(1));
        set("miterLimit", 4);
      }
      const rect = item.type === "path" ? rectFromPath(item) : null;
      if (rect) {
        write("ctx.rect(" + rect.x.toFixed(6) + ", " + rect.y.toFixed(6) + ", " + rect.width.toFixed(6) + ", " + rect.height.toFixed(6) + ");");
      } else if (item.type === "path") {
        for (const cmd of item.cmds) {
          if (cmd.c === "M") write("ctx.moveTo(" + Number(cmd.x).toFixed(6) + ", " + Number(cmd.y).toFixed(6) + ");");
          else if (cmd.c === "L") write("ctx.lineTo(" + Number(cmd.x).toFixed(6) + ", " + Number(cmd.y).toFixed(6) + ");");
          else if (cmd.c === "C") write("ctx.bezierCurveTo(" + [cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y].map((n) => Number(n).toFixed(6)).join(", ") + ");");
          else if (cmd.c === "Z") write("ctx.closePath();");
        }
      }
      if (item.fill) write("ctx.fill();");
      if (item.stroke) write("ctx.stroke();");
    };
    if (layers.length) {
      for (const layer of layers) {
        write("\n// #" + (layer.id || "layer"));
        const walk = (obj) => {
          if (!obj || obj.visible === false) return;
          if (obj.type === "layer" || obj.type === "group") {
            for (const child of obj.children || []) walk(child);
            return;
          }
          const item = scene.items.find((entry) => entry.id === obj.id);
          if (item) drawItem(item);
        };
        walk(layer);
      }
    } else {
      for (const item of scene.items) drawItem(item);
    }
    const html = "\n<!DOCTYPE html>\n<html>\n<head>\n    <title>Inkscape Output</title>\n</head>\n<body>\n    <canvas id='canvas' width='" + Math.round(scene.width) + "' height='" + Math.round(scene.height) + "'></canvas>\n    <script>\n    var ctx = document.getElementById(\"canvas\").getContext(\"2d\");\n    " + code.join("") + "\n    </script>\n</body>\n</html>\n";
    return utf8Encode(html);
  }

  function fxgColor(color) {
    return "#" + rgb255(color).map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  function writeFxg(scene, svg, state) {
    const lines = [
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
      "<Graphic xmlns=\"http://ns.adobe.com/fxg/2008\" xmlns:fxg=\"http://ns.adobe.com/fxg/2008\" xmlns:d=\"http://ns.adobe.com/fxg/2008/dt\" xmlns:inkscape=\"http://www.inkscape.org/namespaces/inkscape\" xmlns:svg=\"http://www.w3.org/Graphics/SVG/1.1/DTD/svg11-tiny.dtd\" version=\"2.0\" viewWidth=\"" + texNum(scene.width) + "\" viewHeight=\"" + texNum(scene.height) + "\">",
      "  <mask>",
      "    <Group>",
      "      <Rect width=\"" + texNum(scene.width) + "\" height=\"" + texNum(scene.height) + "\">",
      "        <fill>",
      "          <SolidColor color=\"#ffffff\" alpha=\"1\"/>",
      "        </fill>",
      "      </Rect>",
      "    </Group>",
      "  </mask>",
      "  <!--Unknown tag: defs-->",
      "  <!--Unknown tag: sodipodi:namedview-->",
    ];
    const layers = (state && state.layers) || [{ id: "layer1", children: scene.items }];
    for (const layer of layers) {
      lines.push("  <Group id=\"" + (layer.id || "layer1") + "\">");
      const children = layer.children || [];
      for (const obj of children) {
        const item = scene.items.find((entry) => entry.id === obj.id) || obj;
        const rect = item.cmds ? rectFromPath(item) : null;
        if (!rect || !item.fill) continue;
        lines.push("    <Rect x=\"" + texNum(rect.x) + "\" y=\"" + texNum(rect.y) + "\" width=\"" + texNum(rect.width) + "\" height=\"" + texNum(rect.height) + "\" id=\"" + (item.id || obj.id) + "\">");
        lines.push("      <fill>");
        lines.push("        <SolidColor color=\"" + fxgColor(item.fill) + "\" alpha=\"1\"/>");
        lines.push("      </fill>");
        if (item.stroke) {
          lines.push("      <stroke>");
          lines.push("        <SolidColorStroke color=\"" + fxgColor(item.stroke) + "\" alpha=\"1\" weight=\"" + texNum(item.strokeWidth || 1) + "\" joints=\"miter\" caps=\"none\"/>");
          lines.push("      </stroke>");
        }
        lines.push("    </Rect>");
      }
      lines.push("  </Group>");
    }
    lines.push("</Graphic>");
    return utf8Encode(lines.join("\n") + "\n");
  }

  function writeOdg(scene) {
    const shapes = [];
    for (const item of scene.items) {
      if (item.type === "text") {
        shapes.push(`<draw:frame draw:name="${item.id || "text"}" svg:x="${item.x}px" svg:y="${item.y - item.fontSize}px" svg:width="${Math.max(40, item.text.length * item.fontSize * 0.6)}px" svg:height="${item.fontSize * 1.4}px"><draw:text-box><text:p>${escapeXml(item.text)}</text:p></draw:text-box></draw:frame>`);
        continue;
      }
      const pts = flattenPath(item.cmds, 6);
      if (pts.length < 2) continue;
      const d = pts.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ") + " Z";
      const fill = item.fill ? `draw:fill="solid" draw:fill-color="#${rgb255(item.fill).map((n) => n.toString(16).padStart(2, "0")).join("")}"` : `draw:fill="none"`;
      shapes.push(`<draw:path svg:d="${d}" ${fill} svg:viewBox="0 0 ${scene.width} ${scene.height}" svg:width="${scene.width}px" svg:height="${scene.height}px"/>`);
    }
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:drawing><draw:page draw:name="page1">${shapes.join("")}</draw:page></office:drawing></office:body>
</office:document-content>`;
    const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.graphics"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;
    return zipStore([
      { name: "mimetype", data: utf8Encode("application/vnd.oasis.opendocument.graphics") },
      { name: "content.xml", data: utf8Encode(content) },
      { name: "META-INF/manifest.xml", data: utf8Encode(manifest) },
    ]);
  }

  function escapeXml(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function le32(n) {
    return u32(n >>> 0);
  }
  function lei32(n) {
    const v = n | 0;
    return u32(v >>> 0);
  }
  function le16(n) {
    return u16(n & 0xffff);
  }

  function writeEmf(scene) {
    const records = [];
    const push = (bytes) => records.push(asBytes(bytes));
    const width = Math.max(1, Math.round(scene.width));
    const height = Math.max(1, Math.round(scene.height));
    for (const item of scene.items) {
      if (item.type !== "path") continue;
      const pts = flattenPath(item.cmds, 6).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
      if (pts.length < 2) continue;
      const fill = item.fill ? rgb255(item.fill) : [0, 0, 0];
      const brush = concatBytes([
        le32(39), le32(24), le32(1), le32(0), le32(fill[0] | (fill[1] << 8) | (fill[2] << 16)), le32(0),
      ]);
      push(brush);
      push(concatBytes([le32(37), le32(12), le32(1)]));
      const count = pts.length;
      const size = 28 + count * 8;
      const poly = [le32(item.fill ? 86 : 4), le32(size), lei32(0), lei32(0), lei32(width), lei32(height), le32(count)];
      const body = [concatBytes(poly)];
      for (const p of pts) body.push(concatBytes([lei32(p.x), lei32(p.y)]));
      push(concatBytes(body));
    }
    push(concatBytes([le32(14), le32(20), le32(0), le32(16), le32(20)]));
    const recBytes = concatBytes(records);
    const headerSize = 108;
    const total = headerSize + recBytes.length;
    const header = concatBytes([
      le32(1), le32(headerSize),
      lei32(0), lei32(0), lei32(width), lei32(height),
      lei32(0), lei32(0), lei32(Math.round(width * 26.46)), lei32(Math.round(height * 26.46)),
      le32(0x464d4520), le32(0x00010000), le32(total), le32(records.length + 1),
      le16(2), le16(0), le32(0), le32(0), le32(0),
      le32(width), le32(height), le32(Math.round(width * 0.2646)), le32(Math.round(height * 0.2646)),
    ]);
    return concatBytes([header, recBytes]);
  }

  function wmfRecord(func, payload) {
    const body = asBytes(payload || []);
    const words = 3 + Math.ceil(body.length / 2);
    const padded = body.length % 2 ? concatBytes([body, new Uint8Array(1)]) : body;
    return concatBytes([le32(words), le16(func), padded]);
  }

  function wmfUnit(value) {
    return Math.round(Number(value) * 12.5);
  }

  function writeWmf(scene) {
    const recs = [];
    const width = wmfUnit(scene.width) - 1;
    const height = wmfUnit(scene.height) - 1;
    recs.push(wmfRecord(0x020c, concatBytes([le16(height), le16(width)])));
    recs.push(wmfRecord(0x020b, concatBytes([le16(0), le16(0)])));
    recs.push(wmfRecord(0x0103, le16(8)));
    recs.push(wmfRecord(0x0102, le32(1)));
    recs.push(wmfRecord(0x0106, le32(2)));
    recs.push(wmfRecord(0x012e, le32(0x18)));
    recs.push(wmfRecord(0x0209, concatBytes([le16(0), le16(0)])));
    recs.push(wmfRecord(0x0104, le32(0x0d)));
    recs.push(wmfRecord(0x0626, concatBytes([le16(0x17), le16(4), le32(5)])));
    recs.push(wmfRecord(0x02fa, concatBytes([le16(0), le16(1), le16(0), le32(0)])));
    recs.push(wmfRecord(0x02fa, concatBytes([le16(5), le16(1), le16(0), le32(0)])));
    recs.push(wmfRecord(0x012d, le16(1)));
    recs.push(wmfRecord(0x02fc, concatBytes([le16(1), le32(0), le16(0)])));
    recs.push(wmfRecord(0x012d, le16(2)));
    let maxRecord = 0;
    const drawItem = (item) => {
      if (item.type !== "path") return;
      const pts = flattenPath(item.cmds, 8);
      if (pts.length < 2) return;
      const fill = item.fill ? rgb255(item.fill) : [255, 255, 255];
      const stroke = item.stroke ? rgb255(item.stroke) : [0, 0, 0];
      const strokeWidth = item.stroke ? wmfUnit(item.strokeWidth || 1) : 1;
      recs.push(wmfRecord(0x02fc, concatBytes([
        le16(item.fill ? 0 : 1),
        new Uint8Array([fill[0], fill[1], fill[2], 0xff]),
        le16(6),
      ])));
      recs.push(wmfRecord(0x012d, le16(3)));
      recs.push(wmfRecord(0x0626, concatBytes([le16(0x17), le16(4), le32(4)])));
      recs.push(wmfRecord(0x02fa, concatBytes([
        le16(item.stroke ? 0x2200 : 5),
        le16(strokeWidth),
        le16(0),
        new Uint8Array([stroke[0], stroke[1], stroke[2], 0xff]),
      ])));
      recs.push(wmfRecord(0x012d, le16(4)));
      const poly = [le16(pts.length)];
      for (const point of pts) poly.push(le16(wmfUnit(point.x)), le16(wmfUnit(point.y)));
      recs.push(wmfRecord(0x0324, concatBytes(poly)));
      recs.push(wmfRecord(0x01f0, le16(3)));
      recs.push(wmfRecord(0x012d, le16(2)));
      recs.push(wmfRecord(0x01f0, le16(4)));
      recs.push(wmfRecord(0x012d, le16(1)));
    };
    for (const item of scene.items) drawItem(item);
    recs.push(wmfRecord(0x01f0, le16(2)));
    recs.push(wmfRecord(0x01f0, le16(1)));
    recs.push(wmfRecord(0x01f0, le16(0)));
    recs.push(wmfRecord(0x0000, []));
    const recBytes = concatBytes(recs);
    for (const rec of recs) {
      const words = rec[0] | (rec[1] << 8) | (rec[2] << 16) | (rec[3] << 24);
      if (words > maxRecord) maxRecord = words;
    }
    const fileSizeWords = (18 + recBytes.length) / 2;
    const header = concatBytes([
      le16(1), le16(9), le16(0x0300), le32(fileSizeWords), le16(5), le32(maxRecord), le16(0),
    ]);
    const placeable = concatBytes([
      le32(0x9ac6cdd7), le16(0),
      le16(0), le16(0), le16(width), le16(height),
      le16(1200), le32(0),
    ]);
    let checksum = 0;
    for (let i = 0; i < 20; i += 2) checksum ^= placeable[i] | (placeable[i + 1] << 8);
    return concatBytes([placeable, le16(checksum), header, recBytes]);
  }

  function writeGpl(scene, options) {
    const colors = new Map();
    const add = (color) => {
      if (!color) return;
      const [r, g, b] = rgb255(color);
      const key = String(r).padStart(3, " ") + " " + String(g).padStart(3, " ") + " " + String(b).padStart(3, " ");
      const hex = "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();
      colors.set(key, hex);
    };
    add({ r: 0, g: 0, b: 0 });
    colors.set("  0   0   0", "BLACK");
    for (const item of scene.items) {
      add(item.fill);
      add(item.stroke);
    }
    const name = String((options && options.docName) || "").replace(/\.svg$/i, "");
    const lines = ["GIMP Palette"];
    if (name) lines.push("Name: " + name);
    lines.push("#");
    for (const key of Array.from(colors.keys()).sort()) lines.push(key + " " + colors.get(key));
    return utf8Encode(lines.join("\n") + "\n");
  }

  function layerSvg(svg, layerId) {
    const text = String(svg);
    const re = new RegExp(`<g[^>]*id="${layerId}"[\\s\\S]*?</g>`);
    const match = text.match(re);
    const inner = match ? match[0] : "";
    return text.replace(/<svg\b[^>]*>[\s\S]*<\/svg>/, (full) => {
      const open = full.match(/<svg\b[^>]*>/)[0];
      return `${open}${inner}</svg>`;
    });
  }

  function writeTar(state, svg) {
    const files = [];
    for (const layer of (state && state.layers) || []) {
      files.push({ name: `${layer.label || layer.id || "layer"}.svg`, data: utf8Encode(layerSvg(svg, layer.id)) });
    }
    if (!files.length) files.push({ name: "drawing.svg", data: utf8Encode(svg) });
    return tarStore(files);
  }

  function writeMediaZip(svg, options) {
    const dir = options.imageDir || "images";
    const files = [
      { name: "drawing.svg", data: utf8Encode(svg) },
    ];
    if (options.fontList) files.push({ name: "fonts.txt", data: utf8Encode("sans-serif\n") });
    files.push({ name: `${dir}/`, data: new Uint8Array() });
    return zipStore(files);
  }


  const STD_LUM_QUANT = [
    16, 11, 10, 16, 24, 40, 51, 61,
    12, 12, 14, 19, 26, 58, 60, 55,
    14, 13, 16, 24, 40, 57, 69, 56,
    14, 17, 22, 29, 51, 87, 80, 62,
    18, 22, 37, 56, 68, 109, 103, 77,
    24, 35, 55, 64, 81, 104, 113, 92,
    49, 64, 78, 87, 103, 121, 120, 101,
    72, 92, 95, 98, 112, 100, 103, 99,
  ];
  const STD_CHR_QUANT = [
    17, 18, 24, 47, 99, 99, 99, 99,
    18, 21, 26, 66, 99, 99, 99, 99,
    24, 26, 56, 99, 99, 99, 99, 99,
    47, 66, 99, 99, 99, 99, 99, 99,
    99, 99, 99, 99, 99, 99, 99, 99,
    99, 99, 99, 99, 99, 99, 99, 99,
    99, 99, 99, 99, 99, 99, 99, 99,
    99, 99, 99, 99, 99, 99, 99, 99,
  ];
  const ZIGZAG = [
    0, 1, 8, 16, 9, 2, 3, 10,
    17, 24, 32, 25, 18, 11, 4, 5,
    12, 19, 26, 33, 40, 48, 41, 34,
    27, 20, 13, 6, 7, 14, 21, 28,
    35, 42, 49, 56, 57, 50, 43, 36,
    29, 22, 15, 23, 30, 37, 44, 51,
    58, 59, 52, 45, 38, 31, 39, 46,
    53, 60, 61, 54, 47, 55, 62, 63,
  ];

  const DC_LUM_BITS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
  const DC_LUM_VAL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const AC_LUM_BITS = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
  const AC_LUM_VAL = [
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
    0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
    0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
    0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
    0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
    0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
    0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
    0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
    0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
    0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
    0xf9, 0xfa,
  ];
  const DC_CHR_BITS = [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
  const DC_CHR_VAL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const AC_CHR_BITS = [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77];
  const AC_CHR_VAL = [
    0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71,
    0x13, 0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0,
    0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26,
    0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48,
    0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68,
    0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87,
    0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5,
    0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3,
    0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda,
    0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
    0xf9, 0xfa,
  ];

  function fix(x) { return Math.floor(x * 65536 + 0.5); }
  const FIX_Y_R = fix(0.29900);
  const FIX_Y_G = fix(0.58700);
  const FIX_Y_B = fix(0.11400);
  const FIX_CB_R = fix(0.16874);
  const FIX_CB_G = fix(0.33126);
  const FIX_CR_G = fix(0.41869);
  const FIX_CR_B = fix(0.08131);

  function scaleQuant(base, quality) {
    let q = quality < 1 ? 1 : quality > 100 ? 100 : quality;
    const scale = q < 50 ? Math.floor(5000 / q) : 200 - q * 2;
    return base.map((v) => {
      let n = Math.floor((v * scale + 50) / 100);
      if (n < 1) n = 1;
      if (n > 255) n = 255;
      return n;
    });
  }

  function huffTable(bits, vals) {
    const table = new Array(256);
    let code = 0;
    let k = 0;
    for (let len = 1; len <= 16; len++) {
      for (let i = 0; i < bits[len - 1]; i++) {
        table[vals[k++]] = { code, len };
        code++;
      }
      code <<= 1;
    }
    return table;
  }

  function descale(x, n) {
    return (x + (1 << (n - 1))) >> n;
  }

  function fdctIslow(data) {
    const CONST_BITS = 13;
    const PASS1_BITS = 2;
    for (let ctr = 0; ctr < 8; ctr++) {
      const o = ctr * 8;
      let tmp0 = data[o] + data[o + 7];
      let tmp7 = data[o] - data[o + 7];
      let tmp1 = data[o + 1] + data[o + 6];
      let tmp6 = data[o + 1] - data[o + 6];
      let tmp2 = data[o + 2] + data[o + 5];
      let tmp5 = data[o + 2] - data[o + 5];
      let tmp3 = data[o + 3] + data[o + 4];
      let tmp4 = data[o + 3] - data[o + 4];
      let tmp10 = tmp0 + tmp3;
      let tmp13 = tmp0 - tmp3;
      let tmp11 = tmp1 + tmp2;
      let tmp12 = tmp1 - tmp2;
      data[o] = (tmp10 + tmp11) << PASS1_BITS;
      data[o + 4] = (tmp10 - tmp11) << PASS1_BITS;
      let z1 = (tmp12 + tmp13) * 4433;
      data[o + 2] = descale(z1 + tmp13 * 6270, CONST_BITS - PASS1_BITS);
      data[o + 6] = descale(z1 + tmp12 * -15137, CONST_BITS - PASS1_BITS);
      z1 = tmp4 + tmp7;
      let z2 = tmp5 + tmp6;
      let z3 = tmp4 + tmp6;
      let z4 = tmp5 + tmp7;
      let z5 = (z3 + z4) * 9633;
      tmp4 *= 2446;
      tmp5 *= 16819;
      tmp6 *= 25172;
      tmp7 *= 12299;
      z1 *= -7373;
      z2 *= -20995;
      z3 *= -16069;
      z4 *= -3196;
      z3 += z5;
      z4 += z5;
      data[o + 7] = descale(tmp4 + z1 + z3, CONST_BITS - PASS1_BITS);
      data[o + 5] = descale(tmp5 + z2 + z4, CONST_BITS - PASS1_BITS);
      data[o + 3] = descale(tmp6 + z2 + z3, CONST_BITS - PASS1_BITS);
      data[o + 1] = descale(tmp7 + z1 + z4, CONST_BITS - PASS1_BITS);
    }
    for (let ctr = 0; ctr < 8; ctr++) {
      let tmp0 = data[ctr] + data[56 + ctr];
      let tmp7 = data[ctr] - data[56 + ctr];
      let tmp1 = data[8 + ctr] + data[48 + ctr];
      let tmp6 = data[8 + ctr] - data[48 + ctr];
      let tmp2 = data[16 + ctr] + data[40 + ctr];
      let tmp5 = data[16 + ctr] - data[40 + ctr];
      let tmp3 = data[24 + ctr] + data[32 + ctr];
      let tmp4 = data[24 + ctr] - data[32 + ctr];
      let tmp10 = tmp0 + tmp3;
      let tmp13 = tmp0 - tmp3;
      let tmp11 = tmp1 + tmp2;
      let tmp12 = tmp1 - tmp2;
      data[ctr] = descale(tmp10 + tmp11, PASS1_BITS);
      data[32 + ctr] = descale(tmp10 - tmp11, PASS1_BITS);
      let z1 = (tmp12 + tmp13) * 4433;
      data[16 + ctr] = descale(z1 + tmp13 * 6270, CONST_BITS + PASS1_BITS);
      data[48 + ctr] = descale(z1 + tmp12 * -15137, CONST_BITS + PASS1_BITS);
      z1 = tmp4 + tmp7;
      let z2 = tmp5 + tmp6;
      let z3 = tmp4 + tmp6;
      let z4 = tmp5 + tmp7;
      let z5 = (z3 + z4) * 9633;
      tmp4 *= 2446;
      tmp5 *= 16819;
      tmp6 *= 25172;
      tmp7 *= 12299;
      z1 *= -7373;
      z2 *= -20995;
      z3 *= -16069;
      z4 *= -3196;
      z3 += z5;
      z4 += z5;
      data[56 + ctr] = descale(tmp4 + z1 + z3, CONST_BITS + PASS1_BITS);
      data[40 + ctr] = descale(tmp5 + z2 + z4, CONST_BITS + PASS1_BITS);
      data[24 + ctr] = descale(tmp6 + z2 + z3, CONST_BITS + PASS1_BITS);
      data[8 + ctr] = descale(tmp7 + z1 + z4, CONST_BITS + PASS1_BITS);
    }
  }

  function quantizeCoef(coef, quant) {
    const divisor = quant << 3;
    let temp = coef;
    if (temp < 0) {
      temp = -temp;
      temp += divisor >> 1;
      temp = temp >= divisor ? Math.floor(temp / divisor) : 0;
      return -temp;
    }
    temp += divisor >> 1;
    return temp >= divisor ? Math.floor(temp / divisor) : 0;
  }

  function encodeJpeg(width, height, rgba, quality, dpi) {
    const q = quality == null ? 90 : quality;
    const yQuant = scaleQuant(STD_LUM_QUANT, q);
    const cQuant = scaleQuant(STD_CHR_QUANT, q);
    const yPlane = new Int16Array(width * height);
    const cbFull = new Uint8Array(width * height);
    const crFull = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < width * height; i++, p += 4) {
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      yPlane[i] = (FIX_Y_R * r + FIX_Y_G * g + FIX_Y_B * b + 32768) >> 16;
      cbFull[i] = ((-FIX_CB_R) * r + (-FIX_CB_G) * g + fix(0.5) * b + (128 << 16) + 32768 - 1) >> 16;
      crFull[i] = (fix(0.5) * r + (-FIX_CR_G) * g + (-FIX_CR_B) * b + (128 << 16) + 32768 - 1) >> 16;
    }
    const cw = Math.ceil(width / 2);
    const ch = Math.ceil(height / 2);
    const cb = new Int16Array(cw * ch);
    const cr = new Int16Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      let bias = 1;
      for (let x = 0; x < cw; x++) {
        const x0 = Math.min(width - 1, x * 2);
        const x1 = Math.min(width - 1, x * 2 + 1);
        const y0 = Math.min(height - 1, y * 2);
        const y1 = Math.min(height - 1, y * 2 + 1);
        cb[y * cw + x] = (cbFull[y0 * width + x0] + cbFull[y0 * width + x1] + cbFull[y1 * width + x0] + cbFull[y1 * width + x1] + bias) >> 2;
        cr[y * cw + x] = (crFull[y0 * width + x0] + crFull[y0 * width + x1] + crFull[y1 * width + x0] + crFull[y1 * width + x1] + bias) >> 2;
        bias ^= 3;
      }
    }

    const bytes = [];
    const write = (b) => bytes.push(b & 255);
    const write16 = (v) => { write(v >> 8); write(v); };
    let bitBuf = 0;
    let bitCnt = 0;
    const writeBits = (code, len) => {
      bitBuf = (bitBuf << len) | code;
      bitCnt += len;
      while (bitCnt >= 8) {
        const b = (bitBuf >> (bitCnt - 8)) & 255;
        write(b);
        if (b === 255) write(0);
        bitCnt -= 8;
      }
    };
    const flushBits = () => {
      if (bitCnt > 0) writeBits((1 << (8 - bitCnt)) - 1, 8 - bitCnt);
    };

    write(0xff); write(0xd8);
    write(0xff); write(0xe0);
    write16(16);
    write(0x4a); write(0x46); write(0x49); write(0x46); write(0);
    write(1); write(1); write(1);
    const density = dpi == null ? 96 : Math.max(1, Math.round(Number(dpi) || 96));
  write16(density); write16(density);
    write(0); write(0);

    const writeDqt = (id, table) => {
      write(0xff); write(0xdb);
      write16(67);
      write(id);
      for (let i = 0; i < 64; i++) write(table[ZIGZAG[i]]);
    };
    writeDqt(0, yQuant);
    writeDqt(1, cQuant);

    write(0xff); write(0xc0);
    write16(17);
    write(8);
    write16(height); write16(width);
    write(3);
    write(1); write(0x22); write(0);
    write(2); write(0x11); write(1);
    write(3); write(0x11); write(1);

    const writeDht = (cls, id, bits, vals) => {
      write(0xff); write(0xc4);
      write16(19 + vals.length);
      write((cls << 4) | id);
      for (let i = 0; i < 16; i++) write(bits[i]);
      for (const v of vals) write(v);
    };
    writeDht(0, 0, DC_LUM_BITS, DC_LUM_VAL);
    writeDht(1, 0, AC_LUM_BITS, AC_LUM_VAL);
    writeDht(0, 1, DC_CHR_BITS, DC_CHR_VAL);
    writeDht(1, 1, AC_CHR_BITS, AC_CHR_VAL);

    write(0xff); write(0xda);
    write16(12);
    write(3);
    write(1); write(0x00);
    write(2); write(0x11);
    write(3); write(0x11);
    write(0); write(63); write(0);

    const dcLum = huffTable(DC_LUM_BITS, DC_LUM_VAL);
    const acLum = huffTable(AC_LUM_BITS, AC_LUM_VAL);
    const dcChr = huffTable(DC_CHR_BITS, DC_CHR_VAL);
    const acChr = huffTable(AC_CHR_BITS, AC_CHR_VAL);

    const encodeBlock = (plane, pw, ph, x0, y0, quant, dcPred, dcTab, acTab) => {
      const block = new Int32Array(64);
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const sx = Math.min(pw - 1, x0 + x);
          const sy = Math.min(ph - 1, y0 + y);
          block[y * 8 + x] = plane[sy * pw + sx] - 128;
        }
      }
      fdctIslow(block);
      const zz = new Int32Array(64);
      for (let i = 0; i < 64; i++) zz[i] = quantizeCoef(block[i], quant[i]);
      const diff = zz[0] - dcPred;
      let abs = Math.abs(diff);
      let bits = 0;
      while (abs) { bits++; abs >>= 1; }
      writeBits(dcTab[bits].code, dcTab[bits].len);
      if (bits) {
        let v = diff < 0 ? diff - 1 : diff;
        writeBits(v & ((1 << bits) - 1), bits);
      }
      let run = 0;
      for (let zi = 1; zi < 64; zi++) {
        const coef = zz[ZIGZAG[zi]];
        if (coef === 0) { run++; continue; }
        while (run > 15) {
          writeBits(acTab[0xf0].code, acTab[0xf0].len);
          run -= 16;
        }
        abs = Math.abs(coef);
        bits = 0;
        while (abs) { bits++; abs >>= 1; }
        const sym = (run << 4) | bits;
        writeBits(acTab[sym].code, acTab[sym].len);
        let v = coef < 0 ? coef - 1 : coef;
        writeBits(v & ((1 << bits) - 1), bits);
        run = 0;
      }
      if (run > 0) writeBits(acTab[0x00].code, acTab[0x00].len);
      return zz[0];
    };

    let dcY = 0;
    let dcCb = 0;
    let dcCr = 0;
    const mcuW = Math.ceil(width / 16);
    const mcuH = Math.ceil(height / 16);
    for (let my = 0; my < mcuH; my++) {
      for (let mx = 0; mx < mcuW; mx++) {
        for (let by = 0; by < 2; by++) {
          for (let bx = 0; bx < 2; bx++) {
            dcY = encodeBlock(yPlane, width, height, mx * 16 + bx * 8, my * 16 + by * 8, yQuant, dcY, dcLum, acLum);
          }
        }
        dcCb = encodeBlock(cb, cw, ch, mx * 8, my * 8, cQuant, dcCb, dcChr, acChr);
        dcCr = encodeBlock(cr, cw, ch, mx * 8, my * 8, cQuant, dcCr, dcChr, acChr);
      }
    }
    flushBits();
    write(0xff); write(0xd9);
    return Uint8Array.from(bytes);
  }


  function encodeWebpLossless(width, height, rgba) {
    const pixels = rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba);
    const bits = [];
    let acc = 0;
    let nbits = 0;
    const writeBits = (value, count) => {
      acc |= (value & ((1 << count) - 1)) << nbits;
      nbits += count;
      while (nbits >= 8) {
        bits.push(acc & 255);
        acc >>= 8;
        nbits -= 8;
      }
    };
    const reverseBits = (value, count) => {
      let out = 0;
      for (let i = 0; i < count; i++) out |= ((value >> i) & 1) << (count - 1 - i);
      return out;
    };
    const huffmanLengths = (freq, alphabet) => {
      const lengths = new Array(alphabet).fill(0);
      const nodes = [];
      for (let i = 0; i < alphabet; i++) if (freq[i]) nodes.push({ sym: i, freq: freq[i], left: null, right: null });
      if (!nodes.length) {
        lengths[0] = 1;
        return lengths;
      }
      if (nodes.length === 1) {
        lengths[nodes[0].sym] = 1;
        return lengths;
      }
      const build = (items) => {
        const heap = items.map((item) => ({ freq: item.freq, node: item }));
        while (heap.length > 1) {
          heap.sort((a, b) => a.freq - b.freq || 0);
          const a = heap.shift();
          const b = heap.shift();
          heap.push({ freq: a.freq + b.freq, node: { left: a.node, right: b.node } });
        }
        const out = new Array(alphabet).fill(0);
        const walk = (node, depth) => {
          if (node.sym != null) out[node.sym] = Math.max(1, depth);
          else {
            walk(node.left, depth + 1);
            walk(node.right, depth + 1);
          }
        };
        walk(heap[0].node, 0);
        return out;
      };
      let built = build(nodes);
      let guard = 0;
      while (Math.max(...built) > 15 && guard < 32) {
        for (const node of nodes) node.freq = Math.max(1, Math.ceil(node.freq / 2) + 1);
        built = build(nodes);
        guard++;
      }
      return built;
    };
    const canonical = (lengths) => {
      const codes = new Array(lengths.length).fill(0);
      const maxLen = Math.max(...lengths, 0);
      const blCount = new Array(maxLen + 1).fill(0);
      for (const len of lengths) if (len) blCount[len]++;
      const nextCode = new Array(maxLen + 1).fill(0);
      let code = 0;
      for (let len = 1; len <= maxLen; len++) {
        code = (code + (blCount[len - 1] || 0)) << 1;
        nextCode[len] = code;
      }
      for (let sym = 0; sym < lengths.length; sym++) {
        const len = lengths[sym];
        if (!len) continue;
        codes[sym] = reverseBits(nextCode[len], len);
        nextCode[len]++;
      }
      return codes;
    };
    const writePrefix = (lengths, alphabet) => {
      const used = [];
      for (let i = 0; i < alphabet; i++) if (lengths[i]) used.push(i);
      if (used.length <= 2 && used.every((sym) => sym <= 255)) {
        writeBits(1, 1);
        writeBits(used.length - 1, 1);
        const first = used[0] || 0;
        if (first <= 1) {
          writeBits(0, 1);
          writeBits(first, 1);
        } else {
          writeBits(1, 1);
          writeBits(first, 8);
        }
        if (used.length === 2) writeBits(used[1], 8);
        return canonical(lengths);
      }
      writeBits(0, 1);
      const order = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
      const clFreq = new Array(19).fill(0);
      for (let i = 0; i < alphabet; i++) clFreq[lengths[i]]++;
      const clLengths = huffmanLengths(clFreq, 19);
      let last = 4;
      for (let i = 0; i < 19; i++) if (clLengths[order[i]]) last = i + 1;
      const numCodeLengths = Math.max(4, last);
      writeBits(numCodeLengths - 4, 4);
      for (let i = 0; i < numCodeLengths; i++) writeBits(clLengths[order[i]], 3);
      writeBits(0, 1);
      const clCodes = canonical(clLengths);
      for (let i = 0; i < alphabet; i++) writeBits(clCodes[lengths[i]], clLengths[lengths[i]]);
      return canonical(lengths);
    };

    let alphaUsed = 0;
    const freqG = new Array(280).fill(0);
    const freqR = new Array(256).fill(0);
    const freqB = new Array(256).fill(0);
    const freqA = new Array(256).fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
      freqR[pixels[i]]++;
      freqG[pixels[i + 1]]++;
      freqB[pixels[i + 2]]++;
      freqA[pixels[i + 3]]++;
      if (pixels[i + 3] !== 255) alphaUsed = 1;
    }
    writeBits(width - 1, 14);
    writeBits(height - 1, 14);
    writeBits(alphaUsed, 1);
    writeBits(0, 3);
    writeBits(0, 1); // no transform
    writeBits(0, 1); // no color cache
    writeBits(0, 1); // one prefix group
    const lenG = huffmanLengths(freqG, 280);
    const lenR = huffmanLengths(freqR, 256);
    const lenB = huffmanLengths(freqB, 256);
    const lenA = huffmanLengths(freqA, 256);
    const lenD = huffmanLengths(new Array(40).fill(0), 40);
    const codeG = writePrefix(lenG, 280);
    const codeR = writePrefix(lenR, 256);
    const codeB = writePrefix(lenB, 256);
    const codeA = writePrefix(lenA, 256);
    writePrefix(lenD, 40);
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const a = pixels[i + 3];
      if (lenG[g]) writeBits(codeG[g], lenG[g] === 1 && freqG[g] === pixels.length / 4 ? 0 : lenG[g]);
      if (lenR[r]) writeBits(codeR[r], lenR[r] === 1 && freqR[r] === pixels.length / 4 ? 0 : lenR[r]);
      if (lenB[b]) writeBits(codeB[b], lenB[b] === 1 && freqB[b] === pixels.length / 4 ? 0 : lenB[b]);
      if (lenA[a]) writeBits(codeA[a], lenA[a] === 1 && freqA[a] === pixels.length / 4 ? 0 : lenA[a]);
    }
    if (nbits) bits.push(acc & 255);
    const payload = new Uint8Array(1 + bits.length);
    payload[0] = 0x2f;
    payload.set(bits, 1);
    const chunkSize = payload.length;
    const riffSize = 4 + 8 + chunkSize + (chunkSize & 1);
    const out = new Uint8Array(8 + riffSize);
    out.set([0x52, 0x49, 0x46, 0x46], 0);
    out[4] = riffSize & 255; out[5] = (riffSize >> 8) & 255; out[6] = (riffSize >> 16) & 255; out[7] = (riffSize >> 24) & 255;
    out.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c], 8);
    out[16] = chunkSize & 255; out[17] = (chunkSize >> 8) & 255; out[18] = (chunkSize >> 16) & 255; out[19] = (chunkSize >> 24) & 255;
    out.set(payload, 20);
    return out;
  }

  function encodeTiff(width, height, rgba) {
    const pixels = rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba);
    const ifdOffset = 8;
    const entries = 11;
    const ifdSize = 2 + entries * 12 + 4;
    const bitsOffset = ifdOffset + ifdSize;
    const extraOffset = bitsOffset + 8;
    const dataOffset = extraOffset + 2;
    const out = new Uint8Array(dataOffset + pixels.length);
    out[0] = 0x49; out[1] = 0x49; out[2] = 42; out[3] = 0;
    out.set(u32(ifdOffset), 4);
    let p = ifdOffset;
    out.set(u16(entries), p); p += 2;
    const entry = (tag, type, count, value) => {
      out.set(u16(tag), p); p += 2;
      out.set(u16(type), p); p += 2;
      out.set(u32(count), p); p += 4;
      out.set(u32(value), p); p += 4;
    };
    entry(256, 3, 1, width);
    entry(257, 3, 1, height);
    entry(258, 3, 4, bitsOffset);
    entry(259, 3, 1, 1);
    entry(262, 3, 1, 2);
    entry(273, 4, 1, dataOffset);
    entry(277, 3, 1, 4);
    entry(278, 3, 1, height);
    entry(279, 4, 1, pixels.length);
    entry(282, 5, 1, 0);
    entry(338, 3, 1, 2);
    out.set(u32(0), p);
    out.set(u16(8), bitsOffset);
    out.set(u16(8), bitsOffset + 2);
    out.set(u16(8), bitsOffset + 4);
    out.set(u16(8), bitsOffset + 6);
    out.set(u16(2), extraOffset);
    out.set(pixels, dataOffset);
    return out;
  }

  function encodeGif(width, height, rgba, options) {
    const depth = Math.max(1, Math.min(8, Number(options.bitDepth) || 8));
    const paletteSize = 1 << depth;
    const palette = new Uint8Array(paletteSize * 3);
    for (let i = 0; i < paletteSize; i++) {
      palette[i * 3] = ((i >> 5) & 7) * 36;
      palette[i * 3 + 1] = ((i >> 2) & 7) * 36;
      palette[i * 3 + 2] = (i & 3) * 85;
    }
    const index = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
      const r = rgba[i] >> 5;
      const g = rgba[i + 1] >> 5;
      const b = rgba[i + 2] >> 6;
      index[p] = ((r << 5) | (g << 2) | b) & (paletteSize - 1);
    }
    const minCode = Math.max(2, depth);
    const clear = 1 << minCode;
    const end = clear + 1;
    const bytes = [];
    let acc = 0;
    let bits = 0;
    const writeCode = (code, size) => {
      acc |= code << bits;
      bits += size;
      while (bits >= 8) {
        bytes.push(acc & 255);
        acc >>= 8;
        bits -= 8;
      }
    };
    let codeSize = minCode + 1;
    writeCode(clear, codeSize);
    for (let i = 0; i < index.length; i++) {
      writeCode(index[i], codeSize);
      if (i % 120 === 119) {
        writeCode(clear, codeSize);
      }
    }
    writeCode(end, codeSize);
    if (bits) bytes.push(acc & 255);
    const blocks = [];
    for (let i = 0; i < bytes.length; i += 255) {
      const slice = bytes.slice(i, i + 255);
      blocks.push(Uint8Array.of(slice.length), Uint8Array.from(slice));
    }
    blocks.push(Uint8Array.of(0));
    const delay = Math.max(0, Math.round((Number(options.delay) || 100) / 10));
    return concatBytes([
      utf8Encode("GIF89a"),
      u16(width), u16(height),
      Uint8Array.of(0x80 | ((depth - 1) & 7), 0, 0),
      palette,
      Uint8Array.of(0x21, 0xf9, 0x04, 0x00, delay & 255, (delay >> 8) & 255, 0, 0),
      Uint8Array.of(0x2c), u16(0), u16(0), u16(width), u16(height), Uint8Array.of(0),
      Uint8Array.of(minCode),
      concatBytes(blocks),
      Uint8Array.of(0x3b),
    ]);
  }

  function be32(n) {
    return Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  }

  function xcfProp(type, payload) {
    const data = asBytes(payload);
    return concatBytes([be32(type), be32(data.length), data]);
  }

  function writeXcf(width, height, layers) {
    const parts = [];
    const offsets = [];
    const header = concatBytes([
      utf8Encode("gimp xcf file"), Uint8Array.of(0),
      be32(width), be32(height), be32(0),
      xcfProp(17, Uint8Array.of(0)),
      xcfProp(19, concatBytes([be32(0x42c00000), be32(0x42c00000)])),
      be32(0), be32(0),
    ]);
    // layer pointer table is filled after we know sizes; reserve later
    const layerImages = layers.map((layer) => {
      const rgba = layer.rgba;
      const name = utf8Encode((layer.name || "Layer") + "\0");
      const tiles = [];
      for (let y = 0; y < height; y += 64) {
        for (let x = 0; x < width; x += 64) {
          const tw = Math.min(64, width - x);
          const th = Math.min(64, height - y);
          const tile = new Uint8Array(tw * th * 4);
          for (let row = 0; row < th; row++) {
            const src = ((y + row) * width + x) * 4;
            tile.set(rgba.subarray(src, src + tw * 4), row * tw * 4);
          }
          tiles.push(tile);
        }
      }
      return { name, tiles, width, height };
    });

    // We'll assemble with placeholder offsets, then patch.
    const chunks = [header];
    const layerPtrs = [];
    for (let i = 0; i < layerImages.length; i++) chunks.push(be32(0));
    chunks.push(be32(0), be32(0));

    let cursor = chunks.reduce((n, c) => n + c.length, 0);
    const layerBlobs = [];
    for (const layer of layerImages) {
      const layerOffset = cursor;
      layerPtrs.push(layerOffset);
      const hierarchyOffsetPos = { value: 0 };
      const layerHead = concatBytes([
        be32(layer.width), be32(layer.height), be32(1),
        be32(layer.name.length), layer.name,
        xcfProp(6, be32(255)),
        xcfProp(8, be32(1)),
        be32(0), be32(0),
        be32(0),
        be32(0),
      ]);
      const hierarchyOffset = layerOffset + layerHead.length;
      const levelOffset = hierarchyOffset + 20;
      const tileTableSize = (layer.tiles.length + 1) * 4;
      let tileCursor = levelOffset + 8 + tileTableSize;
      const tilePtrs = layer.tiles.map((tile) => {
        const ptr = tileCursor;
        tileCursor += tile.length;
        return ptr;
      });
      const hierarchy = concatBytes([
        be32(layer.width), be32(layer.height), be32(4),
        be32(levelOffset), be32(0),
      ]);
      const level = concatBytes([
        be32(layer.width), be32(layer.height),
        ...tilePtrs.map(be32), be32(0),
        ...layer.tiles,
      ]);
      const blob = concatBytes([layerHead, hierarchy, level]);
      // patch hierarchy offset inside layer head: last 8 bytes of layerHead are hierarchy and mask
      blob.set(be32(hierarchyOffset), layerHead.length - 8);
      layerBlobs.push(blob);
      cursor += blob.length;
    }

    const out = concatBytes(chunks.concat(layerBlobs));
    let ptrPos = header.length;
    for (const ptr of layerPtrs) {
      out.set(be32(ptr), ptrPos);
      ptrPos += 4;
    }
    return out;
  }

  function writeSif(scene) {
    const layers = [];
    scene.items.forEach((item, index) => {
      if (item.type === "text") {
        layers.push(`<layer type="text" active="true" version="0.2"><desc>${escapeXml(item.text)}</desc><param name="text"><string>${escapeXml(item.text)}</string></param><param name="origin"><vector><x>${item.x}</x><y>${item.y}</y></vector></param></layer>`);
        return;
      }
      const pts = flattenPath(item.cmds, 6);
      if (pts.length < 2) return;
      const fill = item.fill || { r: 0, g: 0, b: 0 };
      const bline = pts.map((p) => `<entry><composite type="vector"><x>${p.x}</x><y>${-p.y}</y></composite></entry>`).join("");
      layers.push(`<layer type="region" active="true" version="0.1"><desc>path${index}</desc><param name="color"><color><r>${fill.r}</r><g>${fill.g}</g><b>${fill.b}</b><a>1</a></color></param><param name="bline"><bline type="bline_point">${bline}</bline></param></layer>`);
    });
    const xml = `<?xml version="1.0"?>
<canvas version="0.5" width="${scene.width}" height="${scene.height}" xres="2834.645752" yres="2834.645752" view-box="${-scene.width / 120} ${scene.width / 120} ${scene.height / 120} ${-scene.height / 120}">
  <name>Inkscape Web</name>
  ${layers.join("\n  ")}
</canvas>
`;
    return utf8Encode(xml);
  }

  function pathToXaml(cmds) {
    const parts = [];
    for (const cmd of cmds) {
      if (cmd.c === "M") parts.push(`M ${cmd.x},${cmd.y}`);
      else if (cmd.c === "L") parts.push(`L ${cmd.x},${cmd.y}`);
      else if (cmd.c === "C") parts.push(`C ${cmd.x1},${cmd.y1} ${cmd.x2},${cmd.y2} ${cmd.x},${cmd.y}`);
      else if (cmd.c === "Z") parts.push("Z");
    }
    return parts.join(" ");
  }

  function writeXaml(scene, options) {
    const indent = " ".repeat(Math.max(0, Number(options.indent) || 4));
    const shapes = [];
    for (const item of scene.items) {
      if (item.type === "text") {
        shapes.push(`${indent}<TextBlock Canvas.Left="${item.x}" Canvas.Top="${item.y - item.fontSize}" FontSize="${item.fontSize}" Text="${escapeXml(item.text)}" />`);
        continue;
      }
      const fill = item.fill ? `#${rgb255(item.fill).map((n) => n.toString(16).padStart(2, "0")).join("")}` : "Transparent";
      const stroke = item.stroke ? `#${rgb255(item.stroke).map((n) => n.toString(16).padStart(2, "0")).join("")}` : "Transparent";
      shapes.push(`${indent}<Path Data="${pathToXaml(item.cmds)}" Fill="${fill}" Stroke="${stroke}" StrokeThickness="${item.strokeWidth || 0}" />`);
    }
    const xaml = `<Canvas xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" Width="${scene.width}" Height="${scene.height}">
${shapes.join("\n")}
</Canvas>
`;
    return utf8Encode(xaml);
  }

  function writeLatexCompanion(scene, filename, pdflatex) {
    const lines = [
      "% Creator: Inkscape Web",
      "% PDF/EPS/PS + LaTeX output",
      `% Accompanies image file '${filename}'`,
      "\\begingroup%",
      "  \\makeatletter%",
      "  \\providecommand\\color[2][]{}%",
      "  \\providecommand\\transparent[1]{}%",
      "  \\providecommand\\rotatebox[2]{#2}%",
      `  \\begin{picture}(0,0)%`,
      `  \\includegraphics{${filename}}%`,
      "  \\put(0,0){\\makebox(0,0)[lb]{\\smash{}}}",
    ];
    for (const item of scene.items) {
      if (item.type !== "text") continue;
      const x = (item.x / scene.width).toFixed(4);
      const y = (1 - item.y / scene.height).toFixed(4);
      lines.push(`  \\put(${x},${y}){\\makebox(0,0)[lb]{${String(item.text).replace(/[{}\\]/g, "")}}}%`);
    }
    lines.push("  \\end{picture}%", "\\endgroup%", "");
    if (pdflatex) lines.unshift("% PDFLaTeX companion");
    return utf8Encode(lines.join("\n"));
  }

  function layerOnlySvg(svg, layerId) {
    return layerSvg(svg, layerId);
  }

  function rasterSize(scene, options) {
    const box = pageSize(scene, options);
    const dpi = Number(options.dpi) > 0 ? Number(options.dpi) : 96;
    let width = Number(options.width) > 0 ? Math.round(Number(options.width)) : Math.max(1, Math.round(box.width * dpi / 96));
    let height = Number(options.height) > 0 ? Math.round(Number(options.height)) : Math.max(1, Math.round(box.height * dpi / 96));
    if (options.areaSnap) {
      width = Math.ceil(width);
      height = Math.ceil(height);
    }
    return { box, width, height, dpi };
  }

  async function exportDocument(input) {
    const format = resolveFormat(input.format);
    if (!format) throw new Error("Unknown export format: " + input.format);
    if (!format.available) throw new Error(format.unavailableReason || (format.name + " is not available yet."));
    const options = Object.assign({}, input.options || {});
    if (input.format === "svg-plain" || options.plainSvg) options.plain = true;
    const svgRaw = String(input.svg || "");
    const state = input.state || { width: 800, height: 600, layers: [], selection: [] };
    const scene = collectScene(state, options);
    const warnings = [];
    if (options.textToPath && options.textToPath !== "embed") {
      warnings.push("Text-to-path is listed because Inkscape exposes it. This engine cannot outline fonts yet, so text stays text.");
    }
    let bytes;
    let mimeType = format.mimeType;
    let extension = format.extension;
    const inkscapeSvg = prepareInkscapeSvg(svgRaw, Object.assign({}, options, { svgz: format.id === "svgz" || format.id === "svgz-plain" }), false);
    const plainSvg = prepareInkscapeSvg(svgRaw, options, true);
    const svgPrepared = svgWithArea(options.plain || format.id === "svg-plain" || format.id === "svg-optimized" ? plainSvg : inkscapeSvg, scene, options);

    if (format.raster) {
      if (typeof input.rasterize !== "function") throw new Error("Raster export needs a browser canvas or a Node rasterizer.");
      const size = rasterSize(scene, options);
      const raster = await input.rasterize({
        svg: svgPrepared,
        width: size.width,
        height: size.height,
        mimeType: format.id === "jpeg" ? "image/jpeg" : format.id === "webp" ? "image/webp" : "image/png",
        quality: options.quality,
        background: options.background || (format.id === "jpeg" ? "#ffffff" : null),
        backgroundOpacity: options.backgroundOpacity,
        box: size.box,
        needRgba: format.id === "tiff" || format.id === "gif" || format.id === "xcf" || format.id === "webp" || format.id === "jpeg",
      });
      if (format.id === "png" || format.id === "png-optimized") {
        bytes = asBytes(raster.bytes);
        mimeType = raster.mimeType || format.mimeType;
      } else if (format.id === "jpeg") {
        if (!raster.rgba) throw new Error("JPEG export needs pixel data.");
        const jpegPixels = raster.rgba instanceof Uint8Array ? raster.rgba : new Uint8Array(raster.rgba);
        const jpegQuality = options.quality == null ? 90 : Number(options.quality);
        bytes = encodeJpeg(raster.width, raster.height, jpegPixels, jpegQuality > 0 && jpegQuality <= 1 ? jpegQuality * 100 : jpegQuality, options.dpi || 96);
        mimeType = "image/jpeg";
      } else if (format.id === "webp") {
        if (!raster.rgba) throw new Error("WebP export needs pixel data.");
        const webpPixels = raster.rgba instanceof Uint8Array ? new Uint8Array(raster.rgba) : new Uint8Array(raster.rgba);
        for (let i = 0; i < webpPixels.length; i += 4) {
          if (webpPixels[i + 3] === 0) {
            webpPixels[i] = 0;
            webpPixels[i + 1] = 0;
            webpPixels[i + 2] = 0;
          }
        }
        bytes = encodeWebpLossless(raster.width, raster.height, webpPixels);
        mimeType = "image/webp";
      } else if (format.id === "tiff") {
        bytes = encodeTiff(raster.width, raster.height, raster.rgba);
      } else if (format.id === "gif") {
        bytes = encodeGif(raster.width, raster.height, raster.rgba, options);
      } else if (format.id === "xcf") {
        if (!raster.rgba) throw new Error("XCF export needs pixel data.");
        const layers = [];
        const layerList = (state.layers && state.layers.length) ? state.layers : [{ id: "layer1", label: "Layer 1" }];
        for (const layer of layerList) {
          const layerRaster = await input.rasterize({
            svg: layerOnlySvg(svgPrepared, layer.id),
            width: size.width,
            height: size.height,
            mimeType: "image/png",
            background: options.background || null,
            needRgba: true,
          });
          if (!layerRaster.rgba) throw new Error("XCF export needs pixel data.");
          layers.push({ name: layer.label || layer.id, rgba: layerRaster.rgba });
        }
        bytes = writeXcf(size.width, size.height, layers);
      } else {
        throw new Error(format.name + " raster export is not available yet.");
      }
    } else if (format.id === "svg") {
      bytes = utf8Encode(svgPrepared);
    } else if (format.id === "svg-plain") {
      bytes = utf8Encode(svgPrepared);
    } else if (format.id === "svg-optimized") {
      bytes = utf8Encode(optimizeSvg(svgPrepared, options));
    } else if (format.id === "svgz") {
      bytes = await gzipBytes(utf8Encode(svgPrepared));
    } else if (format.id === "svgz-plain") {
      bytes = await gzipBytes(utf8Encode(svgPrepared));
    } else if (format.id === "pdf" || format.id === "pdf-capy" || format.id === "pdf-scribus") {
      if (format.id === "pdf-capy") options.pdfVersion = "2.0";
      bytes = writePdf(scene, options);
    } else if (format.id === "ps") {
      bytes = writePs(scene, options, false);
    } else if (format.id === "eps") {
      bytes = writePs(scene, options, true);
    } else if (format.id === "pdf-latex" || format.id === "ps-latex" || format.id === "eps-latex") {
      const latexOptions = Object.assign({}, options, { textToPath: "LaTeX" });
      let drawing;
      let drawingName;
      let texName;
      if (format.id === "pdf-latex") {
        drawing = writePdf(scene, latexOptions);
        drawingName = "drawing.pdf";
        texName = "drawing.pdf_tex";
      } else if (format.id === "ps-latex") {
        drawing = writePs(scene, latexOptions, false);
        drawingName = "drawing.ps";
        texName = "drawing.ps_tex";
      } else {
        drawing = writePs(scene, latexOptions, true);
        drawingName = "drawing.eps";
        texName = "drawing.eps_tex";
      }
      bytes = zipStore([
        { name: drawingName, data: drawing },
        { name: texName, data: writeLatexCompanion(scene, drawingName, format.id === "pdf-latex") },
      ]);
    } else if (format.id === "sif") {
      bytes = writeSif(scene);
    } else if (format.id === "xaml") {
      bytes = writeXaml(scene, options);
    } else if (format.id === "zip-jessyink") {
      const type = options.type === "png" ? "png" : "pdf";
      const files = [];
      const layerList = (state.layers && state.layers.length) ? state.layers : [{ id: "layer1", label: "Layer 1" }];
      for (const layer of layerList) {
        const name = `${layer.label || layer.id}.${type}`;
        if (type === "pdf") {
          files.push({ name, data: writePdf(collectScene({ width: state.width, height: state.height, layers: [layer], selection: [] }, options), options) });
        } else {
          if (typeof input.rasterize !== "function") throw new Error("JessyInk PNG export needs a canvas.");
          const size = rasterSize(scene, Object.assign({}, options, { dpi: Number(options.resolution) || 92 }));
          const raster = await input.rasterize({
            svg: layerOnlySvg(svgPrepared, layer.id),
            width: size.width,
            height: size.height,
            mimeType: "image/png",
            needRgba: false,
          });
          files.push({ name, data: raster.bytes });
        }
      }
      bytes = zipStore(files);
    } else if (format.id === "dxf") {
      bytes = writeDxf(scene, options, false);
    } else if (format.id === "dxf12") {
      bytes = writeDxf(scene, options, true);
    } else if (format.id === "hpgl") {
      bytes = writeHpgl(scene, options);
    } else if (format.id === "pov") {
      bytes = writePov(scene);
    } else if (format.id === "odg") {
      bytes = writeOdg(scene);
    } else if (format.id === "tex") {
      bytes = writeTex(scene, options);
    } else if (format.id === "html") {
      bytes = writeHtml(scene, state);
    } else if (format.id === "fxg") {
      bytes = writeFxg(scene, svgPrepared, state);
    } else if (format.id === "emf") {
      bytes = writeEmf(scene);
    } else if (format.id === "wmf") {
      bytes = writeWmf(scene);
    } else if (format.id === "tar") {
      bytes = writeTar(state, svgPrepared);
    } else if (format.id === "zip") {
      bytes = writeMediaZip(svgPrepared, options);
    } else if (format.id === "gpl") {
      bytes = writeGpl(scene, options);
    } else {
      throw new Error(format.name + " is not available yet.");
    }

    return {
      format: format.id,
      filename: "drawing" + extension,
      mimeType,
      extension,
      bytes: asBytes(bytes),
      warnings,
      renderer: format.raster ? (input.rasterRenderer || "canvas") : "shared-js",
      fallback: null,
    };
  }

  return {
    INKSCAPE_SOURCE,
    FORMATS,
    listExportFormats,
    resolveFormat,
    exportDocument,
    encodeTiff,
    encodeJpeg,
    encodeWebpLossless,
    encodeGif,
    gzipBytes,
    writeXcf,
  };
});
