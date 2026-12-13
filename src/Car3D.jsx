// Car3D.jsx
// PPF panel picker on a real car model (one CC0 GLB per body type, see
// carZones.js). Tap a panel and a film spreads out from your finger, lifts at
// its wet edge and settles onto the paint. The film takes the chosen finish:
// gloss, matte, satin (frost) or a colour. Panels map via panels.mesh_id.
//
// Props:
//   bodyType       : sedan | suv | large_suv | pickup | coupe | hatchback | van
//   selectedPanels : mesh ids currently selected
//   onToggle(id)   : called with a mesh id when a surface is tapped
//   availableIds   : mesh ids that can be picked (null = all)
//   labels         : optional { meshId: "Hood" } names for the hover label
//   finish         : gloss | matte | satin | colour
//   filmColor      : hex, used when finish is colour
//   paint          : hex body paint colour

import { useRef, useEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MESH_LABELS, BODY_TYPES, normalizeBodyType } from "./shopLogic";
import { ZONES, CAR_FILES, ZONE_GLSL, zoneParams, packParams, classifyZone } from "./carZones";

const LENGTH = 4.6; // scene units (metres) the model is scaled to
const NZ = ZONES.length;

const FINISHES = {
  gloss: { roughness: 0.04, clearcoat: 1, coatRough: 0.02, opacity: 0.94, lift: 1.0, tint: 0.0 },
  matte: { roughness: 0.62, clearcoat: 0, coatRough: 1, opacity: 0.97, lift: 0.9, tint: 0.0 },
  satin: { roughness: 0.34, clearcoat: 0.25, coatRough: 0.5, opacity: 0.95, lift: 0.9, tint: 0.0 },
  colour: { roughness: 0.18, clearcoat: 1, coatRough: 0.05, opacity: 0.98, lift: 1.0, tint: 1.0 },
};

function cssAccent() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  try { return new THREE.Color(v || "#4f8cff"); } catch { return new THREE.Color("#4f8cff"); }
}

