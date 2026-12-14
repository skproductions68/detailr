// Plan.jsx — the studio's Detailr subscription.
// Checkout is Paddle's own overlay, so card details never touch Detailr.
// Paddle charges the one-time set-up and the first month together, then
// the monthly price automatically. Settings live in billingConfig.js.

import { useState } from "react";
import { CreditCard, Check } from "lucide-react";
import { toast } from "../fx";
import { PADDLE, paddleReady, loadPaddle } from "./billingConfig";

const PLAN = {
  name: "Detailr Studio",
  // Paddle bills in US dollars; AED is shown alongside at the pegged rate.
  setup: 409,
  monthly: 109,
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

const money = (n) => "$" + n.toLocaleString("en-US");
const aed = (n) => "about AED " + (Math.round((n * 3.6725) / 10) * 10).toLocaleString("en-US");

export function PlanTab({ settings }) {
  const ready = paddleReady();
  const [opening, setOpening] = useState(false);
  const checkout = async () => {
    if (!ready || opening) return;
    setOpening(true);
    try {
      const Paddle = await loadPaddle();
      Paddle.Checkout.open({
        items: [
          { priceId: PADDLE.setupPriceId, quantity: 1 },
          { priceId: PADDLE.monthlyPriceId, quantity: 1 },
        ],
        ...(settings?.contact_email ? { customer: { email: settings.contact_email } } : {}),
        customData: { studio: settings?.shop_name || "" },
        settings: { displayMode: "overlay", theme: "dark", locale: "en" },
      });
    } catch (e) {
      toast(e.message || "Couldn't open the payment page.", "err");
    } finally {
      setOpening(false);
    }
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
        <p className="text-[14px] text-[color:var(--ink-3)] mt-1 tnum">{money(PLAN.monthly)} is {aed(PLAN.monthly)}; {money(PLAN.setup)} is {aed(PLAN.setup)}. Billed in US dollars; any VAT is shown at checkout.</p>

        <ul className="mt-5 space-y-2">
          {PLAN.includes.map((line) => (
            <li key={line} className="flex gap-2.5 text-[15px] text-[color:var(--ink-1,#e5e7eb)]">
              <Check size={16} className="mt-0.5 shrink-0 text-[color:var(--accent-text)]" aria-hidden="true" /> {line}
            </li>
          ))}
        </ul>

        <div className="mt-6 pt-5 border-t border-[color:var(--line-soft)]">
          <button type="button" className="btn btn-primary" onClick={checkout} disabled={!ready || opening}>
            <CreditCard size={16} aria-hidden="true" /> {opening ? "Opening…" : "Add card and start"}
          </button>
          <p className="text-[13px] text-[color:var(--ink-3)] mt-3">
            {PADDLE.environment === "sandbox" && ready && "Test mode: use a Paddle test card, no real money moves. "}
            {ready
              ? `Today your card is charged ${money(PLAN.setup + PLAN.monthly)}: the set-up plus the first month. Then ${money(PLAN.monthly)} each month. Card details go to our payment provider, never to Detailr.`
              : "Card billing isn't switched on yet. Your Detailr contact will send you a payment link."}
          </p>
        </div>
      </div>
    </div>
  );
}
