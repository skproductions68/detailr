// carZones.js
// Panel map for the real car models in /public/cars (one GLB per body type,
// CC0 from mint.gg). Each model is a single mesh, so panels are found by where
// a point sits on the car, in normalised coordinates:
//   t: 0 at the front bumper .. 1 at the rear bumper (models face +Z)
//   v: 0 at the ground .. 1 at the roof
//   u: 0 on the centre line .. 1 at the widest point (mirrors)
// The same rules run in JS (tap picking) and GLSL (the film shader), so what
// you tap is exactly what gets film. Zone numbers follow MESH_IDS in shopLogic.

export const ZONES = [
  "Bonnet", "Front Bumper", "Front Fenders", "Headlights", "Side Mirrors", "Pillar", "Roof",
  "All Doors", "Rocker Panels", "Rear Fenders", "Trunk", "Rear Bumper", "Taillights", "Spoiler",
];
export const ZONE_INDEX = Object.fromEntries(ZONES.map((z, i) => [z, i]));

export const CAR_FILES = {
  sedan: "/cars/sedan.glb",
  coupe: "/cars/coupe.glb",
  hatchback: "/cars/hatchback.glb",
  suv: "/cars/suv.glb",
  large_suv: "/cars/large_suv.glb",
  pickup: "/cars/pickup.glb",
  van: "/cars/van.glb",
};

// Measured from orthographic side/top/front renders of each model.
// fw/rw: wheel centres (t), wr: wheel radius (t), wv: wheel centre (v)
// hoodEnd: windshield base (t), hoodV: top of the front face (v)
// roof0/roof1: roof span (t), deck: start of boot lid / tailgate top (t)
// belt: window line (v); beltT/belt2: window line changes to belt2 after beltT
// rocker: sill height (v); door0/door1: door span (t); door2a/door2b: sliding door
// fbT/rbT: bumper wrap on the sides (t), bumpR: rear bumper top (v)
// hl/tl: lights [t limit, v0, v1, u min]; mir: [t0, t1, v0, v1, u min]
// spoiler: [t min, v min] or 0; bed: [t min, v max, u max] or 0 (pickup bed inside)
const BASE = { beltT: 9, belt2: 0, door2a: 9, door2b: 9, spoilerT: 9, spoilerV: 9, bedT: 9, bedV: 0, bedU: 0 };
export const ZONE_PARAMS = {
  sedan: { fw: .225, rw: .778, wr: .078, wv: .23, hoodEnd: .35, hoodV: .55, roof0: .48, roof1: .69, deck: .77, belt: .655, rocker: .2, door0: .335, door1: .70, fbT: .10, rbT: .90, bumpR: .45, hlT: .12, hlV0: .43, hlV1: .57, hlU: .42, tlT: .88, tlV0: .57, tlV1: .70, tlU: .45, mirT0: .32, mirT1: .42, mirV0: .60, mirV1: .76, mirU: .86 },
  coupe: { fw: .225, rw: .82, wr: .088, wv: .26, hoodEnd: .36, hoodV: .50, roof0: .485, roof1: .67, deck: .85, belt: .685, rocker: .17, door0: .37, door1: .66, fbT: .10, rbT: .92, bumpR: .42, hlT: .14, hlV0: .48, hlV1: .64, hlU: .40, tlT: .90, tlV0: .54, tlV1: .70, tlU: .45, mirT0: .36, mirT1: .46, mirV0: .64, mirV1: .78, mirU: .84, spoilerT: .90, spoilerV: .76 },
  hatchback: { fw: .21, rw: .83, wr: .088, wv: .20, hoodEnd: .305, hoodV: .52, roof0: .41, roof1: .83, deck: .86, belt: .59, rocker: .14, door0: .33, door1: .67, fbT: .09, rbT: .92, bumpR: .40, hlT: .11, hlV0: .43, hlV1: .57, hlU: .45, tlT: .86, tlV0: .52, tlV1: .64, tlU: .45, mirT0: .31, mirT1: .40, mirV0: .53, mirV1: .68, mirU: .86, spoilerT: .86, spoilerV: .84 },
  suv: { fw: .19, rw: .82, wr: .092, wv: .24, hoodEnd: .27, hoodV: .58, roof0: .41, roof1: .85, deck: .90, belt: .69, rocker: .22, door0: .30, door1: .69, fbT: .08, rbT: .93, bumpR: .42, hlT: .08, hlV0: .47, hlV1: .57, hlU: .25, tlT: .86, tlV0: .65, tlV1: .74, tlU: .30, mirT0: .26, mirT1: .34, mirV0: .64, mirV1: .78, mirU: .86, spoilerT: .88, spoilerV: .88 },
  large_suv: { fw: .19, rw: .775, wr: .092, wv: .20, hoodEnd: .28, hoodV: .62, roof0: .385, roof1: .93, deck: .95, belt: .68, rocker: .20, door0: .305, door1: .70, fbT: .08, rbT: .93, bumpR: .38, hlT: .09, hlV0: .50, hlV1: .63, hlU: .50, tlT: .92, tlV0: .46, tlV1: .76, tlU: .72, mirT0: .28, mirT1: .37, mirV0: .60, mirV1: .76, mirU: .86 },
  pickup: { fw: .16, rw: .79, wr: .092, wv: .20, hoodEnd: .28, hoodV: .62, roof0: .355, roof1: .60, deck: 2, belt: .70, rocker: .26, door0: .30, door1: .58, fbT: .06, rbT: .95, bumpR: .38, hlT: .05, hlV0: .38, hlV1: .64, hlU: .20, tlT: .94, tlV0: .44, tlV1: .74, tlU: .74, mirT0: .27, mirT1: .34, mirV0: .64, mirV1: .78, mirU: .86, bedT: .61, bedV: .69, bedU: .80 },
  van: { fw: .16, rw: .815, wr: .078, wv: .14, hoodEnd: .17, hoodV: .40, roof0: .33, roof1: 1.01, deck: 2, belt: .50, beltT: .36, belt2: .99, rocker: .30, door0: .18, door1: .36, door2a: .61, door2b: .75, fbT: .05, rbT: .96, bumpR: .30, hlT: .06, hlV0: .36, hlV1: .47, hlU: .40, tlT: .95, tlV0: .28, tlV1: .52, tlU: .70, mirT0: .17, mirT1: .25, mirV0: .45, mirV1: .62, mirU: .86 },
};

