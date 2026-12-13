// admin/Floor.jsx
// The studio floor: which car is in which bay, who is working on it,
// and how many cars are in the building and in process right now.
// Reads bookings.bay / bookings.technician and shop_settings.bays.

import { useMemo, useState } from "react";
import { ChevronRight, UserRound } from "lucide-react";
import { supabase } from "../supabase";
import { toast } from "../fx";
import { floorStatus, stageProgress } from "../shopLogic";
import { Section } from "./Ops";

const carOf = (b) => [b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ");
const DAY = 86400000;

async function patchBooking(id, patch) {
  const { error } = await supabase.from("bookings").update(patch).eq("id", id);
  if (error) toast("Couldn't save: " + error.message, "err");
}

const STATE_LABEL = { waiting: "Waiting to start", working: "Being worked on", ready: "Ready to collect" };

// Technician picker: names already used, plus "Add technician…"
const TechSelect = ({ b, techs, className = "" }) => (
  <label className={`flex items-center gap-2 min-w-0 ${className}`}>
    <UserRound size={14} className="text-[color:var(--ink-3)] shrink-0" aria-hidden="true" />
    <span className="sr-only">Technician for {b.vehicle_reg}</span>
    <select
      value={b.technician || ""}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        let v = e.target.value;
        if (v === "__new") {
          v = (prompt("Technician's name") || "").trim();
          if (!v) return;
        }
        patchBooking(b.id, { technician: v || null });
      }}
      className="field-select min-w-0 flex-1"
    >
      <option value="">No technician</option>
      {techs.map((t) => <option key={t} value={t}>{t}</option>)}
      <option value="__new">Add technician…</option>
    </select>
  </label>
);

const BaySelect = ({ b, bays, occupied, label = "Bay" }) => (
  <label className="flex items-center gap-2 shrink-0">
    <span className="text-[13px] text-[color:var(--ink-3)]">{label}</span>
    <select
      value={b.bay || ""}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => patchBooking(b.id, { bay: e.target.value ? Number(e.target.value) : null })}
      className="field-select w-[92px]"
      aria-label={`Bay for ${b.vehicle_reg}`}
    >
      <option value="">None</option>
      {Array.from({ length: bays }, (_, i) => i + 1).map((n) => (
        <option key={n} value={n}>{n}{occupied.has(n) && b.bay !== n ? " (in use)" : ""}</option>
      ))}
    </select>
  </label>
);

