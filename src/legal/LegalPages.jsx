// LegalPages.jsx — Detailr's own pages for the software subscription:
//   /pricing  /terms  /privacy  /refunds
// These are about Detailr (the software sold to studios), not about any studio,
// so they never take a studio's skin. Paddle's domain review needs all four.
//
// The seller's legal details are NOT in the repo. Set them in Vercel:
//   VITE_LEGAL_NAME     legal name of the business or sole trader (must match Paddle)
//   VITE_LEGAL_EMAIL    support / legal contact email
//   VITE_LEGAL_ADDRESS  registered business address (optional, recommended)
//   VITE_LEGAL_COUNTRY  country whose law governs the terms (optional)

import { useEffect } from "react";
import { Check } from "lucide-react";
import { PLAN, usd, aedApprox } from "../admin/billingConfig";

const env = import.meta.env;
const LEGAL = {
  name: env.VITE_LEGAL_NAME || "",
  email: env.VITE_LEGAL_EMAIL || "",
  address: env.VITE_LEGAL_ADDRESS || "",
  country: env.VITE_LEGAL_COUNTRY || "",
};
const EFFECTIVE = "15 December 2026";

const NAV = [
  ["/pricing", "Pricing", "pricing"],
  ["/terms", "Terms", "terms"],
  ["/privacy", "Privacy", "privacy"],
  ["/refunds", "Refunds", "refunds"],
];

// Shown where the value is still missing, so an unfinished page is obvious.
const Missing = ({ what }) => <span className="text-amber-300">[{what} not set]</span>;
const Seller = () => (LEGAL.name ? <strong className="text-white font-semibold">{LEGAL.name}</strong> : <Missing what="legal name" />);
const Email = () => (LEGAL.email ? <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> : <Missing what="contact email" />);

const H2 = ({ children }) => <h2 className="text-white text-[19px] font-semibold mt-10 mb-3">{children}</h2>;
const P = ({ children }) => <p className="mb-4">{children}</p>;
const UL = ({ children }) => <ul className="mb-4 pl-5 list-disc space-y-1.5 marker:text-[color:var(--ink-3)]">{children}</ul>;

