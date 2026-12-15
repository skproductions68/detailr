// demoClient.js
// A stand-in for the Supabase client, used only on /admin?demo.
// The studio's real public setup (services, add-ons, panels, stages,
// settings) is read once from the database; bookings and payments are a
// handful of sample jobs. Every change stays in this browser tab, and a
// reload starts the demo fresh. Nothing is ever written to the database.

const CONFIG_TABLES = ["packages", "addons", "vehicles", "panels", "stages", "shop_settings"];
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

export const isDemoAdmin = () =>
  typeof window !== "undefined" &&
  /^\/admin\/?$/.test(window.location.pathname) &&
  new URLSearchParams(window.location.search).has("demo");

// Dates relative to today, so the demo never looks stale.
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const at = (offset, hh = 9, mm = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};

function sampleJobs(stages, packages) {
  const st = (name, fallback) => (stages.find((s) => s.name === name) || stages[fallback] || stages[0])?.name;
  const finalIdx = stages.findIndex((s) => s.is_final);
  const pkg = (id) => (packages.find((p) => p.id === id) || packages[0])?.id || null;
  const fullBody = ["hood", "front_bumper", "front_fenders", "side_mirrors", "a_pillars", "roof", "front_doors", "rear_doors", "rear_quarters", "rear_bumper", "boot"];
  const bookings = [
    {
      id: 1041, created_at: at(-5), customer_name: "Saeed Rahman", customer_phone: "+971 50 000 1041",
      vehicle_make: "Lexus", vehicle_model: "LX600", vehicle_year: "2026", vehicle_reg: "AD 7 60026", vehicle_size: "Large SUV",
      package_id: pkg("ppf_nshield_gloss"), panels: [...fullBody, "door_edges", "door_cups", "rocker_panels", "headlights"], addons: ["headlight_ppf"],
      booking_date: day(-2), status: st("Paint correction", 4), total_price: 6999, bay: 1,
      check_in: { at: at(-2), fuel: "Half", damage: ["front_bumper", "rear_bumper"], odometer: 18420, belongings: "Child seat in the back", damage_note: "Stone chips on the front bumper, light scuff on the rear bumper corner." },
    },
    {
      id: 1042, created_at: at(-3), customer_name: "Rashid Karim", customer_phone: "+971 50 000 1042",
      vehicle_make: "Nissan", vehicle_model: "Patrol", vehicle_year: "2025", vehicle_reg: "AD 14 88310", vehicle_size: "Large SUV",
      package_id: pkg("ppf_dual_tone"), panels: [], addons: [],
      booking_date: day(-1), status: st("Inspection under lights", 2), total_price: 1499, bay: 2,
      check_in: { at: at(-1), fuel: "Three quarters", damage: [], odometer: 6230 },
    },
    {
      id: 1043, created_at: at(-1), customer_name: "Mariam Al Hosani", customer_phone: "+971 50 000 1043",
      vehicle_make: "Porsche", vehicle_model: "911 Carrera", vehicle_year: "2025", vehicle_reg: "AD 5 31907", vehicle_size: "Sedan",
      package_id: pkg("ppf_nshield_gloss"), panels: ["hood", "front_bumper", "front_fenders", "side_mirrors"], addons: [],
      booking_date: day(0), status: st("Car received", 1), total_price: 3499, bay: null, check_in: null,
    },
    {
      id: 1044, created_at: at(-8), customer_name: "Layla Haddad", customer_phone: "+971 50 000 1044",
      vehicle_make: "Lexus", vehicle_model: "RX", vehicle_year: "2024", vehicle_reg: "AD 2 41175", vehicle_size: "SUV",
      package_id: pkg("ppf_nshield_matte"), extra_packages: ["tint_ceramic", "cer_exterior"].filter((id) => packages.some((p) => p.id === id)),
      panels: fullBody, addons: ["interior_ceramic", "windshield_film"],
      booking_date: day(-7), status: stages[finalIdx >= 0 ? finalIdx : stages.length - 1]?.name, total_price: 8397, bay: null,
      completed_at: at(-1, 17, 40),
      check_in: { at: at(-7), fuel: "Quarter", damage: ["hood"], odometer: 32110, damage_note: "Swirl marks on the bonnet before correction." },
    },
    {
      id: 1045, created_at: at(-2), customer_name: "Yousef Nasser", customer_phone: "+971 50 000 1045",
      vehicle_make: "Toyota", vehicle_model: "Land Cruiser", vehicle_year: "2026", vehicle_reg: "AD 9 20517", vehicle_size: "Large SUV",
      package_id: pkg("bundle_protection"), panels: [], addons: [],
      booking_date: day(6), status: stages[0]?.name, total_price: 11999, bay: null, check_in: null,
    },
  ];
  const payments = [
    { id: 1, booking_id: 1041, amount: 2000, kind: "deposit", method: "card", paid_at: at(-5, 11, 20) },
    { id: 2, booking_id: 1042, amount: 500, kind: "deposit", method: "transfer", paid_at: at(-3, 11, 0) },
    { id: 3, booking_id: 1044, amount: 2000, kind: "deposit", method: "cash", paid_at: at(-8, 10, 30) },
    { id: 4, booking_id: 1044, amount: 4999, kind: "payment", method: "card", paid_at: at(0, 12, 0) },
    { id: 5, booking_id: 1045, amount: 3000, kind: "deposit", method: "link", paid_at: at(-2, 18, 45) },
  ];
  bookings.forEach((b) => Object.assign(b, { credits: b.credits || {}, amount_paid: 0, completed_at: b.completed_at || null, technician: null }));
  return { bookings, payments };
}

