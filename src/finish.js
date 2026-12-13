// finish.js
// Which film finish a package is, so the page and the 3D car can preview it.
//   gloss  : clear gloss PPF (and clear film on glass)
//   matte  : matte / satin-matte PPF
//   satin  : frosted or satin PPF
//   colour : coloured PPF (the customer picks a colour)
//   tint   : window tint
//   null   : services with no film (detailing, ceramic, interior...)

export function finishFor(pkg) {
  if (!pkg) return null;
  const cat = String(pkg.category || "").toLowerCase();
  const text = `${pkg.name || ""} ${pkg.brand || ""} ${pkg.material || ""}`.toLowerCase();
  if (cat.includes("tint") || /\btint\b/.test(text)) {
    return /clear|windshield|windscreen/.test(text) ? "gloss" : "tint";
  }
  const isFilm = cat.includes("ppf") || /\bppf\b|film|wrap|shield/.test(text);
  if (!isFilm) return null;
  if (/frost|satin(?!-matte)/.test(text)) return "satin";
  if (/matte|matt\b/.test(text)) return "matte";
  if (/colou?r|dual.?tone|wrap/.test(text)) return "colour";
  return "gloss";
}

// What the 3D car shows for a page finish (the car has no tint preview).
export const carFinish = (finish) => (finish === "matte" || finish === "satin" || finish === "colour" ? finish : "gloss");

export const FINISH_LABEL = {
  gloss: "Gloss film",
  matte: "Matte film",
  satin: "Frosted satin film",
  colour: "Colour film",
  tint: "Window tint",
};

export const FILM_COLOURS = [
  { name: "Racing Red", hex: "#c8102e" },
  { name: "Miami Blue", hex: "#00a3e0" },
  { name: "Nardo Grey", hex: "#6e7377" },
  { name: "Acid Green", hex: "#8fd400" },
  { name: "Sunset Orange", hex: "#ff6a13" },
  { name: "Royal Purple", hex: "#5b2a86" },
  { name: "Satin Black", hex: "#141518" },
];

export const PAINTS = [
  { name: "Obsidian black", hex: "#15171b" },
  { name: "Pearl white", hex: "#e9e8e4" },
  { name: "Nardo grey", hex: "#767a80" },
  { name: "Desert sand", hex: "#c2a77d" },
  { name: "Crimson", hex: "#8a1a22" },
  { name: "Midnight blue", hex: "#1b2a4b" },
];

export function defaultFilmColour(pkg) {
  const text = `${pkg?.name || ""} ${pkg?.description || ""}`.toLowerCase();
  if (/black/.test(text)) return FILM_COLOURS.find((c) => c.name === "Satin Black");
  return FILM_COLOURS[1];
}
