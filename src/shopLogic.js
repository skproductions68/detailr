// shopLogic.js
// Small pure helpers shared by booking, tracking and admin.

// Price of a package for a vehicle size class. Mirrors the database's
// package_price() used by create_booking(). Returns null for "price on request".
export function packagePrice(pkg, size, sizeMultipliers = {}) {
  if (!pkg || pkg.price_on_request) return null;
  const perSize = pkg.size_prices || {};
  if (perSize[size] != null) return Number(perSize[size]);
  return Number(pkg.base_price || 0) * (Number(sizeMultipliers[size]) || 1);
}

// "From" price shown on a package card before a size is known.
export function packageFromPrice(pkg) {
  if (!pkg || pkg.price_on_request) return null;
  const vals = Object.values(pkg.size_prices || {}).map(Number).filter((n) => n > 0);
  return vals.length ? Math.min(...vals) : Number(pkg.base_price || 0);
}

// A booking counts as finished from the first stage marked final onward
// (e.g. "Ready for collection" and "Warranty card issued").
export function finishedStageNames(stages = []) {
  const i = stages.findIndex((s) => s.is_final);
  return new Set(i === -1 ? [] : stages.slice(i).map((s) => s.name));
}

// Where each car is on the studio floor, from its stage.
//   first stage                       booked, not here yet
//   second stage (if there's room)    in the building, waiting to start
//   up to the first final stage       being worked on
//   first final stage                 done, waiting for the customer
//   later final stages                collected / closed
export function floorStatus(stages = []) {
  const names = stages.map((s) => s.name);
  const fi = stages.findIndex((s) => s.is_final);
  const finalIdx = fi === -1 ? names.length : fi;
  const waitIdx = finalIdx > 2 ? 1 : -1;
  return (status) => {
    const i = names.indexOf(status);
    if (i <= 0) return "booked";
    if (i === waitIdx) return "waiting";
    if (i < finalIdx) return "working";
    if (i === finalIdx) return "ready";
    return "gone";
  };
}

// How far through the work a stage is, 0..1 (booked = 0, ready = 1).
export function stageProgress(stages = [], status) {
  const fi = stages.findIndex((s) => s.is_final);
  const finalIdx = fi === -1 ? stages.length - 1 : fi;
  const i = stages.findIndex((s) => s.name === status);
  if (i < 0 || finalIdx <= 0) return 0;
  return Math.min(1, i / finalIdx);
}

// Size classes in display order.
export function sizeClasses(settings) {
  const keys = Object.keys(settings?.size_multipliers || {});
  const order = Array.isArray(settings?.size_labels) ? settings.size_labels : [];
  return [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))];
}

// Map DB panels onto Car3D meshes. Several panels may share one mesh
// (e.g. front and rear doors both light the door mesh until Phase 2 adds
// per-body-type meshes); panels without a mesh are picked from the chips.
// Panels saved without a 3D zone still light up when their id names one.
const MESH_FALLBACK = {
  hood: "Bonnet", bonnet: "Bonnet",
  front_bumper: "Front Bumper", rear_bumper: "Rear Bumper",
  front_fenders: "Front Fenders", rear_fenders: "Rear Fenders", rear_quarters: "Rear Fenders",
  rocker_panels: "Rocker Panels", side_skirts: "Rocker Panels",
  headlights: "Headlights", taillights: "Taillights", side_mirrors: "Side Mirrors",
  a_pillars: "Pillar", roof: "Roof", boot: "Trunk", trunk: "Trunk", tailgate: "Trunk", spoiler: "Spoiler",
};
export const meshFor = (p) => p?.mesh_id || MESH_FALLBACK[p?.id] || null;

export function meshBridge(panels = [], selected = []) {
  const byMesh = {};
  panels.forEach((p) => {
    const m = meshFor(p);
    if (m) (byMesh[m] = byMesh[m] || []).push(p.id);
  });
  const availableIds = Object.keys(byMesh);
  const selectedMeshes = availableIds.filter((m) => byMesh[m].some((id) => selected.includes(id)));
  const toggleMesh = (meshId) => {
    const ids = byMesh[meshId] || [];
    const anyOn = ids.some((id) => selected.includes(id));
    return anyOn ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])];
  };
  return { availableIds, selectedMeshes, toggleMesh };
}

export const panelLabel = (p) => p?.label || p?.id || "";

// Body types the 3D car can draw. `vehicles.body_type` stores the key.
export const BODY_TYPES = [
  { id: "sedan", label: "Sedan" },
  { id: "suv", label: "SUV" },
  { id: "large_suv", label: "Large SUV" },
  { id: "pickup", label: "Pickup" },
  { id: "coupe", label: "Coupe" },
  { id: "hatchback", label: "Hatchback" },
  { id: "van", label: "Van" },
];

export function normalizeBodyType(t) {
  const k = String(t || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (k === "large" || k === "largesuv" || k === "4x4") return "large_suv";
  if (k === "truck") return "pickup";
  if (k === "hatch") return "hatchback";
  return BODY_TYPES.some((b) => b.id === k) ? k : "sedan";
}

// Surfaces of the 3D car a panel can be linked to (panels.mesh_id).
export const MESH_LABELS = {
  "Bonnet": "Hood",
  "Front Bumper": "Front bumper",
  "Front Fenders": "Front fenders",
  "Headlights": "Headlights",
  "Side Mirrors": "Mirrors",
  "Pillar": "Pillars",
  "Roof": "Roof",
  "All Doors": "Doors",
  "Rocker Panels": "Rocker panels",
  "Rear Fenders": "Rear quarters",
  "Trunk": "Boot / tailgate",
  "Rear Bumper": "Rear bumper",
  "Taillights": "Taillights",
  "Spoiler": "Spoiler",
};
export const MESH_IDS = Object.keys(MESH_LABELS);

// Stage media can be a photo or a short video clip.
export const isVideo = (url) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url || "");

// Every service on a booking: package_id first, then extra_packages.
export function bookingPackageIds(b) {
  const extra = Array.isArray(b?.extra_packages) ? b.extra_packages : [];
  return [...new Set([b?.package_id, ...extra].filter(Boolean))];
}

// "Nippon N-Shield Gloss · Full Body"
export const packageName = (p) => (p ? `${p.brand ? `${p.brand} ` : ""}${p.name}`.trim() : "");

// One line naming every service on a booking.
export function bookingServicesLabel(b, packages = []) {
  const byId = Array.isArray(packages) ? Object.fromEntries(packages.map((p) => [p.id, p])) : packages || {};
  return bookingPackageIds(b).map((id) => packageName(byId[id]) || id).join(" + ");
}

// Two tiers of the same service replace each other in the cart; anything
// else adds up. Tiers share category and brand and are either two films for
// the same panels (Nippon gloss vs matte) or levels such as the Essential /
// Advanced / Ultimate interior detail. Exterior and interior ceramic from
// the same brand are different services, so both stay.
const TIER = /^(essential|basic|standard|advanced|ultimate|premium|pro|bronze|silver|gold|platinum)\b/i;
export const sameLine = (a, b) =>
  !!a && !!b && a.id !== b.id && !!a.brand && a.brand === b.brand && (a.category || "") === (b.category || "")
  && ((a.panel_select && b.panel_select) || (TIER.test(a.name || "") && TIER.test(b.name || "")));
