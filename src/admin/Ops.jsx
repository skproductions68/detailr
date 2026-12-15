// admin/Ops.jsx
// Day-to-day studio screens built from the bookings the app already keeps:
//   Today      what's coming in, what's in the bays, what's ready, quotes to send
//   Customers  one record per phone number: cars, visits, spend, history
//   Warranties register of finished protection jobs, expiry and check-ups due
//   Reports    revenue by month and by service, average job, CSV export

import { useMemo, useState } from "react";
import { MessageCircle, Search, Download, ShieldCheck, ChevronRight } from "lucide-react";
import { formatMoney } from "../currency";
import { whatsappLink } from "../theme";
import { finishedStageNames, floorStatus, bookingPackageIds, bookingServicesLabel } from "../shopLogic";

// ── Shared helpers ─────────────────────────────────────────
const DAY = 86400000;
const iso = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const parseDay = (s) => new Date(`${s}T00:00:00`);
const fmtDay = (s, opts = { weekday: "short", day: "numeric", month: "short" }) =>
  s ? parseDay(String(s).slice(0, 10)).toLocaleDateString(undefined, opts) : "—";
const carOf = (b) => [b.vehicle_year, b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ");
const phoneKey = (p) => String(p || "").replace(/\D/g, "").slice(-9);
const pkgLabel = (p) => (p ? `${p.brand ? `${p.brand} ` : ""}${p.name}` : "—");

function useLookup(packages) {
  return useMemo(() => Object.fromEntries(packages.map((p) => [p.id, p])), [packages]);
}

export const Section = ({ title, aside, children, className = "" }) => (
  <section className={className}>
    <div className="flex items-baseline justify-between gap-3 mb-3">
      <h2 className="text-[17px] font-semibold text-white">{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);

const WaButton = ({ phone, text, label = "WhatsApp" }) => {
  const href = whatsappLink(phone, text);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="chip !min-h-[36px] !px-3 shrink-0" onClick={(e) => e.stopPropagation()}>
      <MessageCircle size={14} aria-hidden="true" /> {label}
    </a>
  );
};

const Empty = ({ children }) => (
  <div className="sheet p-6 text-[14px] text-[color:var(--ink-3)]">{children}</div>
);

const JobRow = ({ b, services, currency, right, onOpen }) => (
  <li>
    <button
      type="button"
      onClick={() => onOpen?.(b)}
      className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03] transition-colors"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-white font-medium truncate">{b.customer_name || "No name"}</span>
          <span className="text-[13px] text-[color:var(--ink-3)] tnum shrink-0">{b.vehicle_reg}</span>
        </div>
        <div className="text-[13px] text-[color:var(--ink-2)] truncate">{carOf(b)} · {services || "—"}</div>
      </div>
      {right ?? (
        <span className="text-[14px] text-white tnum shrink-0">{b.total_price > 0 ? formatMoney(b.total_price, currency) : "Quote"}</span>
      )}
      <ChevronRight size={16} className="text-[color:var(--ink-3)] shrink-0" aria-hidden="true" />
    </button>
  </li>
);

const List = ({ children }) => <ul className="sheet divide-y divide-white/[0.06] overflow-hidden">{children}</ul>;

// ═══════════════════════════════════════════════════════════
// TODAY
// ═══════════════════════════════════════════════════════════

