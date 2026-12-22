// AdminPanel.jsx
// Studio admin: pipeline (kanban), credits, and editors for every
// admin-configurable table — vehicles, packages, addons, stages,
// panels, and shop settings.

import { useState, useMemo, useEffect, lazy, Suspense } from "react";
import {
  LogOut, Droplets, Wind, Sparkles, Trash2, Plus, Save, X, ArrowUp, ArrowDown,
  Car, Package, Tag, ListOrdered, Layers, SlidersHorizontal, LayoutGrid, Settings as Cog,
  CalendarDays, ChevronLeft, ChevronRight, Camera, ImagePlus, Loader2,
  Sun, Users, ShieldCheck, BarChart3, Warehouse, Receipt, CreditCard,
} from "lucide-react";
import { TodayTab, CustomersTab, WarrantiesTab, ReportsTab } from "./admin/Ops";
import { FloorTab, StageStepper } from "./admin/Floor";
import { InvoicesTab, InvoiceButtons } from "./admin/Invoices";
import { hasInvoice } from "./admin/invoice";
import { CheckInSection, PaymentsSection } from "./admin/BookingExtras";
import { PlanTab } from "./admin/Plan";
import { AlertBell, NewBookingBanner } from "./admin/Alerts";
import { useNewBookingAlerts } from "./admin/useNewBookingAlerts";
import { supabase } from "./supabase";
import { formatMoney, CURRENCIES } from "./currency";
import { toast, Lightbox } from "./fx";
import { NEUTRAL_THEME } from "./theme";
import { finishedStageNames, bookingPackageIds, bookingServicesLabel, packageFromPrice, panelLabel, meshBridge, isVideo, sizeClasses, BODY_TYPES, MESH_IDS, MESH_LABELS, normalizeBodyType } from "./shopLogic";
import StudiosTab from "./StudiosTab";
import { HoldButton } from "./interactions";
const Car3D = lazy(() => import("./Car3D"));

// ── Small UI primitives ────────────────────────────────────
const Badge = ({ children, type = "neutral" }) => {
  const s = {
    neutral: "bg-white/10 text-gray-300",
    success: "bg-green-900/40 text-green-400 border border-green-800",
    process: "bg-blue-900/40 text-blue-400 border border-blue-800",
  };
  return <span className={`inline-block px-2 py-0.5 text-[12px] rounded-full ${s[type]}`}>{children}</span>;
};

const Field = ({ label, children }) => (
  <div className="space-y-1.5">
    <label className="text-[10px] uppercase text-gray-500 tracking-wider font-mono">{label}</label>
    {children}
  </div>
);

const TextInput = (props) => (
  <input
    {...props}
    className={`w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white transition-colors ${props.className || ""}`}
  />
);

const NumInput = (props) => <TextInput type="number" {...props} />;

const Btn = ({ children, primary, onClick, danger, className = "", disabled, icon: Icon }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`px-4 py-2 text-xs uppercase tracking-wider font-medium flex items-center gap-1.5 transition-all ${
      danger
        ? "border border-red-800 text-red-400 hover:bg-red-950/30"
        : primary
        ? "bg-white text-black hover:bg-gray-200 disabled:bg-gray-600 disabled:cursor-not-allowed"
        : "border border-white/20 text-white hover:border-white disabled:opacity-40"
    } ${className}`}
  >
    {Icon && <Icon size={13} />}
    {children}
  </button>
);

// ═══════════════════════════════════════════════════════════
// PIPELINE TAB (Kanban)
// ═══════════════════════════════════════════════════════════

