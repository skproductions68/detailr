// Car3D.jsx
// PPF panel picker: a parametric car (src/carModel.js) shown under studio
// light bars. Tap a surface to add or remove film; selected surfaces take the
// studio's accent as a glossy film tint. Panels map via panels.mesh_id.
//
// Props:
//   bodyType       : sedan | suv | large_suv | pickup | coupe | hatchback | van
//   selectedPanels : mesh ids currently selected
//   onToggle(id)   : called with a mesh id when a surface is tapped
//   availableIds   : mesh ids that can be picked (null = all)
//   labels         : optional { meshId: "Hood" } names for the hover label

import { useRef, useEffect, useState } from "react";
import * as THREE from "three";
import { buildCarModel } from "./carModel";
import { MESH_LABELS, BODY_TYPES, normalizeBodyType } from "./shopLogic";

const PAINT = new THREE.Color("#5b626d");
const ZERO = new THREE.Color(0, 0, 0);

function cssAccent() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  try { return new THREE.Color(v || "#4f8cff"); } catch { return new THREE.Color("#4f8cff"); }
}

// Studio environment: dark room with overhead LED bars, as in a PPF bay.
// The paint reflects these bars, which is what makes the clear coat read.
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050506);
  const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5.3) });
  const softMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.65, 1.8) });
  const bar = new THREE.BoxGeometry(0.16, 0.05, 9);
  [-2.4, -0.8, 0.8, 2.4].forEach((x) => {
    const m = new THREE.Mesh(bar, barMat);
    m.position.set(x, 4.2, 0);
    env.add(m);
  });
  const side = new THREE.BoxGeometry(0.05, 0.5, 8);
  [[-4.5, 1.2], [4.5, 1.2], [-4.5, 2.6], [4.5, 2.6]].forEach(([x, y]) => {
    const m = new THREE.Mesh(side, softMat);
    m.position.set(x, y, 0);
    env.add(m);
  });
  const front = new THREE.BoxGeometry(6, 0.4, 0.05);
  [-5, 5].forEach((z) => {
    const m = new THREE.Mesh(front, softMat);
    m.position.set(0, 2, z);
    env.add(m);
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x0c0c0e }));
  floor.rotation.x = -Math.PI / 2;
  env.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  bar.dispose(); side.dispose(); front.dispose();
  return tex;
}

// Soft contact shadow from a radial gradient (cheap on phones).
function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, "rgba(0,0,0,0.85)");
  grd.addColorStop(0.55, "rgba(0,0,0,0.45)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildWheel(r) {
  const group = new THREE.Group();
  const tyreW = 0.235;
  // Tyre: lathe of a rounded rectangle
  const prof = [];
  const inner = r * 0.66, sh = 0.05;
  prof.push(new THREE.Vector2(inner, -tyreW / 2));
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
    prof.push(new THREE.Vector2(r - sh + Math.cos(a) * sh, -tyreW / 2 + sh + Math.sin(a) * sh));
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    prof.push(new THREE.Vector2(r - sh + Math.cos(a) * sh, tyreW / 2 - sh + Math.sin(a) * sh));
  }
  prof.push(new THREE.Vector2(inner, tyreW / 2));
  const tyre = new THREE.Mesh(
    new THREE.LatheGeometry(prof, 48),
    new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.9, metalness: 0 })
  );
  tyre.rotation.z = Math.PI / 2;
  group.add(tyre);

  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.6, roughness: 0.5 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(inner, inner, tyreW * 0.9, 40, 1, true), darkMat);
  barrel.rotation.z = Math.PI / 2;
  group.add(barrel);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(inner * 0.98, inner * 0.98, 0.02, 40), darkMat);
  face.rotation.z = Math.PI / 2;
  face.position.x = tyreW * 0.32;
  group.add(face);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(inner * 0.99, 0.012, 8, 48), rimMat);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = tyreW * 0.42;
  group.add(lip);
  const spoke = new THREE.BoxGeometry(0.03, inner * 0.86, 0.045);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(spoke, rimMat);
    const a = (i / 10) * Math.PI * 2 + (i % 2 ? 0.12 : 0);
    s.position.set(tyreW * 0.4, Math.sin(a) * inner * 0.45, Math.cos(a) * inner * 0.45);
    s.rotation.x = Math.PI / 2 - a;
    group.add(s);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(inner * 0.16, inner * 0.16, 0.04, 24), rimMat);
  cap.rotation.z = Math.PI / 2;
  cap.position.x = tyreW * 0.42;
  group.add(cap);
  return group;
}