export const TodayTab = ({ bookings, stages, packages, settings, onOpen }) => {
  const byId = useLookup(packages);
  const currency = settings?.currency;
  const [now] = useState(() => Date.now());
  const today = iso(now);
  const finished = useMemo(() => finishedStageNames(stages), [stages]);
  const firstStage = stages[0]?.name;

  const d = useMemo(() => {
    const open = bookings.filter((b) => !finished.has(b.status));
    const where = floorStatus(stages);
    const inBay = open.filter((b) => b.status !== firstStage);
    const baysUsed = new Set(bookings.filter((b) => b.bay && ["waiting", "working", "ready"].includes(where(b.status))).map((b) => b.bay)).size;
    const arriving = open.filter((b) => b.booking_date === today && b.status === firstStage);
    const ready = bookings.filter((b) => stages.find((s) => s.is_final)?.name === b.status);
    const quotes = open.filter((b) => bookingPackageIds(b).some((id) => byId[id]?.price_on_request) && !(b.total_price > 0));
    const weekEnd = iso(now + 7 * DAY);
    const upcoming = open
      .filter((b) => b.booking_date > today && b.booking_date <= weekEnd)
      .sort((a, b) => a.booking_date.localeCompare(b.booking_date));
    const overdue = open.filter((b) => b.booking_date < today && b.status === firstStage);
    const month = today.slice(0, 7);
    const monthRevenue = bookings.filter((b) => (b.booking_date || "").startsWith(month)).reduce((s, b) => s + (Number(b.total_price) || 0), 0);
    const monthJobs = bookings.filter((b) => (b.booking_date || "").startsWith(month)).length;
    return { inBay, baysUsed, arriving, ready, quotes, upcoming, overdue, monthRevenue, monthJobs };
  }, [bookings, stages, finished, firstStage, today, byId, now]);

  const bays = Math.max(1, Number(settings?.bays) || 4);
  const load = Math.min(1, d.baysUsed / bays);
  const shop = settings?.shop_name || "the studio";

  return (
    <div className="grid grid-cols-1 gap-8">
      <div>
        <p className="text-[14px] text-[color:var(--ink-3)]">{fmtDay(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="display text-white text-[2rem] sm:text-[2.4rem] mt-1">Today at {shop}</h1>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="sheet p-4 sm:p-5">
          <div className="text-[13px] text-[color:var(--ink-2)]">Bays in use</div>
          <div className="text-[28px] font-semibold text-white tnum mt-1">{d.baysUsed}<span className="text-[color:var(--ink-3)] text-[18px]"> / {bays}</span></div>
          <div className="h-1.5 rounded-full bg-white/[0.08] mt-3 overflow-hidden" role="img" aria-label={`${Math.round(load * 100)}% of bays in use`}>
            <div className="h-full rounded-full bg-accent" style={{ width: `${load * 100}%` }} />
          </div>
        </div>
        <div className="sheet p-4 sm:p-5">
          <div className="text-[13px] text-[color:var(--ink-2)]">Arriving today</div>
          <div className="text-[28px] font-semibold text-white tnum mt-1">{d.arriving.length}</div>
        </div>
        <div className="sheet p-4 sm:p-5">
          <div className="text-[13px] text-[color:var(--ink-2)]">Ready to collect</div>
          <div className="text-[28px] font-semibold text-white tnum mt-1">{d.ready.length}</div>
        </div>
        <div className="sheet p-4 sm:p-5">
          <div className="text-[13px] text-[color:var(--ink-2)]">Booked this month</div>
          <div className="text-[22px] sm:text-[28px] font-semibold text-white tnum mt-1">{formatMoney(d.monthRevenue, currency)}</div>
          <div className="text-[13px] text-[color:var(--ink-3)] tnum">{d.monthJobs} jobs</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Section title="Quotes to send" aside={<span className="text-[13px] text-[color:var(--ink-3)] tnum">{d.quotes.length}</span>}>
          {d.quotes.length === 0 ? <Empty>Every price-on-request booking has a price.</Empty> : (
            <List>
              {d.quotes.map((b) => (
                <JobRow key={b.id} b={b} services={bookingServicesLabel(b, byId)} currency={currency} onOpen={onOpen}
                  right={<WaButton phone={b.customer_phone} label="Quote" text={`Hi ${b.customer_name || ""}, thanks for booking ${bookingServicesLabel(b, byId)} for your ${carOf(b)} with ${shop}. Your price is: `} />} />
              ))}
            </List>
          )}
        </Section>

        <Section title="Ready to collect" aside={<span className="text-[13px] text-[color:var(--ink-3)] tnum">{d.ready.length}</span>}>
          {d.ready.length === 0 ? <Empty>No cars waiting for collection.</Empty> : (
            <List>
              {d.ready.map((b) => (
                <JobRow key={b.id} b={b} services={bookingServicesLabel(b, byId)} currency={currency} onOpen={onOpen}
                  right={<WaButton phone={b.customer_phone} label="Tell them" text={`Hi ${b.customer_name || ""}, your ${carOf(b)} is ready to collect from ${shop}.`} />} />
              ))}
            </List>
          )}
        </Section>

        <Section title="In progress" aside={<span className="text-[13px] text-[color:var(--ink-3)] tnum">{d.inBay.length}</span>}>
          {d.inBay.length === 0 ? <Empty>No cars in progress.</Empty> : (
            <List>
              {d.inBay.map((b) => (
                <JobRow key={b.id} b={b} services={bookingServicesLabel(b, byId)} currency={currency} onOpen={onOpen}
                  right={<span className="text-[13px] shrink-0 max-w-[45%] text-right"><span className="block text-[color:var(--accent-text)] truncate">{b.status}</span>{b.bay && <span className="block text-[color:var(--ink-3)]">Bay {b.bay}</span>}</span>} />
              ))}
            </List>
          )}
        </Section>

        <Section title="Arriving today and next 7 days">
          {d.arriving.length + d.upcoming.length + d.overdue.length === 0 ? <Empty>Nothing booked for the coming week.</Empty> : (
            <List>
              {d.overdue.map((b) => (
                <JobRow key={b.id} b={b} services={bookingServicesLabel(b, byId)} currency={currency} onOpen={onOpen}
                  right={<span className="text-[13px] text-amber-300 shrink-0">Missed {fmtDay(b.booking_date, { day: "numeric", month: "short" })}</span>} />
              ))}
              {[...d.arriving, ...d.upcoming].map((b) => (
                <JobRow key={b.id} b={b} services={bookingServicesLabel(b, byId)} currency={currency} onOpen={onOpen}
                  right={<span className="text-[13px] text-[color:var(--ink-2)] shrink-0 tnum">{b.booking_date === today ? "Today" : fmtDay(b.booking_date)}</span>} />
              ))}
            </List>
          )}
        </Section>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// CUSTOMERS
// ═══════════════════════════════════════════════════════════

function buildCustomers(bookings) {
  const map = new Map();
  bookings.forEach((b) => {
    const key = phoneKey(b.customer_phone) || `name:${(b.customer_name || "").toLowerCase()}`;
    if (!map.has(key)) map.set(key, { key, name: b.customer_name, phone: b.customer_phone, jobs: [], cars: new Map(), spend: 0 });
    const c = map.get(key);
    c.jobs.push(b);
    c.spend += Number(b.total_price) || 0;
    if (b.customer_name) c.name = b.customer_name;
    const car = (b.vehicle_reg || carOf(b)).toUpperCase();
    if (car) c.cars.set(car, carOf(b));
  });
  return [...map.values()].map((c) => {
    c.jobs.sort((a, b) => (b.booking_date || "").localeCompare(a.booking_date || ""));
    return { ...c, last: c.jobs[0]?.booking_date, first: c.jobs[c.jobs.length - 1]?.booking_date };
  });
}

export const CustomersTab = ({ bookings, packages, settings, onOpen }) => {
  const byId = useLookup(packages);
  const currency = settings?.currency;
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("last");
  const [open, setOpen] = useState(null);
  const customers = useMemo(() => buildCustomers(bookings), [bookings]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = customers.filter((c) => !needle || [c.name, c.phone, ...c.cars.keys(), ...c.cars.values()].join(" ").toLowerCase().includes(needle));
    const by = { last: (a, b) => (b.last || "").localeCompare(a.last || ""), spend: (a, b) => b.spend - a.spend, visits: (a, b) => b.jobs.length - a.jobs.length };
    return list.sort(by[sort]);
  }, [customers, q, sort]);
  const repeat = customers.filter((c) => c.jobs.length > 1).length;

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-white text-[2rem]">Customers</h1>
          <p className="text-[14px] text-[color:var(--ink-2)] mt-1 tnum">{customers.length} customers · {repeat} came back more than once</p>
        </div>
        <div className="flex gap-2 flex-wrap" role="group" aria-label="Sort customers">
          {[["last", "Recent"], ["spend", "Top spend"], ["visits", "Most visits"]].map(([k, l]) => (
            <button key={k} type="button" className="chip" aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>
          ))}
        </div>
      </div>
      <label className="relative block max-w-md">
        <span className="sr-only">Search customers</span>
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--ink-3)]" aria-hidden="true" />
        <input className="field !pl-10" placeholder="Name, phone, plate or car" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {shown.length === 0 ? <Empty>{customers.length ? "No customer matches that search." : "Customers appear here after their first booking."}</Empty> : (
        <ul className="grid grid-cols-1 gap-2">
          {shown.map((c) => {
            const isOpen = open === c.key;
            return (
              <li key={c.key} className="sheet overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <button type="button" className="flex-1 min-w-0 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.key)}>
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-white font-medium truncate">{c.name || "No name"}</span>
                      {c.jobs.length > 1 && <span className="text-[12px] text-[color:var(--accent-text)] shrink-0">Returning</span>}
                    </div>
                    <div className="text-[13px] text-[color:var(--ink-2)] truncate">{[...c.cars.values()].join(", ") || "—"}</div>
                    <div className="text-[13px] text-[color:var(--ink-3)] tnum mt-0.5">
                      {c.jobs.length} {c.jobs.length === 1 ? "visit" : "visits"} · {formatMoney(c.spend, currency)} · last {fmtDay(c.last, { day: "numeric", month: "short", year: "numeric" })}
                    </div>
                  </button>
                  <WaButton phone={c.phone} text={`Hi ${c.name || ""}, `} />
                </div>
                {isOpen && (
                  <ul className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
                    {c.jobs.map((b) => (
                      <JobRow key={b.id} b={b} services={bookingServicesLabel(b, byId)} currency={currency} onOpen={onOpen}
                        right={<span className="text-[13px] text-[color:var(--ink-2)] tnum shrink-0">{fmtDay(b.booking_date, { day: "numeric", month: "short", year: "2-digit" })}</span>} />
                    ))}
                    {c.phone && <li className="px-4 py-3 text-[13px] text-[color:var(--ink-3)] tnum">{c.phone}</li>}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// WARRANTIES
// ═══════════════════════════════════════════════════════════

const PROTECTION = /ppf|ceramic|tint|coating|film|shield/i;
const warrantyYears = (text) => {
  const m = String(text || "").match(/(\d+(?:\.\d+)?)\s*(?:-|to|or|,)?\s*(?:\d+\s*(?:-|to|or|,)\s*)*\d*\s*(?:years?|yrs?)/i);
  if (m) return Number(m[1]);
  const n = String(text || "").match(/(\d+)/);
  return n ? Number(n[1]) : null;
};

function buildWarranties(bookings, packages, stages, now) {
  const byId = Object.fromEntries(packages.map((p) => [p.id, p]));
  const finished = finishedStageNames(stages);
  return bookings
    .filter((b) => finished.has(b.status))
    .map((b) => {
      const pkg = bookingPackageIds(b).map((id) => byId[id]).find((p) => p && PROTECTION.test(`${p.category} ${p.name} ${p.film_type || ""}`));
      if (!pkg || !PROTECTION.test(`${pkg.category} ${pkg.name} ${pkg.film_type || ""}`)) return null;
      const start = new Date(b.completed_at || `${b.booking_date}T00:00:00`).getTime();
      const years = warrantyYears(pkg.warranty);
      const expires = years ? start + years * 365.25 * DAY : null;
      // check-ups: 6 months, then every 12 months
      let next = start + 182 * DAY;
      while (next < now - 30 * DAY) next += 365 * DAY;
      if (expires && next > expires) next = null;
      const due = next ? Math.round((next - now) / DAY) : null;
      return { b, pkg, start, years, expires, next, due };
    })
    .filter(Boolean)
    .sort((a, b) => (a.due ?? 1e9) - (b.due ?? 1e9));
}

export const WarrantiesTab = ({ bookings, packages, stages, settings, onOpen }) => {
  const currency = settings?.currency;
  const shop = settings?.shop_name || "the studio";
  const [filter, setFilter] = useState("all");
  const [now] = useState(() => Date.now());
  const rows = useMemo(() => buildWarranties(bookings, packages, stages, now), [bookings, packages, stages, now]);
  const dueSoon = rows.filter((r) => r.due !== null && r.due <= 30);
  const shown = filter === "due" ? dueSoon : rows;
  const day = (t) => (t ? iso(t) : null);

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-white text-[2rem]">Warranties</h1>
          <p className="text-[14px] text-[color:var(--ink-2)] mt-1 tnum">{rows.length} protection jobs on record · {dueSoon.length} check-ups due in the next 30 days</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Filter warranties">
          <button type="button" className="chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button>
          <button type="button" className="chip" aria-pressed={filter === "due"} onClick={() => setFilter("due")}>Due in 30 days</button>
        </div>
      </div>
      <p className="text-[13px] text-[color:var(--ink-3)] max-w-2xl">
        Every finished PPF, ceramic or tint job starts a warranty from its completion date. Check-ups fall at six months, then yearly, until the warranty ends.
      </p>
      {shown.length === 0 ? <Empty>{rows.length ? "No check-ups due in the next 30 days." : "Finished protection jobs appear here with their warranty dates."}</Empty> : (
        <List>
          {shown.map(({ b, pkg, years, expires, next, due }) => (
            <li key={b.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 py-3">
              <button type="button" className="flex-1 min-w-0 text-left" onClick={() => onOpen?.(b)}>
                <div className="flex items-baseline gap-2 min-w-0">
                  <ShieldCheck size={15} className="text-[color:var(--accent-text)] shrink-0 self-center" aria-hidden="true" />
                  <span className="text-white font-medium truncate">{b.customer_name || "No name"}</span>
                  <span className="text-[13px] text-[color:var(--ink-3)] tnum shrink-0">{b.vehicle_reg}</span>
                </div>
                <div className="text-[13px] text-[color:var(--ink-2)] truncate">{carOf(b)} · {pkgLabel(pkg)}{b.total_price > 0 ? ` · ${formatMoney(b.total_price, currency)}` : ""}</div>
                <div className="text-[13px] text-[color:var(--ink-3)] tnum">
                  {years ? `${years}-year warranty, ends ${fmtDay(day(expires), { day: "numeric", month: "short", year: "numeric" })}` : "Warranty term not set on the service"}
                </div>
              </button>
              <div className="flex items-center gap-3 sm:justify-end">
                {next && (
                  <span className={`text-[13px] tnum ${due < 0 ? "text-amber-300" : due <= 30 ? "text-white" : "text-[color:var(--ink-2)]"}`}>
                    {due < 0 ? `Check-up overdue ${-due}d` : due === 0 ? "Check-up today" : `Check-up ${fmtDay(day(next), { day: "numeric", month: "short" })}`}
                  </span>
                )}
                <WaButton phone={b.customer_phone} label="Remind"
                  text={`Hi ${b.customer_name || ""}, it's time for the free check-up on the ${pkgLabel(pkg)} on your ${carOf(b)}. Reply with a day that suits you and ${shop} will book you in.`} />
              </div>
            </li>
          ))}
        </List>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// REPORTS
// ═══════════════════════════════════════════════════════════

const MonthBars = ({ data, currency }) => {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const h = 180;
  return (
    <div className="sheet p-4 sm:p-5">
      <div className="h-6 text-[13px] text-[color:var(--ink-2)] tnum" aria-live="polite">
        {hover !== null ? `${data[hover].label}: ${formatMoney(data[hover].value, currency)} from ${data[hover].jobs} jobs` : "Hover or tap a month"}
      </div>
      <div className="relative mt-2" style={{ height: h }}>
        {[0.5, 1].map((f) => (
          <div key={f} className="absolute left-0 right-0 border-t border-white/[0.06]" style={{ bottom: h * f }}>
            <span className="absolute -top-2.5 right-0 text-[11px] text-[color:var(--ink-3)] tnum bg-[rgb(var(--bg-rgb))] pl-1">{formatMoney(max * f, currency)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d, i) => (
            <button
              key={d.key}
              type="button"
              className="flex-1 h-full flex items-end group focus-visible:outline-offset-0"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onClick={() => setHover(i)}
              aria-label={`${d.label}: ${formatMoney(d.value, currency)}, ${d.jobs} jobs`}
            >
              <div
                className={`w-full max-w-[36px] mx-auto rounded-t-[4px] transition-colors ${hover === i ? "bg-[color:var(--accent-text)]" : "bg-accent"}`}
                style={{ height: d.value ? Math.max(2, (d.value / max) * h) : 0 }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-[2px] mt-2">
        {data.map((d) => <div key={d.key} className="flex-1 text-center text-[11px] text-[color:var(--ink-3)]">{d.short}</div>)}
      </div>
    </div>
  );
};

export const ReportsTab = ({ bookings, packages, settings }) => {
  const byId = useLookup(packages);
  const currency = settings?.currency;
  const [range, setRange] = useState(6);
  const [now] = useState(() => Date.now());

  const r = useMemo(() => {
    const today = new Date(now);
    const months = Array.from({ length: range }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - (range - 1 - i), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return { key, label: d.toLocaleDateString(undefined, { month: "long", year: "numeric" }), short: d.toLocaleDateString(undefined, { month: "short" }), value: 0, jobs: 0 };
    });
    const idx = Object.fromEntries(months.map((m, i) => [m.key, i]));
    const inRange = bookings.filter((b) => idx[(b.booking_date || "").slice(0, 7)] !== undefined);
    const cats = {};
    const pk = {};
    inRange.forEach((b) => {
      const v = Number(b.total_price) || 0;
      const m = months[idx[b.booking_date.slice(0, 7)]];
      m.value += v; m.jobs += 1;
      const p = byId[b.package_id];
      const c = p?.category || "Other";
      cats[c] = cats[c] || { name: c, value: 0, jobs: 0 };
      cats[c].value += v; cats[c].jobs += 1;
      const n = bookingServicesLabel(b, byId) || pkgLabel(p);
      pk[n] = pk[n] || { name: n, value: 0, jobs: 0 };
      pk[n].value += v; pk[n].jobs += 1;
    });
    const total = inRange.reduce((s, b) => s + (Number(b.total_price) || 0), 0);
    const priced = inRange.filter((b) => b.total_price > 0);
    const quoted = inRange.filter((b) => bookingPackageIds(b).some((id) => byId[id]?.price_on_request) && !(b.total_price > 0)).length;
    return {
      months, total, jobs: inRange.length, avg: priced.length ? total / priced.length : 0, quoted,
      cats: Object.values(cats).sort((a, b) => b.value - a.value),
      pkgs: Object.values(pk).sort((a, b) => b.value - a.value).slice(0, 8),
      rows: inRange,
    };
  }, [bookings, byId, range, now]);

  const exportCsv = () => {
    const head = ["Ref", "Date", "Status", "Customer", "Phone", "Car", "Plate", "Service", "Category", "Total"];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [head, ...r.rows.map((b) => {
      const p = byId[b.package_id];
      return [b.id, b.booking_date, b.status, b.customer_name, b.customer_phone, carOf(b), b.vehicle_reg, bookingServicesLabel(b, byId) || pkgLabel(p), [...new Set(bookingPackageIds(b).map((id) => byId[id]?.category).filter(Boolean))].join(" + "), b.total_price || 0];
    })].map((row) => row.map(esc).join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `bookings-${iso(Date.now())}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const catMax = Math.max(1, ...r.cats.map((c) => c.value));

  return (
    <div className="grid grid-cols-1 gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-white text-[2rem]">Reports</h1>
          <p className="text-[14px] text-[color:var(--ink-2)] mt-1">Booked value by booking date. Price-on-request jobs count once they have a price.</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          {[[3, "3 months"], [6, "6 months"], [12, "12 months"]].map(([n, l]) => (
            <button key={n} type="button" className="chip" aria-pressed={range === n} onClick={() => setRange(n)}>{l}</button>
          ))}
          <button type="button" className="btn btn-ghost !min-h-[40px]" onClick={exportCsv}><Download size={15} aria-hidden="true" /> Export CSV</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[["Booked value", formatMoney(r.total, currency)], ["Jobs", r.jobs], ["Average job", formatMoney(Math.round(r.avg), currency)], ["Waiting for a price", r.quoted]].map(([l, v]) => (
          <div key={l} className="sheet p-4 sm:p-5">
            <div className="text-[13px] text-[color:var(--ink-2)]">{l}</div>
            <div className="text-[20px] sm:text-[28px] font-semibold text-white tnum mt-1">{v}</div>
          </div>
        ))}
      </div>

      <Section title="Booked value by month">
        <MonthBars data={r.months} currency={currency} />
      </Section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Section title="By service type">
          {r.cats.length === 0 ? <Empty>No bookings in this period.</Empty> : (
            <div className="sheet p-4 sm:p-5 grid grid-cols-1 gap-3">
              {r.cats.map((c) => (
                <div key={c.name}>
                  <div className="flex justify-between text-[14px] mb-1.5">
                    <span className="text-white">{c.name}</span>
                    <span className="text-[color:var(--ink-2)] tnum">{formatMoney(c.value, currency)} · {c.jobs}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(c.value / catMax) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
        <Section title="Top services">
          {r.pkgs.length === 0 ? <Empty>No bookings in this period.</Empty> : (
            <div className="sheet overflow-hidden">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-[13px] text-[color:var(--ink-3)]">
                    <th className="font-normal px-4 py-2.5">Service</th>
                    <th className="font-normal px-4 py-2.5 text-right">Jobs</th>
                    <th className="font-normal px-4 py-2.5 text-right">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {r.pkgs.map((p) => (
                    <tr key={p.name}>
                      <td className="px-4 py-2.5 text-white">{p.name}</td>
                      <td className="px-4 py-2.5 text-right tnum text-[color:var(--ink-2)]">{p.jobs}</td>
                      <td className="px-4 py-2.5 text-right tnum text-white">{formatMoney(p.value, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
};
