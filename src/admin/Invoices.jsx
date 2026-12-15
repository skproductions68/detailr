// admin/Invoices.jsx
// An invoice exists for every job that reaches the first finished stage
// ("Ready for collection") with a price. Staff download it as a PDF, or on a
// phone share it straight into WhatsApp, and send it to the customer
// themselves (automatic WhatsApp sending needs the paid Business API).

import { useMemo, useState } from "react";
import { Download, Share2, MessageCircle, Search, Loader2 } from "lucide-react";
import { formatMoney } from "../currency";
import { whatsappLink } from "../theme";
import { toast } from "../fx";
import { finishedStageNames, bookingPackageIds } from "../shopLogic";
import { invoiceNumber, hasInvoice, vatRateFor, paymentState, downloadInvoice, shareInvoice, canShareFiles } from "./invoice";
import { Section } from "./Ops";

const carOf = (b) => [b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ");

function invoiceCtx(b, { packages = [], addons = [], panels = [], settings = {} }) {
  const pkgs = bookingPackageIds(b).map((id) => packages.find((p) => p.id === id)).filter(Boolean);
  return { pkg: pkgs.find((p) => p.warranty) || pkgs[0], pkgs, addons, panels, settings };
}

export const InvoiceButtons = ({ b, ctx, compact = false }) => {
  const [busy, setBusy] = useState(false);
  const share = useMemo(() => canShareFiles(), []);
  if (!(Number(b.total_price) > 0)) {
    return <span className="text-[13px] text-amber-300">Add a price to make the invoice</span>;
  }
  const c = invoiceCtx(b, ctx);
  const run = (fn) => async (e) => {
    e.stopPropagation();
    setBusy(true);
    try { await fn(b, c); } catch (err) { toast("Couldn't make the invoice: " + (err?.message || err), "err"); }
    setBusy(false);
  };
  const first = (b.customer_name || "").split(" ")[0];
  const text = `Hi ${first}, your ${carOf(b)} is ready at ${ctx.settings?.shop_name || "the studio"}. Here is your invoice ${invoiceNumber(b)} for ${formatMoney(b.total_price, ctx.settings?.currency)}.`;
  const wa = whatsappLink(b.customer_phone, text);
  const size = compact ? "!min-h-[36px] !px-3 !text-[13px]" : "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={`chip ${size}`} onClick={run(downloadInvoice)} disabled={busy}>
        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />} Invoice
      </button>
      {share && (
        <button type="button" className={`chip ${size}`} onClick={run(shareInvoice)} disabled={busy}>
          <Share2 size={14} aria-hidden="true" /> Send PDF
        </button>
      )}
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className={`chip ${size}`} onClick={(e) => e.stopPropagation()}>
          <MessageCircle size={14} aria-hidden="true" /> WhatsApp
        </a>
      )}
    </div>
  );
};