const Progress = ({ stages, b }) => {
  const p = stageProgress(stages, b.status);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-[color:var(--accent-text)] truncate">{b.status}</span>
        <span className="text-[color:var(--ink-3)] tnum shrink-0">{Math.round(p * 100)}%</span>
      </div>
      <div className="h-1 rounded-full bg-white/[0.08] mt-1.5 overflow-hidden" role="img" aria-label={`${Math.round(p * 100)}% through the job`}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${p * 100}%` }} />
      </div>
    </div>
  );
};

const NextStage = ({ b, stages }) => {
  const i = stages.findIndex((s) => s.name === b.status);
  const next = stages[i + 1]?.name;
  if (!next) return null;
  return (
    <button type="button" className="chip !min-h-[34px] !text-[13px] w-full justify-center"
      onClick={() => patchBooking(b.id, { status: next })}>
      Move to {next} <ChevronRight size={14} aria-hidden="true" />
    </button>
  );
};

const CarCard = ({ b, pkg, stages, techs, onOpen }) => (
  <div className="grid gap-3">
    <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0">
      <div className="flex items-baseline gap-2 min-w-0">
        <span className="text-white font-semibold tnum truncate">{b.vehicle_reg}</span>
        <span className="text-[13px] text-[color:var(--ink-3)] truncate">{b.customer_name}</span>
      </div>
      <div className="text-[14px] text-[color:var(--ink-2)] truncate">{carOf(b)}{pkg ? ` · ${pkg.name}` : ""}</div>
    </button>
    <Progress stages={stages} b={b} />
    <TechSelect b={b} techs={techs} />
    <NextStage b={b} stages={stages} />
  </div>
);

export const FloorTab = ({ bookings, stages, packages, settings, onOpen }) => {
  const byId = useMemo(() => Object.fromEntries(packages.map((p) => [p.id, p])), [packages]);
  const bays = Math.max(1, Number(settings?.bays) || 4);
  const [now] = useState(() => Date.now());

  const d = useMemo(() => {
    const where = floorStatus(stages);
    const inside = bookings.filter((b) => ["waiting", "working", "ready"].includes(where(b.status)));
    const by = (s) => inside.filter((b) => where(b.status) === s);
    const bayMap = new Map();
    inside.forEach((b) => {
      if (b.bay && b.bay <= bays) bayMap.set(b.bay, [...(bayMap.get(b.bay) || []), b]);
    });
    const loose = inside.filter((b) => (!b.bay || b.bay > bays) && where(b.status) !== "ready");
    const pickup = by("ready").filter((b) => !b.bay || b.bay > bays);
    const techs = [...new Set(bookings.map((b) => (b.technician || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const since = now - 30 * DAY;
    const crew = techs.map((t) => ({
      name: t,
      cars: inside.filter((b) => b.technician === t && where(b.status) !== "ready"),
      done30: bookings.filter((b) => b.technician === t && b.completed_at && new Date(b.completed_at).getTime() >= since).length,
    }));
    const unassigned = inside.filter((b) => !b.technician && where(b.status) !== "ready");
    return { pickup, inside, waiting: by("waiting"), working: by("working"), ready: by("ready"), bayMap, loose, techs, crew, unassigned, where };
  }, [bookings, stages, bays, now]);

  const occupied = new Set(d.bayMap.keys());
  const load = Math.min(1, occupied.size / bays);

  const tiles = [
    ["In the studio", d.inside.length, `${occupied.size} of ${bays} bays in use`],
    ["Being worked on", d.working.length, null],
    ["Waiting to start", d.waiting.length, null],
    ["Ready to collect", d.ready.length, null],
  ];

  return (
    <div className="grid grid-cols-1 gap-8">
      <div>
        <h1 className="display text-white text-[2rem] sm:text-[2.4rem]">Studio floor</h1>
        <p className="text-[14px] text-[color:var(--ink-3)] mt-1">Every car in the building, its bay and who is on it.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map(([label, n, sub], i) => (
          <div key={label} className="sheet p-4 sm:p-5 min-w-0">
            <div className="text-[13px] text-[color:var(--ink-2)]">{label}</div>
            <div className="text-[28px] font-semibold text-white tnum mt-1">{n}</div>
            {i === 0 && (
              <>
                <div className="h-1.5 rounded-full bg-white/[0.08] mt-2 overflow-hidden" role="img" aria-label={sub}>
                  <div className="h-full rounded-full bg-accent" style={{ width: `${load * 100}%` }} />
                </div>
                <div className="text-[13px] text-[color:var(--ink-3)] mt-1.5 tnum">{sub}</div>
              </>
            )}
          </div>
        ))}
      </div>

      <Section title="Bays" aside={<span className="text-[13px] text-[color:var(--ink-3)] tnum">{occupied.size} / {bays}</span>}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {Array.from({ length: bays }, (_, i) => i + 1).map((n) => {
            const cars = d.bayMap.get(n) || [];
            return (
              <div key={n} className={`sheet p-4 min-w-0 ${cars.length ? "" : "opacity-70"}`}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[15px] font-semibold text-white">Bay {n}</span>
                  <span className="text-[13px] text-[color:var(--ink-3)]">
                    {cars.length === 0 ? "Free" : cars.length > 1 ? `${cars.length} cars` : STATE_LABEL[d.where(cars[0].status)]}
                  </span>
                </div>
                {cars.length === 0 ? (
                  <p className="text-[14px] text-[color:var(--ink-3)]">
                    {d.loose.length ? "Put a waiting car here from the list below." : "Nothing waiting for a bay."}
                  </p>
                ) : (
                  <div className="grid gap-5 divide-y divide-white/[0.06]">
                    {cars.map((b, k) => (
                      <div key={b.id} className={k ? "pt-5" : ""}>
                        <CarCard b={b} pkg={byId[b.package_id]} stages={stages} techs={d.techs} onOpen={onOpen} />
                        <div className="mt-3 flex justify-end"><BaySelect b={b} bays={bays} occupied={occupied} label="Move to bay" /></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Section title="Waiting for a bay" aside={<span className="text-[13px] text-[color:var(--ink-3)] tnum">{d.loose.length}</span>}>
          {d.loose.length === 0 ? (
            <div className="sheet p-6 text-[14px] text-[color:var(--ink-3)]">Every car being worked on has a bay.</div>
          ) : (
            <ul className="sheet divide-y divide-white/[0.06] overflow-hidden">
              {d.loose.map((b) => (
                <li key={b.id} className="px-4 py-3 grid gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-white font-medium tnum truncate">{b.vehicle_reg}</span>
                        <span className="text-[13px] text-[color:var(--ink-3)] truncate">{carOf(b)}</span>
                      </div>
                      <div className="text-[13px] text-[color:var(--ink-2)] truncate">{b.status}</div>
                    </button>
                    <BaySelect b={b} bays={bays} occupied={occupied} />
                  </div>
                  <TechSelect b={b} techs={d.techs} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Ready to collect" aside={<span className="text-[13px] text-[color:var(--ink-3)] tnum">{d.pickup.length}</span>}>
          {d.pickup.length === 0 ? (
            <div className="sheet p-6 text-[14px] text-[color:var(--ink-3)]">No finished cars waiting for their owners.</div>
          ) : (
            <ul className="sheet divide-y divide-white/[0.06] overflow-hidden">
              {d.pickup.map((b) => {
                const i = stages.findIndex((s) => s.name === b.status);
                const next = stages[i + 1]?.name;
                return (
                  <li key={b.id} className="px-4 py-3 flex items-center gap-3 min-w-0">
                    <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-white font-medium tnum truncate">{b.vehicle_reg}</span>
                        <span className="text-[13px] text-[color:var(--ink-3)] truncate">{b.customer_name}</span>
                      </div>
                      <div className="text-[13px] text-[color:var(--ink-2)] truncate">{carOf(b)}{b.technician ? ` · ${b.technician}` : ""}</div>
                    </button>
                    {next && (
                      <button type="button" className="chip !min-h-[36px] !text-[13px] shrink-0" onClick={() => patchBooking(b.id, { status: next, bay: null })}
                        title={`Moves the job to "${next}"`}>
                        Collected
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

      </div>

      <div>
        <Section title="Technicians" aside={<span className="text-[13px] text-[color:var(--ink-3)]">Jobs finished in the last 30 days</span>}>
          {d.crew.length === 0 && d.unassigned.length === 0 ? (
            <div className="sheet p-6 text-[14px] text-[color:var(--ink-3)]">Give a car a technician to see who is working on what.</div>
          ) : (
            <ul className="sheet divide-y divide-white/[0.06] overflow-hidden">
              {d.crew.map((t) => (
                <li key={t.name} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-white font-medium">{t.name}</span>
                    <span className="text-[13px] text-[color:var(--ink-3)] tnum">{t.done30} finished</span>
                  </div>
                  <div className="text-[13px] text-[color:var(--ink-2)] mt-0.5">
                    {t.cars.length === 0 ? "Free now" : t.cars.map((b) => `${b.vehicle_reg}${b.bay ? ` (bay ${b.bay})` : ""} · ${b.status}`).join("; ")}
                  </div>
                </li>
              ))}
              {d.unassigned.length > 0 && (
                <li className="px-4 py-3">
                  <div className="text-amber-300 font-medium">No technician yet</div>
                  <div className="text-[13px] text-[color:var(--ink-2)] mt-0.5">{d.unassigned.map((b) => b.vehicle_reg).join(", ")}</div>
                </li>
              )}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
};
