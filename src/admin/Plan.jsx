// Plan.jsx — the studio's Detailr subscription.
// Checkout runs on the card processor's own hosted page (a Paddle or Polar
// checkout link), so card details never touch Detailr. The link is set in
// VITE_BILLING_CHECKOUT_URL; until it is, the button explains that billing
// isn't switched on yet.

import { CreditCard, Check } from "lucide-react";

const PLAN = {
  name: "Detailr Studio",
  currency: "AED",
  setup: 1499,
  monthly: 399,
  yearly: 3990,
  includes: [
    "Booking site in your studio's name, with the 3D car and your real prices",
    "Customers track their car through every stage",
    "Studio floor, bays, jobs calendar and customer list",
    "Check-in records, deposits and payments",
    "VAT tax invoices as PDF, ready to send on WhatsApp",
    "Warranties, wash credits and monthly reports",
    "Set-up done for you: services, prices, stages and branding",
  ],
};

const CHECKOUT_URL = import.meta.env.VITE_BILLING_CHECKOUT_URL || "";
const money = (n) => `${PLAN.currency} ${n.toLocaleString("en-US")}`;

export function PlanTab({ settings }) {
  const checkout = () => {
    if (!CHECKOUT_URL) return;
    const url = new URL(CHECKOUT_URL);
    if (settings?.contact_email) url.searchParams.set("customer_email", settings.contact_email);
    window.open(url.toString(), "_blank", "noopener");
  };

  return (
    <div className="max-w-2xl">
      <h1 className="display text-white text-[2rem] mb-1">Your Detailr plan</h1>
      <p className="text-[15px] text-[color:var(--ink-2)] mb-6">One plan with everything in it. Cancel any month.</p>

      <div className="sheet p-6">
        <p className="text-white font-semibold text-[17px]">{PLAN.name}</p>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 mt-3">
          <p className="tnum"><span className="text-white text-[2rem] font-semibold">{money(PLAN.monthly)}</span> <span className="text-[color:var(--ink-2)]">a month</span></p>
          <p className="tnum text-[color:var(--ink-2)]">{money(PLAN.setup)} one-time set-up</p>
        </div>
        <p className="text-[14px] text-[color:var(--ink-3)] mt-1 tnum">Or {money(PLAN.yearly)} a year, two months free. Prices exclude VAT.</p>

        <ul className="mt-5 space-y-2">
          {PLAN.includes.map((line) => (
            <li key={line} className="flex gap-2.5 text-[15px] text-[color:var(--ink-1,#e5e7eb)]">
              <Check size={16} className="mt-0.5 shrink-0 text-[color:var(--accent-text)]" aria-hidden="true" /> {line}
            </li>
          ))}
        </ul>

        <div className="mt-6 pt-5 border-t border-[color:var(--line-soft)]">
          <button type="button" className="btn btn-primary" onClick={checkout} disabled={!CHECKOUT_URL}>
            <CreditCard size={16} aria-hidden="true" /> Add card and start
          </button>
          <p className="text-[13px] text-[color:var(--ink-3)] mt-3">
            {CHECKOUT_URL
              ? `Your card is charged ${money(PLAN.setup)} today plus the first month, then ${money(PLAN.monthly)} each month. Card details go to our payment provider, never to Detailr.`
              : "Card billing isn't switched on yet. Your Detailr contact will send you a payment link."}
          </p>
        </div>
      </div>
    </div>
  );
}