export const InvoicesTab = ({ bookings, stages, packages, addons, panels, settings, onOpen }) => {
  const [q, setQ] = useState("");
  const [range, setRange] = useState("month");
  const [now] = useState(() => Date.now());
  const currency = settings?.currency;
  const rate = vatRateFor(settings);
  const ctx = { packages, addons, panels, settings };

  const d = useMemo(() => {
    const finished = finishedStageNames(stages);
    const done = bookings
      .filter((b) => finished.has(b.status))
      .sort((a, b) => (b.completed_at || b.booking_date || "").localeCompare(a.completed_at || a.booking_date || ""));
    const month = new Date(now).toISOString().slice(0, 7);
    const inRange = done.filter((b) => range === "all" || (b.completed_at || b.booking_date || "").startsWith(month));
    const needle = q.trim().toLowerCase();
    const rows = needle
      ? inRange.filter((b) => [invoiceNumber(b), b.customer_name, b.customer_phone, b.vehicle_reg, carOf(b)].join(" ").toLowerCase().includes(needle))
      : inRange;
    const invoiced = inRange.filter((b) => hasInvoice(b, stages));
    const total = invoiced.reduce((s, b) => s + Number(b.total_price), 0);
    const due = invoiced.reduce((s, b) => s + paymentState(b).due, 0);
    const owing = invoiced.filter((b) => paymentState(b).due > 0).length;
    return { rows, total, due, owing, vat: rate ? (total * rate) / (100 + rate) : 0, count: invoiced.length, missing: inRange.length - invoiced.length };
  }, [bookings, stages, q, range, now, rate]);

  return (
    <div className="grid grid-cols-1 gap-8">
      <div>
        <h1 className="display text-white text-[2rem] sm:text-[2.4rem]">Invoices</h1>
        <p className="text-[14px] text-[color:var(--ink-3)] mt-1 max-w-[62ch]">
          A job gets its invoice when it reaches {stages.find((s) => s.is_final)?.name || "the finished stage"}. Download it, or send the PDF from your phone, then share it on WhatsApp.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="sheet p-4 sm:p-5 min-w-0">
          <div className="text-[13px] text-[color:var(--ink-2)]">Invoiced {range === "month" ? "this month" : "in total"}</div>
          <div className="text-[22px] sm:text-[28px] font-semibold text-white tnum mt-1">{formatMoney(d.total, currency)}</div>
          <div className="text-[13px] text-[color:var(--ink-3)] tnum">{d.count} invoices</div>
        </div>
        <div className="sheet p-4 sm:p-5 min-w-0">
          <div className="text-[13px] text-[color:var(--ink-2)]">Still to collect</div>
          <div className={`text-[22px] sm:text-[28px] font-semibold tnum mt-1 ${d.due > 0 ? "text-amber-300" : "text-white"}`}>{formatMoney(d.due, currency)}</div>
          <div className="text-[13px] text-[color:var(--ink-3)] tnum">{d.owing} unpaid</div>
        </div>
        {rate > 0 && (
          <div className="sheet p-4 sm:p-5 min-w-0">
            <div className="text-[13px] text-[color:var(--ink-2)]">VAT included ({rate}%)</div>
            <div className="text-[22px] sm:text-[28px] font-semibold text-white tnum mt-1">{formatMoney(Math.round(d.vat), currency)}</div>
          </div>
        )}
        {d.missing > 0 && (
          <div className="sheet p-4 sm:p-5 min-w-0">
            <div className="text-[13px] text-[color:var(--ink-2)]">Finished without a price</div>
            <div className="text-[28px] font-semibold text-amber-300 tnum mt-1">{d.missing}</div>
          </div>
        )}
      </div>

      <Section
        title="Finished jobs"
        aside={
          <div className="flex gap-1" role="group" aria-label="Period">
            <button type="button" className="chip !min-h-[34px] !text-[13px]" aria-pressed={range === "month"} onClick={() => setRange("month")}>This month</button>
            <button type="button" className="chip !min-h-[34px] !text-[13px]" aria-pressed={range === "all"} onClick={() => setRange("all")}>All</button>
          </div>
        }
      >
        <label className="relative block mb-3">
          <span className="sr-only">Search invoices</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-3)]" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Invoice number, name, phone or plate" className="field !pl-9" />
        </label>
        {d.rows.length === 0 ? (
          <div className="sheet p-6 text-[14px] text-[color:var(--ink-3)]">
            {q ? "No invoice matches that search." : range === "month" ? "No jobs finished this month yet." : "No finished jobs yet."}
          </div>
        ) : (
          <ul className="sheet divide-y divide-white/[0.06] overflow-hidden">
            {d.rows.map((b) => (
              <li key={b.id} className="px-4 py-3 grid gap-2.5 sm:flex sm:items-center sm:gap-4">
                <button type="button" onClick={() => onOpen?.(b)} className="text-left min-w-0 sm:flex-1">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="text-white font-medium tnum shrink-0">{invoiceNumber(b)}</span>
                    <span className="text-[14px] text-[color:var(--ink-2)] truncate">{b.customer_name}</span>
                  </div>
                  <div className="text-[13px] text-[color:var(--ink-3)] truncate tnum">
                    {(b.completed_at || b.booking_date || "").slice(0, 10)} · {b.vehicle_reg} · {carOf(b)}
                  </div>
                </button>
                <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                  <span className="min-w-[110px] sm:text-right">
                    <span className="block text-white tnum">{Number(b.total_price) > 0 ? formatMoney(b.total_price, currency) : "—"}</span>
                    {Number(b.total_price) > 0 && (() => {
                      const ps = paymentState(b);
                      return <span className={`block text-[13px] tnum ${ps.due > 0 ? "text-amber-300" : "text-[color:var(--accent-text)]"}`}>{ps.due > 0 ? `${formatMoney(ps.due, currency)} due` : "Paid"}</span>;
                    })()}
                  </span>
                  <InvoiceButtons b={b} ctx={ctx} compact />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
};