const PipelineTab = ({ bookings, stages, packages, onOpen }) => {
  const [dropZone, setDropZone] = useState(null);

  const stageNames = stages.map((s) => s.name);

  const stats = useMemo(() => {
    const finished = finishedStageNames(stages);
    return {
      active: bookings.filter((b) => !finished.has(b.status)).length,
      ready:  bookings.filter((b) => finished.has(b.status)).length,
    };
  }, [bookings, stages]);

  const grouped = useMemo(() => {
    const g = {};
    stageNames.forEach((s) => (g[s] = []));
    bookings.forEach((b) => { if (g[b.status]) g[b.status].push(b); });
    return g;
  }, [bookings, stageNames]);

  const moveBooking = async (id, newStatus) => {
    const { error } = await supabase.from("bookings").update({ status: newStatus }).eq("id", id);
    if (error) toast("Failed to update: " + error.message, "err");
  };

  const deleteBooking = async (id) => {
    if (!confirm("Delete this booking? This cannot be undone.")) return;
    const { error } = await supabase.from("bookings").delete().eq("id", id);
    if (error) toast("Failed to delete: " + error.message, "err");
  };

  return (
    <>
      <h1 className="display text-white text-[2rem] mb-5">Jobs</h1>
      <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-8">
        {[
          ["Open jobs",        `${stats.active}`],
          ["Finished",         stats.ready],
          ["All bookings",     bookings.length],
        ].map(([label, val]) => (
          <div key={label} className="sheet p-3 sm:p-5 min-w-0">
            <div className="text-[12px] sm:text-[13px] text-[color:var(--ink-2)]">{label}</div>
            <div className="text-[20px] sm:text-[26px] font-semibold text-white tnum mt-1">{val}</div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto pb-4 snap-x snap-mandatory -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-3 min-w-max">
          {stages.map((stage) => (
            <div
              key={stage.id}
              className={`w-[78vw] sm:w-72 flex-shrink-0 p-2 rounded-[var(--radius)] snap-start transition-colors ${
                dropZone === stage.name ? "border border-dashed border-white/30 bg-white/3" : "border border-transparent"
              }`}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("bookingId");
                if (id) moveBooking(Number(id), stage.name);
                setDropZone(null);
              }}
              onDragEnter={() => setDropZone(stage.name)}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropZone(null); }}
            >
              <div className="text-[14px] font-medium text-white mb-3 pl-1 select-none">
                {stage.name} <span className="text-[color:var(--ink-3)] tnum">{grouped[stage.name]?.length || 0}</span>
              </div>
              <div className="space-y-3">
                {grouped[stage.name]?.map((b) => {
                  const pkg = packages.find((p) => p.id === b.package_id);
                  return (
                    <div
                      key={b.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("bookingId", b.id.toString())}
                      className="sheet p-4 cursor-grab active:cursor-grabbing group"
                    >
                      <div className="flex justify-between items-start mb-1.5">
                        <span className="text-white font-medium text-sm font-mono">{b.vehicle_reg}</span>
                        <button
                          onClick={() => deleteBooking(b.id)}
                          className="text-gray-700 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Delete booking"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <button type="button" onClick={() => onOpen?.(b)} className="block w-full text-left">
                        <div className="text-[14px] text-[color:var(--ink-2)] mb-0.5">{b.vehicle_make} {b.vehicle_model}</div>
                        {b.customer_name && <div className="text-[13px] text-[color:var(--ink-3)]">{b.customer_name}</div>}
                        <div className="text-[13px] text-[color:var(--ink-3)] tnum mb-2">{b.booking_date}</div>
                        {pkg && <Badge type="neutral">{bookingPackageIds(b).length > 1 ? `${pkg.name} +${bookingPackageIds(b).length - 1}` : pkg.name}</Badge>}
                        {b.bay && <div className="mt-2 text-[13px] text-[color:var(--ink-2)]">Bay {b.bay}</div>}
                      </button>
                      <div className="mt-3">
                        <StageStepper b={b} stages={stages} onMove={(to) => moveBooking(b.id, to)} />
                      </div>
                    </div>
                  );
                })}
                {(!grouped[stage.name] || grouped[stage.name].length === 0) && (
                  <div className="h-20 border border-dashed border-white/5 flex items-center justify-center text-gray-800 text-xs select-none">
                    Empty
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

// ═══════════════════════════════════════════════════════════
// CREDITS TAB
// ═══════════════════════════════════════════════════════════

const CreditsTab = ({ bookings, packages }) => {
  const updateCredit = async (id, currentCredits, type, delta) => {
    const newVal = Math.max(0, (currentCredits[type] || 0) + delta);
    const newCredits = { ...currentCredits, [type]: newVal };
    const { error } = await supabase.from("bookings").update({ credits: newCredits }).eq("id", id);
    if (error) toast("Failed: " + error.message, "err");
  };

  if (bookings.length === 0) {
    return <div className="text-center py-20 text-gray-700 text-sm">No active clients.</div>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {bookings.map((b) => {
        const pkg = packages.find((p) => p.id === b.package_id);
        const credits = b.credits || { wash: 0, towel: 0, shampoo: 0 };
        return (
          <div key={b.id} className="bg-black border border-white/8 p-6">
            <div className="flex justify-between items-start mb-4 border-b border-white/8 pb-4">
              <div>
                <h4 className="text-white font-mono">{b.vehicle_reg}</h4>
                <p className="text-gray-500 text-sm">{b.vehicle_make} {b.vehicle_model}</p>
                {b.customer_name && <p className="text-gray-600 text-xs mt-0.5">{b.customer_name}</p>}
              </div>
              {pkg && <Badge type="process">{pkg.name}</Badge>}
            </div>
            <div className="space-y-4">
              {[
                ["wash",    <Droplets size={15} />, "Maintenance Wash"],
                ["towel",   <Wind size={15} />,     "Towel Service"],
                ["shampoo", <Sparkles size={15} />, "Shampoo Extract"],
              ].map(([type, icon, label]) => (
                <div key={type} className="flex justify-between items-center">
                  <div className="flex items-center gap-2 text-gray-400 text-sm">{icon} {label}</div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-white text-lg">{credits[type] || 0}</span>
                    <button
                      onClick={() => updateCredit(b.id, credits, type, -1)}
                      disabled={(credits[type] || 0) <= 0}
                      className="w-6 h-6 flex items-center justify-center border border-white/20 text-white hover:bg-white hover:text-black disabled:opacity-20 transition-colors text-sm"
                    >−</button>
                    <button
                      onClick={() => updateCredit(b.id, credits, type, 1)}
                      className="w-6 h-6 flex items-center justify-center border border-white/20 text-white hover:bg-white hover:text-black transition-colors text-sm"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// VEHICLES EDITOR
// ═══════════════════════════════════════════════════════════


const VehiclesTab = ({ vehicles, settings }) => {
  const [draft, setDraft] = useState({ make: "", model: "", size: "Sedan", body_type: "sedan" });
  const sizeOptions = Object.keys(settings.size_multipliers || { Sedan: 1 });

  const add = async () => {
    if (!draft.make || !draft.model) return;
    const { error } = await supabase.from("vehicles").insert(draft);
    if (error) toast(error.message, "err"); else setDraft({ make: "", model: "", size: "Sedan", body_type: "sedan" });
  };

  const update = async (id, patch) => {
    const { error } = await supabase.from("vehicles").update(patch).eq("id", id);
    if (error) toast(error.message, "err");
  };

  const remove = async (id) => {
    if (!confirm("Remove this vehicle from the catalogue?")) return;
    const { error } = await supabase.from("vehicles").delete().eq("id", id);
    if (error) toast(error.message, "err");
  };

  const selectCls = "w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white capitalize";

  return (
    <div>
      <p className="text-xs text-gray-500 mb-3">
        <span className="text-gray-400">Size</span> sets the price multiplier. <span className="text-gray-400">Body type</span> picks which 3D model the customer sees.
      </p>

      {/* Add row */}
      <div className="bg-black border border-white/10 p-4 mb-6 grid grid-cols-1 md:grid-cols-[1fr,1fr,1fr,1fr,auto] gap-3 items-end">
        <Field label="Make">
          <TextInput value={draft.make} onChange={(e) => setDraft({ ...draft, make: e.target.value })} placeholder="Toyota" />
        </Field>
        <Field label="Model">
          <TextInput value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} placeholder="Corolla" />
        </Field>
        <Field label="Size (price)">
          <select value={draft.size} onChange={(e) => setDraft({ ...draft, size: e.target.value })} className={selectCls}>
            {sizeOptions.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Body (3D)">
          <select value={draft.body_type} onChange={(e) => setDraft({ ...draft, body_type: e.target.value })} className={selectCls}>
            {BODY_TYPES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </Field>
        <Btn primary onClick={add} icon={Plus}>Add</Btn>
      </div>

      {/* Table */}
      <div className="border border-white/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-white/5">
            <tr className="text-[10px] uppercase tracking-widest text-gray-500">
              <th className="p-3 text-left font-normal">Make</th>
              <th className="p-3 text-left font-normal">Model</th>
              <th className="p-3 text-left font-normal">Size</th>
              <th className="p-3 text-left font-normal">Body Type</th>
              <th className="p-3 text-right font-normal w-24"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {vehicles.map((v) => (
              <tr key={v.id} className="hover:bg-white/[0.02]">
                <td className="p-3">
                  <TextInput defaultValue={v.make} onBlur={(e) => e.target.value !== v.make && update(v.id, { make: e.target.value })} />
                </td>
                <td className="p-3">
                  <TextInput defaultValue={v.model} onBlur={(e) => e.target.value !== v.model && update(v.id, { model: e.target.value })} />
                </td>
                <td className="p-3">
                  <select defaultValue={v.size} onChange={(e) => update(v.id, { size: e.target.value })} className={selectCls}>
                    {sizeOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="p-3">
                  <select defaultValue={v.body_type || "sedan"} onChange={(e) => update(v.id, { body_type: e.target.value })} className={selectCls}>
                    {BODY_TYPES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </td>
                <td className="p-3 text-right">
                  <button onClick={() => remove(v.id)} className="text-gray-600 hover:text-red-500 transition-colors p-1">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {vehicles.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-gray-600 text-sm">No vehicles yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// PACKAGES EDITOR
// ═══════════════════════════════════════════════════════════

const PackageRow = ({ p, currency, sizes = [], onSave, onDelete }) => {
  const [edit, setEdit] = useState(p);
  const [open, setOpen]  = useState(false);

  const set = (k, v) => setEdit({ ...edit, [k]: v });
  const setRating = (k, v) => setEdit({ ...edit, ratings: { ...edit.ratings, [k]: Number(v) } });
  const setCredit = (k, v) => setEdit({ ...edit, credits: { ...edit.credits, [k]: Number(v) } });

  return (
    <div className="border border-white/10 mb-3">
      <div className="p-4 flex items-center justify-between cursor-pointer hover:bg-white/[0.02]" onClick={() => setOpen(!open)}>
        <div>
          <div className="text-[10px] font-mono text-gray-600">{p.category || "Packages"} · {p.brand} · ID: {p.id}</div>
          <div className="text-white font-medium">{p.name}</div>
          <div className="text-xs text-gray-500">
            {p.price_on_request ? "On request" : `from ${formatMoney(packageFromPrice(p), currency)}`}
            {p.duration ? ` · ${p.duration}` : ""}{p.warranty ? ` · ${p.warranty}` : ""}
          </div>
        </div>
        <div className="text-xs text-gray-500 uppercase tracking-wider">{open ? "Collapse" : "Edit"}</div>
      </div>

      {open && (
        <div className="p-5 border-t border-white/10 bg-white/[0.015]">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-5">
            <Field label="ID (no spaces)"><TextInput value={edit.id} onChange={(e) => set("id", e.target.value)} /></Field>
            <Field label="Category (tab on the booking page)"><TextInput value={edit.category || ""} onChange={(e) => set("category", e.target.value)} placeholder="PPF / Ceramic / Tint / Detailing" /></Field>
            <Field label="Duration"><TextInput value={edit.duration || ""} onChange={(e) => set("duration", e.target.value)} placeholder="4–5 days" /></Field>
            <Field label="Brand"><TextInput value={edit.brand} onChange={(e) => set("brand", e.target.value)} /></Field>
            <Field label="Name"><TextInput value={edit.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Film Type"><TextInput value={edit.film_type || ""} onChange={(e) => set("film_type", e.target.value)} /></Field>
            <Field label="Material"><TextInput value={edit.material || ""} onChange={(e) => set("material", e.target.value)} /></Field>
            <Field label={`Base Price (${currency || "AED"})`}><NumInput value={edit.base_price} onChange={(e) => set("base_price", Number(e.target.value))} /></Field>
            <Field label="Microns"><NumInput value={edit.microns || ""} onChange={(e) => set("microns", Number(e.target.value))} /></Field>
            <Field label="Durability"><TextInput value={edit.durability || ""} onChange={(e) => set("durability", e.target.value)} /></Field>
            <Field label="Warranty"><TextInput value={edit.warranty || ""} onChange={(e) => set("warranty", e.target.value)} /></Field>
          </div>

          <div className="flex flex-wrap gap-6 mb-4">
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" checked={!!edit.price_on_request} onChange={(e) => set("price_on_request", e.target.checked)} />
              Price on request (quote on WhatsApp)
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" checked={edit.panel_select !== false} onChange={(e) => set("panel_select", e.target.checked)} />
              Customer picks panels (film packages)
            </label>
          </div>

          {sizes.length > 0 && !edit.price_on_request && (
            <div className="mb-4">
              <div className="text-[10px] uppercase text-gray-500 tracking-wider font-mono mb-1.5">Price per size class (leave empty to use base price × multiplier)</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {sizes.map((sz) => (
                  <Field key={sz} label={sz}>
                    <NumInput
                      value={edit.size_prices?.[sz] ?? ""}
                      onChange={(e) => {
                        const next = { ...(edit.size_prices || {}) };
                        if (e.target.value === "") delete next[sz]; else next[sz] = Number(e.target.value);
                        set("size_prices", next);
                      }}
                    />
                  </Field>
                ))}
              </div>
            </div>
          )}

          <Field label="Short description">
            <TextInput value={edit.description || ""} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <div className="h-4" />

          <Field label="Features (one per line)">
            <textarea
              value={(edit.features || []).join("\n")}
              onChange={(e) => set("features", e.target.value.split("\n").filter(Boolean))}
              rows={4}
              className="w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white"
            />
          </Field>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
            {["selfHealing", "chemResistance", "scratchResistance", "hydrophobic"].map((k) => (
              <Field key={k} label={`${k} (0–3)`}>
                <NumInput min={0} max={3} value={edit.ratings?.[k] ?? 0} onChange={(e) => setRating(k, e.target.value)} />
              </Field>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4">
            {["wash", "towel", "shampoo"].map((k) => (
              <Field key={k} label={`Credits: ${k}`}>
                <NumInput min={0} value={edit.credits?.[k] ?? 0} onChange={(e) => setCredit(k, e.target.value)} />
              </Field>
            ))}
          </div>

          <div className="flex justify-between mt-6">
            <Btn danger onClick={() => onDelete(p.id)} icon={Trash2}>Delete</Btn>
            <div className="flex gap-2">
              <Btn onClick={() => { setEdit(p); setOpen(false); }} icon={X}>Cancel</Btn>
              <Btn primary onClick={() => { onSave(p.id, edit); setOpen(false); }} icon={Save}>Save</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const PackagesTab = ({ packages, currency, sizes = [] }) => {
  const [showNew, setShowNew] = useState(false);
  const [draft, setDraft] = useState({
    id: "", brand: "", name: "", base_price: 0, microns: 150, material: "TPU",
    durability: "", warranty: "", features: [], ratings: {}, credits: {},
  });

  const save = async (id, patch) => {
    // If id changed, that's an insert+delete dance. Keep simple: only allow id change on create.
    const { error } = await supabase.from("packages").update(patch).eq("id", id);
    if (error) toast(error.message, "err");
  };

  const create = async () => {
    if (!draft.id || !draft.name) { toast("ID and name are required.", "err"); return; }
    const { error } = await supabase.from("packages").insert(draft);
    if (error) toast(error.message, "err");
    else {
      setDraft({ id: "", brand: "", name: "", base_price: 0, microns: 150, material: "TPU", durability: "", warranty: "", features: [], ratings: {}, credits: {} });
      setShowNew(false);
    }
  };

  const remove = async (id) => {
    if (!confirm("Delete this package? Existing bookings using it will keep their data but won't render the package details.")) return;
    const { error } = await supabase.from("packages").delete().eq("id", id);
    if (error) toast(error.message, "err");
  };

  return (
    <div>
      <div className="flex justify-end mb-4">
        <Btn primary icon={Plus} onClick={() => setShowNew(!showNew)}>{showNew ? "Close" : "New Package"}</Btn>
      </div>

      {showNew && (
        <div className="border border-white/20 p-5 mb-6 bg-white/[0.02]">
          <h4 className="text-white text-sm uppercase tracking-wider mb-4">New Package</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
            <Field label="ID (no spaces, lowercase)">
              <TextInput value={draft.id} onChange={(e) => setDraft({ ...draft, id: e.target.value.toLowerCase().replace(/\s+/g, "_") })} placeholder="my_package" />
            </Field>
            <Field label="Brand"><TextInput value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} /></Field>
            <Field label="Name"><TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label={`Base Price (${currency || "AED"})`}><NumInput value={draft.base_price} onChange={(e) => setDraft({ ...draft, base_price: Number(e.target.value) })} /></Field>
            <Field label="Microns"><NumInput value={draft.microns} onChange={(e) => setDraft({ ...draft, microns: Number(e.target.value) })} /></Field>
            <Field label="Material"><TextInput value={draft.material} onChange={(e) => setDraft({ ...draft, material: e.target.value })} /></Field>
          </div>
          <p className="text-xs text-gray-500 mb-3">Create now with basics, then expand the row below to fill features, ratings, and credits.</p>
          <Btn primary icon={Save} onClick={create}>Create</Btn>
        </div>
      )}

      {packages.map((p) => <PackageRow key={p.id} p={p} currency={currency} sizes={sizes} onSave={save} onDelete={remove} />)}
      {packages.length === 0 && <div className="text-center py-12 text-gray-600 text-sm">No packages yet.</div>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// ADDONS EDITOR
// ═══════════════════════════════════════════════════════════

const AddonsTab = ({ addons, currency }) => {
  const [draft, setDraft] = useState({ id: "", name: "", price: 0 });

  const add = async () => {
    if (!draft.id || !draft.name) return;
    const { error } = await supabase.from("addons").insert(draft);
    if (error) toast(error.message, "err"); else setDraft({ id: "", name: "", price: 0 });
  };

  const update = async (id, patch) => {
    const { error } = await supabase.from("addons").update(patch).eq("id", id);
    if (error) toast(error.message, "err");
  };

  const remove = async (id) => {
    if (!confirm("Remove this add-on?")) return;
    const { error } = await supabase.from("addons").delete().eq("id", id);
    if (error) toast(error.message, "err");
  };

  return (
    <div>
      <div className="bg-black border border-white/10 p-4 mb-6 grid grid-cols-1 md:grid-cols-[1fr,2fr,1fr,auto] gap-3 items-end">
        <Field label="ID (lowercase)">
          <TextInput value={draft.id} onChange={(e) => setDraft({ ...draft, id: e.target.value.toLowerCase().replace(/\s+/g, "_") })} placeholder="new_addon" />
        </Field>
        <Field label="Name"><TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
        <Field label={`Price (${currency || "AED"})`}><NumInput value={draft.price} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })} /></Field>
        <Btn primary onClick={add} icon={Plus}>Add</Btn>
      </div>

      <div className="border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/5">
            <tr className="text-[10px] uppercase tracking-widest text-gray-500">
              <th className="p-3 text-left font-normal w-1/4">ID</th>
              <th className="p-3 text-left font-normal">Name</th>
              <th className="p-3 text-left font-normal w-1/6">Price</th>
              <th className="p-3 text-right font-normal w-24"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {addons.map((a) => (
              <tr key={a.id} className="hover:bg-white/[0.02]">
                <td className="p-3 font-mono text-xs text-gray-500">{a.id}</td>
                <td className="p-3">
                  <TextInput defaultValue={a.name} onBlur={(e) => e.target.value !== a.name && update(a.id, { name: e.target.value })} />
                </td>
                <td className="p-3">
                  <NumInput defaultValue={a.price} onBlur={(e) => Number(e.target.value) !== a.price && update(a.id, { price: Number(e.target.value) })} />
                </td>
                <td className="p-3 text-right">
                  <button onClick={() => remove(a.id)} className="text-gray-600 hover:text-red-500 p-1">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {addons.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-gray-600 text-sm">No add-ons yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// STAGES EDITOR
// ═══════════════════════════════════════════════════════════

const StagesTab = ({ stages }) => {
  const [draft, setDraft] = useState({ name: "", is_final: false });

  const add = async () => {
    if (!draft.name) return;
    const nextOrder = (stages[stages.length - 1]?.sort_order || 0) + 1;
    const { error } = await supabase.from("stages").insert({ ...draft, sort_order: nextOrder });
    if (error) toast(error.message, "err"); else setDraft({ name: "", is_final: false });
  };

  const update = async (id, patch) => {
    const { error } = await supabase.from("stages").update(patch).eq("id", id);
    if (error) toast(error.message, "err");
  };

  const remove = async (id) => {
    if (!confirm("Delete this stage? Bookings with this stage will appear off-pipeline.")) return;
    const { error } = await supabase.from("stages").delete().eq("id", id);
    if (error) toast(error.message, "err");
  };

  const move = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= stages.length) return;
    const a = stages[idx], b = stages[target];
    await supabase.from("stages").update({ sort_order: b.sort_order }).eq("id", a.id);
    await supabase.from("stages").update({ sort_order: a.sort_order }).eq("id", b.id);
  };

  return (
    <div>
      <div className="bg-black border border-white/10 p-4 mb-6 grid grid-cols-1 md:grid-cols-[2fr,auto,auto] gap-3 items-end">
        <Field label="Stage name">
          <TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Detailing" />
        </Field>
        <label className="flex items-center gap-2 text-xs text-gray-400 uppercase tracking-wider pb-2.5">
          <input type="checkbox" checked={draft.is_final} onChange={(e) => setDraft({ ...draft, is_final: e.target.checked })} />
          Final stage
        </label>
        <Btn primary onClick={add} icon={Plus}>Add</Btn>
      </div>

      <p className="text-xs text-gray-500 mb-3">Use ↑ ↓ to reorder. The first stage ticked Final (and every stage after it) counts as ready for collection.</p>

      <div className="border border-white/10">
        {stages.map((s, idx) => (
          <div key={s.id} className="flex items-center gap-3 p-3 border-b border-white/5 last:border-b-0 hover:bg-white/[0.02]">
            <span className="text-[10px] font-mono text-gray-600 w-6">{idx + 1}</span>
            <div className="flex flex-col gap-0.5">
              <button disabled={idx === 0} onClick={() => move(idx, -1)} className="text-gray-600 hover:text-white disabled:opacity-20">
                <ArrowUp size={11} />
              </button>
              <button disabled={idx === stages.length - 1} onClick={() => move(idx, 1)} className="text-gray-600 hover:text-white disabled:opacity-20">
                <ArrowDown size={11} />
              </button>
            </div>
            <div className="flex-1 grid gap-1.5">
              <TextInput
                defaultValue={s.name}
                onBlur={(e) => e.target.value !== s.name && update(s.id, { name: e.target.value })}
              />
              <TextInput
                defaultValue={s.description || ""}
                placeholder="What happens here (shown to the customer)"
                onBlur={(e) => e.target.value !== (s.description || "") && update(s.id, { description: e.target.value })}
                className="text-xs"
              />
            </div>
            <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-gray-500">
              <input type="checkbox" checked={s.is_final} onChange={(e) => update(s.id, { is_final: e.target.checked })} />
              Final
            </label>
            <button onClick={() => remove(s.id)} className="text-gray-600 hover:text-red-500 p-1">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {stages.length === 0 && <div className="p-8 text-center text-gray-600 text-sm">No stages — your pipeline is empty.</div>}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// PANELS EDITOR
// ═══════════════════════════════════════════════════════════


const PanelsTab = ({ panels }) => {
  const [draft, setDraft] = useState({ id: "", label: "", mesh_id: "" });

  const move = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= panels.length) return;
    const a = panels[idx], b = panels[target];
    await supabase.from("panels").update({ sort_order: b.sort_order }).eq("id", a.id);
    await supabase.from("panels").update({ sort_order: a.sort_order }).eq("id", b.id);
  };

  const update = async (id, patch) => {
    const { error } = await supabase.from("panels").update(patch).eq("id", id);
    if (error) toast(error.message, "err");
  };

  const add = async () => {
    const id = draft.id.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
    if (!id || !draft.label.trim()) { toast("Key and name are required", "err"); return; }
    const nextOrder = (panels[panels.length - 1]?.sort_order || 0) + 1;
    const { error } = await supabase.from("panels").insert({
      id, label: draft.label.trim(), mesh_id: draft.mesh_id || null, sort_order: nextOrder,
    });
    if (error) toast(error.message, "err"); else setDraft({ id: "", label: "", mesh_id: "" });
  };

  const remove = async (id) => {
    if (!confirm("Remove this panel? Past bookings keep it in their history.")) return;
    const { error } = await supabase.from("panels").delete().eq("id", id);
    if (error) toast(error.message, "err");
  };

  const selectCls = "w-full bg-black border border-white/15 text-white px-2 py-2 text-xs focus:outline-none focus:border-white";

  return (
    <div>
      <p className="text-xs text-gray-500 mb-3">
        Panels customers can pick for film packages. <span className="text-gray-400">3D surface</span> is the part of the
        3D car that lights up; panels without one (bumpers, door edges) are picked from the list.
      </p>

      <div className="bg-black border border-white/10 p-4 mb-5 grid grid-cols-1 md:grid-cols-[1fr,1.5fr,1fr,auto] gap-3 items-end">
        <Field label="Key"><TextInput value={draft.id} onChange={(e) => setDraft({ ...draft, id: e.target.value })} placeholder="front_bumper" /></Field>
        <Field label="Name customers see"><TextInput value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="Front bumper" /></Field>
        <Field label="3D surface">
          <select value={draft.mesh_id} onChange={(e) => setDraft({ ...draft, mesh_id: e.target.value })} className={selectCls}>
            <option value="">None (list only)</option>
            {MESH_IDS.map((m) => <option key={m} value={m}>{MESH_LABELS[m]}</option>)}
          </select>
        </Field>
        <Btn primary onClick={add} icon={Plus}>Add</Btn>
      </div>

      <div className="border border-white/10">
        {panels.map((p, idx) => (
          <div key={p.id} className="grid grid-cols-[auto,1fr,auto] md:grid-cols-[auto,1.5fr,1fr,auto] items-center gap-3 p-3 border-b border-white/5 last:border-b-0 hover:bg-white/[0.02]">
            <div className="flex flex-col gap-0.5">
              <button disabled={idx === 0} onClick={() => move(idx, -1)} className="text-gray-600 hover:text-white disabled:opacity-20" aria-label="Move up">
                <ArrowUp size={11} />
              </button>
              <button disabled={idx === panels.length - 1} onClick={() => move(idx, 1)} className="text-gray-600 hover:text-white disabled:opacity-20" aria-label="Move down">
                <ArrowDown size={11} />
              </button>
            </div>
            <div>
              <TextInput defaultValue={panelLabel(p)} onBlur={(e) => e.target.value !== panelLabel(p) && update(p.id, { label: e.target.value })} />
              <div className="text-[10px] font-mono text-gray-600 mt-1">{p.id}</div>
            </div>
            <select defaultValue={p.mesh_id || ""} onChange={(e) => update(p.id, { mesh_id: e.target.value || null })} className={`${selectCls} hidden md:block`}>
              <option value="">None (list only)</option>
              {MESH_IDS.map((m) => <option key={m} value={m}>{MESH_LABELS[m]}</option>)}
            </select>
            <button onClick={() => remove(p.id)} className="text-gray-600 hover:text-red-500 transition-colors p-1" aria-label="Remove panel">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {panels.length === 0 && <div className="p-8 text-center text-gray-600 text-sm">No panels yet.</div>}
      </div>
    </div>
  );
};


// ═══════════════════════════════════════════════════════════
// SETTINGS TAB
// ═══════════════════════════════════════════════════════════

// ── Branding: logo, colours, font (feeds src/theme.js) ─────
const FONT_CHOICES = ["Archivo", "Poppins", "Inter", "Montserrat", "Manrope", "Sora"];
const COLOR_FIELDS = [
  ["accent", "Accent"],
  ["accent_strong", "Accent (hover)"],
  ["bg", "Background"],
  ["surface", "Panels"],
  ["price", "Prices"],
];

const BrandingSection = ({ edit, setEdit }) => {
  const theme = { ...NEUTRAL_THEME, ...(edit.theme || {}) };
  const setTheme = (k, v) => setEdit({ ...edit, theme: { ...(edit.theme || {}), [k]: v } });

  return (
    <div className="border border-white/10 p-5 mb-5">
      <h4 className="text-white text-sm uppercase tracking-wider mb-1">Branding</h4>
      <p className="text-xs text-gray-500 mb-4">Logo, colours and font for the whole app. Save to apply.</p>
      <div className="grid grid-cols-1 md:grid-cols-[1fr,auto] gap-4 items-end mb-4">
        <Field label="Logo URL (PNG or SVG)">
          <TextInput value={edit.logo_url || ""} onChange={(e) => setEdit({ ...edit, logo_url: e.target.value })} placeholder="/brands/your-studio/logo.png" />
        </Field>
        <div className="h-12 w-32 border border-white/10 flex items-center justify-center bg-black">
          {edit.logo_url ? <img src={edit.logo_url} alt="Logo preview" className="max-h-10 max-w-28 object-contain" /> : <span className="text-[10px] text-gray-600 font-mono">NO LOGO</span>}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mb-4">
        {COLOR_FIELDS.map(([k, label]) => (
          <Field key={k} label={label}>
            <div className="flex items-center gap-2">
              <input type="color" value={theme[k]} onChange={(e) => setTheme(k, e.target.value)} className="h-9 w-10 bg-transparent border border-white/15 cursor-pointer" aria-label={label} />
              <TextInput value={theme[k]} onChange={(e) => setTheme(k, e.target.value)} className="font-mono text-xs" />
            </div>
          </Field>
        ))}
      </div>
      <Field label="Font">
        <select value={theme.font} onChange={(e) => setEdit({ ...edit, theme: { ...(edit.theme || {}), font: e.target.value, display_font: e.target.value } })}
          className="w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white md:w-80">
          {FONT_CHOICES.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </Field>
    </div>
  );
};

// ── Promo banner on the home screen ────────────────────────
const PromoSection = ({ edit, setEdit }) => {
  const promo = edit.promo || { title: "", valid_until: "", items: [] };
  const setPromo = (patch) => setEdit({ ...edit, promo: { ...promo, ...patch } });
  const itemsText = (promo.items || []).map((i) => `${i.label} | ${i.price}`).join("\n");

  return (
    <div className="border border-white/10 p-5 mb-5">
      <h4 className="text-white text-sm uppercase tracking-wider mb-1">Promotion</h4>
      <p className="text-xs text-gray-500 mb-4">Shown on the home screen until the end date. Leave the title empty to hide it.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
        <Field label="Title"><TextInput value={promo.title || ""} onChange={(e) => setPromo({ title: e.target.value })} placeholder="Winter offer" /></Field>
        <Field label="Valid until"><TextInput type="date" value={promo.valid_until || ""} onChange={(e) => setPromo({ valid_until: e.target.value })} /></Field>
      </div>
      <Field label="Offers (one per line: label | price)">
        <textarea
          defaultValue={itemsText}
          onBlur={(e) => setPromo({
            items: e.target.value.split("\n").map((l) => l.split("|")).filter((p) => p[0]?.trim())
              .map(([label, price]) => ({ label: label.trim(), price: Number(String(price || "").replace(/[^\d.]/g, "")) || 0 })),
          })}
          rows={3}
          className="w-full bg-black border border-white/15 text-white px-3 py-2 text-sm font-mono focus:outline-none focus:border-white"
        />
      </Field>
    </div>
  );
};

const SettingsTab = ({ settings }) => {
  const [edit, setEdit] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [alertText, setAlertText] = useState(null); // null until loaded; staff-only table

  useEffect(() => {
    let live = true;
    supabase.from("shop_private").select("alert_whatsapp").eq("id", 1).maybeSingle()
      .then(({ data }) => { if (live) setAlertText((data?.alert_whatsapp || []).join("\n")); });
    return () => { live = false; };
  }, []);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("shop_settings")
      .update({
        shop_name: edit.shop_name,
        tagline: edit.tagline,
        city: edit.city,
        contact_phone: edit.contact_phone,
        contact_email: edit.contact_email,
        currency: edit.currency,
        bay_limit: edit.bay_limit,
        bays: Math.max(1, Math.min(50, Number(edit.bays) || 4)),
        tax_number: (edit.tax_number || "").trim() || null,
        vat_rate: edit.vat_rate === "" || edit.vat_rate == null ? null : Number(edit.vat_rate),
        size_multipliers: edit.size_multipliers,
        logo_url: edit.logo_url || "",
        theme: edit.theme || {},
        locale: edit.locale || "en",
        timezone: edit.timezone || "UTC",
        whatsapp: edit.whatsapp || "",
        address_label: edit.address_label || "",
        social_links: String(edit.social_text ?? (edit.social_links || []).join("\n"))
          .split(/\s+/).map((u) => u.trim()).filter((u) => /^https:\/\/\S+$/.test(u)),
        google_review_url: edit.google_review_url || "",
        promo: edit.promo?.title ? edit.promo : null,
        demo_notice: edit.demo_notice || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    let alertError = null;
    if (!error && alertText !== null) {
      const nums = alertText.split(/[\n,]+/).map((n) => n.trim()).filter((n) => n.replace(/\D/g, "").length >= 8);
      ({ error: alertError } = await supabase.from("shop_private")
        .update({ alert_whatsapp: nums, updated_at: new Date().toISOString() }).eq("id", 1));
    }
    setSaving(false);
    if (error || alertError) toast((error || alertError).message, "err");
    else toast("Settings saved");
  };

  const setMult = (key, val) => {
    setEdit({
      ...edit,
      size_multipliers: { ...edit.size_multipliers, [key]: Number(val) || 0 },
    });
  };

  const addSize = () => {
    const name = prompt("Size class name (e.g. XL):");
    if (!name) return;
    setEdit({ ...edit, size_multipliers: { ...edit.size_multipliers, [name]: 1.0 } });
  };

  const removeSize = (key) => {
    if (!confirm(`Remove size class "${key}"? Vehicles using it will keep the label but lose pricing.`)) return;
    const m = { ...edit.size_multipliers };
    delete m[key];
    setEdit({ ...edit, size_multipliers: m });
  };

  return (
    <div className="max-w-3xl">
      <div className="border border-white/10 p-5 mb-5">
        <h4 className="text-white text-sm uppercase tracking-wider mb-4">Shop Identity</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Shop Name"><TextInput value={edit.shop_name || ""} onChange={(e) => setEdit({ ...edit, shop_name: e.target.value })} /></Field>
          <Field label="City"><TextInput value={edit.city || ""} onChange={(e) => setEdit({ ...edit, city: e.target.value })} /></Field>
          <Field label="Tagline"><TextInput value={edit.tagline || ""} onChange={(e) => setEdit({ ...edit, tagline: e.target.value })} className="md:col-span-2" /></Field>
          <Field label="Contact Phone"><TextInput value={edit.contact_phone || ""} onChange={(e) => setEdit({ ...edit, contact_phone: e.target.value })} /></Field>
          <Field label="Contact Email"><TextInput value={edit.contact_email || ""} onChange={(e) => setEdit({ ...edit, contact_email: e.target.value })} /></Field>
          <Field label="WhatsApp number (with country code)"><TextInput value={edit.whatsapp || ""} onChange={(e) => setEdit({ ...edit, whatsapp: e.target.value })} placeholder="+971 50 000 0000" /></Field>
          <Field label="Address label"><TextInput value={edit.address_label || ""} onChange={(e) => setEdit({ ...edit, address_label: e.target.value })} placeholder="Street / area, City" /></Field>
          <Field label="Social profiles (one link per line, shown as icons in the footer)">
            <textarea rows={4} className="field" value={edit.social_text ?? (edit.social_links || []).join("\n")} onChange={(e) => setEdit({ ...edit, social_text: e.target.value })} placeholder="https://www.instagram.com/yourstudio" />
          </Field>
          <Field label="New-booking WhatsApp alerts (one number per line, with country code; private to staff)">
            <textarea rows={2} className="field" disabled={alertText === null} value={alertText ?? ""} onChange={(e) => setAlertText(e.target.value)} placeholder="+971 50 000 0000" />
          </Field>
          <Field label="Google review link"><TextInput value={edit.google_review_url || ""} onChange={(e) => setEdit({ ...edit, google_review_url: e.target.value })} placeholder="https://g.page/r/…/review" /></Field>
          <Field label="Locale (number and date format)"><TextInput value={edit.locale || ""} onChange={(e) => setEdit({ ...edit, locale: e.target.value })} placeholder="en-AE" /></Field>
          <Field label="Time zone"><TextInput value={edit.timezone || ""} onChange={(e) => setEdit({ ...edit, timezone: e.target.value })} placeholder="Asia/Dubai" /></Field>
          <Field label="Demo notice (banner; leave empty for a live studio)"><TextInput value={edit.demo_notice || ""} onChange={(e) => setEdit({ ...edit, demo_notice: e.target.value })} placeholder="Demo, not a live booking site" /></Field>
        </div>
      </div>

      <BrandingSection edit={edit} setEdit={setEdit} />
      <PromoSection edit={edit} setEdit={setEdit} />

      <div className="border border-white/10 p-5 mb-5">
        <h4 className="text-white text-sm uppercase tracking-wider mb-4">Currency</h4>
        <Field label="Display currency (applies across the whole app)">
          <select
            value={edit.currency || "AED"}
            onChange={(e) => setEdit({ ...edit, currency: e.target.value })}
            className="w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white md:w-80"
          >
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </Field>
        <p className="text-[10px] text-gray-600 mt-2">
          Prices are stored as plain numbers; changing this only changes how they're displayed.
        </p>
      </div>

      <div className="border border-white/10 p-5 mb-5">
        <h4 className="text-white text-sm uppercase tracking-wider mb-4">Tax and invoices</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Tax registration number (TRN)">
            <TextInput value={edit.tax_number || ""} onChange={(e) => setEdit({ ...edit, tax_number: e.target.value })} placeholder="15 digits, from your VAT certificate" className="tnum" />
          </Field>
          <Field label="VAT included in prices (%)">
            <NumInput min="0" max="50" step="0.5" value={edit.vat_rate ?? ""} onChange={(e) => setEdit({ ...edit, vat_rate: e.target.value })} placeholder="5" className="md:w-32" />
          </Field>
        </div>
        <p className="text-[12px] text-gray-500 mt-3">With a TRN, invoices are titled Tax Invoice and show it. Leave VAT empty to use the usual rate for your currency.</p>
      </div>

      <div className="border border-white/10 p-5 mb-5">
        <h4 className="text-white text-sm uppercase tracking-wider mb-4">Capacity</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Working bays in the studio">
            <NumInput min="1" max="50" value={edit.bays ?? 4} onChange={(e) => setEdit({ ...edit, bays: Number(e.target.value) })} className="md:w-32" />
          </Field>
          <Field label="Most bookings per day (customers can't pick a full day)">
            <NumInput value={edit.bay_limit} onChange={(e) => setEdit({ ...edit, bay_limit: Number(e.target.value) })} className="md:w-32" />
          </Field>
        </div>
      </div>

      <div className="border border-white/10 p-5 mb-5">
        <div className="flex justify-between items-center mb-4">
          <h4 className="text-white text-sm uppercase tracking-wider">Size Multipliers</h4>
          <Btn icon={Plus} onClick={addSize}>Add Size</Btn>
        </div>
        <p className="text-xs text-gray-500 mb-3">Price multiplier per vehicle size class. 1.0 = base. 1.2 = 20% more.</p>
        <div className="space-y-2">
          {Object.entries(edit.size_multipliers || {}).map(([k, v]) => (
            <div key={k} className="flex items-center gap-3">
              <span className="text-white font-mono text-sm w-24">{k}</span>
              <NumInput step="0.05" value={v} onChange={(e) => setMult(k, e.target.value)} className="w-32" />
              <span className="text-gray-500 text-xs">× base</span>
              <button onClick={() => removeSize(k)} className="text-gray-600 hover:text-red-500 p-1 ml-auto">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="border border-white/10 p-5 mb-5">
        <h4 className="text-white text-sm uppercase tracking-wider mb-4">Staff Access</h4>
        <p className="text-gray-400 text-sm">
          Admin access uses secure staff logins (email + password). Each staff member signs in with their own account.
        </p>
        <p className="text-[11px] text-gray-500 mt-3 leading-relaxed">
          To add staff: create the login in your Supabase dashboard → <span className="text-gray-300 font-mono">Authentication → Users</span> →
          <span className="text-gray-300"> "Add user"</span>, then add that user to the <span className="text-gray-300 font-mono">staff</span> table.
          A login that isn't on the staff list can't open this console or see any bookings.
        </p>
      </div>

      <div className="flex justify-end">
        <Btn primary icon={Save} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save Settings"}</Btn>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// CALENDAR TAB — month grid + day editor
// ═══════════════════════════════════════════════════════════

// Local YYYY-MM-DD (avoids UTC off-by-one from toISOString)
const ymd = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];


// Per-stage photo uploads — staff documents the car as it moves through
// the pipeline; customers see these live on the tracking page.
// The storage bucket accepts the same list (see the hardening migration).
const MEDIA_EXT = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
};
const PhotosSection = ({ booking, stages }) => {
  const [photos, setPhotos] = useState([]);
  const [stage, setStage] = useState(booking.status);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);

  const load = async () => {
    const { data } = await supabase
      .from("booking_photos")
      .select("*")
      .eq("booking_id", booking.id)
      .order("created_at");
    setPhotos(data || []);
  };
  useEffect(() => { load(); }, [booking.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (file) => {
    if (!file) return;
    const video = file.type.startsWith("video/");
    if (!MEDIA_EXT[file.type]) { toast("Please choose a photo (JPG, PNG, WebP, HEIC) or a video (MP4, MOV, WebM)", "err"); return; }
    if (file.size > (video ? 50 : 8) * 1024 * 1024) { toast(video ? "Video too large (max 50 MB)" : "Image too large (max 8 MB)", "err"); return; }
    setUploading(true);
    // Named from the file's type, never from the name it arrived with
    const ext = MEDIA_EXT[file.type];
    const path = `${booking.id}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("stage-photos").upload(path, file, { contentType: file.type });
    if (upErr) { setUploading(false); toast("Upload failed: " + upErr.message, "err"); return; }
    const { data: pub } = supabase.storage.from("stage-photos").getPublicUrl(path);
    const { error: dbErr } = await supabase.from("booking_photos").insert({
      booking_id: booking.id, stage, url: pub.publicUrl, storage_path: path,
    });
    setUploading(false);
    if (dbErr) { toast("Save failed: " + dbErr.message, "err"); return; }
    toast(`Photo added to ${stage}`);
    load();
  };

  const removePhoto = async (p) => {
    if (!confirm("Delete this photo?")) return;
    await supabase.storage.from("stage-photos").remove([p.storage_path]);
    const { error } = await supabase.from("booking_photos").delete().eq("id", p.id);
    if (error) toast(error.message, "err");
    else { toast("Photo deleted"); load(); }
  };

  return (
    <div className="mt-6 pt-5 border-t border-white/10">
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] font-mono text-gray-600 tracking-widest uppercase flex items-center gap-1.5">
          <Camera size={11} /> Stage Photos · {photos.length}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="bg-black border border-white/15 text-white px-2 py-1.5 text-xs focus:outline-none focus:border-white"
          >
            {stages.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
          <label className={`flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-wider cursor-pointer transition-all ${
            uploading ? "bg-white/10 text-gray-500" : "bg-white text-black hover:bg-gray-200"
          }`}>
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
            {uploading ? "Uploading…" : "Add Photo"}
            <input
              type="file" accept="image/*,video/*" capture="environment" className="hidden"
              disabled={uploading}
              onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }}
            />
          </label>
        </div>
      </div>
      <p className="text-[11px] text-gray-600 mb-3">
        Photos appear instantly on the customer's tracking page under the selected stage.
      </p>
      {photos.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
          {photos.map((p) => (
            <div key={p.id} className="relative group aspect-square border border-white/10 overflow-hidden">
              {isVideo(p.url) ? (
                <video src={p.url} muted playsInline preload="metadata"
                  className="w-full h-full object-cover cursor-pointer" onClick={() => setPreview(p)} />
              ) : (
                <img
                  src={p.url} alt={p.stage} loading="lazy"
                  className="w-full h-full object-cover cursor-pointer"
                  onClick={() => setPreview(p)}
                />
              )}
              <button
                onClick={() => removePhoto(p)}
                className="absolute top-1 right-1 p-1 bg-black/70 text-gray-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Delete photo"
              >
                <Trash2 size={11} />
              </button>
              <div className="absolute bottom-0 inset-x-0 bg-black/70 px-1 py-0.5 text-[8px] font-mono text-gray-400 truncate">
                {p.stage}
              </div>
            </div>
          ))}
        </div>
      )}
      <Lightbox photo={preview} onClose={() => setPreview(null)} />
    </div>
  );
};

// Edit modal for a single booking
const BookingEditor = ({ booking, stages, packages, panels = [], vehicles = [], addons = [], settings, currency, bays = 4, onClose }) => {
  const [edit, setEdit] = useState(booking);
  const [saving, setSaving] = useState(false);

  // Resolve body type for the 3D car from the vehicle catalogue
  const matchedVehicle = vehicles.find(
    (v) => v.make === edit.vehicle_make && v.model === edit.vehicle_model
  );
  const bodyType = matchedVehicle?.body_type || "sedan";

  const set = (k, v) => setEdit({ ...edit, [k]: v });

  const togglePanel = (id) =>
    setEdit((e) => {
      const cur = e.panels || [];
      return { ...e, panels: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    });

  const allPanelsSelected = panels.length > 0 && (edit.panels || []).length >= panels.length;
  const toggleAllPanels = () =>
    setEdit((e) => ({ ...e, panels: allPanelsSelected ? [] : panels.map((pn) => pn.id) }));

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("bookings")
      .update({
        customer_name:  edit.customer_name,
        customer_phone: edit.customer_phone,
        vehicle_make:   edit.vehicle_make,
        vehicle_model:  edit.vehicle_model,
        vehicle_reg:    edit.vehicle_reg,
        booking_date:   edit.booking_date,
        status:         edit.status,
        panels:         edit.panels || [],
        total_price:    Math.max(0, Math.round(Number(edit.total_price) || 0)),
        bay:            Number(edit.bay) > 0 ? Number(edit.bay) : null,
      })
      .eq("id", booking.id);
    setSaving(false);
    if (error) toast(error.message, "err");
    else onClose();
  };

  const remove = async () => {
    const { error } = await supabase.from("bookings").delete().eq("id", booking.id);
    if (error) toast(error.message, "err"); else onClose();
  };

  const pkg = packages.find((p) => p.id === edit.package_id);
  const anyQuote = bookingPackageIds(edit).some((id) => packages.find((p) => p.id === id)?.price_on_request);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-start sm:items-center justify-center px-3 sm:px-6 py-4 sm:py-10 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-2xl border border-white/15 bg-black rounded-[var(--radius-lg)] p-5 sm:p-6 relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start mb-5">
          <div>
            <div className="text-[10px] font-mono text-gray-600 tracking-widest uppercase mb-1">Edit Appointment</div>
            <h3 className="text-xl text-white font-light font-mono">{edit.vehicle_reg}</h3>
            {pkg && <div className="text-xs text-gray-500 mt-0.5">{bookingServicesLabel(edit, packages)}</div>}
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18} /></button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Customer Name">
            <TextInput value={edit.customer_name || ""} onChange={(e) => set("customer_name", e.target.value)} />
          </Field>
          <Field label="Phone">
            <TextInput value={edit.customer_phone || ""} onChange={(e) => set("customer_phone", e.target.value)} />
          </Field>
          <Field label="Make">
            <TextInput value={edit.vehicle_make || ""} onChange={(e) => set("vehicle_make", e.target.value)} />
          </Field>
          <Field label="Model">
            <TextInput value={edit.vehicle_model || ""} onChange={(e) => set("vehicle_model", e.target.value)} />
          </Field>
          <Field label="Registration">
            <TextInput value={edit.vehicle_reg || ""} onChange={(e) => set("vehicle_reg", e.target.value.toUpperCase())} className="font-mono uppercase" />
          </Field>
          <Field label="Appointment Date">
            <TextInput type="date" value={edit.booking_date || ""} onChange={(e) => set("booking_date", e.target.value)} />
          </Field>
          <Field label="Stage">
            <select
              value={edit.status}
              onChange={(e) => set("status", e.target.value)}
              className="w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white"
            >
              {stages.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </Field>
          <Field label={`Price (${currency || "AED"})${anyQuote ? " · quote" : ""}`}>
            <TextInput type="number" inputMode="numeric" min="0" value={edit.total_price ?? ""} onChange={(e) => set("total_price", e.target.value)} className="tnum" />
          </Field>
          <Field label="Bay">
            <select
              value={edit.bay || ""}
              onChange={(e) => set("bay", e.target.value)}
              className="w-full bg-black border border-white/15 text-white px-3 py-2 text-sm focus:outline-none focus:border-white"
            >
              <option value="">Not in a bay</option>
              {Array.from({ length: bays }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Bay {n}</option>)}
            </select>
          </Field>
        </div>

        {/* Protected panels — 3D picker */}
        <div className="mt-6 pt-5 border-t border-white/10">
          <div className="text-[10px] font-mono text-gray-600 tracking-widest uppercase mb-3">
            Protected Panels · {(edit.panels || []).length} selected
          </div>
          <Suspense fallback={<div className="bg-black border border-white/5 h-[420px] flex items-center justify-center text-[10px] font-mono text-gray-600 uppercase tracking-widest">Loading 3D model…</div>}>
            <Car3D
              bodyType={normalizeBodyType(bodyType)}
              selectedPanels={meshBridge(panels, edit.panels || []).selectedMeshes}
              onToggle={(meshId) => setEdit((e) => ({ ...e, panels: meshBridge(panels, e.panels || []).toggleMesh(meshId) }))}
              availableIds={meshBridge(panels, edit.panels || []).availableIds}
            />
          </Suspense>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              onClick={toggleAllPanels}
              className={`text-[11px] px-2.5 py-1 font-mono border transition-all ${
                allPanelsSelected
                  ? "bg-white/10 text-white border-white/40 hover:border-white"
                  : "bg-white text-black border-white hover:bg-gray-200"
              }`}
            >
              {allPanelsSelected ? "✕ Clear All" : "✓ Select All"}
            </button>
            {panels.map((panel) => (
              <button
                key={panel.id}
                onClick={() => togglePanel(panel.id)}
                className={`text-[11px] px-2.5 py-1 font-mono border transition-all ${
                  (edit.panels || []).includes(panel.id)
                    ? "bg-white text-black border-white"
                    : "border-white/10 text-gray-500 hover:border-white/25"
                }`}
              >
                {panelLabel(panel)}
              </button>
            ))}
          </div>
        </div>

        <CheckInSection key={`ci-${booking.id}`} booking={booking} panels={panels} />
        <PaymentsSection booking={booking} currency={currency} />

        {hasInvoice(edit, stages) && (
          <div className="mt-6 pt-5 border-t border-white/10">
            <div className="text-[13px] text-[color:var(--ink-2)] mb-3">Invoice</div>
            <InvoiceButtons b={{ ...booking, total_price: edit.total_price }} ctx={{ packages, addons, panels, settings }} />
          </div>
        )}

        <PhotosSection booking={booking} stages={stages} />

        <div className="flex justify-between mt-6 pt-5 border-t border-white/10">
          <HoldButton onConfirm={remove} question="Delete this booking permanently?"><Trash2 size={14} aria-hidden="true" /> Hold to delete</HoldButton>
          <div className="flex gap-2">
            <Btn icon={X} onClick={onClose}>Cancel</Btn>
            <Btn primary icon={Save} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Btn>
          </div>
        </div>
      </div>
    </div>
  );
};

const CalendarTab = ({ bookings, stages, packages, panels, vehicles }) => {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [editing, setEditing] = useState(null);

  const finished = finishedStageNames(stages);

  // Group bookings by date string
  const byDate = useMemo(() => {
    const m = {};
    bookings.forEach((b) => {
      if (!b.booking_date) return;
      (m[b.booking_date] = m[b.booking_date] || []).push(b);
    });
    return m;
  }, [bookings]);

  // Build the grid: array of {date, inMonth} for the visible weeks
  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startPad = first.getDay(); // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const out = [];
    // leading padding from prev month
    for (let i = 0; i < startPad; i++) {
      const d = new Date(year, month, 1 - (startPad - i));
      out.push({ date: d, inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      out.push({ date: new Date(year, month, day), inMonth: true });
    }
    // trailing padding to complete the last week
    while (out.length % 7 !== 0) {
      const last = out[out.length - 1].date;
      const d = new Date(last);
      d.setDate(d.getDate() + 1);
      out.push({ date: d, inMonth: false });
    }
    return out;
  }, [cursor]);

  const todayStr = ymd(today);

  const shiftMonth = (delta) =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1));

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xl text-white font-light">
          {MONTHS[cursor.getMonth()]} <span className="text-gray-500">{cursor.getFullYear()}</span>
        </h3>
        <div className="flex items-center gap-2">
          <button onClick={() => shiftMonth(-1)} className="p-2 border border-white/15 text-white hover:border-white transition-colors">
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}
            className="px-4 py-2 border border-white/15 text-white hover:border-white text-xs uppercase tracking-wider transition-colors"
          >
            Today
          </button>
          <button onClick={() => shiftMonth(1)} className="p-2 border border-white/15 text-white hover:border-white transition-colors">
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Horizontally scrollable on phones so the month stays readable */}
      <div className="overflow-x-auto -mx-1 px-1">
      <div className="min-w-[720px]">

      {/* Day-of-week header */}
      <div className="grid grid-cols-7 mb-2">
        {DOW.map((d) => (
          <div key={d} className="text-[11px] uppercase tracking-wider text-gray-500 text-center pb-2 font-medium">
            {d}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map(({ date, inMonth }, i) => {
          const ds = ymd(date);
          const dayBookings = byDate[ds] || [];
          const isToday = ds === todayStr;
          return (
            <div
              key={i}
              className={`min-h-[120px] p-2 border transition-colors ${
                inMonth ? "border-white/10 bg-white/[0.015]" : "border-transparent bg-transparent"
              } ${isToday ? "border-white/40" : ""}`}
            >
              {/* Date number — today gets a filled circle like Google */}
              <div className="flex justify-end mb-1.5">
                <span
                  className={`text-xs flex items-center justify-center w-6 h-6 rounded-full ${
                    isToday
                      ? "bg-white text-black font-bold"
                      : inMonth ? "text-gray-300" : "text-gray-700"
                  }`}
                >
                  {date.getDate()}
                </span>
              </div>

              <div className="space-y-1">
                {dayBookings.slice(0, 3).map((b) => {
                  const isReady = finished.has(b.status);
                  return (
                    <button
                      key={b.id}
                      onClick={() => setEditing(b)}
                      className={`w-full text-left px-2 py-1 text-[11px] rounded-sm truncate transition-colors ${
                        isReady
                          ? "bg-green-600/20 text-green-300 hover:bg-green-600/30"
                          : "bg-white/10 text-gray-200 hover:bg-white/20"
                      }`}
                      title={`${b.vehicle_reg} · ${b.vehicle_make} ${b.vehicle_model} · ${b.status}`}
                    >
                      {b.vehicle_reg}
                    </button>
                  );
                })}
                {dayBookings.length > 3 && (
                  <button
                    onClick={() => setEditing(dayBookings[3])}
                    className="w-full text-left px-2 text-[10px] text-gray-500 hover:text-white"
                  >
                    +{dayBookings.length - 3} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      </div>
      </div>

      <p className="text-[11px] text-gray-600 mt-4 italic">Click any appointment to view or edit it.</p>

      {editing && (
        <BookingEditor
          booking={editing}
          stages={stages}
          packages={packages}
          panels={panels}
          vehicles={vehicles}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// ROOT ADMIN PANEL
// ═══════════════════════════════════════════════════════════

export default function AdminPanel({ shop, onLock, demo = false }) {
  const [tab, setTab] = useState("today");
  const [editing, setEditing] = useState(null);
  // keep the open booking in step with live data
  const editingLive = editing ? shop.bookings.find((b) => b.id === editing.id) || editing : null;
  const alerts = useNewBookingAlerts(shop.bookings, !demo);

  const groups = [
    ["Run the studio", [
      ["today",     "Today",      Sun],
      ["floor",     "Studio floor", Warehouse],
      ["pipeline",  "Jobs",       LayoutGrid],
      ["calendar",  "Calendar",   CalendarDays],
      ["customers", "Customers",  Users],
      ["invoices",  "Invoices",   Receipt],
      ["warranty",  "Warranties", ShieldCheck],
      ["reports",   "Reports",    BarChart3],
      ["credits",   "Wash credits", ListOrdered],
    ]],
    ["Set up", [
      ["packages", "Services", Package],
      ["addons",   "Add-ons",  Tag],
      ["vehicles", "Vehicles", Car],
      ["panels",   "Panels",   SlidersHorizontal],
      ["stages",   "Stages",   Layers],
      ["settings", "Settings", Cog],
      ...(demo ? [] : [["plan", "Your plan", CreditCard], ["studios",  "Demo studios", Sparkles]]),
    ]],
  ];
  const common = { bookings: shop.bookings, stages: shop.stages, packages: shop.packages, addons: shop.addons, panels: shop.panels, settings: shop.settings, onOpen: setEditing };

  return (
    <div className="min-h-screen">
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-[rgb(var(--bg-rgb)/0.88)] backdrop-blur border-b border-[color:var(--line-soft)]">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14">
          <div className="flex items-center gap-2.5 min-w-0">
            {shop.settings?.logo_url
              ? <img src={shop.settings.logo_url} alt="" className="h-6 w-auto object-contain" />
              : <div className="w-2.5 h-2.5 bg-accent rounded-full" />}
            <span className="text-white font-semibold truncate">{shop.settings?.shop_name || "Detailr"}</span>
            <span className="text-[13px] text-[color:var(--ink-3)] hidden sm:inline">Studio admin</span>
          </div>
          <div className="flex items-center gap-2">
            {!demo && <AlertBell count={alerts.fresh.length} />}
            <button onClick={onLock} className="chip !min-h-[36px] whitespace-nowrap">
              <LogOut size={14} aria-hidden="true" /> {demo ? "Leave demo" : "Sign out"}
            </button>
          </div>
        </div>
        <NewBookingBanner fresh={alerts.fresh} onOpen={setEditing} onDismiss={alerts.dismiss} />
        {demo && (
          <p className="px-4 sm:px-6 py-1.5 text-[13px] text-[color:var(--ink-2)] border-t border-[color:var(--line-soft)]">
            Demo with sample jobs. Try anything: changes stay on this screen and reset when you reload.
          </p>
        )}
        {/* Phone: one scrolling row of sections */}
        <nav className="lg:hidden border-t border-[color:var(--line-soft)] py-1" aria-label="Admin sections">
          {groups.map(([title, items]) => (
            <div key={title} className="flex items-center">
              <span className="shrink-0 w-[4.5rem] pl-4 text-[12px] leading-tight text-[color:var(--ink-3)]">{title}</span>
              <div className="flex-1 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_85%,transparent)]">
                <div className="flex gap-1 pr-10 py-1 min-w-max">
                  {items.map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      className="chip !min-h-[38px]"
                      aria-pressed={tab === key}
                      onClick={(e) => { setTab(key); e.currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); }}
                    >
                      <Icon size={14} aria-hidden="true" /> {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </nav>
      </header>

      <div className="flex">
        {/* Desktop sidebar */}
        <nav className="hidden lg:block w-60 shrink-0 sticky top-14 self-start h-[calc(100vh-3.5rem)] overflow-y-auto border-r border-[color:var(--line-soft)] px-3 py-6" aria-label="Admin sections">
          {groups.map(([title, items]) => (
            <div key={title} className="mb-6">
              <p className="px-3 mb-2 text-[12px] text-[color:var(--ink-3)]">{title}</p>
              {items.map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  aria-current={tab === key ? "page" : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 h-10 rounded-[8px] text-[14px] transition-colors ${
                    tab === key ? "bg-[rgb(var(--accent-rgb)/0.12)] text-white" : "text-[color:var(--ink-2)] hover:text-white hover:bg-white/[0.03]"
                  }`}
                >
                  <Icon size={16} className={tab === key ? "text-[color:var(--accent-text)]" : ""} aria-hidden="true" /> {label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 lg:py-8 max-w-[1280px]">
          {tab === "today"     && <TodayTab {...common} />}
          {tab === "floor"     && <FloorTab {...common} />}
          {tab === "invoices"  && <InvoicesTab {...common} />}
          {tab === "customers" && <CustomersTab {...common} />}
          {tab === "warranty"  && <WarrantiesTab {...common} />}
          {tab === "reports"   && <ReportsTab {...common} />}
          {tab === "pipeline"  && <PipelineTab bookings={shop.bookings} stages={shop.stages} packages={shop.packages} settings={shop.settings} onOpen={setEditing} />}
          {tab === "calendar"  && <CalendarTab bookings={shop.bookings} stages={shop.stages} packages={shop.packages} panels={shop.panels} vehicles={shop.vehicles} />}
          {tab === "credits"   && <CreditsTab  bookings={shop.bookings} packages={shop.packages} />}
          {tab === "vehicles"  && <VehiclesTab vehicles={shop.vehicles} settings={shop.settings} />}
          {tab === "packages"  && <PackagesTab packages={shop.packages} currency={shop.settings?.currency} sizes={sizeClasses(shop.settings)} />}
          {tab === "addons"    && <AddonsTab   addons={shop.addons} currency={shop.settings?.currency} />}
          {tab === "stages"    && <StagesTab   stages={shop.stages} />}
          {tab === "panels"    && <PanelsTab   panels={shop.panels} />}
          {tab === "studios"   && <StudiosTab />}
          {tab === "plan"      && <PlanTab settings={shop.settings} />}
          {tab === "settings"  && <SettingsTab key={shop.settings?.updated_at || "settings"} settings={shop.settings} />}
        </main>
      </div>

      {editingLive && (
        <BookingEditor
          booking={editingLive}
          stages={shop.stages}
          packages={shop.packages}
          panels={shop.panels}
          vehicles={shop.vehicles}
          currency={shop.settings?.currency}
          bays={Math.max(1, Number(shop.settings?.bays) || 4)}
          addons={shop.addons}
          settings={shop.settings}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