// Order of the packed uniform array (GLSL reads uP[i]).
export const PARAM_KEYS = [
  "fw", "rw", "wr", "wv", "hoodEnd", "hoodV", "roof0", "roof1", "deck", "belt", "beltT", "belt2",
  "rocker", "door0", "door1", "door2a", "door2b", "fbT", "rbT", "bumpR",
  "hlT", "hlV0", "hlV1", "hlU", "tlT", "tlV0", "tlV1", "tlU",
  "mirT0", "mirT1", "mirV0", "mirV1", "mirU", "spoilerT", "spoilerV", "bedT", "bedV", "bedU", "aspect",
];

export function zoneParams(type) {
  return { ...BASE, ...(ZONE_PARAMS[type] || ZONE_PARAMS.sedan) };
}

export function packParams(P) {
  return PARAM_KEYS.map((k) => P[k] ?? 0);
}

// t, v, u in 0..1 (see top); nxo: normal x pointing outwards (away from the
// centre line), ny, nz: object-space normal; P from zoneParams()
// plus P.aspect = length / height (for round wheel arches). Returns zone index, -1 (not a panel) or -2 (wheel).
export function classifyZone(t, v, u, nxo, ny, nz, P) {
  if (t < P.hlT && v > P.hlV0 && v < P.hlV1 && u > P.hlU) return 3;
  if (t > P.tlT && v > P.tlV0 && v < P.tlV1 && u > P.tlU) return 12;
  const belt = t < P.beltT ? P.belt : P.belt2;
  if (u > P.mirU + 0.04 && t > P.mirT0 && t < P.mirT1 && v > Math.max(P.mirV0, belt + 0.01) && v < P.mirV1) return 4;
  if (t > P.spoilerT && v > P.spoilerV) return 13;
  // pickup bed: floor, inner walls and the inside of the tailgate
  if (t > P.bedT && v < P.bedV + 0.02 && (ny > 0.5 || nxo < -0.2 || (nz > 0.3 && t > 0.9))) return -1;
  const wf = Math.hypot((t - P.fw) * P.aspect, v - P.wv) / (P.wr * P.aspect);
  const wb = Math.hypot((t - P.rw) * P.aspect, v - P.wv) / (P.wr * P.aspect);
  if ((wf < 1 || wb < 1) && u > 0.55) return -2; // wheels and tyres
  if (ny > 0.5) {
    if (t < P.hoodEnd) return v < P.hoodV - 0.12 ? 1 : 0;
    if (u < 0.72 && (t <= P.roof0 || (t >= P.roof1 && t <= P.deck))) return -1; // windscreen, rear glass (centre only: fender tops stay panel)
    if (v > belt) {
      if (t > P.roof0 && t < P.roof1) return 6;
      if (t > P.deck) return 10;
      return -1; // windscreen / rear glass
    }
    if (t > P.deck) return 10;
  }
  if (nz > 0.45 && t < 0.25) {
    if (v < P.hoodV) return 1;
    return t < P.hoodEnd ? 0 : -1;
  }
  if (nz < -0.45 && t > 0.75) return v < P.bumpR ? 11 : 10;
  if (v > belt) {
    if (t < P.hoodEnd - 0.02) return 2;
    if (t < P.roof1 + 0.05) return 5;
    return 9;
  }
  if (v < P.rocker) {
    if (t > P.fw + P.wr && t < P.rw - P.wr) return 8;
    return t < 0.5 ? 1 : 11;
  }
  if (t < P.fbT) return 1;
  if (t > P.rbT && v < P.bumpR) return 11;
  if (t < P.door0) return 2;
  if (t < P.door1) return 7;
  if (t > P.door2a && t < P.door2b) return 7;
  return 9;
}

