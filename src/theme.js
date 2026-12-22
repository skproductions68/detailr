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
  bg: "#0b0d0f",
  surface: "#121518",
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
  "DM Sans": "DM Sans:wght@300..800",
  "Space Grotesk": "Space Grotesk:wght@300..700",
  Outfit: "Outfit:wght@300..800",
  "Plus Jakarta Sans": "Plus Jakarta Sans:wght@300..800",
  Rajdhani: "Rajdhani:wght@400;500;600;700",
  Oswald: "Oswald:wght@300..700",
  "Barlow": "Barlow:wght@300;400;500;600;700;800",
  "Roboto": "Roboto:wght@300;400;500;700;900",
  "Open Sans": "Open Sans:wght@300..800",
  "Lato": "Lato:wght@300;400;700;900",
  "Raleway": "Raleway:wght@300..800",
  "Exo 2": "Exo 2:wght@300..800",
  "Orbitron": "Orbitron:wght@400..900",
};
export const KNOWN_FONTS = Object.keys(GOOGLE_FONTS);

// Relative luminance (WCAG) of a #rrggbb colour.
export function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// Lighten a colour until it reads as text on the dark base (WCAG AA 4.5:1).
function textSafe(hex, bg) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return "#8fb4ff";
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  for (let i = 0; i < 12; i++) {
    const h = "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    if (contrast(h, bg) >= 4.5) return h;
    r += (255 - r) * 0.18; g += (255 - g) * 0.18; b += (255 - b) * 0.18;
  }
  return "#ffffff";
}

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
  root.setProperty("--on-accent", contrast(t.accent, "#000000") >= contrast(t.accent, "#ffffff") ? "#06080a" : "#ffffff");
  root.setProperty("--accent-text", textSafe(t.accent, t.bg));
  root.setProperty("--bg", t.bg);
  root.setProperty("--bg-rgb", hexToRgb(t.bg, "6 6 7"));
  root.setProperty("--surface-rgb", hexToRgb(t.surface, "12 12 14"));
  root.setProperty("--price-rgb", hexToRgb(t.price, "255 255 255"));
  root.setProperty("--font-body", `"${t.font}", system-ui, -apple-system, sans-serif`);
  root.setProperty("--font-display", `"${t.display_font || t.font}", system-ui, sans-serif`);
  // The wide "motorsport" cut only exists in Archivo
  root.setProperty("--display-wdth", (t.display_font || t.font) === "Archivo" ? "112" : "100");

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

// Demo skins (?studio=<slug>) overlay the studio identity on the shared
// demo catalogue. Fields the skin leaves empty fall back to the base row,
// except place and offers, which belong to the base studio only.
export function applySkin(settings, skin) {
  if (!skin) return settings;
  const same = !skin.shop_name || skin.shop_name === settings.shop_name;
  return {
    ...settings,
    // never show the base studio's phone or email under another studio's name
    contact_phone: same ? settings.contact_phone : "",
    contact_email: same ? settings.contact_email : "",
    shop_name: skin.shop_name || settings.shop_name,
    tagline: skin.tagline || "",
    logo_url: skin.logo_url || "",
    theme: { ...(skin.theme || {}) },
    city: skin.city || "",
    address_label: skin.address_label || "",
    whatsapp: skin.whatsapp || settings.whatsapp,
    social_links: Array.isArray(skin.social_links) ? skin.social_links : [],
    google_review_url: "",
    promo: null,
    demo_notice: skin.demo_notice || `Demo prepared for ${skin.shop_name} · sample prices, not a live booking site`,
  };
}

// WhatsApp deep link with a pre-filled message. Returns null when the shop
// has no WhatsApp number configured.
export function whatsappLink(number, text) {
  const digits = String(number || "").replace(/\D/g, "");
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
