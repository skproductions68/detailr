// theme.js
// White-label skin layer. Everything that makes the app look like a given
// studio comes from the single shop_settings row:
//   shop_name, tagline, logo_url, theme { accent, accent_strong, bg, surface,
//   price, font, display_font }, locale, timezone, currency ...
// applyTheme() turns that into CSS variables, a web font, the tab title and
// the favicon. Components use Tailwind's `accent`, `accent-strong`, `price`,
// `base` and `surface` colours (see tailwind.config.js), never hex codes.

import { setMoneyLocale } from "./currency";

export const NEUTRAL_THEME = {
  accent: "#4f8cff",
  accent_strong: "#2f6fe0",
  bg: "#060607",
  surface: "#0c0c0e",
  price: "#ffffff",
  font: "Archivo",
  display_font: "Archivo",
};

const hexToRgb = (hex, fallback) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

// Fonts we know how to load from Google Fonts, with the weights we use.
const GOOGLE_FONTS = {
  Archivo: "Archivo:wdth,wght@75..125,300..900",
  Poppins: "Poppins:wght@300;400;500;600;700;800",
  Inter: "Inter:wght@300..800",
  Montserrat: "Montserrat:wght@300..800",
  Manrope: "Manrope:wght@300..800",
  Sora: "Sora:wght@300..800",
};

function loadFonts(families) {
  const specs = [...new Set(families)].map((f) => GOOGLE_FONTS[f]).filter(Boolean);
  if (!specs.length) return;
  const href =
    "https://fonts.googleapis.com/css2?" +
    specs.map((s) => "family=" + s.replace(/ /g, "+")).join("&") +
    "&display=swap";
  let link = document.getElementById("theme-fonts");
  if (!link) {
    link = document.createElement("link");
    link.id = "theme-fonts";
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}

function setMeta(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.name = name;
    document.head.appendChild(el);
  }
  el.content = content;
}

export function resolveTheme(settings) {
  return { ...NEUTRAL_THEME, ...(settings?.theme || {}) };
}

export function applyTheme(settings, { suffix = "Book & Track" } = {}) {
  const t = resolveTheme(settings);
  const root = document.documentElement.style;

  root.setProperty("--accent", t.accent);
  root.setProperty("--accent-rgb", hexToRgb(t.accent, "79 140 255"));
  root.setProperty("--accent-strong-rgb", hexToRgb(t.accent_strong, hexToRgb(t.accent, "47 111 224")));
  root.setProperty("--bg", t.bg);
  root.setProperty("--bg-rgb", hexToRgb(t.bg, "6 6 7"));
  root.setProperty("--surface-rgb", hexToRgb(t.surface, "12 12 14"));
  root.setProperty("--price-rgb", hexToRgb(t.price, "255 255 255"));
  root.setProperty("--font-body", `"${t.font}", system-ui, -apple-system, sans-serif`);
  root.setProperty("--font-display", `"${t.display_font || t.font}", system-ui, sans-serif`);
  // The wide "motorsport" cut only exists in Archivo
  root.setProperty("--display-wdth", (t.display_font || t.font) === "Archivo" ? "122" : "100");

  loadFonts([t.font, t.display_font || t.font]);
  setMoneyLocale(settings?.locale);

  const name = settings?.shop_name || "Detailr";
  document.title = suffix ? `${name} — ${suffix}` : name;
  setMeta("theme-color", t.bg);
  if (settings?.tagline) setMeta("description", `${name}: ${settings.tagline}`);

  const icon = document.querySelector('link[rel="icon"]');
  if (icon && settings?.logo_url) {
    icon.href = settings.logo_url;
    icon.type = "";
  }
}

// WhatsApp deep link with a pre-filled message. Returns null when the shop
// has no WhatsApp number configured.
export function whatsappLink(number, text) {
  const digits = String(number || "").replace(/\D/g, "");
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
