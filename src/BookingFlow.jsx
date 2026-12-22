// BookingFlow.jsx
// Four-step booking: car → service → panels & extras → confirm.
// Config (vehicles, packages, add-ons, panels, size prices) comes from the
// database through props; create_booking() prices and saves it server-side.

import { useState, useMemo, useEffect, useRef, lazy, Suspense } from "react";
import { ArrowLeft, ArrowRight, Check, Pencil } from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { formatMoney } from "./currency";
import { supabase } from "./supabase";
import { packagePrice, packageName, sameLine, meshBridge, meshFor, panelLabel, sizeClasses, BODY_TYPES, normalizeBodyType } from "./shopLogic";
import { finishFor, carFinish, FINISH_LABEL, FILM_COLOURS, PAINTS, defaultFilmColour } from "./finish";
import FinishFX from "./FinishFX";
import { Bone, ProgressButton, SearchExpand, SwitchMark } from "./interactions";
import { useVelocityTilt } from "./useVelocityTilt";

const Car3D = lazy(() => import("./Car3D"));
gsap.registerPlugin(useGSAP);

const STEPS = ["Car", "Service", "Panels", "Confirm"];
const OTHER = "__other__";

const groupVehicles = (vehicles) =>
  vehicles.reduce((acc, v) => {
    (acc[v.make] = acc[v.make] || []).push({ model: v.model, size: v.size, body_type: normalizeBodyType(v.body_type) });
    return acc;
  }, {});

const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const addDays = (iso, n) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

// ── Small parts ────────────────────────────────────────────

const Field = ({ id, label, error, hint, children }) => (
  <div>
    <label htmlFor={id} className="field-label">{label}</label>
    {children}
    {hint && !error && <p className="text-[13px] text-[color:var(--ink-3)] mt-1.5">{hint}</p>}
    {error && <p id={`${id}-err`} className="field-error" role="alert">{error}</p>}
  </div>
);

const StepRail = ({ step, labels, onJump }) => (
  <ol className="flex gap-1.5 sm:gap-2" aria-label="Booking steps">
    {labels.map((label, i) => {
      const n = i + 1;
      const state = n === step ? "now" : n < step ? "done" : "next";
      return (
        <li key={label} className="flex-1 min-w-0">
          <button
            type="button"
            disabled={n >= step}
            onClick={() => onJump(n)}
            aria-current={state === "now" ? "step" : undefined}
            className="w-full text-left group disabled:cursor-default"
          >
            <span className={`block h-[3px] rounded-full transition-colors duration-300 ${state === "next" ? "bg-white/10" : "bg-accent"}`} />
            <span className={`mt-2 block truncate text-[13px] ${state === "now" ? "text-white font-medium" : state === "done" ? "text-[color:var(--ink-2)] group-hover:text-white" : "text-[color:var(--ink-3)]"}`}>
              <span className="tnum">{n}</span> {label}
            </span>
          </button>
        </li>
      );
    })}
  </ol>
);

const SpecLine = ({ items }) => {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-[color:var(--ink-3)]">
      {list.map((t) => <li key={t}>{t}</li>)}
    </ul>
  );
};

