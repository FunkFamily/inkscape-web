// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const BLOCKED_TAGS = new Set([
  "script", "iframe", "object", "embed", "link", "meta", "base", "frame", "frameset",
  "applet", "form", "input", "button", "textarea", "select", "option", "video", "audio",
  "source", "track", "portal", "noscript",
]);

const URL_ATTRS = new Set([
  "href", "src", "xlink:href", "action", "formaction", "poster", "srcset", "data", "cite",
  "background", "ping", "manifest",
]);

function isDataUri(value) {
  return /^data:/i.test(String(value || "").trim());
}

function isSafeUrl(value) {
  const v = String(value || "").trim();
  if (!v) return true;
  if (v.startsWith("#")) return true;
  if (isDataUri(v)) return true;
  return false;
}

function stripCssUrls(css) {
  return String(css || "")
    .replace(/@import\b[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "blocked(")
    .replace(/url\s*\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (all, _q, url) => (isSafeUrl(url) ? all : "none"));
}

function sanitizeMarkup(input) {
  let html = String(input || "");
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<script\b[^>]*\/?>/gi, "");
  html = html.replace(/<\/?(?:iframe|object|embed|frame|frameset|applet|portal)\b[^>]*>/gi, "");
  html = html.replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "");
  html = html.replace(/<foreignObject\b[^>]*\/?>/gi, "");
  html = html.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/\s(?:href|src|xlink:href|action|formaction|poster|srcset|data|cite|background)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi, (all, _raw, d, s, bare) => {
    const value = d ?? s ?? bare ?? "";
    if (isSafeUrl(value)) return all;
    return "";
  });
  html = html.replace(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/gi, (_all, _raw, d, s) => {
    const value = stripCssUrls(d ?? s ?? "");
    return ` style="${value.replace(/"/g, "&quot;")}"`;
  });
  html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_all, css) => `<style>${stripCssUrls(css)}</style>`);
  html = html.replace(/javascript\s*:/gi, "blocked:");
  return html;
}

function sanitizeSvgFragment(svg) {
  let text = sanitizeMarkup(svg);
  text = text.replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "");
  if (/<script\b/i.test(text) || /\son[a-z]+\s*=/i.test(text)) {
    throw new Error("SVG still contained script or event handlers after sanitizing.");
  }
  return text;
}

module.exports = {
  BLOCKED_TAGS,
  URL_ATTRS,
  isSafeUrl,
  sanitizeMarkup,
  sanitizeSvgFragment,
  stripCssUrls,
};