function Shell({ page, title, children }) {
  useEffect(() => { document.title = `${title} · Detailr`; }, [title]);
  return (
    <div className="min-h-screen bg-base text-[color:var(--ink-2)]">
      <header className="border-b border-[color:var(--line-soft)]">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <a href="/pricing" className="display text-white text-[22px] no-underline">Detailr</a>
          <nav aria-label="Detailr pages" className="flex flex-wrap gap-1 text-[15px]">
            {NAV.map(([href, label, key]) => (
              <a key={href} href={href} aria-current={page === key ? "page" : undefined}
                className={`px-3 min-h-[44px] inline-flex items-center rounded-md no-underline ${page === key ? "text-white bg-white/10" : "text-[color:var(--ink-2)] hover:text-white"}`}>
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-10 sm:py-14 text-[16px] leading-[1.7] legal-prose">
        <h1 className="display text-white text-[2.25rem] leading-tight mb-2">{title}</h1>
        {page !== "pricing" && <p className="text-[14px] text-[color:var(--ink-3)] mb-8">Effective {EFFECTIVE}</p>}
        {children}
      </main>
      <footer className="max-w-3xl mx-auto px-5 sm:px-8 pb-12 pt-6 border-t border-[color:var(--line-soft)] text-[14px] text-[color:var(--ink-3)]">
        <p>Detailr is provided by <Seller />{LEGAL.address && <>, {LEGAL.address}</>}. Contact: <Email />.</p>
        <p className="mt-2">Payments are processed by Paddle.com, our reseller and Merchant of Record.</p>
      </footer>
    </div>
  );
}

function Pricing() {
  return (
    <Shell page="pricing" title="Pricing">
      <P>Detailr is booking and live job-tracking software for paint protection film, ceramic and detailing studios. There is one plan with everything in it.</P>
      <section className="sheet p-6 mt-6" aria-label={PLAN.name}>
        <p className="text-white font-semibold text-[17px]">{PLAN.name}</p>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 mt-3">
          <p className="tnum m-0"><span className="text-white text-[2rem] font-semibold">{usd(PLAN.monthly)}</span> a month</p>
          <p className="tnum m-0">plus {usd(PLAN.setup)} one-time set-up</p>
        </div>
        <p className="text-[14px] text-[color:var(--ink-3)] mt-1 tnum">Prices in US dollars ({usd(PLAN.monthly)} is {aedApprox(PLAN.monthly)}; {usd(PLAN.setup)} is {aedApprox(PLAN.setup)}). Sales tax or VAT is added at checkout where it applies.</p>
        <ul className="mt-5 space-y-2 list-none p-0">
          {PLAN.includes.map((line) => (
            <li key={line} className="flex gap-2.5 text-[15px] text-[color:var(--ink)]">
              <Check size={16} className="mt-1 shrink-0 text-[color:var(--accent-text)]" aria-hidden="true" /> {line}
            </li>
          ))}
        </ul>
      </section>
      <H2>How billing works</H2>
      <UL>
        <li>Your first payment is the set-up plus your first month: {usd(PLAN.setup + PLAN.monthly)}.</li>
        <li>After that you pay {usd(PLAN.monthly)} every month, charged automatically on the same day of the month.</li>
        <li>Cancel any time. You keep access until the end of the month you've paid for, and you aren't charged again.</li>
        <li>New subscriptions can get a full refund within 30 days of the first payment. See the <a href="/refunds">refund policy</a>.</li>
      </UL>
      <P>To start, ask your Detailr contact for your studio's admin sign-in, then open Your plan in the admin and add a card. Checkout is run by Paddle; card details never reach Detailr.</P>
    </Shell>
  );
}

function Terms() {
  return (
    <Shell page="terms" title="Terms of service">
      <P>These terms are an agreement between you (the studio or business subscribing, "you") and <Seller /> ("we", "us"), the provider of Detailr. By starting a subscription or using Detailr you agree to them. If you use Detailr for a business, you confirm you can agree on its behalf.</P>

      <H2>Our reseller</H2>
      <P>Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns. Your purchase is also covered by <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener noreferrer">Paddle's buyer terms</a>.</P>

      <H2>The service</H2>
      <P>Detailr gives your studio a booking site in your studio's name, live job tracking for your customers, and an admin for bookings, the studio floor, invoices, warranties and reports. We set up your services, prices, stages and branding as part of the one-time set-up. We may improve or change features over time; we won't remove a core feature you rely on without telling you first.</P>

      <H2>Subscription, payment and cancellation</H2>
      <UL>
        <li>Prices are on the <a href="/pricing">pricing page</a>. The first payment covers the set-up and the first month; the monthly fee then renews automatically each month until you cancel.</li>
        <li>You can cancel at any time from the Paddle receipt email or by writing to <Email />. Cancellation takes effect at the end of the current paid month.</li>
        <li>If a payment fails, Paddle will retry it. If it still can't be collected, we may pause your admin access until it's paid. Your customers' tracking links keep working for jobs already booked.</li>
        <li>We'll give you at least 30 days' notice by email before any price change applies to you.</li>
        <li>Refunds follow our <a href="/refunds">refund policy</a>.</li>
      </UL>

      <H2>Your account and your data</H2>
      <UL>
        <li>Keep your staff sign-ins private. You're responsible for what happens under your studio's accounts.</li>
        <li>Your studio's data (catalogue, bookings, customer details, photos, invoices) belongs to you. We use it only to run Detailr for you, as described in our <a href="/privacy">privacy policy</a>.</li>
        <li>You're responsible for having the right to collect your customers' details and photos, and for the prices, VAT figures and warranty terms you publish through Detailr.</li>
        <li>You can ask for an export of your data at any time, including after you cancel.</li>
      </UL>

      <H2>Acceptable use</H2>
      <P>Don't use Detailr to break the law, send spam, upload content you don't have rights to, try to access other studios' data, or interfere with the service. We may suspend an account that does, and we'll tell you why.</P>

      <H2>Availability and liability</H2>
      <P>We work to keep Detailr available and your data safe, but the service is provided "as is" and we can't promise it will never be interrupted. To the extent the law allows, we aren't liable for indirect losses such as lost profits or lost bookings, and our total liability for any claim is limited to the fees you paid us in the 12 months before it. Nothing in these terms limits liability that can't be limited by law.</P>

      <H2>Ending the agreement</H2>
      <P>You can end it by cancelling. We can end it with 30 days' notice, or straight away if you seriously break these terms. When it ends we keep your data for 90 days so you can export it, then delete it, unless the law requires us to keep it longer.</P>

      <H2>Changes to these terms</H2>
      <P>If we change these terms in a way that matters, we'll email you at least 30 days before the change applies. The effective date at the top shows the current version.</P>

      {LEGAL.country && (<><H2>Governing law</H2><P>These terms are governed by the laws of {LEGAL.country}.</P></>)}

      <H2>Contact</H2>
      <P>Questions about these terms: <Email />.{LEGAL.address && <> Post: <Seller />, {LEGAL.address}.</>}</P>
    </Shell>
  );
}

function Privacy() {
  return (
    <Shell page="privacy" title="Privacy policy">
      <P>This policy explains what personal data Detailr handles and why. Detailr is provided by <Seller />.</P>

      <H2>Two kinds of data</H2>
      <UL>
        <li><strong className="text-white">Studios that subscribe.</strong> For your account we hold the studio's name, contact email and phone, staff sign-in emails, and your billing status. For these, we decide how the data is used.</li>
        <li><strong className="text-white">A studio's own customers.</strong> When someone books on a studio's Detailr site we store what they enter: name, phone, email if given, car details and plate, the services chosen, and the photos and notes the studio adds during the job. The studio decides how this data is used; we process it on the studio's behalf. Customers with questions about their booking should contact the studio first.</li>
      </UL>

      <H2>What we use it for</H2>
      <UL>
        <li>To run the booking site, live tracking, invoices and the studio admin.</li>
        <li>To let a customer track their car with their plate and the last four digits of their phone number. Bookings are never shown to anyone else.</li>
        <li>To send booking alerts to the studio, for example by WhatsApp, if the studio turns this on.</li>
        <li>To bill the subscription, give support and keep the service secure.</li>
      </UL>
      <P>We don't sell personal data, and we don't use it for advertising.</P>

      <H2>Services we use</H2>
      <UL>
        <li>Supabase: database, sign-in and photo storage.</li>
        <li>Vercel: hosting the website.</li>
        <li>Paddle: checkout, payments and invoices for the subscription. Paddle is the Merchant of Record and handles card details; we never see them. See <a href="https://www.paddle.com/legal/privacy" target="_blank" rel="noopener noreferrer">Paddle's privacy notice</a>.</li>
        <li>Google Fonts: the site's typeface is loaded from Google, which receives your IP address when the page loads.</li>
        <li>Meta (WhatsApp): only when a studio turns on booking alerts or a customer chooses to message the studio.</li>
      </UL>
      <P>These providers may store data outside your country. We only use providers that protect it with appropriate safeguards.</P>

      <H2>Cookies and storage</H2>
      <P>Detailr doesn't use advertising or tracking cookies. Staff sign-in is kept in your browser's local storage so you stay signed in. Paddle's checkout may set its own cookies when it opens.</P>

      <H2>How long we keep it</H2>
      <P>Studio data is kept while the subscription is active and for 90 days after it ends so the studio can export it, then deleted unless the law requires us to keep it, for example invoice records. A studio can delete a customer's booking at any time.</P>

      <H2>Your rights</H2>
      <P>You can ask to see, correct, export or delete your personal data, or object to how it's used. Write to <Email />. If your data was collected by a studio, we'll pass your request to that studio and help them answer it. You can also complain to your local data protection authority.</P>

      <H2>Security</H2>
      <P>Data is encrypted in transit, access to studio data is limited to that studio's staff accounts, and customer bookings can't be read by visitors to the site.</P>

      <H2>Changes</H2>
      <P>We'll update the effective date when this policy changes, and email subscribing studios about significant changes.</P>
    </Shell>
  );
}

function Refunds() {
  return (
    <Shell page="refunds" title="Refund policy">
      <P>Detailr is sold through Paddle.com, our reseller and Merchant of Record, so Paddle processes every refund. Refunds go back to the card or payment method you used.</P>

      <H2>30-day money-back guarantee</H2>
      <P>If Detailr isn't right for your studio, ask within 30 days of your first payment and we'll refund it in full: the set-up fee and the first month. You don't need to give a reason.</P>

      <H2>After the first 30 days</H2>
      <UL>
        <li>You can cancel at any time and won't be charged again. You keep access until the end of the month you've paid for.</li>
        <li>Monthly payments after the first 30 days aren't normally refunded for the part of the month left unused.</li>
        <li>If you were charged by mistake, charged twice, or charged after cancelling, we'll refund that charge in full.</li>
        <li>If Detailr was unavailable for a long stretch because of a problem on our side, tell us and we'll refund or credit that month.</li>
      </UL>

      <H2>How to ask for a refund</H2>
      <P>Email <Email /> from the address you subscribed with, or reply to your Paddle receipt, or contact Paddle through <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">paddle.net</a>. Approved refunds are usually back on your card within 5 to 10 business days, depending on your bank.</P>

      <P>This policy doesn't affect your rights under consumer law or <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener noreferrer">Paddle's buyer terms</a>.</P>
    </Shell>
  );
}

export default function LegalPages({ page }) {
  if (page === "terms") return <Terms />;
  if (page === "privacy") return <Privacy />;
  if (page === "refunds") return <Refunds />;
  return <Pricing />;
}
