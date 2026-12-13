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

// Size classes in display order.
export function sizeClasses(settings) {
  const keys = Object.keys(settings?.size_multipliers || {});
  const order = Array.isArray(settings?.size_labels) ? settings.size_labels : [];
  return [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))];
}

// Map DB panels onto Car3D meshes. Several panels may share one mesh
// (e.g. front and rear doors both light the door mesh until Phase 2 adds
// per-body-type meshes); panels without a mesh are picked from the chips.
export function meshBridge(panels = [], selected = []) {
  const byMesh = {};
  panels.forEach((p) => {
    if (p.mesh_id) (byMesh[p.mesh_id] = byMesh[p.mesh_id] || []).push(p.id);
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

// Stage media can be a photo or a short video clip.
export const isVideo = (url) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url || "");
