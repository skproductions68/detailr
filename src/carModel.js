// carModel.js
// Parametric car bodies for the PPF panel picker.
//
// Each body type is described by real-world proportions (metres): a side
// silhouette, a beltline, a plan-view taper, wheel positions and where the
// glass, doors and pillars sit. buildCarModel() lofts a smooth body through
// ~150 cross-sections, cuts true wheel arches, then splits the surface into
// named zones (Bonnet, Roof, All Doors ...) that match panels.mesh_id, so
// every zone is its own pickable mesh on one continuous, smoothly shaded skin.
// No external model files: nothing to license, nothing to download.

import * as THREE from "three";

// ── Body type specs ────────────────────────────────────────
// top / belt / bottom: [xf, z] where xf = 0 at the nose, 1 at the tail.
// ws / roof / back: xf ranges of the windscreen, roof and rear glass.
// doors: [first door start, door split (B-pillar), last door end].
// side: xf where the side glass ends (C/D pillar starts).
// gf: greenhouse width at the roof rail as a share of body width.
const SPECS = {
  sedan: {
    L: 4.85, W: 0.93, wheelR: 0.335, wheels: [0.165, 0.775], zb: 0.2,
    top: [[0, 0.5], [0.02, 0.66], [0.07, 0.76], [0.18, 0.82], [0.31, 0.865], [0.335, 0.9], [0.46, 1.33], [0.52, 1.42], [0.63, 1.405], [0.69, 1.32], [0.81, 1.02], [0.92, 1.0], [0.975, 0.95], [1, 0.72]],
    belt: [[0, 0.48], [0.03, 0.64], [0.08, 0.74], [0.3, 0.84], [0.6, 0.9], [0.85, 0.95], [0.97, 0.92], [1, 0.7]],
    plan: [[0, 0.8], [0.04, 0.93], [0.13, 0.99], [0.5, 1], [0.87, 0.99], [0.96, 0.94], [1, 0.82]],
    ws: [0.335, 0.47], roof: [0.47, 0.665], back: [0.665, 0.815], doors: [0.31, 0.5, 0.685], side: 0.655, gf: 0.76,
  },
  coupe: {
    L: 4.6, W: 0.95, wheelR: 0.345, wheels: [0.165, 0.79], zb: 0.15,
    top: [[0, 0.44], [0.02, 0.6], [0.08, 0.7], [0.3, 0.79], [0.345, 0.83], [0.5, 1.22], [0.56, 1.28], [0.63, 1.25], [0.79, 1.0], [0.9, 0.97], [0.97, 0.93], [1, 0.68]],
    belt: [[0, 0.43], [0.03, 0.58], [0.1, 0.68], [0.35, 0.79], [0.6, 0.87], [0.85, 0.93], [0.97, 0.9], [1, 0.66]],
    plan: [[0, 0.78], [0.04, 0.92], [0.14, 0.99], [0.5, 1], [0.84, 1], [0.95, 0.94], [1, 0.8]],
    ws: [0.345, 0.515], roof: [0.515, 0.625], back: [0.625, 0.8], doors: [0.33, 0.6, 0.6], side: 0.665, gf: 0.72,
    spoiler: true,
  },
  hatchback: {
    L: 4.1, W: 0.895, wheelR: 0.32, wheels: [0.165, 0.82], zb: 0.18,
    top: [[0, 0.54], [0.02, 0.68], [0.08, 0.78], [0.25, 0.86], [0.29, 0.9], [0.44, 1.37], [0.5, 1.45], [0.84, 1.42], [0.925, 1.34], [0.975, 1.1], [1, 0.8]],
    belt: [[0, 0.52], [0.03, 0.66], [0.1, 0.76], [0.3, 0.86], [0.7, 0.93], [0.93, 0.96], [1, 0.78]],
    plan: [[0, 0.8], [0.05, 0.93], [0.15, 0.99], [0.5, 1], [0.88, 0.99], [0.97, 0.94], [1, 0.86]],
    ws: [0.29, 0.45], roof: [0.45, 0.885], back: [0.885, 0.99], doors: [0.28, 0.5, 0.7], side: 0.855, gf: 0.8,
  },
  suv: {
    L: 4.75, W: 0.96, wheelR: 0.385, wheels: [0.17, 0.8], zb: 0.3,
    top: [[0, 0.74], [0.02, 0.9], [0.08, 1.0], [0.24, 1.06], [0.28, 1.1], [0.4, 1.6], [0.46, 1.69], [0.88, 1.67], [0.95, 1.59], [0.985, 1.3], [1, 1.0]],
    belt: [[0, 0.72], [0.03, 0.88], [0.1, 0.98], [0.3, 1.06], [0.7, 1.12], [0.95, 1.14], [1, 0.98]],
    plan: [[0, 0.82], [0.04, 0.94], [0.12, 0.99], [0.5, 1], [0.9, 0.99], [0.97, 0.95], [1, 0.88]],
    ws: [0.28, 0.43], roof: [0.43, 0.93], back: [0.93, 0.992], doors: [0.29, 0.53, 0.74], side: 0.9, gf: 0.84,
  },
  large_suv: {
    L: 5.2, W: 1.0, wheelR: 0.42, wheels: [0.165, 0.785], zb: 0.33,
    top: [[0, 0.86], [0.02, 1.02], [0.06, 1.12], [0.24, 1.17], [0.27, 1.21], [0.37, 1.76], [0.42, 1.86], [0.92, 1.85], [0.97, 1.79], [0.99, 1.5], [1, 1.12]],
    belt: [[0, 0.84], [0.03, 1.0], [0.08, 1.1], [0.3, 1.17], [0.9, 1.21], [1, 1.1]],
    plan: [[0, 0.86], [0.035, 0.96], [0.1, 0.995], [0.5, 1], [0.92, 0.995], [0.975, 0.97], [1, 0.9]],
    ws: [0.27, 0.41], roof: [0.41, 0.96], back: [0.96, 0.996], doors: [0.28, 0.5, 0.7], side: 0.935, gf: 0.88,
  },
  pickup: {
    L: 5.35, W: 0.99, wheelR: 0.41, wheels: [0.16, 0.78], zb: 0.34,
    top: [[0, 0.86], [0.02, 1.01], [0.07, 1.11], [0.26, 1.18], [0.29, 1.22], [0.37, 1.72], [0.41, 1.8], [0.545, 1.79], [0.56, 1.62], [0.575, 1.24], [0.99, 1.22], [1, 1.06]],
    belt: [[0, 0.84], [0.03, 0.99], [0.08, 1.09], [0.3, 1.18], [1, 1.21]],
    plan: [[0, 0.85], [0.035, 0.95], [0.1, 0.995], [0.5, 1], [0.95, 1], [1, 0.96]],
    ws: [0.29, 0.405], roof: [0.405, 0.55], back: [0.55, 0.575], doors: [0.3, 0.445, 0.56], side: 0.535, gf: 0.86,
    bed: [0.595, 0.985],
  },
  van: {
    L: 5.0, W: 0.99, wheelR: 0.375, wheels: [0.15, 0.8], zb: 0.3,
    top: [[0, 0.8], [0.02, 0.95], [0.06, 1.05], [0.13, 1.12], [0.16, 1.18], [0.28, 1.9], [0.33, 1.98], [0.97, 1.97], [0.99, 1.85], [1, 1.0]],
    belt: [[0, 0.78], [0.03, 0.93], [0.08, 1.03], [0.2, 1.12], [1, 1.16]],
    plan: [[0, 0.84], [0.035, 0.95], [0.1, 0.995], [0.5, 1], [0.95, 1], [1, 0.95]],
    ws: [0.16, 0.315], roof: [0.315, 0.98], back: [0.98, 0.998], doors: [0.17, 0.34, 0.74], side: 0.5, gf: 0.92,
    panelVan: true,
  },
};