// Dark studio with overhead LED bars, as in a PPF bay; the paint reflects them.
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050506);
  const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 6.3) });
  const softMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.55, 1.7) });
  const bar = new THREE.BoxGeometry(0.16, 0.05, 9);
  [-2.4, -0.8, 0.8, 2.4].forEach((x) => { const m = new THREE.Mesh(bar, barMat); m.position.set(x, 4.2, 0); env.add(m); });
  const side = new THREE.BoxGeometry(0.05, 0.5, 8);
  [[-4.5, 1.2], [4.5, 1.2], [-4.5, 2.6], [4.5, 2.6]].forEach(([x, y]) => { const m = new THREE.Mesh(side, softMat); m.position.set(x, y, 0); env.add(m); });
  const front = new THREE.BoxGeometry(6, 0.4, 0.05);
  [-5, 5].forEach((z) => { const m = new THREE.Mesh(front, softMat); m.position.set(0, 2, z); env.add(m); });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x0c0c0e }));
  floor.rotation.x = -Math.PI / 2;
  env.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  bar.dispose(); side.dispose(); front.dispose();
  return tex;
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, "rgba(0,0,0,0.9)");
  grd.addColorStop(0.55, "rgba(0,0,0,0.5)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const gltfCache = new Map();
function loadCar(type) {
  if (!gltfCache.has(type)) {
    gltfCache.set(type, new GLTFLoader().loadAsync(CAR_FILES[type] || CAR_FILES.sedan).catch((e) => { gltfCache.delete(type); throw e; }));
  }
  return gltfCache.get(type);
}

// Shared shader pieces: object-space position/normal, zone, paint recolour.
const COMMON = /* glsl */ `
uniform float uP[39];
uniform vec3 uMin;
uniform vec3 uSize;
uniform vec3 uPaint;
uniform float uRecolor;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vUv0;
${ZONE_GLSL}
vec3 outN(vec3 p, vec3 n) { return vec3(n.x * sign(p.x - (uMin.x + uSize.x * 0.5) + 1e-6), n.y, n.z); }
vec3 tvu(vec3 p) {
  return vec3((uMin.z + uSize.z - p.z) / uSize.z, (p.y - uMin.y) / uSize.y, abs(p.x - (uMin.x + uSize.x * 0.5)) / (uSize.x * 0.5));
}
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// Light, unsaturated texels are paint on these white/silver models.
float paintMask(vec3 c) {
  float l = lum(c);
  float s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  return smoothstep(0.20, 0.40, l) * (1.0 - smoothstep(0.12, 0.26, s));
}
vec3 repaint(vec3 c, int zone) {
  if (zone == -2 || zone == 3 || zone == 12) return c;
  float m = paintMask(c) * uRecolor;
  vec3 shade = uPaint * clamp(lum(c) / 0.55, 0.0, 1.3);
  return mix(c, shade, m);
}
`;

const VERT_COMMON = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vUv0;
`;

export default function Car3D({
  bodyType = "sedan", selectedPanels = [], onToggle, availableIds = null, labels = null,
  finish = "gloss", filmColor = "#1fb6ff", paint = "#e9e9ea", homeYaw = null,
}) {
  const mountRef = useRef(null);
  const apiRef = useRef({});
  const onToggleRef = useRef(onToggle);
  const selectedRef = useRef(selectedPanels);
  const labelsRef = useRef(labels);
  const lookRef = useRef({ finish, filmColor, paint });
  const [hover, setHover] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => { onToggleRef.current = onToggle; }, [onToggle]);
  useEffect(() => { labelsRef.current = labels; }, [labels]);

  const type = normalizeBodyType(bodyType);
  const availKey = availableIds ? availableIds.join(",") : "*";

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    const isCoarse = window.matchMedia?.("(pointer: coarse)").matches;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const sizeFor = () => {
      const w = mount.clientWidth || 600;
      return { w, h: Math.round(Math.max(280, Math.min(480, w * (w < 640 ? 0.86 : 0.6)))) };
    };
    let { w: width, h: height } = sizeFor();
    mount.style.height = height + "px";

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.75 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);
    const el = renderer.domElement;

    const scene = new THREE.Scene();
    scene.environment = studioEnvironment(renderer);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(-3, 6, -4);
    const fill = new THREE.DirectionalLight(0xc8d4ff, 0.5);
    fill.position.set(5, 2, 3);
    scene.add(key, fill, new THREE.HemisphereLight(0x9fb0c8, 0x050505, 0.3));

    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 100);
    const pivot = new THREE.Group();
    scene.add(pivot);
    const accent = cssAccent();
    const avail = availableIds ? new Set(availableIds) : null;

    // Per-zone animation state
    const zoneAnim = Array.from({ length: NZ }, () => ({ r: 0, rMax: 1, a: 0, aT: 0, t: 1, dur: 1, origin: new THREE.Vector3() }));
    const uOrigin = Array.from({ length: NZ }, () => new THREE.Vector3());
    const uRad = new Float32Array(NZ);
    const uAlpha = new Float32Array(NZ);
    const shared = {
      uP: { value: new Array(39).fill(0) }, uMin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) },
      uPaint: { value: new THREE.Color(lookRef.current.paint) }, uRecolor: { value: 1 },
      uOrigin: { value: uOrigin }, uRad: { value: uRad }, uAlpha: { value: uAlpha },
      uHover: { value: -1 }, uTime: { value: 0 }, uLift: { value: 1 },
      uFilm: { value: new THREE.Color(lookRef.current.filmColor) }, uTint: { value: 0 },
      uAccent: { value: accent.clone() }, uHolo: { value: 1 }, uDebug: { value: window.__zoneDebug ? 1 : 0 },
    };

    const state = { P: null, size: new THREE.Vector3(1, 1.5, LENGTH), centroids: [], samples: [], baseMat: null, filmMat: null, mesh: null, film: null, albedo: null };
    let shadowTex = null;
    const HOME_YAW = homeYaw ?? 0.72; // front three-quarter (models face +Z)
    const view = { yaw: HOME_YAW, pitch: 0.18, dist: 10 };
    const target = new THREE.Vector3(0, 0.6, 0);
    let baseDist = 10;
    let intro = null;

    const fitDist = () => {
      const v = THREE.MathUtils.degToRad(camera.fov) / 2;
      const hTan = Math.tan(v) * (width / height);
      const half = LENGTH * 0.5 * 1.04;
      return Math.max(half / hTan, (state.size.y * 0.95) / Math.tan(v)) + LENGTH * 0.3;
    };
    const placeCamera = () => {
      const cp = Math.cos(view.pitch);
      camera.position.set(target.x + Math.sin(view.yaw) * cp * view.dist, target.y + Math.sin(view.pitch) * view.dist, target.z + Math.cos(view.yaw) * cp * view.dist);
      camera.lookAt(target);
    };

    const applyLook = () => {
      const { finish: f, filmColor: fc, paint: pc } = lookRef.current;
      const F = FINISHES[f] || FINISHES.gloss;
      shared.uPaint.value.set(pc);
      shared.uFilm.value.set(fc);
      shared.uTint.value = F.tint;
      shared.uLift.value = F.lift;
      if (state.filmMat) {
        state.filmMat.roughness = F.roughness;
        state.filmMat.clearcoat = F.clearcoat;
        state.filmMat.clearcoatRoughness = F.coatRough;
        state.filmMat.opacity = F.opacity;
      }
    };

    // ── Selection → per-zone targets ──
    let lastTap = null; // { zone, point }
    let turn = null; // camera swing toward a panel picked from the list
    const syncTargets = (instant) => {
      const sel = new Set(selectedRef.current);
      const added = [];
      ZONES.forEach((id, i) => {
        const z = zoneAnim[i];
        const on = sel.has(id);
        if (on && z.aT === 0) {
          // newly selected: spread from the tap point, or the panel's middle
          const from = lastTap && lastTap.zone === i ? lastTap.point : state.centroids[i] || new THREE.Vector3();
          z.origin.copy(from);
          z.rMax = reach(state.samples[i], from) + 0.32;
          z.dur = (0.6 + z.rMax * 1.1) * (window.__filmSlow || 1);
          z.t = instant || reduceMotion ? 1 : 0;
          z.aT = 1; z.a = 1;
          z.r = z.t >= 1 ? z.rMax : 0;
          if (!(lastTap && lastTap.zone === i)) added.push(i);
        } else if (!on && z.aT === 1) {
          z.aT = 0;
          z.t = instant || reduceMotion ? 1 : 0;
          z.peelFrom = z.r;
          if (z.t >= 1) { z.r = 0; z.a = 0; }
        }
      });
      // One panel added from the list: swing round so the film is seen going on
      if (!instant && !reduceMotion && added.length === 1 && state.centroids && state.center && (!intro || intro.done)) {
        const c = state.centroids[added[0]];
        const dz = c.z - state.center.z, top = c.y - state.center.y;
        const wrap = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        const cur = wrap(view.yaw);
        let goal = null;
        if (Math.abs(dz) > 0.3) {
          // front or rear panel: three-quarter on the side the camera is already on
          const end = dz > 0 ? 0 : Math.PI;
          goal = end + (wrap(cur - end) >= 0 ? 0.62 : -0.62);
        } else if (top < 0.3) {
          // side panel: nearest side, a little toward the front
          goal = cur >= 0 ? Math.PI / 2 - 0.3 : -Math.PI / 2 + 0.3;
        }
        if (goal !== null) {
          const d = wrap(goal - view.yaw);
          if (Math.abs(d) > 0.12) {
            turn = { from: view.yaw, to: view.yaw + d, t0: performance.now(), dur: 520 + Math.abs(d) * 160 };
            idleSpin = false;
          }
        }
      }
      lastTap = null;
    };
    const stepZones = (dt) => {
      let moving = false;
      zoneAnim.forEach((z, i) => {
        if (z.t < 1) {
          if (z.aT === 1) {
            z.t = Math.min(1, z.t + dt / z.dur);
            // quick off the finger, then eases out as it reaches the panel's edges
            z.r = z.rMax * (1 - Math.pow(1 - z.t, 2.4));
          } else {
            z.t = Math.min(1, z.t + dt / 0.45);
            // peel back towards where it started, then fade
            z.r = z.peelFrom * (1 - z.t * z.t);
            z.a = 1 - Math.max(0, (z.t - 0.6) / 0.4);
          }
          moving = true;
        }
        uOrigin[i].copy(z.origin);
        uRad[i] = z.r;
        uAlpha[i] = z.a;
      });
      return moving;
    };

    // ── Render loop (on demand) ──
    let raf = 0, running = false, visible = true, last = performance.now();
    let dragging = false, moved = false, px = 0, py = 0, vyaw = 0;
    let idleSpin = !reduceMotion;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let active = false;
      if (intro && !intro.done) {
        const t = Math.min(1, (now - intro.t0) / intro.dur);
        const e = 1 - Math.pow(1 - t, 4);
        view.yaw = lerpN(intro.from.yaw, HOME_YAW, e);
        view.dist = lerpN(intro.from.dist, baseDist, e);
        view.pitch = lerpN(intro.from.pitch, 0.18, e);
        if (t < 1) active = true; else intro.done = true;
      }
      if (turn && !dragging) {
        const t = Math.min(1, (now - turn.t0) / turn.dur);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        view.yaw = lerpN(turn.from, turn.to, e);
        active = true;
        if (t >= 1) turn = null;
      }
      if (idleSpin && !dragging && !turn && (!intro || intro.done) && state.mesh) { view.yaw += 0.0014; active = true; }
      if (!dragging && Math.abs(vyaw) > 0.0003) { view.yaw += vyaw; vyaw *= 0.93; active = true; }
      if (dragging) active = true;
      if (stepZones(dt)) active = true;
      if (shared.uHolo.value > 0 && state.mesh && !reduceMotion) active = true; // hologram scanlines keep moving
      shared.uTime.value = now / 1000;
      placeCamera();
      renderer.render(scene, camera);
      if (active && visible && !document.hidden) raf = requestAnimationFrame(tick);
      else running = false;
    };
    const kick = () => { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); } };

    // ── Build the car once the model arrives ──
    loadCar(type).then((gltf) => {
      if (disposed) return;
      let src = null;
      gltf.scene.traverse((o) => { if (!src && o.isMesh) src = o; });
      if (!src) throw new Error("no mesh");
      const geo = src.geometry; // shared with the cache: never disposed here
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const size = bb.getSize(new THREE.Vector3());
      const P = zoneParams(type);
      P.aspect = size.z / size.y;
      state.P = P;
      shared.uP.value = packParams(P);
      shared.uMin.value.copy(bb.min);
      shared.uSize.value.copy(size);
      const scale = LENGTH / size.z;
      state.size.set(size.x * scale, size.y * scale, LENGTH);
      state.center = bb.getCenter(new THREE.Vector3()); // local space, same axes as the centroids

      const srcMat = src.material;
      const albedo = srcMat.map;
      state.albedo = sampler(albedo);

      // Body: original textures, paint recoloured, clear coat on paint only
      const baseMat = new THREE.MeshPhysicalMaterial({
        map: albedo, normalMap: srcMat.normalMap, roughnessMap: srcMat.roughnessMap, metalnessMap: srcMat.metalnessMap,
        roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.14, envMapIntensity: 1.15,
        normalScale: new THREE.Vector2(0.45, 0.45),
      });
      baseMat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, shared);
        sh.vertexShader = VERT_COMMON + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position; vObjN = normal; vUv0 = uv;");
        sh.fragmentShader = COMMON + `
          float gPaint; int gZone; float gAlb;
          uniform vec3 uOrigin[${NZ}]; uniform float uRad[${NZ}]; uniform float uAlpha[${NZ}];
          uniform int uHover; uniform float uTime; uniform vec3 uAccent; uniform float uHolo;
        ` + sh.fragmentShader
          .replace("#include <map_fragment>", `#include <map_fragment>
            gAlb = lum(diffuseColor.rgb);
            vec3 q = tvu(vObj); gZone = classifyZone(q.x, q.y, q.z, outN(vObj, normalize(vObjN)));
            gPaint = gZone == -2 ? 0.0 : paintMask(diffuseColor.rgb);
            diffuseColor.rgb = repaint(diffuseColor.rgb, gZone);`)
          .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
            roughnessFactor = mix(roughnessFactor, 0.38, gPaint);`)
          .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
            metalnessFactor = mix(metalnessFactor, 0.12, gPaint);`)
          .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
            #ifdef USE_CLEARCOAT
            material.clearcoat *= gPaint;
            #endif`)
          .replace("#include <opaque_fragment>", `#include <opaque_fragment>
            // Hologram: the car is a glowing blueprint until film lands on a panel,
            // then that panel materialises as real paint under the film.
            if (uHolo > 0.0) {
              float cov = 0.0;
              if (gZone >= 0) {
                float e = uRad[gZone] - distance(vObj, uOrigin[gZone]);
                cov = smoothstep(-0.004, 0.012, e) * uAlpha[gZone];
              }
              vec3 hq = tvu(vObj);
              vec3 Nv = normalize(normal);
              float fres = pow(1.0 - clamp(abs(dot(Nv, normalize(vViewPosition))), 0.0, 1.0), 3.0);
              float zf = float(gZone);
              float cut = clamp((abs(dFdx(zf)) + abs(dFdy(zf))) * 3.0, 0.0, 1.0);
              float detail = clamp(abs(dFdx(gAlb)) + abs(dFdy(gAlb)), 0.0, 1.0) * 6.0;
              float scan = 0.88 + 0.12 * smoothstep(0.3, 1.0, sin(gl_FragCoord.y * 1.4 - uTime * 5.0));
              float sweep = smoothstep(0.06, 0.0, abs(fract(hq.y * 0.6 - uTime * 0.22) - 0.5) - 0.44);
              bool panel = gZone >= 0;
              float hov = (uHover == gZone && panel) ? 1.0 : 0.0;
              float body = panel ? 0.035 : (gZone == -2 ? 0.02 : 0.012);
              vec3 holo = uAccent * (body + fres * (panel ? 0.5 : 0.25) + cut * 1.1 + detail * 0.45 + sweep * 0.18 + hov * 0.22);
              holo *= scan;
              holo += vec3(gAlb) * 0.035; // faint trace of the real surface
              gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, holo, uHolo), gl_FragColor.rgb, cov);
            }`);
      };

      // Film: same surface, drawn on top, alive only where a zone is covered
      const filmMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, map: albedo, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8,
        normalMap: srcMat.normalMap, normalScale: new THREE.Vector2(0.2, 0.2),
      });
      filmMat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, shared);
        sh.vertexShader = VERT_COMMON + `
          uniform float uP[39]; uniform vec3 uMin; uniform vec3 uSize;
          uniform vec3 uOrigin[${NZ}]; uniform float uRad[${NZ}]; uniform float uLift;
          ${ZONE_GLSL}
          vec3 tvu(vec3 p) { return vec3((uMin.z + uSize.z - p.z) / uSize.z, (p.y - uMin.y) / uSize.y, abs(p.x - (uMin.x + uSize.x * 0.5)) / (uSize.x * 0.5)); }
          vec3 outN(vec3 p, vec3 n) { return vec3(n.x * sign(p.x - (uMin.x + uSize.x * 0.5) + 1e-6), n.y, n.z); }
        ` + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
            vObj = position; vObjN = normal; vUv0 = uv;
            {
              vec3 q = tvu(position);
              int z = classifyZone(q.x, q.y, q.z, outN(position, normalize(normal)));
              float lift = 0.0015;
              if (z >= 0) {
                float edge = uRad[z] - distance(position, uOrigin[z]);
                // the wet edge stands proud of the paint, then lays down
                lift += uLift * 0.010 * (1.0 - smoothstep(0.0, 0.16, edge)) * step(0.0, edge);
              }
              transformed += normal * lift;
            }`);
        sh.fragmentShader = COMMON + `
          uniform vec3 uOrigin[${NZ}]; uniform float uRad[${NZ}]; uniform float uAlpha[${NZ}];
          uniform int uHover; uniform float uTime; uniform vec3 uFilm; uniform float uTint; uniform vec3 uAccent; uniform float uDebug;
          float gEdge; float gA; int gZone2;
          vec3 zoneColor(int z) {
            vec3 c[14] = vec3[14](vec3(1.,.2,.2), vec3(1.,.6,0.), vec3(1.,1.,.2), vec3(1.,1.,1.), vec3(1.,0.,1.), vec3(.5,.5,.5), vec3(.2,.4,1.), vec3(.1,.9,.3), vec3(.5,.25,0.), vec3(0.,.9,.9), vec3(.6,.2,1.), vec3(.1,.3,.1), vec3(.9,0.,.3), vec3(0.,0.,.4));
            return c[z];
          }
        ` + sh.fragmentShader
          .replace("#include <map_fragment>", `#include <map_fragment>
            {
              vec3 q = tvu(vObj);
              int z = classifyZone(q.x, q.y, q.z, outN(vObj, normalize(vObjN)));
              gZone2 = z;
              gEdge = -1.0; gA = 0.0;
              if (z < 0) discard;
              if (uDebug > 0.5) {
                diffuseColor = vec4(zoneColor(z), 0.85);
              } else {
                vec3 alb = diffuseColor.rgb;
                bool lights = (z == 3 || z == 12);
                // glass, tyres, trim: film never lands there
                // a blurred mip: big dark areas (glass) stay dark, thin shut lines do not
                #ifdef USE_MAP
                float gl = lum(texture2D(map, vMapUv, 2.5).rgb);
                #else
                float gl = lum(alb);
                #endif
                // glass only lives above the belt line (and in the windscreen / rear screen)
                vec3 qg = tvu(vObj);
                float beltG = qg.x < uP[10] ? uP[9] : uP[11];
                bool glassy = qg.y > beltG - 0.03 || (normalize(vObjN).y > 0.5 && qg.y > uP[5] - 0.05);
                if (!lights && glassy && gl < 0.18) discard;
                gEdge = uRad[z] - distance(vObj, uOrigin[z]);
                gA = uAlpha[z];
                float hov = (uHover == z) ? 1.0 : 0.0;
                if (gEdge < 0.0 && hov < 0.5) discard;
                if (gA < 0.004 && hov < 0.5) discard;
                vec3 base = repaint(alb, z);
                if (lights) base = alb * 1.05;
                vec3 col = mix(base * 1.02, uFilm * clamp(lum(alb) / 0.8, 0.25, 1.2), uTint * (lights ? 0.15 : 1.0));
                col = mix(col, uAccent * max(lum(col), 0.07) * 1.6, 0.08 * (1.0 - uTint));
                float cover = step(0.0, gEdge);
                // milky while wet, clear once it has dried down
                float wet = cover * (1.0 - smoothstep(0.02, 0.22, gEdge));
                col = mix(col, vec3(1.0), wet * 0.22);
                float a = cover * gA * opacity;
                if (cover < 0.5) { col = mix(base, uAccent, 0.35); a = 0.25 * hov; }
                diffuseColor = vec4(col, a);
              }
            }`)
          .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
            // headlight and taillight film is always optically clear
            if (gZone2 == 3 || gZone2 == 12) roughnessFactor = 0.04;`)
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            if (uDebug < 0.5) {
              // bright squeegee line at the spreading edge
              float band = (1.0 - smoothstep(0.0, 0.035, abs(gEdge))) * step(-0.035, gEdge) * gA * step(gEdge, 2.9);
              totalEmissiveRadiance += mix(vec3(1.0), uAccent, 0.45) * band * 1.4;
            }`)
          .replace("#include <opaque_fragment>", `
            if (uDebug < 0.5) {
              // accent rim so covered panels read as selected from any angle
              float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
              outgoingLight += uAccent * fres * 0.28 * diffuseColor.a;
              // cut line where the panel ends (zone id changes between pixels)
              float zf = float(gZone2);
              float cut = clamp((abs(dFdx(zf)) + abs(dFdy(zf))) * 4.0, 0.0, 1.0);
              outgoingLight = mix(outgoingLight, uAccent * 1.2, cut * 0.55 * diffuseColor.a);
            }
            #include <opaque_fragment>`);
      };

      const mesh = new THREE.Mesh(geo, baseMat);
      const film = new THREE.Mesh(geo, filmMat);
      film.renderOrder = 2;
      const car = new THREE.Group();
      car.add(mesh, film);
      car.scale.setScalar(scale);
      car.position.set(-(bb.min.x + size.x / 2) * scale, -bb.min.y * scale, -(bb.min.z + size.z / 2) * scale);
      pivot.add(car);
      Object.assign(state, { mesh, film, baseMat, filmMat });

      shadowTex = shadowTexture();
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(state.size.x * 2.6, LENGTH * 1.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.003;
      pivot.add(shadow);

      ({ centroids: state.centroids, samples: state.samples } = zoneSamples(geo, P, bb, size));
      target.set(0, state.size.y * 0.42, 0);
      baseDist = fitDist();
      view.dist = baseDist;
      intro = reduceMotion ? null : { t0: performance.now(), from: { yaw: HOME_YAW + 0.95, dist: baseDist * 1.25, pitch: 0.08 }, dur: 1500 };
      if (intro) Object.assign(view, intro.from);
      applyLook();
      syncTargets(true);
      setLoading(false);
      kick();
    }).catch(() => { if (!disposed) { setFailed(true); setLoading(false); } });

    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); }, { threshold: 0.05 })
      : null;
    io?.observe(mount);
    const onVis = () => { if (!document.hidden) kick(); };
    document.addEventListener("visibilitychange", onVis);

    apiRef.current.refresh = () => { if (state.mesh) syncTargets(false); kick(); };
    apiRef.current.look = () => { applyLook(); kick(); };
    apiRef.current.debug = (on) => { shared.uDebug.value = on ? 1 : 0; kick(); };
    if (import.meta.env.DEV) { window.__car3d = apiRef.current; window.__car3dState = { state, shared, kick: () => kick(), scene, view, getTurn: () => turn }; }

    // ── Picking ──
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (e) => {
      if (!state.mesh) return null;
      const rect = el.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(state.mesh, false)[0];
      if (!hit) return null;
      const local = state.mesh.worldToLocal(hit.point.clone());
      const n = hit.face.normal;
      const { t, v, u } = toTVU(local, shared.uMin.value, shared.uSize.value);
      const cx = shared.uMin.value.x + shared.uSize.value.x / 2;
      const zi = classifyZone(t, v, u, n.x * Math.sign(local.x - cx + 1e-6), n.y, n.z, state.P);
      if (zi < 0) return null;
      const beltJ = t < state.P.beltT ? state.P.belt : state.P.belt2;
      const glassy = v > beltJ - 0.03 || (n.y > 0.5 && v > state.P.hoodV - 0.05);
      if (zi !== 3 && zi !== 12 && glassy && hit.uv && state.albedo && state.albedo(hit.uv) < 0.18) return null;
      const id = ZONES[zi];
      if (avail && !avail.has(id)) return null;
      return { id, zi, point: local };
    };
    const nameOf = (zone) => labelsRef.current?.[zone] || MESH_LABELS[zone] || zone;

    el.style.cursor = "grab";
    el.style.touchAction = "pan-y";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "3D car. Drag to rotate, tap a panel to add or remove film. The panel list below does the same.");

    let hovered = null;
    const setHovered = (h) => {
      hovered = h;
      shared.uHover.value = h ? h.zi : -1;
      el.style.cursor = h ? "pointer" : "grab";
      setHover(h ? { name: nameOf(h.id), on: selectedRef.current.includes(h.id) } : null);
      kick();
    };
    const onDown = (e) => {
      dragging = true; moved = false; idleSpin = false; turn = null;
      if (intro && !intro.done) intro.done = true;
      px = e.clientX; py = e.clientY; vyaw = 0;
      el.style.cursor = "grabbing";
      kick();
    };
    const onMove = (e) => {
      if (!dragging) {
        if (isCoarse || e.target !== el) return;
        const h = pick(e);
        if ((h?.id || null) !== (hovered?.id || null)) setHovered(h);
        return;
      }
      const dx = e.clientX - px, dy = e.clientY - py;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      view.yaw -= dx * 0.008;
      vyaw = -dx * 0.004;
      if (!isCoarse) view.pitch = Math.max(0.02, Math.min(0.75, view.pitch + dy * 0.005));
      px = e.clientX; py = e.clientY;
    };
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      el.style.cursor = hovered ? "pointer" : "grab";
      kick();
    };
    const onUp = (e) => {
      const was = dragging;
      endDrag();
      if (!was || moved) return;
      const h = pick(e);
      if (!h) return;
      const on = !selectedRef.current.includes(h.id);
      lastTap = { zone: h.zi, point: h.point };
      setHover({ name: nameOf(h.id), on, tapped: true });
      onToggleRef.current?.(h.id);
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", endDrag);
    const onLeave = () => { if (hovered) setHovered(null); };
    el.addEventListener("pointerleave", onLeave);

    const ro = new ResizeObserver(() => {
      const s = sizeFor();
      if (s.w === width && s.h === height) return;
      width = s.w; height = s.h;
      mount.style.height = height + "px";
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      if (state.mesh) {
        const nd = fitDist();
        view.dist *= nd / baseDist;
        baseDist = nd;
      }
      kick();
    });
    ro.observe(mount);
    kick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", endDrag);
      state.baseMat?.dispose();
      state.filmMat?.dispose();
      shadowTex?.dispose();
      scene.traverse((o) => { if (o.isMesh && o !== state.mesh && o !== state.film) { o.geometry.dispose(); o.material.dispose(); } });
      scene.environment?.dispose();
      renderer.dispose();
      if (mount.contains(el)) mount.removeChild(el);
      apiRef.current = {};
    };
  }, [type, availKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    selectedRef.current = selectedPanels;
    apiRef.current.refresh?.();
  }, [selectedPanels]);

  useEffect(() => {
    lookRef.current = { finish, filmColor, paint };
    apiRef.current.look?.();
  }, [finish, filmColor, paint]);

  const typeLabel = BODY_TYPES.find((b) => b.id === type)?.label || "Car";

  return (
    <div className="car3d relative overflow-hidden rounded-[var(--radius-lg)] border border-white/[0.07] bg-[radial-gradient(120%_80%_at_50%_0%,rgb(var(--accent-rgb)/0.07),transparent_60%),linear-gradient(#0b0c0e,#050506)]">
      <div className="absolute top-3 left-3 right-3 z-10 flex items-start justify-between gap-2 pointer-events-none">
        <span className="text-[11px] font-medium text-white/55 bg-black/40 backdrop-blur px-2.5 py-1 rounded-full border border-white/[0.08]">
          {typeLabel}
        </span>
        {hover && (
          <span key={hover.name + hover.on} className="car3d-label text-[12px] font-medium px-2.5 py-1 rounded-full border backdrop-blur bg-black/55 text-white border-white/15">
            {hover.name}
            <span className={hover.on ? "text-accent" : "text-white/50"}>
              {hover.tapped ? (hover.on ? " · film on" : " · removed") : hover.on ? " · protected" : " · tap to add"}
            </span>
          </span>
        )}
      </div>
      {failed ? (
        <div className="h-[280px] flex items-center justify-center text-sm text-white/50 px-6 text-center">
          3D preview isn't available on this device. Use the panel list below.
        </div>
      ) : (
        <>
          <div ref={mountRef} style={{ width: "100%" }} />
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-[13px] text-white/45 pointer-events-none">
              Loading your {typeLabel.toLowerCase()}…
            </div>
          )}
        </>
      )}
    </div>
  );
}