const ColourPicker = ({ label, options, value, onChange, small, className = "" }) => (
  <div className={className}>
    <p className="field-label">{label}: <span className="text-white">{value.name}</span></p>
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.name === value.name;
        return (
          <button
            key={o.name}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.name}
            title={o.name}
            onClick={() => onChange(o)}
            className={`relative rounded-full grid place-items-center transition-transform active:scale-95 ${small ? "w-10 h-10" : "w-11 h-11"}`}
          >
            <span
              className={`block rounded-full border ${small ? "w-7 h-7" : "w-8 h-8"} ${on ? "border-white" : "border-white/20"}`}
              style={{ background: `radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.45), transparent 42%), ${o.hex}` }}
            />
            {on && <span className="absolute inset-0 rounded-full border-2 border-accent" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  </div>
);

const ServiceCard = ({ p, sel, price, fmt, onPick }) => {
  const f = finishFor(p);
  return (
    <button
      type="button"
      aria-pressed={sel}
      onClick={onPick}
      className="sheet p-5 text-left flex flex-col gap-3 min-h-[168px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {p.brand && <div className="text-[13px] text-[color:var(--ink-3)]">{p.brand}</div>}
          <div className="text-[18px] font-semibold text-white leading-snug">{p.name}</div>
        </div>
        <span className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${sel ? "bg-accent border-transparent" : "border-white/30"}`} aria-hidden="true">
          {sel && <Check size={15} style={{ color: "var(--on-accent)" }} strokeWidth={3} />}
        </span>
      </div>
      <div className="text-[22px] font-semibold text-white tnum">{price === null ? "On request" : fmt(price)}</div>
      {p.description && <p className="text-[14px] leading-relaxed text-[color:var(--ink-2)]">{p.description}</p>}
      {(p.features || []).length > 0 && (
        <ul className="grid gap-1.5">
          {p.features.slice(0, 4).map((ft, i) => (
            <li key={i} className="flex gap-2 text-[14px] text-[color:var(--ink-2)]">
              <Check size={15} className={`mt-[3px] shrink-0 ${sel ? "text-[color:var(--accent-text)]" : "text-[color:var(--ink-3)]"}`} aria-hidden="true" />{ft}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-1">
        <SpecLine items={[f && FINISH_LABEL[f], p.material, p.microns && `${p.microns} µm`, p.duration, p.warranty && `${p.warranty} warranty`]} />
      </div>
    </button>
  );
};

// Words a customer might type for a service, matched against everything on its card.
const serviceText = (p) => [p.category, p.brand, p.name, p.description, p.material, ...(p.features || [])].filter(Boolean).join(" ").toLowerCase();

// ═══════════════════════════════════════════════════════════

export default function BookingFlow({ shop, onSubmit, initialPanels = [] }) {
  const { packages, addons, vehicles, panels, settings } = shop;
  const fmt = (n) => formatMoney(n, settings?.currency);
  const sizeMultipliers = useMemo(() => settings?.size_multipliers || { Sedan: 1 }, [settings]);
  const sizes = useMemo(() => {
    const s = sizeClasses(settings);
    return s.length ? s : ["Sedan", "SUV", "Large SUV"];
  }, [settings]);
  const vehicleDB = useMemo(() => groupVehicles(vehicles), [vehicles]);
  const makes = useMemo(() => Object.keys(vehicleDB).sort(), [vehicleDB]);

  const [fullDates, setFullDates] = useState([]);
  useEffect(() => {
    let active = true;
    supabase.rpc("full_dates").then(({ data }) => { if (active) setFullDates((data || []).map(String)); });
    return () => { active = false; };
  }, []);

  const [step, setStep] = useState(1);
  const [dir, setDir] = useState(1);
  const [sending, setSending] = useState("idle"); // idle | busy | done
  const locked = useRef(false); // stops a double tap booking twice
  const [errors, setErrors] = useState({});
  const [unlisted, setUnlisted] = useState(false);
  const [form, setForm] = useState(() => ({
    customer: { name: "", phone: "" },
    vehicle: { make: "", model: "", year: "", reg: "", size: sizes[0] || "Sedan", body_type: "sedan" },
    packageIds: [],
    panels: initialPanels.filter((id) => panels.some((p) => p.id === id)),
    addons: [],
    date: "",
  }));

  const go = (n) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
    setErrors({});
    window.scrollTo({ top: 0 });
  };

  const stepRef = useRef(null);
  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(stepRef.current, { opacity: 0, x: 18 * dir }, { opacity: 1, x: 0, duration: 0.4, ease: "power3.out" });
  }, { dependencies: [step] });

  const setVehicle = (patch) => setForm((f) => ({ ...f, vehicle: { ...f.vehicle, ...patch } }));
  const pickMake = (make) => {
    if (make === OTHER) { setUnlisted(true); setVehicle({ make: "", model: "" }); return; }
    setUnlisted(false);
    setVehicle({ make, model: "" });
  };
  const pickModel = (model) => {
    const v = vehicleDB[form.vehicle.make]?.find((x) => x.model === model);
    setVehicle({ model, ...(v ? { size: v.size, body_type: v.body_type } : {}) });
  };

  // The cart: every service picked, in the order they were added.
  const cart = useMemo(() => form.packageIds.map((id) => packages.find((p) => p.id === id)).filter(Boolean), [form.packageIds, packages]);
  // The film the page previews: the first picked service that has a finish.
  const pkg = cart.find((p) => finishFor(p)) || cart[0] || null;
  const categories = useMemo(() => [...new Set(packages.map((p) => p.category || "Packages"))], [packages]);
  const [category, setCategory] = useState(null);
  const activeCategory = categories.includes(category) ? category : (pkg?.category || categories[0]);
  const activeIndex = Math.max(0, categories.indexOf(activeCategory));

  // Film finish preview: the page and the car take the chosen film's look
  const finish = finishFor(pkg);
  const [paint, setPaint] = useState(PAINTS[0]);
  const [filmColour, setFilmColour] = useState(FILM_COLOURS[1]);
  const pickPackage = (p) => {
    const adding = !form.packageIds.includes(p.id);
    setForm((f) => {
      const ids = adding
        ? [...f.packageIds.filter((id) => !sameLine(packages.find((x) => x.id === id), p)), p.id]
        : f.packageIds.filter((id) => id !== p.id);
      const keepPanels = ids.some((id) => packages.find((x) => x.id === id)?.panel_select);
      return { ...f, packageIds: ids, panels: keepPanels ? f.panels : [] };
    });
    if (adding && finishFor(p) === "colour") setFilmColour(defaultFilmColour(p));
    setErrors({});
  };

  // Search across every category
  const [search, setSearch] = useState("");
  const searching = search.trim().length > 0;
  const found = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? packages.filter((p) => { const t = serviceText(p); return words.every((w) => t.includes(w)); }) : [];
  }, [search, packages]);

  // Swipe between categories: one scroll-snap page per category
  const pagesRef = useRef(null);
  const pageRefs = useRef([]);
  const [pagesH, setPagesH] = useState(null);
  const scrollToCategory = (i, smooth = true) => {
    const el = pagesRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth && !reduce ? "smooth" : "auto" });
  };
  const onPagesScroll = () => {
    const el = pagesRef.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (categories[i] && categories[i] !== activeCategory) setCategory(categories[i]);
  };
  useEffect(() => {
    if (step !== 2 || searching) return;
    // open on the chosen package's page without animating
    scrollToCategory(activeIndex, false);
  }, [step, searching]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (step !== 2 || searching) return;
    const page = pageRefs.current[activeIndex];
    if (!page) return;
    const ro = new ResizeObserver(() => setPagesH(page.offsetHeight));
    ro.observe(page);
    return () => ro.disconnect();
  }, [step, activeIndex, searching]);
  const tabsRef = useRef(null);
  const [ink, setInk] = useState({ x: 0, w: 0 });
  useEffect(() => {
    const tabs = tabsRef.current;
    const tab = tabs?.querySelector(`[data-i="${activeIndex}"]`);
    if (!tab) return;
    setInk({ x: tab.offsetLeft, w: tab.offsetWidth });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tabs.scrollTo({ left: tab.offsetLeft - tabs.clientWidth / 2 + tab.offsetWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }, [activeIndex, step, categories.length, searching, cart.length]);

  const pricing = useMemo(() => {
    const add = form.addons.reduce((acc, id) => acc + (Number(addons.find((a) => a.id === id)?.price) || 0), 0);
    const lines = cart.map((p) => ({ pkg: p, price: packagePrice(p, form.vehicle.size, sizeMultipliers) }));
    const services = lines.reduce((acc, l) => acc + (l.price || 0), 0);
    const quoted = lines.filter((l) => l.price === null).length
      + form.addons.filter((id) => !(Number(addons.find((a) => a.id === id)?.price) > 0)).length;
    return { lines, services, addons: add, quoted, onRequest: quoted > 0, total: services + add };
  }, [cart, form.vehicle.size, form.addons, addons, sizeMultipliers]);
  const card = (p) => (
    <ServiceCard key={p.id} p={p} sel={form.packageIds.includes(p.id)} price={packagePrice(p, form.vehicle.size, sizeMultipliers)} fmt={fmt} onPick={() => pickPackage(p)} />
  );
  const pickedIn = (cat) => cart.filter((p) => (p.category || "Packages") === cat).length;

  const usesPanels = cart.some((p) => p.panel_select) && panels.length > 0;
  const bridge = meshBridge(panels, form.panels);
  const meshLabels = useMemo(() => {
    const m = {};
    panels.forEach((p) => { const k = meshFor(p); if (k) (m[k] = m[k] || []).push(panelLabel(p)); });
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.join(" + ")]));
  }, [panels]);
  const togglePanel = (id) => setForm((f) => ({ ...f, panels: f.panels.includes(id) ? f.panels.filter((x) => x !== id) : [...f.panels, id] }));
  const allPanels = panels.length > 0 && panels.every((p) => form.panels.includes(p.id));
  const toggleAddon = (id) => setForm((f) => ({ ...f, addons: f.addons.includes(id) ? f.addons.filter((x) => x !== id) : [...f.addons, id] }));

  const isFull = !!form.date && fullDates.includes(form.date);
  const dayStrip = useVelocityTilt();
  const today = todayISO();
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(today, i + 1)), [today]);

  // ── Validation per step ──
  const validate = (n) => {
    const e = {};
    if (n === 1) {
      if (!form.vehicle.make.trim()) e.make = "Choose the make of your car.";
      if (!form.vehicle.model.trim()) e.model = "Choose the model.";
      if (!form.vehicle.reg.trim()) e.reg = "Enter your registration plate.";
    }
    if (n === 2 && !form.packageIds.length) e.pkg = "Choose at least one service to continue.";
    if (n === 4) {
      if (!form.date) e.date = "Choose a day.";
      else if (isFull) e.date = "That day is fully booked. Pick another.";
      if (!form.customer.name.trim()) e.name = "Enter your name.";
      if (form.customer.phone.replace(/\D/g, "").length < 7) e.phone = "Enter a mobile number we can reach on WhatsApp.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = async () => {
    if (!validate(step)) return;
    if (step < 4) { go(step + 1); return; }
    if (locked.current) return;
    locked.current = true;
    setSending("busy");
    const ok = await onSubmit(
      { ...form, filmNote: finish === "colour" ? `${filmColour.name} film` : "" },
      { onSaved: () => setSending("done") },
    );
    if (!ok) { locked.current = false; setSending("idle"); }
  };

  const totalText = !cart.length
    ? null
    : pricing.onRequest
      ? pricing.total > 0 ? `${fmt(pricing.total)} + quote` : "Quote on WhatsApp"
      : fmt(pricing.total);

  const rail = ["Car", "Service", usesPanels ? "Panels" : "Extras", "Confirm"];
  const carLabel = [form.vehicle.year, form.vehicle.make, form.vehicle.model].filter(Boolean).join(" ");
  const dateLabel = form.date ? new Date(form.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : "";

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-4 sm:pt-8 pb-40">
      <FinishFX finish={finish} filmColor={filmColour.hex} />
      <h1 className="sr-only">Book a session</h1>
      <StepRail step={step} labels={rail} onJump={go} />

      <div ref={stepRef} className="mt-8 sm:mt-10">
        {/* ── 1. Car ─────────────────────────────── */}
        {step === 1 && (
          <section aria-labelledby="s1">
            <h2 id="s1" className="display text-white text-[clamp(2rem,6vw,3rem)]">Your car</h2>
            <p className="mt-2 text-[16px] text-[color:var(--ink-2)]">We price by size, so this sets the price of every package.</p>

            <div className="mt-8 grid sm:grid-cols-2 gap-5 max-w-3xl">
              <Field id="make" label="Make" error={errors.make}>
                <select id="make" className="field" value={unlisted ? OTHER : form.vehicle.make} onChange={(e) => pickMake(e.target.value)} aria-invalid={!!errors.make}>
                  <option value="">Choose make</option>
                  {makes.map((m) => <option key={m} value={m}>{m}</option>)}
                  <option value={OTHER}>My car isn't listed</option>
                </select>
              </Field>
              {unlisted ? (
                <Field id="make-free" label="Make and model" error={errors.model || errors.make}>
                  <div className="grid grid-cols-2 gap-2">
                    <input id="make-free" className="field" placeholder="Make" value={form.vehicle.make} onChange={(e) => setVehicle({ make: e.target.value })} />
                    <input className="field" placeholder="Model" aria-label="Model" value={form.vehicle.model} onChange={(e) => setVehicle({ model: e.target.value })} />
                  </div>
                </Field>
              ) : (
                <Field id="model" label="Model" error={errors.model}>
                  <select id="model" className="field" disabled={!form.vehicle.make} value={form.vehicle.model} onChange={(e) => pickModel(e.target.value)} aria-invalid={!!errors.model}>
                    <option value="">{form.vehicle.make ? "Choose model" : "Choose a make first"}</option>
                    {(vehicleDB[form.vehicle.make] || []).map((v) => <option key={v.model} value={v.model}>{v.model}</option>)}
                  </select>
                </Field>
              )}
              <Field id="year" label="Year (optional)">
                <input id="year" className="field tnum" inputMode="numeric" maxLength={4} placeholder="2024" value={form.vehicle.year} onChange={(e) => setVehicle({ year: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
              </Field>
              <Field id="reg" label="Registration plate" error={errors.reg}>
                <input id="reg" className="field font-mono tracking-wider uppercase" autoCapitalize="characters" placeholder="A 12345" value={form.vehicle.reg} onChange={(e) => setVehicle({ reg: e.target.value.toUpperCase() })} aria-invalid={!!errors.reg} />
              </Field>
            </div>

            {unlisted && (
              <div className="mt-8 max-w-3xl grid gap-5">
                <div>
                  <p className="field-label">Size</p>
                  <div className="flex flex-wrap gap-2">
                    {sizes.map((s) => (
                      <button key={s} type="button" className="chip" aria-pressed={form.vehicle.size === s} onClick={() => setVehicle({ size: s })}>{s}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="field-label">Body</p>
                  <div className="flex flex-wrap gap-2">
                    {BODY_TYPES.map((b) => (
                      <button key={b.id} type="button" className="chip" aria-pressed={form.vehicle.body_type === b.id} onClick={() => setVehicle({ body_type: b.id })}>{b.label}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {form.vehicle.model && !unlisted && (
              <p className="mt-6 text-[15px] text-[color:var(--ink-2)]">
                Priced as <span className="text-white font-medium">{form.vehicle.size}</span>
              </p>
            )}
          </section>
        )}

        {/* ── 2. Service ─────────────────────────── */}
        {step === 2 && (
          <section aria-labelledby="s2">
            <h2 id="s2" className="display text-white text-[clamp(2rem,6vw,3rem)]">Choose your services</h2>
            <p className="mt-2 text-[16px] text-[color:var(--ink-2)]">Pick as many as you like, from any tab. Prices are for your {form.vehicle.size} and add up into one total.</p>

            {packages.length > 6 && (
              <div className="mt-6">
                <SearchExpand value={search} onChange={setSearch} label="Search services" placeholder="Try matte, tint or interior" />
              </div>
            )}

            {searching && (
              <div className="mt-5">
                <p className="text-[14px] text-[color:var(--ink-3)]" role="status">
                  {found.length ? `${found.length} service${found.length > 1 ? "s" : ""} found` : `Nothing matches "${search.trim()}". Try a shorter word.`}
                </p>
                <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{found.map(card)}</div>
              </div>
            )}

            {!searching && categories.length > 1 && (
              <div className="mt-4 -mx-5 sm:mx-0 relative">
                <div ref={tabsRef} className="relative isolate px-5 sm:px-0 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Service type">
                  {categories.map((c, i) => (
                    <button
                      key={c}
                      data-i={i}
                      type="button"
                      role="tab"
                      id={`tab-${i}`}
                      aria-selected={c === activeCategory}
                      aria-controls={`page-${i}`}
                      onClick={() => { setCategory(c); scrollToCategory(i); }}
                      className={`shrink-0 min-h-[46px] px-4 rounded-full text-[15px] font-medium transition-colors ${c === activeCategory ? "text-white" : "text-[color:var(--ink-3)] hover:text-white"}`}
                    >
                      {c}
                      {pickedIn(c) > 0 && (
                        <span className="ml-1.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-accent text-[12px] font-semibold tnum align-[1px]" style={{ color: "var(--on-accent)" }} aria-label={`${pickedIn(c)} picked`}>
                          {pickedIn(c)}
                        </span>
                      )}
                    </button>
                  ))}
                  {ink.w > 0 && <span aria-hidden="true" className="absolute -z-10 inset-y-0 rounded-full bg-accent/[0.16] border border-accent/60 transition-[transform,width] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none" style={{ width: ink.w, transform: `translateX(${ink.x}px)`, left: 0 }} />}
                </div>
                {activeIndex < categories.length - 1 && (
                  <p className="sm:hidden px-5 mt-2 text-[13px] text-[color:var(--ink-3)]">Swipe for {categories[activeIndex + 1]} →</p>
                )}
              </div>
            )}

            {packages.length === 0 ? (
              <div className="sheet mt-6 p-8 text-[15px] text-[color:var(--ink-2)]">No services are set up yet. The studio can add them in admin.</div>
            ) : searching ? null : (
              <div ref={pagesRef} onScroll={onPagesScroll} className="pages mt-5 -mx-5 sm:mx-0" style={pagesH ? { height: pagesH } : undefined}>
                {categories.map((cat, ci) => (
                  <div
                    key={cat}
                    ref={(el) => { pageRefs.current[ci] = el; }}
                    id={`page-${ci}`}
                    role="tabpanel"
                    aria-labelledby={`tab-${ci}`}
                    aria-hidden={ci !== activeIndex}
                    inert={ci !== activeIndex}
                    className="page px-5 sm:px-0"
                  >
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-1">
                      {packages.filter((p) => (p.category || "Packages") === cat).map(card)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {cart.length > 0 && (
              <div className="sheet mt-6 p-4 sm:p-5" aria-live="polite">
                <div className="text-[13px] text-[color:var(--ink-3)]">In your booking</div>
                <ul className="mt-2 grid gap-1">
                  {pricing.lines.map(({ pkg: p, price }) => (
                    <li key={p.id} className="flex items-start justify-between gap-3 py-2 border-b border-[color:var(--line-soft)] last:border-0">
                      <span className="min-w-0">
                        <span className="block text-[15px] text-white leading-snug">{packageName(p)}</span>
                        <span className="block text-[13px] text-[color:var(--ink-3)]">{p.category || "Service"}</span>
                      </span>
                      <span className="flex flex-col items-end shrink-0">
                        <span className="text-[15px] text-white tnum">{price === null ? "Quote" : fmt(price)}</span>
                        <button type="button" onClick={() => pickPackage(p)} className="text-[13px] text-[color:var(--ink-3)] hover:text-white min-h-[36px] -mr-1 px-1" aria-label={`Remove ${packageName(p)}`}>Remove</button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {finish === "colour" && (
              <ColourPicker label="Film colour" options={FILM_COLOURS} value={filmColour} onChange={setFilmColour} className="mt-6" />
            )}
            {finish && (
              <p className="mt-5 text-[14px] text-[color:var(--ink-2)]" aria-live="polite">
                Previewing <span className="text-white">{finish === "colour" ? `${filmColour.name} colour film` : FINISH_LABEL[finish].toLowerCase()}</span> on this page.
              </p>
            )}
            {errors.pkg && <p className="field-error mt-4" role="alert">{errors.pkg}</p>}
          </section>
        )}

        {/* ── 3. Panels and extras ───────────────── */}
        {step === 3 && (
          <section aria-labelledby="s3" className={`grid grid-cols-1 gap-10 [&>*]:min-w-0 ${usesPanels ? "lg:grid-cols-[1.25fr,1fr]" : ""}`}>
            {usesPanels && (
              <div>
                <h2 id="s3" className="display text-white text-[clamp(2rem,6vw,3rem)]">Where do you want film?</h2>
                <p className="mt-2 text-[16px] text-[color:var(--ink-2)]">Drag to turn the car and tap a panel, or use the list.</p>
                <div className="mt-6">
                  <Suspense fallback={<div role="status" aria-label="Loading 3D car"><Bone className="h-[300px] sm:h-[420px] !rounded-[var(--radius-lg)]" /></div>}>
                    <Car3D
                      bodyType={form.vehicle.body_type}
                      selectedPanels={bridge.selectedMeshes}
                      onToggle={(meshId) => setForm((f) => ({ ...f, panels: meshBridge(panels, f.panels).toggleMesh(meshId) }))}
                      availableIds={bridge.availableIds}
                      labels={meshLabels}
                      finish={carFinish(finish)}
                      filmColor={filmColour.hex}
                      paint={paint.hex}
                    />
                  </Suspense>
                </div>
                <div className="mt-4 flex flex-wrap items-start gap-x-8 gap-y-4">
                  <ColourPicker label="Your paint" options={PAINTS} value={paint} onChange={setPaint} small />
                  {finish === "colour" && <ColourPicker label="Film colour" options={FILM_COLOURS} value={filmColour} onChange={setFilmColour} small />}
                </div>
                <div className="mt-5 flex items-baseline justify-between gap-3">
                  <p className="text-[15px] text-white"><span className="tnum">{form.panels.length}</span> of <span className="tnum">{panels.length}</span> panels</p>
                  <button type="button" className="text-[15px] text-[color:var(--accent-text)] min-h-[44px] px-1" onClick={() => setForm((f) => ({ ...f, panels: allPanels ? [] : panels.map((p) => p.id) }))}>
                    {allPanels ? "Clear all" : "Select all"}
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Panels">
                  {panels.map((p) => (
                    <button key={p.id} type="button" className="chip" aria-pressed={form.panels.includes(p.id)} onClick={() => togglePanel(p.id)}>{panelLabel(p)}</button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h2 id={usesPanels ? undefined : "s3"} className={usesPanels ? "text-[20px] font-semibold text-white" : "display text-white text-[clamp(2rem,6vw,3rem)]"}>
                Add extras
              </h2>
              <p className="mt-2 text-[15px] text-[color:var(--ink-2)]">Optional. Items without a price are quoted on WhatsApp.</p>
              <div className="mt-5 grid gap-2">
                {addons.length === 0 && <p className="text-[15px] text-[color:var(--ink-3)]">No extras available.</p>}
                {addons.map((a) => {
                  const on = form.addons.includes(a.id);
                  return (
                    <button key={a.id} type="button" aria-pressed={on} onClick={() => toggleAddon(a.id)} className="sheet px-4 py-3.5 min-h-[56px] flex items-center justify-between gap-4 text-left">
                      <span className="flex items-center gap-3">
                        <SwitchMark on={on} />
                        <span className="text-[15px] text-white">{a.name}</span>
                      </span>
                      <span className="text-[15px] text-[color:var(--ink-2)] tnum shrink-0">{a.price > 0 ? `+ ${fmt(a.price)}` : "Quote"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ── 4. Confirm ─────────────────────────── */}
        {step === 4 && (
          <section aria-labelledby="s4" className="grid grid-cols-1 gap-10 [&>*]:min-w-0 lg:grid-cols-[1.1fr,0.9fr] items-start">
            <div>
              <h2 id="s4" className="display text-white text-[clamp(2rem,6vw,3rem)]">Pick your day</h2>
              <p className="mt-2 text-[16px] text-[color:var(--ink-2)]">The studio confirms the drop-off time with you on WhatsApp.</p>

              <div className="mt-6">
                <div ref={dayStrip} className="-mx-5 px-5 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Day">
                  {days.map((d) => {
                    const dt = new Date(d + "T00:00:00");
                    const full = fullDates.includes(d);
                    const on = form.date === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={full}
                        aria-pressed={on}
                        aria-label={`${dt.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}${full ? ", fully booked" : ""}`}
                        onClick={() => { setForm((f) => ({ ...f, date: d })); setErrors((e) => ({ ...e, date: undefined })); }}
                        className={`sheet shrink-0 w-[68px] py-3 flex flex-col items-center gap-0.5 ${full ? "opacity-40 line-through" : ""}`}
                      >
                        <span className="text-[12px] text-[color:var(--ink-3)]">{dt.toLocaleDateString(undefined, { weekday: "short" })}</span>
                        <span className="text-[20px] font-semibold text-white tnum">{dt.getDate()}</span>
                        <span className="text-[12px] text-[color:var(--ink-3)]">{dt.toLocaleDateString(undefined, { month: "short" })}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-3 text-[14px] text-[color:var(--ink-3)]">
                  <label htmlFor="date-other">Another date</label>
                  <input id="date-other" type="date" min={addDays(today, 1)} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className="field !min-h-[44px] !w-auto text-[15px]" />
                </div>
                {errors.date && <p className="field-error" role="alert">{errors.date}</p>}
              </div>

              <div className="mt-8 grid sm:grid-cols-2 gap-5">
                <Field id="name" label="Your name" error={errors.name}>
                  <input id="name" className="field" autoComplete="name" value={form.customer.name} onChange={(e) => setForm((f) => ({ ...f, customer: { ...f.customer, name: e.target.value } }))} aria-invalid={!!errors.name} />
                </Field>
                <Field id="phone" label="Mobile (WhatsApp)" error={errors.phone} hint="Its last 4 digits let you track your car.">
                  <input id="phone" className="field tnum" type="tel" autoComplete="tel" inputMode="tel" placeholder="+971 50 123 4567" value={form.customer.phone} onChange={(e) => setForm((f) => ({ ...f, customer: { ...f.customer, phone: e.target.value } }))} aria-invalid={!!errors.phone} />
                </Field>
              </div>
            </div>

            {/* Summary */}
            <aside className="sheet sheet-raised p-5 sm:p-6" aria-label="Booking summary">
              {[
                ["Car", `${carLabel}${form.vehicle.reg ? ` · ${form.vehicle.reg}` : ""}`, 1],
                [cart.length > 1 ? "Services" : "Service", cart.map((p) => `${packageName(p)}${finishFor(p) === "colour" ? ` · ${filmColour.name}` : ""}`).join(", "), 2],
                usesPanels ? ["Panels", form.panels.length ? form.panels.map((id) => panelLabel(panels.find((p) => p.id === id) || { id })).join(", ") : "None chosen yet", 3] : null,
                ["Extras", form.addons.length ? form.addons.map((id) => addons.find((a) => a.id === id)?.name).filter(Boolean).join(", ") : "None", 3],
                form.date ? ["Day", dateLabel, null] : null,
              ].filter(Boolean).map(([k, v, editStep]) => (
                <div key={k} className="flex items-start justify-between gap-4 py-3 border-b border-[color:var(--line-soft)] first:pt-0">
                  <div className="min-w-0">
                    <div className="text-[13px] text-[color:var(--ink-3)]">{k}</div>
                    <div className="text-[15px] text-white mt-0.5">{v}</div>
                  </div>
                  {editStep && (
                    <button type="button" onClick={() => go(editStep)} className="shrink-0 inline-flex items-center gap-1.5 text-[14px] text-[color:var(--ink-2)] hover:text-white min-h-[40px] px-1" aria-label={`Change ${k.toLowerCase()}`}>
                      <Pencil size={13} aria-hidden="true" /> Change
                    </button>
                  )}
                </div>
              ))}
              <div className="pt-4 grid gap-1.5 text-[15px]">
                {pricing.lines.map(({ pkg: p, price }) => (
                  <div key={p.id} className="flex justify-between gap-4 text-[color:var(--ink-2)]"><span className="min-w-0">{packageName(p)}</span><span className="tnum shrink-0">{price === null ? "Quote" : fmt(price)}</span></div>
                ))}
                {pricing.addons > 0 && <div className="flex justify-between text-[color:var(--ink-2)]"><span>Extras</span><span className="tnum">+ {fmt(pricing.addons)}</span></div>}
                <div className="flex justify-between items-baseline pt-2 mt-1 border-t border-[color:var(--line-soft)]">
                  <span className="text-white font-medium">Total</span>
                  <span className="text-[22px] font-semibold text-white tnum">{totalText}</span>
                </div>
                <p className="text-[13px] text-[color:var(--ink-3)] mt-1">Nothing to pay now. You pay the studio at handover.</p>
              </div>
            </aside>
          </section>
        )}
      </div>

      {/* Sticky action bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 print:hidden border-t border-[color:var(--line-soft)] bg-[color:var(--bg)]/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-3 flex items-center gap-3">
          {step > 1 ? (
            <button type="button" onClick={() => go(step - 1)} className="btn btn-ghost !px-0 w-12 shrink-0" aria-label="Back" disabled={sending !== "idle"}>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
          ) : null}
          <div className="flex-1 min-w-0">
            {totalText ? (
              <>
                <div className="text-[12px] text-[color:var(--ink-3)]">{pricing.onRequest && pricing.total > 0 ? "Total, plus quote" : pricing.onRequest ? "Price" : "Total"}</div>
                <div className="text-[17px] font-semibold text-white tnum truncate">{pricing.total > 0 ? fmt(pricing.total) : totalText}</div>
              </>
            ) : (
              <div className="text-[14px] text-[color:var(--ink-3)] truncate">{step === 1 ? "Step 1 of 4" : STEPS[step - 1]}</div>
            )}
          </div>
          {step === 4 ? (
            <ProgressButton state={sending} onClick={next} busyLabel="Booking…" doneLabel="Booked" className="shrink-0 !px-6">Confirm booking</ProgressButton>
          ) : (
            <button type="button" onClick={next} className="btn btn-primary shrink-0 !px-6">
              {step === 3 ? "Review" : "Continue"} <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