export default function Car3D({ bodyType = "sedan", selectedPanels = [], onToggle, availableIds = null, labels = null }) {
  const mountRef = useRef(null);
  const apiRef = useRef({});
  const onToggleRef = useRef(onToggle);
  const selectedRef = useRef(selectedPanels);
  const labelsRef = useRef(labels);
  const [hover, setHover] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { onToggleRef.current = onToggle; }, [onToggle]);
  useEffect(() => { labelsRef.current = labels; }, [labels]);

  const type = normalizeBodyType(bodyType);
  const availKey = availableIds ? availableIds.join(",") : "*";

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const isCoarse = window.matchMedia?.("(pointer: coarse)").matches;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const sizeFor = () => {
      const w = mount.clientWidth || 600;
      return { w, h: Math.round(Math.max(260, Math.min(440, w * (w < 640 ? 0.82 : 0.62)))) };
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
    renderer.toneMappingExposure = 1.2;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environment = studioEnvironment(renderer);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-3, 6, -4);
    const fill = new THREE.DirectionalLight(0xc8d4ff, 0.6);
    fill.position.set(5, 2, 3);
    scene.add(fill);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0x9fb0c8, 0x050505, 0.35));

    const model = buildCarModel(type);
    const accent = cssAccent();
    const car = new THREE.Group();
    const avail = availableIds ? new Set(availableIds) : null;

    // Materials
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x07090c, metalness: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.75, metalness: 0.1, vertexColors: true });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.95, metalness: 0 });
    const zoneMeshes = {}; // meshId -> [{mesh, base, film}]

    const paintFor = (zone) => {
      const isLight = zone === "Headlights" || zone === "Taillights";
      const base = zone === "Headlights" ? new THREE.Color("#c8d2de") : zone === "Taillights" ? new THREE.Color("#5c0b0e") : PAINT.clone();
      const mat = new THREE.MeshPhysicalMaterial({
        color: base.clone(),
        metalness: isLight ? 0.1 : 0.55,
        roughness: isLight ? 0.08 : 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.5,
        vertexColors: true,
        emissive: zone === "Taillights" ? new THREE.Color("#3a0204") : zone === "Headlights" ? new THREE.Color("#3a4250") : ZERO.clone(),
      });
      return { mat, base, baseEmissive: mat.emissive.clone() };
    };

    Object.entries(model.zones).forEach(([zone, geo]) => {
      if (zone === "glass") { car.add(new THREE.Mesh(geo, glassMat)); return; }
      if (zone === "trim") { car.add(new THREE.Mesh(geo, trimMat)); return; }
      if (zone === "bed") { car.add(new THREE.Mesh(geo, bedMat)); return; }
      const { mat, base, baseEmissive } = paintFor(zone);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.zone = zone;
      mesh.userData.pickable = !avail || avail.has(zone);
      car.add(mesh);
      (zoneMeshes[zone] = zoneMeshes[zone] || []).push({ mesh, base, baseEmissive });
    });

    // Mirrors
    const mirrorGeo = new THREE.SphereGeometry(1, 20, 14);
    [-1, 1].forEach((sx) => {
      const { mat, base, baseEmissive } = paintFor("Side Mirrors");
      const cap = new THREE.Mesh(mirrorGeo, mat);
      cap.scale.set(0.11, 0.075, 0.06);
      cap.position.set(sx * (model.mirror.x + 0.05), model.mirror.y, model.mirror.z);
      cap.userData.zone = "Side Mirrors";
      cap.userData.pickable = !avail || avail.has("Side Mirrors");
      car.add(cap);
      (zoneMeshes["Side Mirrors"] = zoneMeshes["Side Mirrors"] || []).push({ mesh: cap, base, baseEmissive });
    });

    // Spoiler
    if (model.spoiler) {
      const { mat, base, baseEmissive } = paintFor("Spoiler");
      const wing = new THREE.Mesh(new THREE.BoxGeometry(model.spoiler.w * 2, 0.025, 0.2), mat);
      wing.position.set(0, model.spoiler.y, model.spoiler.z);
      wing.userData.zone = "Spoiler";
      wing.userData.pickable = !avail || avail.has("Spoiler");
      car.add(wing);
      (zoneMeshes.Spoiler = []).push({ mesh: wing, base, baseEmissive });
    }

    // Wheels
    model.wheels.forEach((w) => {
      [-1, 1].forEach((sx) => {
        const wheel = buildWheel(w.r);
        wheel.position.set(sx * w.x, w.r, w.z);
        if (sx < 0) wheel.rotation.y = Math.PI;
        car.add(wheel);
      });
    });

    // Contact shadow + floor glow
    const shadowTex = shadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(model.spec.W * 2.9, model.length * 1.25),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    car.add(shadow);

    const pivot = new THREE.Group();
    pivot.add(car);
    scene.add(pivot);

    // Camera framed to the body
    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 100);
    const target = new THREE.Vector3(0, model.height * 0.42, 0);
    // Fit the whole car in frame at any aspect ratio (the 3/4 view spans ~0.9 of its length)
    const fitDist = () => {
      const v = THREE.MathUtils.degToRad(camera.fov) / 2;
      const hTan = Math.tan(v) * (width / height);
      const half = model.length * 0.5 * 1.08;
      return Math.max(half / hTan, (model.height * 0.9) / Math.tan(v)) + model.length * 0.35;
    };
    let baseDist = fitDist();
    const HOME_YAW = Math.PI - 0.68;
    const view = { yaw: HOME_YAW, pitch: 0.2, dist: baseDist };
    const placeCamera = () => {
      const cp = Math.cos(view.pitch);
      camera.position.set(
        target.x + Math.sin(view.yaw) * cp * view.dist,
        target.y + Math.sin(view.pitch) * view.dist,
        target.z + Math.cos(view.yaw) * cp * view.dist
      );
      camera.lookAt(target);
    };
    // Intro: swing in from a side view, unless motion is reduced
    const intro = reduceMotion ? null : { t0: performance.now(), from: { yaw: Math.PI / 2 + 0.05, dist: baseDist * 1.25, pitch: 0.1 }, dur: 1400 };
    if (intro) Object.assign(view, intro.from);
    placeCamera();

    // ── Selection / hover state, eased per frame ──
    let hovered = null;
    const targets = () => {
      const sel = new Set(selectedRef.current);
      Object.entries(zoneMeshes).forEach(([zone, list]) => {
        list.forEach((z) => {
          const on = sel.has(zone);
          const isHover = hovered === zone && z.mesh.userData.pickable;
          z.targetColor = on ? z.base.clone().lerp(accent, zone === "Headlights" || zone === "Taillights" ? 0.45 : 0.62) : z.base.clone();
          if (!on && !z.mesh.userData.pickable) z.targetColor.multiplyScalar(0.7);
          z.targetEmissive = on ? accent.clone().multiplyScalar(0.16).add(z.baseEmissive) : z.baseEmissive.clone();
          if (isHover) z.targetEmissive.add(new THREE.Color(0.05, 0.05, 0.055));
          z.targetCoat = on ? 0.0 : 0.06;
        });
      });
    };
    const stepMaterials = (k) => {
      let moving = false;
      Object.values(zoneMeshes).forEach((list) => list.forEach((z) => {
        const m = z.mesh.material;
        if (!z.targetColor) return;
        m.color.lerp(z.targetColor, k);
        m.emissive.lerp(z.targetEmissive, k);
        m.clearcoatRoughness += (z.targetCoat - m.clearcoatRoughness) * k;
        if (Math.abs(m.color.r - z.targetColor.r) + Math.abs(m.color.g - z.targetColor.g) + Math.abs(m.color.b - z.targetColor.b) > 0.002) moving = true;
      }));
      return moving;
    };

    // ── Render loop (on demand) ──
    let raf = 0, running = false, visible = true;
    let dragging = false, moved = false, px = 0, py = 0, vyaw = 0;
    let idleSpin = !reduceMotion;
    const tick = (now) => {
      let active = false;
      if (intro) {
        const t = Math.min(1, (now - intro.t0) / intro.dur);
        const e = 1 - Math.pow(1 - t, 4);
        view.yaw = lerpN(intro.from.yaw, HOME_YAW, e);
        view.dist = lerpN(intro.from.dist, baseDist, e);
        view.pitch = lerpN(intro.from.pitch, 0.2, e);
        if (t < 1) active = true; else intro.done = true;
      }
      if (intro?.done) { apiRef.current.intro = null; }
      if (idleSpin && !dragging && (!intro || intro.done)) { view.yaw += 0.0016; active = true; }
      if (!dragging && Math.abs(vyaw) > 0.0003) { view.yaw += vyaw; vyaw *= 0.93; active = true; }
      if (dragging) active = true;
      if (stepMaterials(reduceMotion ? 1 : 0.2)) active = true;
      placeCamera();
      renderer.render(scene, camera);
      if (active && visible && !document.hidden) raf = requestAnimationFrame(tick);
      else running = false;
    };
    const kick = () => { if (!running) { running = true; raf = requestAnimationFrame(tick); } };

    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); }, { threshold: 0.05 })
      : null;
    io?.observe(mount);
    const onVis = () => { if (!document.hidden) kick(); };
    document.addEventListener("visibilitychange", onVis);

    apiRef.current.refresh = () => { targets(); kick(); };
    targets();
    // Start already in the right colours (no fade on first paint)
    stepMaterials(1);
    kick();

    // ── Picking ──
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pickables = [];
    car.traverse((o) => { if (o.isMesh) pickables.push(o); });
    const pick = (e) => {
      const rect = el.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(pickables, false)[0];
      const zone = hit?.object.userData.zone;
      return zone && hit.object.userData.pickable ? zone : null;
    };
    const nameOf = (zone) => labelsRef.current?.[zone] || MESH_LABELS[zone] || zone;

    const el = renderer.domElement;
    el.style.cursor = "grab";
    el.style.touchAction = "pan-y";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "3D car. Drag to rotate, tap a panel to add or remove film. The panel list below does the same.");

    const onDown = (e) => {
      dragging = true; moved = false; idleSpin = false;
      if (intro && !intro.done) { intro.done = true; }
      px = e.clientX; py = e.clientY; vyaw = 0;
      el.style.cursor = "grabbing";
      kick();
    };
    const onMove = (e) => {
      if (!dragging) {
        if (isCoarse || e.target !== el) return;
        const z = pick(e);
        if (z !== hovered) {
          hovered = z;
          el.style.cursor = z ? "pointer" : "grab";
          setHover(z ? { name: nameOf(z), on: selectedRef.current.includes(z) } : null);
          targets(); kick();
        }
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
      const z = pick(e);
      if (!z) return;
      const on = !selectedRef.current.includes(z);
      setHover({ name: nameOf(z), on, tapped: true });
      onToggleRef.current?.(z);
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", endDrag);
    const onLeave = () => { if (hovered) { hovered = null; setHover(null); targets(); kick(); } };
    el.addEventListener("pointerleave", onLeave);

    const ro = new ResizeObserver(() => {
      const s = sizeFor();
      if (s.w === width && s.h === height) return;
      width = s.w; height = s.h;
      mount.style.height = height + "px";
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      const nd = fitDist();
      view.dist *= nd / baseDist;
      baseDist = nd;
      kick();
    });
    ro.observe(mount);

    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", endDrag);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      model.dispose();
      shadowTex.dispose();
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

  const typeLabel = BODY_TYPES.find((b) => b.id === type)?.label || "Car";

  return (
    <div className="car3d relative overflow-hidden rounded-[var(--radius-lg)] border border-white/[0.07] bg-[radial-gradient(120%_80%_at_50%_0%,rgb(var(--accent-rgb)/0.07),transparent_60%),linear-gradient(#0b0c0e,#050506)]">
      <div className="absolute top-3 left-3 right-3 z-10 flex items-start justify-between gap-2 pointer-events-none">
        <span className="text-[11px] font-medium text-white/55 bg-black/40 backdrop-blur px-2.5 py-1 rounded-full border border-white/[0.08]">
          {typeLabel}
        </span>
        {hover && (
          <span
            key={hover.name + hover.on}
            className="car3d-label text-[12px] font-medium px-2.5 py-1 rounded-full border backdrop-blur bg-black/55 text-white border-white/15"
          >
            {hover.name}
            <span className={hover.on ? "text-accent" : "text-white/50"}>
              {hover.tapped ? (hover.on ? " · added" : " · removed") : hover.on ? " · protected" : " · tap to add"}
            </span>
          </span>
        )}
      </div>
      {failed ? (
        <div className="h-[260px] flex items-center justify-center text-sm text-white/50 px-6 text-center">
          3D preview isn't available on this device. Use the panel list below.
        </div>
      ) : (
        <div ref={mountRef} style={{ width: "100%" }} />
      )}
    </div>
  );
}

function lerpN(a, b, t) { return a + (b - a) * t; }