export function createDemoClient(real) {
  const db = {};
  const listeners = new Set();

  const ready = (async () => {
    const results = await Promise.all(CONFIG_TABLES.map((t) => real.from(t).select("*")));
    CONFIG_TABLES.forEach((t, i) => { db[t] = results[i].data || []; });
    const { bookings, payments } = sampleJobs(
      [...db.stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
      db.packages,
    );
    db.bookings = bookings;
    db.payments = payments;
    syncPaid();
  })();

  function syncPaid() {
    (db.bookings || []).forEach((b) => {
      b.amount_paid = (db.payments || [])
        .filter((p) => p.booking_id === b.id)
        .reduce((sum, p) => sum + (p.kind === "refund" ? -p.amount : p.amount), 0);
    });
  }

  const notify = (table) => listeners.forEach((l) => { if (!l.table || l.table === table) l.cb({ table }); });
  const rowsOf = (t) => (db[t] ||= []);
  const nextId = (rows) => rows.reduce((m, r) => (typeof r.id === "number" && r.id > m ? r.id : m), 0) + 1;

  function applyWrite(q) {
    const rows = rowsOf(q.table);
    const match = (r) => q.filters.every((f) => f(r));
    let touched = [];
    if (q.op === "insert" || q.op === "upsert") {
      const list = Array.isArray(q.payload) ? q.payload : [q.payload];
      list.forEach((p) => {
        const existing = q.op === "upsert" && p.id != null ? rows.find((r) => r.id === p.id) : null;
        if (existing) { Object.assign(existing, clone(p)); touched.push(existing); return; }
        const row = { created_at: new Date().toISOString(), ...clone(p) };
        if (row.id == null) row.id = nextId(rows);
        if (q.table === "payments" && !row.paid_at) row.paid_at = new Date().toISOString();
        rows.push(row);
        touched.push(row);
      });
    } else if (q.op === "update") {
      rows.filter(match).forEach((r) => {
        const before = r.status;
        Object.assign(r, clone(q.payload));
        if (q.table === "bookings" && r.status !== before &&
            (db.stages || []).some((s) => s.name === r.status && s.is_final)) {
          r.completed_at = r.completed_at || new Date().toISOString();
        }
        touched.push(r);
      });
    } else if (q.op === "delete") {
      touched = rows.filter(match);
      db[q.table] = rows.filter((r) => !match(r));
      if (q.table === "bookings") {
        const gone = new Set(touched.map((r) => r.id));
        db.payments = (db.payments || []).filter((p) => !gone.has(p.booking_id));
      }
    }
    if (q.table === "payments" || q.table === "bookings") syncPaid();
    notify(q.table);
    return touched;
  }

  async function run(q) {
    await ready;
    if (q.op !== "select") {
      const touched = applyWrite(q);
      return { data: q.wantRows ? clone(touched) : null, error: null };
    }
    let rows = rowsOf(q.table).filter((r) => q.filters.every((f) => f(r)));
    if (q.orders.length) {
      rows = [...rows].sort((a, b) => {
        for (const [col, asc] of q.orders) {
          const x = a[col], y = b[col];
          if (x === y) continue;
          if (x == null) return 1;
          if (y == null) return -1;
          return (x < y ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }
    if (q.lim != null) rows = rows.slice(0, q.lim);
    if (q.one) {
      if (q.one === "one" && rows.length !== 1) return { data: null, error: { message: "Row not found" } };
      return { data: clone(rows[0] ?? null), error: null };
    }
    return { data: clone(rows), error: null };
  }

  class Query {
    constructor(table) { Object.assign(this, { table, op: "select", filters: [], orders: [], wantRows: false }); }
    select() { if (this.op !== "select") this.wantRows = true; return this; }
    insert(p) { this.op = "insert"; this.payload = p; return this; }
    upsert(p) { this.op = "upsert"; this.payload = p; return this; }
    update(p) { this.op = "update"; this.payload = p; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c, v) { this.filters.push((r) => r[c] == v); return this; }
    neq(c, v) { this.filters.push((r) => r[c] != v); return this; }
    in(c, vs) { this.filters.push((r) => vs.includes(r[c])); return this; }
    gte(c, v) { this.filters.push((r) => r[c] >= v); return this; }
    lte(c, v) { this.filters.push((r) => r[c] <= v); return this; }
    is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
    order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this; }
    limit(n) { this.lim = n; return this; }
    maybeSingle() { this.one = "maybe"; return this; }
    single() { this.one = "one"; return this; }
    then(resolve, reject) { return run(this).then(resolve, reject); }
  }

  return {
    from: (table) => new Query(table),
    rpc: (fn, args) => (fn === "is_staff" ? Promise.resolve({ data: true, error: null }) : real.rpc(fn, args)),
    channel() {
      const ch = { subs: [] };
      ch.on = (_evt, filter, cb) => { const l = { table: filter?.table, cb }; ch.subs.push(l); listeners.add(l); return ch; };
      ch.subscribe = () => ch;
      return ch;
    },
    removeChannel(ch) { ch?.subs?.forEach((l) => listeners.delete(l)); return Promise.resolve("ok"); },
    storage: {
      from: (bucket) => ({
        upload: async () => ({ data: null, error: { message: "Photos aren't uploaded in the demo." } }),
        remove: async () => ({ data: [], error: null }),
        getPublicUrl: (path) => real.storage.from(bucket).getPublicUrl(path),
      }),
    },
    auth: real.auth,
  };
}
