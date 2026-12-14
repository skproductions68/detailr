// admin/BookingExtras.jsx
// Two sections of the booking editor:
//   Check-in   mileage, fuel, existing damage and belongings when the car arrives
//   Payments   deposits, payments and refunds, and what is still owed

import { useEffect, useState, useCallback } from "react";
import { Plus, X, Check } from "lucide-react";
import { supabase } from "../supabase";
import { toast } from "../fx";
import { formatMoney } from "../currency";
import { panelLabel } from "../shopLogic";

const FUEL = ["Empty", "Quarter", "Half", "Three quarters", "Full"];
const METHODS = [["card", "Card"], ["cash", "Cash"], ["transfer", "Bank transfer"], ["link", "Payment link"], ["other", "Other"]];
const KINDS = [["deposit", "Deposit"], ["payment", "Payment"], ["refund", "Refund"]];

const fmtWhen = (s) =>
  s ? new Date(s).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

const Block = ({ title, aside, children }) => (
  <div className="mt-6 pt-5 border-t border-white/10">
    <div className="flex items-baseline justify-between gap-3 mb-3">
      <h4 className="text-[15px] font-semibold text-white">{title}</h4>
      {aside}
    </div>
    {children}
  </div>
);

// ── Check-in ──────────────────────────────────────────────
export const CheckInSection = ({ booking, panels = [] }) => {
  const [ci, setCi] = useState(() => booking.check_in || { damage: [] });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setCi((c) => ({ ...c, [k]: v }));
  const toggleDamage = (id) =>
    setCi((c) => {
      const d = c.damage || [];
      return { ...c, damage: d.includes(id) ? d.filter((x) => x !== id) : [...d, id] };
    });

  const save = async () => {
    setSaving(true);
    const next = { ...ci, odometer: ci.odometer === "" || ci.odometer == null ? null : Number(ci.odometer), at: ci.at || new Date().toISOString() };
    const { error } = await supabase.from("bookings").update({ check_in: next }).eq("id", booking.id);
    setSaving(false);
    if (error) toast("Couldn't save the check-in: " + error.message, "err");
    else { setCi(next); toast("Check-in saved"); }
  };

  return (
    <Block
      title="Check-in"
      aside={<span className="text-[13px] text-[color:var(--ink-3)]">{ci.at ? `Checked in ${fmtWhen(ci.at)}` : "Not checked in yet"}</span>}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="field-label">Mileage (km)</span>
          <input className="field tnum" type="number" inputMode="numeric" min="0" value={ci.odometer ?? ""} onChange={(e) => set("odometer", e.target.value)} />
        </label>
        <label className="block">
          <span className="field-label">Fuel</span>
          <select className="field" value={ci.fuel || ""} onChange={(e) => set("fuel", e.target.value || null)}>
            <option value="">Not noted</option>
            {FUEL.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
      </div>
      <p className="field-label mt-4">Damage already on the car</p>
      <div className="flex flex-wrap gap-1.5">
        {panels.map((p) => (
          <button key={p.id} type="button" className="chip !min-h-[34px] !text-[13px]" aria-pressed={(ci.damage || []).includes(p.id)} onClick={() => toggleDamage(p.id)}>
            {panelLabel(p)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
        <label className="block">
          <span className="field-label">Damage notes</span>
          <textarea className="field min-h-[72px]" value={ci.damage_note || ""} onChange={(e) => set("damage_note", e.target.value)} placeholder="Stone chips, scratches, dents, curb rash" />
        </label>
        <label className="block">
          <span className="field-label">Left in the car</span>
          <textarea className="field min-h-[72px]" value={ci.belongings || ""} onChange={(e) => set("belongings", e.target.value)} placeholder="Child seat, sunglasses, parking card" />
        </label>
      </div>
      <p className="text-[13px] text-[color:var(--ink-3)] mt-2">Take photos of the damage in the Photos section below.</p>
      <div className="mt-3 flex justify-end">
        <button type="button" className="chip" onClick={save} disabled={saving}>
          <Check size={15} aria-hidden="true" /> {saving ? "Saving…" : ci.at ? "Save check-in" : "Check the car in"}
        </button>
      </div>
    </Block>
  );
};

// ── Payments ──────────────────────────────────────────────
export const PaymentsSection = ({ booking, currency }) => {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ amount: "", kind: "deposit", method: "card", note: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("payments").select("*").eq("booking_id", booking.id).order("paid_at");
    if (error) toast("Couldn't load payments: " + error.message, "err");
    return data || [];
  }, [booking.id]);

  useEffect(() => {
    let live = true;
    load().then((d) => { if (live) setRows(d); });
    return () => { live = false; };
  }, [load]);

  const paid = rows.reduce((s, r) => s + (r.kind === "refund" ? -r.amount : r.amount), 0);
  const total = Number(booking.total_price) || 0;
  const due = Math.max(0, total - paid);

  const add = async () => {
    const amount = Math.round(Number(form.amount));
    if (!(amount > 0)) { toast("Enter an amount", "err"); return; }
    setBusy(true);
    const { error } = await supabase.from("payments").insert({ booking_id: booking.id, amount, kind: form.kind, method: form.method, note: form.note || null });
    setBusy(false);
    if (error) { toast("Couldn't add the payment: " + error.message, "err"); return; }
    setForm({ amount: "", kind: "payment", method: form.method, note: "" });
    setRows(await load());
  };

  const remove = async (id) => {
    if (!confirm("Remove this payment?")) return;
    const { error } = await supabase.from("payments").delete().eq("id", id);
    if (error) toast(error.message, "err"); else setRows(await load());
  };

  return (
    <Block
      title="Payments"
      aside={
        <span className={`text-[13px] tnum ${total <= 0 ? "text-[color:var(--ink-3)]" : due > 0 ? "text-amber-300" : "text-[color:var(--accent-text)]"}`}>
          {total > 0 ? (due > 0 ? `${formatMoney(due, currency)} still to pay` : "Paid in full") : "No price yet"}
        </span>
      }
    >
      {rows.length > 0 && (
        <ul className="divide-y divide-white/[0.06] border border-white/10 rounded-[10px] mb-3">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 min-w-0">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] text-white">{KINDS.find((k) => k[0] === r.kind)?.[1]} · {METHODS.find((m) => m[0] === r.method)?.[1]}</div>
                <div className="text-[13px] text-[color:var(--ink-3)] truncate">{fmtWhen(r.paid_at)}{r.note ? ` · ${r.note}` : ""}</div>
              </div>
              <span className={`tnum shrink-0 ${r.kind === "refund" ? "text-amber-300" : "text-white"}`}>{r.kind === "refund" ? "−" : ""}{formatMoney(r.amount, currency)}</span>
              <button type="button" onClick={() => remove(r.id)} className="text-[color:var(--ink-3)] hover:text-red-400 p-1" aria-label="Remove payment"><X size={15} /></button>
            </li>
          ))}
          <li className="flex justify-between px-3 py-2.5 text-[14px]">
            <span className="text-[color:var(--ink-2)]">Paid of {formatMoney(total, currency)}</span>
            <span className="text-white tnum">{formatMoney(paid, currency)}</span>
          </li>
        </ul>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end">
        <label className="block">
          <span className="field-label">Amount ({currency || "AED"})</span>
          <input className="field tnum" type="number" inputMode="numeric" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}
            placeholder={due > 0 ? String(due) : ""} />
        </label>
        <label className="block">
          <span className="field-label">Type</span>
          <select className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="field-label">Method</span>
          <select className="field" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button type="button" className="chip !min-h-[44px] justify-center" onClick={add} disabled={busy}>
          <Plus size={15} aria-hidden="true" /> Add
        </button>
      </div>
      <input className="field mt-2" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Note (optional)" />
    </Block>
  );
};
