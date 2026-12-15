// admin/Floor.jsx
// The studio floor: which car is in which bay, and how many cars are in the
// building and in process right now. Reads bookings.bay and shop_settings.bays.

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "../supabase";
import { toast } from "../fx";
import { floorStatus, stageProgress, bookingServicesLabel } from "../shopLogic";
import { Section } from "./Ops";
import { InvoiceButtons } from "./Invoices";
import { paymentState } from "./invoice";
import { formatMoney } from "../currency";

const carOf = (b) => [b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ");

async function patchBooking(id, patch) {
  const { error } = await supabase.from("bookings").update(patch).eq("id", id);
  if (error) toast("Couldn't save: " + error.message, "err");
}

const STATE_LABEL = { waiting: "Waiting to start", working: "Being worked on", ready: "Ready to collect" };

const BaySelect = ({ b, bays, occupied, label = "Bay" }) => (
  <label className="flex items-center gap-2 shrink-0">
    <span className="text-[13px] text-[color:var(--ink-3)]">{label}</span>
    <select
      value={b.bay || ""}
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

// Back one stage / forward one stage
export const StageStepper = ({ b, stages, onMove }) => {
  const i = stages.findIndex((s) => s.name === b.status);
  const prev = i > 0 ? stages[i - 1].name : null;
  const next = i >= 0 ? stages[i + 1]?.name : null;
  const move = onMove || ((to) => patchBooking(b.id, { status: to }));
  return (
    <div className="flex gap-2">
      <button type="button" className="chip !min-h-[36px] !px-3 shrink-0" disabled={!prev}
        onClick={() => prev && move(prev)} aria-label={prev ? `Back to ${prev}` : "Already at the first stage"} title={prev ? `Back to ${prev}` : undefined}>
        <ChevronLeft size={15} aria-hidden="true" /> Back
      </button>
      {next && (
        <button type="button" className="chip !min-h-[36px] !text-[13px] flex-1 min-w-0 justify-center" onClick={() => move(next)}>
          <span className="truncate">Move to {next}</span> <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export const FloorTab = ({ bookings, stages, packages, addons, panels, settings, onOpen }) => {
  const byId = useMemo(() => Object.fromEntries(packages.map((p) => [p.id, p])), [packages]);
  const bays = Math.max(1, Number(settings?.bays) || 4);
  const ctx = { packages, addons, panels, settings, stages };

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
    return { inside, waiting: by("waiting"), working: by("working"), ready: by("ready"), bayMap, loose, pickup, where };
  }, [bookings, stages, bays]);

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
        <p className="text-[14px] text-[color:var(--ink-3)] mt-1">Every car in the building and the bay it's in.</p>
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
                      <div key={b.id} className={`grid gap-3 ${k ? "pt-5" : ""}`}>
                        <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="text-white font-semibold tnum truncate">{b.vehicle_reg}</span>
                            <span className="text-[13px] text-[color:var(--ink-3)] truncate">{b.customer_name}</span>
                          </div>
                          <div className="text-[14px] text-[color:var(--ink-2)] truncate">{carOf(b)}{byId[b.package_id] ? ` · ${bookingServicesLabel(b, byId)}` : ""}</div>
                        </button>
                        <Progress stages={stages} b={b} />
                        <StageStepper b={b} stages={stages} />
                        <div className="flex items-center justify-between gap-2">
                          {d.where(b.status) === "ready" ? <InvoiceButtons b={b} ctx={ctx} compact /> : <span />}
                          <BaySelect b={b} bays={bays} occupied={occupied} label="Move to bay" />
                        </div>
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
                <li key={b.id} className="px-4 py-3 flex items-center gap-3 min-w-0">
                  <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-white font-medium tnum truncate">{b.vehicle_reg}</span>
                      <span className="text-[13px] text-[color:var(--ink-3)] truncate">{carOf(b)}</span>
                    </div>
                    <div className="text-[13px] text-[color:var(--ink-2)] truncate">{b.status}{!b.check_in?.at && <span className="text-amber-300"> · not checked in</span>}</div>
                  </button>
                  <BaySelect b={b} bays={bays} occupied={occupied} />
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
                  <li key={b.id} className="px-4 py-3 grid gap-2.5">
                    <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-white font-medium tnum truncate">{b.vehicle_reg}</span>
                        <span className="text-[13px] text-[color:var(--ink-3)] truncate">{b.customer_name}</span>
                      </div>
                      <div className="text-[13px] text-[color:var(--ink-2)] truncate">
                        {carOf(b)}
                        {Number(b.total_price) > 0 && (paymentState(b).due > 0
                          ? <span className="text-amber-300"> · {formatMoney(paymentState(b).due, settings?.currency)} to pay</span>
                          : <span className="text-[color:var(--accent-text)]"> · Paid</span>)}
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                      <InvoiceButtons b={b} ctx={ctx} compact />
                      {next && (
                        <button type="button" className="chip !min-h-[36px] !text-[13px] ml-auto" onClick={() => patchBooking(b.id, { status: next, bay: null })}
                          title={`Moves the job to "${next}"`}>
                          Collected
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
};
