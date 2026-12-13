// api/studio-scan.js — Vercel serverless function (staff only)
// POST { url } with "Authorization: Bearer <staff session token>".
// Fetches a studio's public website server-side and returns what a demo
// skin needs: name, logo candidates (as data URLs), brand colours, font,
// WhatsApp number. Nothing is stored here; the admin UI saves the skin.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../src/supabase.js";
import dns from "node:dns/promises";
import net from "node:net";
import { Buffer } from "node:buffer";

const UA = "Mozilla/5.0 (compatible; DetailrDemoBuilder/1.0)";
const MAX_HTML = 1_500_000;
const MAX_IMG = 600_000;

function privateIp(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const m = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateIp(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function safeUrl(raw, base) {
  let u;
  try { u = new URL(raw, base); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  try {
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  } catch { return null; }
  return u;
}

// Follows redirects by hand so every hop is checked
async function fetchSafe(raw, { limit, accept }) {
  let url = await safeUrl(raw);
  for (let hop = 0; url && hop < 4; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, { redirect: "manual", signal: ctrl.signal, headers: { "user-agent": UA, accept } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = await safeUrl(res.headers.get("location"), url);
        continue;
      }
      if (!res.ok) return null;
      const len = Number(res.headers.get("content-length") || 0);
      if (len > limit) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > limit) return null;
      return { url: res.url || String(url), type: res.headers.get("content-type") || "", buf };
    } catch { return null; } finally { clearTimeout(timer); }
  }
  return null;
}

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "").trim() : "";
};
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

function hexOf(c) {
  c = c.trim().toLowerCase();
  let m = c.match(/^#([0-9a-f]{3})$/);
  if (m) return "#" + m[1].split("").map((x) => x + x).join("");
  m = c.match(/^#([0-9a-f]{6})/);
  if (m) return "#" + m[1];
  m = c.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  if (m) return "#" + [m[1], m[2], m[3]].map((n) => Math.min(255, +n).toString(16).padStart(2, "0")).join("");
  return null;
}
function sat(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return { s: 0, l };
  return { s: l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn), l };
}

function brandColours(css, themeColor) {
  const counts = new Map();
  const re = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)/g;
  for (const m of css.matchAll(re)) {
    const h = hexOf(m[0]);
    if (!h) continue;
    const { s, l } = sat(h);
    if (s < 0.35 || l < 0.18 || l > 0.85) continue; // skip greys, near-black, near-white
    counts.set(h, (counts.get(h) || 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h);
  const tc = themeColor && hexOf(themeColor);
  const out = [];
  if (tc && sat(tc).s >= 0.3) out.push(tc);
  for (const h of ranked) if (!out.includes(h)) out.push(h);
  return out.slice(0, 6);
}

function fontsFrom(text) {
  const found = new Map();
  for (const m of text.matchAll(/fonts\.googleapis\.com\/css2?\?([^"'\s)]+)/g)) {
    for (const f of decode(m[1]).matchAll(/family=([^&:]+)/g)) {
      const name = decodeURIComponent(f[1].replace(/\+/g, " ")).trim();
      found.set(name, (found.get(name) || 0) + 5);
    }
  }
  for (const m of text.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) {
    const first = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (!first || /^(inherit|initial|var\(|system-ui|sans-serif|serif|monospace|-apple-system|font\s?awesome|icon)/i.test(first)) continue;
    found.set(first, (found.get(first) || 0) + 1);
  }
  return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f).slice(0, 4);
}

function whatsappFrom(html) {
  const m = html.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|whatsapp:\/\/send\?phone=)\+?(\d{8,15})/i);
  if (m) return "+" + m[1];
  const t = html.match(/href=["']tel:([+\d\s()-]{8,20})["']/i);
  return t ? t[1].replace(/[^\d+]/g, "") : "";
}

async function verifyStaff(req) {
  const auth = req.headers.authorization || "";
  if (!/^Bearer\s+\S+/.test(auth)) return false;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_staff`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, authorization: auth, "content-type": "application/json" },
      body: "{}",
    });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  if (!(await verifyStaff(req))) return res.status(401).json({ error: "Staff sign-in required" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  let target = String(body?.url || "").trim();
  if (!target) return res.status(400).json({ error: "Enter the studio's website" });
  if (!/^https?:\/\//i.test(target)) target = "https://" + target;

  const page = await fetchSafe(target, { limit: MAX_HTML, accept: "text/html" });
  if (!page) return res.status(422).json({ error: "Couldn't open that website. Check the address and try again." });
  const html = page.buf.toString("utf8");
  const base = page.url;

  const tags = [...html.matchAll(/<(meta|link|img)\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (key) => {
    const t = tags.find((x) => /^<meta/i.test(x) && [attr(x, "property"), attr(x, "name")].some((v) => v.toLowerCase() === key));
    return t ? decode(attr(t, "content")) : "";
  };

  const title = decode((html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || "").trim());
  const logoAlt = (tags.find((t) => /^<img/i.test(t) && /logo/i.test(t)) || "");
  const altName = logoAlt ? decode(attr(logoAlt, "alt")) : "";
  const siteName = meta("og:site_name") || meta("application-name") || (altName && !/logo/i.test(altName) ? altName : "") ||
    title.split(/\s[|\-–—:·]\s/)[0] || new URL(base).hostname.replace(/^www\./, "");
  const description = meta("og:description") || meta("description");

  // Logo candidates, best first
  const cands = [];
  const add = (href, kind) => { if (href && !href.startsWith("data:")) cands.push({ href: new URL(decode(href), base).toString(), kind }); };
  for (const t of tags) {
    if (/^<img/i.test(t)) {
      const blob = t.toLowerCase();
      if (/logo|brand/.test(blob)) add(attr(t, "src") || attr(t, "data-src"), "logo");
    }
  }
  for (const t of tags) {
    if (/^<link/i.test(t)) {
      const rel = attr(t, "rel").toLowerCase();
      if (rel.includes("apple-touch-icon")) add(attr(t, "href"), "icon");
      else if (rel.split(/\s+/).includes("icon")) add(attr(t, "href"), "favicon");
    }
  }
  const og = meta("og:image");
  if (og) add(og, "photo");

  const seen = new Set();
  const logos = [];
  for (const c of cands) {
    if (seen.has(c.href) || logos.length >= 4) continue;
    seen.add(c.href);
    const img = await fetchSafe(c.href, { limit: MAX_IMG, accept: "image/*" });
    if (!img || !/^image\//.test(img.type)) continue;
    logos.push({ kind: c.kind, src: c.href, dataUrl: `data:${img.type.split(";")[0]};base64,${img.buf.toString("base64")}` });
  }

  // Colours and fonts from inline CSS plus up to 3 same-site stylesheets
  let css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  css += "\n" + [...html.matchAll(/style=["']([^"']*)["']/gi)].map((m) => m[1]).join(";");
  const sheets = tags.filter((t) => /^<link/i.test(t) && /stylesheet/i.test(attr(t, "rel"))).map((t) => attr(t, "href")).filter(Boolean);
  for (const href of sheets.slice(0, 3)) {
    const sheet = await fetchSafe(new URL(decode(href), base).toString(), { limit: MAX_HTML, accept: "text/css" });
    if (sheet) css += "\n" + sheet.buf.toString("utf8");
  }

  return res.status(200).json({
    source_url: base,
    name: siteName.slice(0, 80),
    description: description.slice(0, 200),
    logos,
    colors: brandColours(css, meta("theme-color")),
    fonts: fontsFrom(html + "\n" + css),
    whatsapp: whatsappFrom(html),
  });
}