function lerpN(a, b, t) { return a + (b - a) * t; }

function toTVU(p, min, size) {
  return {
    t: (min.z + size.z - p.z) / size.z,
    v: (p.y - min.y) / size.y,
    u: Math.abs(p.x - (min.x + size.x / 2)) / (size.x / 2),
  };
}

// Per zone: its average position (the spread origin when a panel is picked
// from the list) and a thinned set of its vertices (to time the spread).
function zoneSamples(geo, P, bb, size) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const sums = Array.from({ length: NZ }, () => [new THREE.Vector3(), 0]);
  const pts = Array.from({ length: NZ }, () => []);
  const p = new THREE.Vector3();
  const cx = bb.min.x + size.x / 2;
  for (let i = 0; i < pos.count; i += 2) {
    p.fromBufferAttribute(pos, i);
    const { t, v, u } = toTVU(p, bb.min, size);
    const z = classifyZone(t, v, u, nor.getX(i) * Math.sign(p.x - cx + 1e-6), nor.getY(i), nor.getZ(i), P);
    if (z < 0) continue;
    sums[z][0].add(p); sums[z][1]++;
    if (i % 6 === 0) pts[z].push(p.x, p.y, p.z);
  }
  return {
    centroids: sums.map(([s, n]) => (n ? s.divideScalar(n) : new THREE.Vector3(cx, bb.max.y, (bb.min.z + bb.max.z) / 2))),
    samples: pts.map((a) => new Float32Array(a)),
  };
}

// Distance from the origin to the far edge of a zone.
function reach(samples, o) {
  if (!samples || !samples.length) return 0.8;
  let m = 0;
  for (let i = 0; i < samples.length; i += 3) {
    const dx = samples[i] - o.x, dy = samples[i + 1] - o.y, dz = samples[i + 2] - o.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d > m) m = d;
  }
  return Math.sqrt(m);
}

// Luminance lookup on a small copy of the albedo, to skip glass and tyres.
function sampler(tex) {
  try {
    const img = tex?.image;
    if (!img) return null;
    const S = 256;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data;
    return (uv) => {
      const x = Math.min(S - 1, Math.max(0, Math.floor(uv.x * S)));
      const y = Math.min(S - 1, Math.max(0, Math.floor((tex.flipY ? 1 - uv.y : uv.y) * S)));
      const i = (y * S + x) * 4;
      // the texture is sRGB; the shader compares linear values, so convert
      const lin = (c) => Math.pow(c / 255, 2.2);
      return 0.299 * lin(d[i]) + 0.587 * lin(d[i + 1]) + 0.114 * lin(d[i + 2]);
    };
  } catch {
    return null;
  }
}