// GLSL twin of classifyZone. Needs: uniform float uP[39];
export const ZONE_GLSL = /* glsl */ `
// n.x must point outwards (callers flip it on the -x side)
int classifyZone(float t, float v, float u, vec3 n) {
  float fw=uP[0], rw=uP[1], wr=uP[2], wv=uP[3], hoodEnd=uP[4], hoodV=uP[5], roof0=uP[6], roof1=uP[7], deck=uP[8];
  float beltA=uP[9], beltT=uP[10], belt2=uP[11], rocker=uP[12], door0=uP[13], door1=uP[14], door2a=uP[15], door2b=uP[16];
  float fbT=uP[17], rbT=uP[18], bumpR=uP[19];
  float aspect=uP[38];
  if (t < uP[20] && v > uP[21] && v < uP[22] && u > uP[23]) return 3;
  if (t > uP[24] && v > uP[25] && v < uP[26] && u > uP[27]) return 12;
  float belt = t < beltT ? beltA : belt2;
  if (u > uP[32] + 0.04 && t > uP[28] && t < uP[29] && v > max(uP[30], belt + 0.01) && v < uP[31]) return 4;
  if (t > uP[33] && v > uP[34]) return 13;
  if (t > uP[35] && v < uP[36] + 0.02 && (n.y > 0.5 || n.x < -0.2 || (n.z > 0.3 && t > 0.9))) return -1;
  float wf = length(vec2((t - fw) * aspect, v - wv)) / (wr * aspect);
  float wb = length(vec2((t - rw) * aspect, v - wv)) / (wr * aspect);
  if ((wf < 1.0 || wb < 1.0) && u > 0.55) return -2;
  if (n.y > 0.5) {
    if (t < hoodEnd) return v < hoodV - 0.12 ? 1 : 0;
    if (u < 0.72 && (t <= roof0 || (t >= roof1 && t <= deck))) return -1;
    if (v > belt) {
      if (t > roof0 && t < roof1) return 6;
      if (t > deck) return 10;
      return -1;
    }
    if (t > deck) return 10;
  }
  if (n.z > 0.45 && t < 0.25) {
    if (v < hoodV) return 1;
    return t < hoodEnd ? 0 : -1;
  }
  if (n.z < -0.45 && t > 0.75) return v < bumpR ? 11 : 10;
  if (v > belt) {
    if (t < hoodEnd - 0.02) return 2;
    if (t < roof1 + 0.05) return 5;
    return 9;
  }
  if (v < rocker) {
    if (t > fw + wr && t < rw - wr) return 8;
    return t < 0.5 ? 1 : 11;
  }
  if (t < fbT) return 1;
  if (t > rbT && v < bumpR) return 11;
  if (t < door0) return 2;
  if (t < door1) return 7;
  if (t > door2a && t < door2b) return 7;
  return 9;
}
`;
