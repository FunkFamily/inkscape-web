// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");

function readToken() {
  const file = process.env.MCP_TOKEN_FILE;
  if (file) {
    const value = fs.readFileSync(file, "utf8").trim();
    if (!value) throw new Error("MCP_TOKEN_FILE is empty");
    return value;
  }
  const value = (process.env.MCP_TOKEN || "").trim();
  if (!value) {
    throw new Error("Set MCP_TOKEN or MCP_TOKEN_FILE before starting the server. The token is never logged.");
  }
  return value;
}

function tokenMatches(expected, header) {
  if (!header || typeof header !== "string") return false;
  const match = header.match(/^Bearer\s+(\S+)\s*$/i);
  if (!match) return false;
  const given = Buffer.from(match[1]);
  const want = Buffer.from(expected);
  if (given.length !== want.length) {
    crypto.timingSafeEqual(want, want);
    return false;
  }
  return crypto.timingSafeEqual(given, want);
}

function hostnameOf(value) {
  return String(value || "").split(":")[0].replace(/^\[|\]$/g, "").toLowerCase();
}

function originAllowed(origin, requestHost) {
  if (!origin) return true;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (host === "127.0.0.1" || host === "localhost" || host === "::1") return true;
  if (requestHost && host === hostnameOf(requestHost)) return true;
  const extra = String(process.env.MCP_ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (extra.includes("*") || extra.includes(origin) || extra.includes(host)) return true;
  if (process.env.MCP_ALLOW_TRYCLOUDFLARE === "1" && host.endsWith(".trycloudflare.com")) return true;
  return false;
}

module.exports = { readToken, tokenMatches, originAllowed };