export const BODY_SPECS = SPECS;

// ── Monotone cubic interpolation (no overshoot between profile points) ──
function monotone(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const n = xs.length;
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i]
      + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

const RING_CTRL = 18;           // control points around a cross-section
const PER_SEG = 4;              // samples per control segment
const RING = RING_CTRL * PER_SEG;

// ── Build ──────────────────────────────────────────────────
export function buildCarModel(type = "sedan") {
  const S = SPECS[type] || SPECS.sedan;
  const { L, W: Wmax } = S;
  const topF = monotone(S.top);
  const beltF = monotone(S.belt);
  const planF = monotone(S.plan);
  const bottomF = (xf) => {
    const front = xf < 0.085 ? 0.12 * Math.pow(1 - xf / 0.085, 2) : 0;
    const rear = xf > 0.92 ? 0.14 * Math.pow((xf - 0.92) / 0.08, 2) : 0;
    return S.zb + front + rear;
  };

  // Station positions: cosine-spaced (dense at the rounded ends) plus exact
  // stations on every shut line and glass edge so zones get clean borders.
  const key = [S.ws[0], S.ws[1], S.roof[0], S.roof[1], S.back[0], S.back[1], S.side, ...S.doors];
  if (S.bed) key.push(S.bed[0], S.bed[1]);
  const xs = [];
  const N = 150;
  for (let i = 0; i <= N; i++) xs.push(0.5 - 0.5 * Math.cos((Math.PI * i) / N));
  key.forEach((k) => { xs.push(k - 0.0018, k, k + 0.0018); });
  const stations = [...new Set(xs.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 1e5) / 1e5))].sort((a, b) => a - b);
  const shutLines = [...new Set(S.doors)];

  const endRound = 0.03; // share of length used to round the nose and tail
  const tmpCurve = new THREE.CatmullRomCurve3([], true, "centripetal");
  const positions = [];
  const colors = [];
  const meta = []; // per vertex: xf, belt, g, W

  stations.forEach((xf) => {
    const d = Math.min(xf, 1 - xf);
    const e = d >= endRound ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow(1 - d / endRound, 2)));
    const W = Wmax * planF(xf);
    const zb = bottomF(xf);
    const belt = beltF(xf);
    const ztop = Math.max(topF(xf), belt + 0.02);
    const g = ztop - belt;
    const s = smooth(0.06, 0.24, g);
    const gf = S.gf;
    const a = belt - zb;

    let half = [
      [0, zb],
      [0.8 * W, zb],
      [0.965 * W, zb + 0.1 * a],
      [W, zb + 0.45 * a],
      [0.995 * W, zb + 0.84 * a],
      [0.955 * W, belt],
      [lerp(0.935, (1 + gf) / 2 - 0.02, s) * W, belt + 0.38 * g],
      [lerp(0.86, gf, s) * W, belt + 0.84 * g],
      [lerp(0.55, gf * 0.6, s) * W, belt + 0.985 * g],
      [0, ztop],
    ];

    // Pickup bed: sink the deck between the rails into a tub
    if (S.bed && xf > S.bed[0] && xf < S.bed[1]) {
      const floor = belt - 0.46;
      const k = smooth(S.bed[0], S.bed[0] + 0.004, xf) * (1 - smooth(S.bed[1] - 0.004, S.bed[1], xf));
      half = half.map(([y, z], i) => (i >= 7 ? [i === 7 ? 0.84 * W : y, lerp(z, floor, k)] : [y, z]));
    }

    // Round the ends: shrink the section toward its centre
    const zc = (zb + ztop) / 2;
    const ctrl = [...half, ...half.slice(1, 9).reverse().map(([y, z]) => [-y, z])]
      .map(([y, z]) => new THREE.Vector3(y * e, zc + (z - zc) * (0.78 + 0.22 * e), 0));
    tmpCurve.points = ctrl;
    const pts = tmpCurve.getPoints(RING);
    for (let j = 0; j < RING; j++) {
      const p = pts[j];
      positions.push(p.x, p.y, (xf - 0.5) * L);
      colors.push(1, 1, 1);
      meta.push({ xf, belt, g, W, zb, ztop, j });
    }
  });

  // ── Wheel arches: recess the skin around each wheel ──
  const archR = S.wheelR * 1.2;
  const archDepth = 0.3;
  const wheelZ = S.wheels.map((f) => (f - 0.5) * L);
  for (let v = 0; v < positions.length / 3; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const m = meta[v];
    wheelZ.forEach((wz) => {
      const dist = Math.hypot(z - wz, y - S.wheelR);
      if (dist > archR + 0.06 || Math.abs(x) < m.W * 0.45) return;
      const k = 1 - smooth(archR - 0.05, archR + 0.03, dist);
      if (k <= 0) return;
      const limit = m.W - archDepth;
      const ax = Math.abs(x);
      if (ax > limit) positions[v * 3] = Math.sign(x) * (ax - k * (ax - limit));
      if (k > 0.55) { colors[v * 3] = colors[v * 3 + 1] = colors[v * 3 + 2] = 0.04; }
      m.arch = Math.max(m.arch || 0, k);
    });
  }

  // ── Shut lines: thin dark seams on the doors ──
  for (let v = 0; v < meta.length; v++) {
    const m = meta[v];
    const y = positions[v * 3 + 1];
    if (Math.abs(positions[v * 3]) < m.W * 0.7) continue;
    if (y > m.belt - 0.025 || y < m.zb + 0.04) continue;
    if (shutLines.some((l) => Math.abs(m.xf - l) < 1e-4)) {
      colors[v * 3] = colors[v * 3 + 1] = colors[v * 3 + 2] = 0.12;
    }
  }

  // ── Index ──
  const nS = stations.length;
  const index = [];
  for (let i = 0; i < nS - 1; i++) {
    for (let j = 0; j < RING; j++) {
      const a = i * RING + j, b = i * RING + ((j + 1) % RING);
      const c = (i + 1) * RING + j, dd = (i + 1) * RING + ((j + 1) % RING);
      index.push(a, b, c, b, dd, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.Float32BufferAttribute(positions, 3);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const nrm = geo.getAttribute("normal");

  // ── Zones: classify every quad (both triangles together, so zone
  //    borders follow the grid lines instead of a sawtooth) ──
  const zoneTris = {};
  const P = new THREE.Vector3(), N3 = new THREE.Vector3(), tmp = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 6) {
    const quad = [index[t], index[t + 1], index[t + 2], index[t + 4]];
    P.set(0, 0, 0); N3.set(0, 0, 0);
    let archMax = 0;
    quad.forEach((vi) => {
      P.add(tmp.fromBufferAttribute(posAttr, vi));
      N3.add(tmp.fromBufferAttribute(nrm, vi));
      archMax = Math.max(archMax, meta[vi].arch || 0);
    });
    P.multiplyScalar(0.25);
    N3.normalize();
    const m0 = meta[quad[0]], m1 = meta[quad[2]];
    const j = m0.j;
    const m = {
      seg: Math.floor((j < RING / 2 ? j : RING - 1 - j) / PER_SEG),
      xf: (m0.xf + m1.xf) / 2, belt: (m0.belt + m1.belt) / 2, g: (m0.g + m1.g) / 2,
      W: (m0.W + m1.W) / 2, zb: (m0.zb + m1.zb) / 2, ztop: (m0.ztop + m1.ztop) / 2,
    };
    const zone = classify(S, P, N3, m, archMax);
    const list = (zoneTris[zone] = zoneTris[zone] || []);
    for (let k = 0; k < 6; k++) list.push(index[t + k]);
  }

  const zones = {};
  Object.entries(zoneTris).forEach(([zone, idx]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", geo.getAttribute("position"));
    g.setAttribute("normal", nrm);
    g.setAttribute("color", geo.getAttribute("color"));
    g.setIndex(idx);
    g.computeBoundingSphere();
    zones[zone] = g;
  });

  const wheels = S.wheels.map((f) => {
    const xf = f;
    const W = Wmax * planF(xf);
    return { z: (xf - 0.5) * L, x: W - 0.13, r: S.wheelR };
  });

  // Mirror and spoiler anchors
  const mxf = S.ws[0] + 0.03;
  const mirror = {
    z: (mxf - 0.5) * L,
    y: beltF(mxf) + 0.1,
    x: Wmax * planF(mxf) * 0.96,
  };
  const spoiler = S.spoiler ? {
    z: (0.955 - 0.5) * L, y: topF(0.955) + 0.07, w: Wmax * 0.8,
  } : null;

  return {
    spec: S,
    length: L,
    height: Math.max(...S.top.map((p) => p[1])),
    zones,
    wheels,
    mirror,
    spoiler,
    dispose() {
      geo.dispose();
      Object.values(zones).forEach((g) => g.dispose());
    },
  };
}

// Which surface a quad belongs to. `seg` is the band around the cross-section
// (0 underside, 1 lower corner, 2-3 flank, 4 upper flank just under the
// beltline, 5-6 greenhouse side or deck edge, 7-8 roof or deck centre), so
// zone borders run along grid lines. Non-panel parts use lowercase names:
// glass, trim (arches, grille, underside), bed (pickup tub).
function classify(S, P, n, m, arch) {
  const { xf, seg } = m;
  if (arch > 0.5) return "trim";
  if (seg === 0) return "trim";

  const nose = xf < 0.045, tail = xf > 0.955;
  const cabin = m.g > 0.12 && seg >= 5;

  // Greenhouse: glass, pillars, roof
  if (cabin && !nose && !tail) {
    if (xf < S.roof[0]) return seg >= 7 ? "glass" : "Pillar";
    if (xf > S.roof[1]) return seg >= 7 ? "glass" : "Pillar";
    if (seg >= 7) return "Roof";
    if (S.panelVan && xf > S.side) return xf < S.doors[2] ? "All Doors" : "Rear Fenders";
    if (S.doors[1] < S.doors[2] && Math.abs(xf - S.doors[1]) < 0.014) return "Pillar";
    if (xf > S.side) return "Pillar";
    return "glass";
  }
  if (cabin && tail) return seg >= 7 ? "glass" : "Pillar";

  // Pickup bed: rail cap is bodywork, the tub is trim
  if (S.bed && xf > S.bed[0] && xf < S.bed[1] && seg >= 5) return seg >= 6 ? "bed" : "Rear Fenders";

  // Nose and tail faces
  if (nose) {
    if (seg >= 5) return "Bonnet";
    if (seg === 4) return "Headlights";
    if (xf < 0.018 && seg >= 2) return "trim"; // grille
    return "Front Bumper";
  }
  if (tail) {
    if (seg >= 5) return "Trunk";
    if (seg === 4) return "Taillights";
    if (seg === 3 && m.g > 0.12) return "Trunk"; // tailgate below the glass
    return "Rear Bumper";
  }

  // Deck surfaces: hood and boot lid
  if (seg >= 5) {
    if (xf < S.ws[0] + 0.004) return "Bonnet";
    if (S.bed) return "Rear Fenders";
    if (xf > S.back[1] - 0.004) return "Trunk";
    return xf < 0.5 ? "Bonnet" : "Trunk";
  }

  // Bumper corners wrap a little way down the flanks
  if (xf < 0.075 && seg <= 3) return "Front Bumper";
  if (xf > 0.93 && seg <= 3) return "Rear Bumper";

  // Flanks
  if (seg === 1 && xf > S.wheels[0] + 0.08 && xf < S.wheels[1] - 0.08) return "Rocker Panels";
  if (seg === 1) return "trim";
  if (xf < S.doors[0]) return "Front Fenders";
  if (xf < S.doors[2]) return "All Doors";
  return "Rear Fenders";
}
