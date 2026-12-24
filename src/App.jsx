// App.jsx — root shell
// Two apps on one bundle:
//   /admin  → staff login → Admin console (staff accounts only, lazy-loaded)
//   /*      → public site: Welcome → Book / Track
// ?studio=<slug> overlays a demo skin (name, logo, colours) on the shop
// settings; see useStudioSkin and supabase/migrations/*_studio_skins.sql.

import { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { ArrowRight, MessageCircle, MapPin, Printer, Phone, Mail } from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { supabase, DEMO_ADMIN } from "./supabase";
import { useShopData } from "./useShopData";
import { useStudioSkin } from "./useStudioSkin";
import { formatMoney } from "./currency";
import { Backdrop, Toaster, toast } from "./fx";
import { applyTheme, applySkin, whatsappLink } from "./theme";
import { packageFromPrice, packageName, packagePrice } from "./shopLogic";
import CutTemplate, { DEFAULT_TEMPLATE } from "./CutTemplate";
import BookingFlow from "./BookingFlow";
import { legalPage } from "./legal/legalPaths";
const LegalPages = lazy(() => import("./legal/LegalPages"));
import TrackingView from "./TrackingView";
import SocialLinks from "./SocialLinks";
import { OriginMenu, SkeletonHandoff, Bone } from "./interactions";

const AdminPanel = lazy(() => import("./AdminPanel"));
gsap.registerPlugin(useGSAP);

// ═══════════════════════════════════════════════════════════
// CHROME
// ═══════════════════════════════════════════════════════════

const Brand = ({ settings, onClick }) => (
  <button onClick={onClick} className="flex items-center gap-3 min-h-[44px] -ml-1 px-1 rounded-lg text-left" aria-label={`${settings?.shop_name || "Home"}, home`}>
    {settings?.logo_url ? (
      <img src={settings.logo_url} alt="" className="h-8 sm:h-9 w-auto max-w-[150px] object-contain" />
    ) : (
      <span className="display text-[19px] text-white">{settings?.shop_name || "Your Studio"}</span>
    )}
  </button>
);

// Ways to reach the studio, for the menu in the top bar.
const contactItems = (settings) => {
  const wa = whatsappLink(settings?.whatsapp, `Hi ${settings?.shop_name || ""}, I'd like to ask about protecting my car.`);
  const phone = String(settings?.contact_phone || "").replace(/[^\d+]/g, "");
  const place = settings?.address_label || settings?.city;
  return [
    wa && { label: "Chat on WhatsApp", icon: MessageCircle, href: wa, external: true },
    phone && { label: "Call the studio", detail: settings.contact_phone, icon: Phone, href: `tel:${phone}` },
    settings?.contact_email && { label: "Send an email", detail: settings.contact_email, icon: Mail, href: `mailto:${settings.contact_email}` },
    place && { label: "Get directions", detail: place, icon: MapPin, external: true, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${settings.shop_name || ""} ${place}`.trim())}` },
  ].filter(Boolean);
};

const TopBar = ({ settings, view, onNavigate }) => (
  <header className="relative !z-20 print:hidden">
    {settings?.demo_notice && (
      <div className="border-b border-[color:var(--line-soft)] bg-black/30 text-center text-[13px] text-[color:var(--ink-3)] px-4 py-2">
        {settings.demo_notice}
      </div>
    )}
    <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4">
      <Brand settings={settings} onClick={() => onNavigate("home")} />
      <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
        <button
          onClick={() => onNavigate("track")}
          aria-current={view === "track" ? "page" : undefined}
          className={`min-h-[44px] px-3 sm:px-4 rounded-full text-[15px] transition-colors ${view === "track" ? "text-white bg-white/[0.07]" : "text-[color:var(--ink-2)] hover:text-white"}`}
        >
          Track my car
        </button>
        {view !== "book" && (
          <button onClick={() => onNavigate("book")} className="btn btn-ghost !min-h-[44px] hidden sm:inline-flex">
            Book
          </button>
        )}
        <OriginMenu label="Contact the studio" icon={MessageCircle} items={contactItems(settings)} />
      </nav>
    </div>
  </header>
);

// ═══════════════════════════════════════════════════════════
// WELCOME
// ═══════════════════════════════════════════════════════════

const promoActive = (promo) =>
  promo?.title && (!promo.valid_until || new Date(promo.valid_until + "T23:59:59") >= new Date());

function joinList(items) {
  if (items.length <= 1) return items[0] || "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const CATEGORY_WORDS = { PPF: "paint protection film", Ceramic: "ceramic coating", Tint: "window tint", Tints: "window tint", Detailing: "detailing", Wrap: "wraps" };

const WelcomeScreen = ({ settings, packages, panels, stages, onBook, onTrack }) => {
  const promo = promoActive(settings?.promo) ? settings.promo : null;
  const place = settings?.address_label || settings?.city;
  const chat = whatsappLink(settings?.whatsapp, `Hi ${settings?.shop_name || ""}, I'd like to ask about protecting my car.`);

  // Panels with a top-down outline from the catalogue, else the built-in template
  const template = useMemo(() => {
    const own = (panels || []).filter((p) => p.svg_path).map((p) => ({ id: p.id, label: p.label || p.id, d: p.svg_path }));
    return own.length >= 4 ? own : DEFAULT_TEMPLATE;
  }, [panels]);
  const ownTemplate = template !== DEFAULT_TEMPLATE;
  const [picked, setPicked] = useState([]);
  const toggle = (id) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const pickedLabels = picked.map((id) => template.find((t) => t.id === id)?.label).filter(Boolean);

  const services = useMemo(() => {
    const cats = [...new Set((packages || []).map((p) => p.category).filter(Boolean))];
    return cats.map((c) => CATEGORY_WORDS[c] || c.toLowerCase());
  }, [packages]);
  const fromPrice = useMemo(() => {
    const vals = (packages || []).map(packageFromPrice).filter((n) => n > 0);
    return vals.length ? Math.min(...vals) : null;
  }, [packages]);
  const journey = (stages || []).slice(0, 6);

  // Size the name so its longest word always fits the column, whatever the studio is called.
  const name = settings?.shop_name || "Your Studio";
  const longest = Math.max(6, ...name.split(/\s+/).map((w) => w.length));

  return (
    <main className="relative z-10">
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-12 pb-16 grid lg:grid-cols-[minmax(0,1.05fr),minmax(0,0.95fr)] gap-x-16 gap-y-10 items-center">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1 [container-type:inline-size]">
          <h1 className="display text-white" style={{ fontSize: `clamp(1.5rem, ${(100 / (longest * 0.64)).toFixed(2)}cqw, 5.6rem)` }}>
            {name}
          </h1>
          {settings?.tagline && (
            <p className="mt-4 text-[clamp(1.15rem,2.6vw,1.45rem)] text-[color:var(--ink)] font-medium">{settings.tagline}</p>
          )}
          <p className="mt-3 text-[17px] leading-relaxed text-[color:var(--ink-2)] max-w-[34rem]">
            {services.length
              ? `${joinList(services).replace(/^./, (c) => c.toUpperCase())}${place ? ` in ${settings.city || place}` : ""}. `
              : ""}
            Pick the panels you want covered, choose your day, then follow your car through every stage with photos from the bay.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <button onClick={() => onBook(picked)} className="btn btn-primary !min-h-[54px] !px-7 text-[16px]">
              {picked.length ? `Book with ${picked.length} panel${picked.length > 1 ? "s" : ""}` : "Book a session"}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <button onClick={onTrack} className="btn btn-ghost !min-h-[54px] !px-7 text-[16px]">
              Track my car
            </button>
          </div>
          {fromPrice && (
            <p className="mt-4 text-[14px] text-[color:var(--ink-3)] tnum">
              Packages from {formatMoney(fromPrice, settings?.currency)}
            </p>
          )}

        </div>

        {/* The cut template: the page's working demo */}
        <div className="relative min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <div className="sheet sheet-raised p-4 sm:p-6">
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <span className="text-[15px] font-medium text-white">Where do you want film?</span>
              <span className="text-[13px] text-[color:var(--ink-3)] tnum">{picked.length ? `${picked.length} selected` : "Tap a panel"}</span>
            </div>
            <CutTemplate
              panels={template}
              selected={picked}
              onToggle={toggle}
              className="w-full max-h-[46vh] lg:max-h-[520px] mx-auto block"
            />
            <div className="min-h-[44px] mt-2 flex items-center justify-between gap-3">
              <p className="min-w-0 text-[14px] text-[color:var(--ink-2)] truncate">
                {pickedLabels.length ? pickedLabels.join(", ") : "Your choice carries into the booking."}
              </p>
              {picked.length > 0 && (
                <button onClick={() => setPicked([])} className="text-[14px] text-[color:var(--ink-3)] hover:text-white min-h-[44px] px-2">Clear</button>
              )}
            </div>
          </div>
          {!ownTemplate && <span className="sr-only">Generic template</span>}
        </div>

          {promo && (
            <div className="sheet p-5 max-w-md lg:col-start-1 lg:row-start-2 lg:self-start">
              <div className="text-[15px] font-semibold text-white mb-3">{promo.title}</div>
              <dl className="grid gap-2">
                {(promo.items || []).map((it) => (
                  <div key={it.label} className="flex justify-between gap-4 text-[15px]">
                    <dt className="text-[color:var(--ink-2)]">{it.label}</dt>
                    <dd className="text-white font-semibold tnum">{formatMoney(it.price, settings?.currency)}</dd>
                  </div>
                ))}
              </dl>
              {promo.valid_until && (
                <p className="text-[13px] text-[color:var(--ink-3)] mt-3">
                  Until {new Date(promo.valid_until + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long" })}
                </p>
              )}
            </div>
          )}
      </section>

      {/* What happens after booking: the studio's real stages */}
      {journey.length > 2 && (
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-20" aria-labelledby="journey-h">
          <h2 id="journey-h" className="display text-white text-[clamp(1.6rem,4vw,2.4rem)] max-w-xl">
            Watch every stage from your phone
          </h2>
          <p className="mt-3 text-[16px] text-[color:var(--ink-2)] max-w-xl">
            The team posts photos as your car moves through the bay. Track it with your plate and the last four digits of your phone.
          </p>
          <ol className="mt-8 grid gap-px bg-[color:var(--line-soft)] rounded-[var(--radius-lg)] overflow-hidden border border-[color:var(--line-soft)] sm:grid-cols-2 lg:grid-cols-3">
            {journey.map((s, i) => (
              <li key={s.id || s.name} className="bg-[color:var(--bg)] p-5">
                <div className="flex items-baseline gap-3">
                  <span className="text-[13px] text-[color:var(--ink-3)] tnum w-5">{i + 1}</span>
                  <span className="text-[16px] font-medium text-white">{s.name}</span>
                </div>
                {s.description && <p className="mt-2 pl-8 text-[14px] leading-relaxed text-[color:var(--ink-2)]">{s.description}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <footer className="max-w-6xl mx-auto px-5 sm:px-8 pb-12 pt-6 border-t border-[color:var(--line-soft)] flex flex-col sm:flex-row gap-4 sm:items-center justify-between text-[14px] text-[color:var(--ink-3)]">
        <div className="flex flex-col gap-2">
          <span>{place || settings?.shop_name}</span>
          <SocialLinks links={settings?.social_links} shopName={settings?.shop_name} />
          <nav aria-label="Detailr" className="flex flex-wrap gap-x-4 text-[13px]">
            <span>Booking by Detailr:</span>
            <a href="/pricing" className="hover:text-white">Pricing</a>
            <a href="/terms" className="hover:text-white">Terms</a>
            <a href="/privacy" className="hover:text-white">Privacy</a>
            <a href="/refunds" className="hover:text-white">Refunds</a>
          </nav>
        </div>
        {chat && (
          <a href={chat} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 min-h-[44px] text-[color:var(--ink-2)] hover:text-white">
            <MessageCircle size={16} aria-hidden="true" /> Chat on WhatsApp
          </a>
        )}
      </footer>
    </main>
  );
};

// ═══════════════════════════════════════════════════════════
// BOOKING CONFIRMATION
// ═══════════════════════════════════════════════════════════

const ConfirmationScreen = ({ data, settings, onTrack, onHome }) => {
  const { booking, packageLabel, onRequest } = data;
  const root = useRef(null);
  const fmt = (n) => formatMoney(n, settings?.currency);
  const totalLabel = onRequest
    ? booking.total_price > 0 ? `${fmt(booking.total_price)} + quote` : "Quote on WhatsApp"
    : fmt(booking.total_price);
  const ref = `#${String(booking.id).padStart(5, "0")}`;
  const date = new Date(booking.booking_date + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  const waText = [
    `Hi ${settings?.shop_name || ""}, I just booked online (${ref}).`,
    `Name: ${booking.customer_name}`,
    `Car: ${[booking.vehicle_year, booking.vehicle_make, booking.vehicle_model].filter(Boolean).join(" ")} (${booking.vehicle_reg})`,
    `${packageLabel.includes(" + ") ? "Services" : "Service"}: ${packageLabel}`,
    `Preferred date: ${booking.booking_date}`,
    onRequest
      ? booking.total_price > 0 ? `Online total: ${fmt(booking.total_price)}. Please quote the rest.` : "Please send me a quote."
      : `Online total: ${fmt(booking.total_price)}`,
  ].join("\n");
  const wa = whatsappLink(settings?.whatsapp, waText);

  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.from(".c-mark", { scale: 0.6, opacity: 0, duration: 0.6, ease: "back.out(2)" });
    gsap.fromTo(".c-tick", { strokeDashoffset: 40 }, { strokeDashoffset: 0, duration: 0.5, delay: 0.25, ease: "power2.out" });
    gsap.from(".c-row", { opacity: 0, y: 8, duration: 0.5, stagger: 0.05, delay: 0.3, ease: "power3.out" });
  }, { scope: root });

  return (
    <main ref={root} className="relative z-10 px-5 py-10 sm:py-16">
      <div className="max-w-lg mx-auto">
        <div className="c-mark w-14 h-14 rounded-full bg-accent flex items-center justify-center mb-6" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
            <path className="c-tick" d="M6 13.5 L11 18.5 L20 8" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" />
          </svg>
        </div>
        <h1 className="display text-white text-[clamp(2.2rem,7vw,3.2rem)]">You're booked in</h1>
        <p className="mt-3 text-[17px] text-[color:var(--ink-2)]">
          Thanks, {booking.customer_name?.split(" ")[0] || "there"}. {settings?.shop_name || "The studio"} will confirm your drop-off time on WhatsApp.
        </p>

        <dl className="sheet mt-8 divide-y divide-[color:var(--line-soft)]">
          {[
            ["Reference", <span className="tnum">{ref}</span>],
            ["Car", `${booking.vehicle_make} ${booking.vehicle_model}`],
            ["Plate", <span className="font-mono tracking-wider">{booking.vehicle_reg}</span>],
            [packageLabel.includes(" + ") ? "Services" : "Service", packageLabel],
            ["Date", date],
            ["Total", <span className="tnum font-semibold">{totalLabel}</span>],
          ].map(([k, v]) => (
            <div key={k} className="c-row flex justify-between gap-4 px-5 py-3.5 text-[15px]">
              <dt className="text-[color:var(--ink-3)]">{k}</dt>
              <dd className="text-white text-right">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 grid gap-3">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-primary !min-h-[54px]">
              <MessageCircle size={18} aria-hidden="true" /> Send booking on WhatsApp
            </a>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button onClick={onTrack} className="btn btn-ghost"><MapPin size={16} aria-hidden="true" /> Track my car</button>
            <button onClick={() => window.print()} className="btn btn-ghost"><Printer size={16} aria-hidden="true" /> Save receipt</button>
          </div>
          <button onClick={onHome} className="min-h-[44px] text-[15px] text-[color:var(--ink-3)] hover:text-white">Back to home</button>
        </div>
        <p className="mt-6 text-[14px] text-[color:var(--ink-3)] leading-relaxed">
          Track your car any time with your registration number and mobile number, including photos of each stage.
        </p>
      </div>

      <div id="print-receipt">
        <div style={{ borderBottom: "2px solid #000", paddingBottom: 12, marginBottom: 16 }}>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{settings?.shop_name || "Studio"}</div>
          <div style={{ fontSize: 11, color: "#555" }}>
            {[settings?.tagline, settings?.city, settings?.contact_phone].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div style={{ fontSize: 13, lineHeight: 2 }}>
          <strong>Booking receipt {ref}</strong><br />
          Customer: {booking.customer_name} · {booking.customer_phone}<br />
          Vehicle: {booking.vehicle_make} {booking.vehicle_model} {booking.vehicle_year ? `(${booking.vehicle_year})` : ""} · {booking.vehicle_reg}<br />
          {packageLabel.includes(" + ") ? "Services" : "Service"}: {packageLabel}<br />
          Appointment: {date}<br />
          <span style={{ fontSize: 16 }}>Total: {totalLabel}</span>
        </div>
        <div style={{ marginTop: 18, fontSize: 10, color: "#777" }}>
          Track your vehicle online with your registration number and mobile number. Issued {new Date().toLocaleDateString()}.
        </div>
      </div>
    </main>
  );
};

// ═══════════════════════════════════════════════════════════
// STATES
// ═══════════════════════════════════════════════════════════

// Same shape as the top bar and hero, so nothing jumps when the page arrives.
const HomeSkeleton = ({ notice }) => (
  <div>
    {notice && <div className="h-[37px] border-b border-[color:var(--line-soft)]" />}
    <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[68px] flex items-center justify-between">
      <Bone className="w-24 h-8" />
      <Bone className="w-32 h-9 !rounded-full" />
    </div>
    <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-12 pb-16 grid lg:grid-cols-[minmax(0,1.05fr),minmax(0,0.95fr)] gap-x-16 gap-y-10 items-center">
      <div>
        <Bone className="w-[88%] h-12 sm:h-16" />
        <Bone className="w-1/2 h-6 mt-5" />
        <Bone className="w-full h-4 mt-5" />
        <Bone className="w-[92%] h-4 mt-3" />
        <Bone className="w-2/3 h-4 mt-3" />
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Bone className="h-[54px] sm:w-48 !rounded-full" />
          <Bone className="h-[54px] sm:w-40 !rounded-full" />
        </div>
      </div>
      <Bone className="h-[56vh] lg:h-[600px] !rounded-[var(--radius)]" />
    </div>
  </div>
);

const LoadingScreen = ({ label = "Loading the studio" }) => (
  <div className="min-h-screen bg-base text-white flex items-center justify-center">
    <Backdrop />
    <div className="relative z-10 flex flex-col items-center gap-4" role="status">
      <div className="w-36 h-px bg-white/10 overflow-hidden rounded-full">
        <div className="h-full w-1/3 bg-white/60 animate-[loadbar_1.1s_ease-in-out_infinite]" />
      </div>
      <span className="text-[14px] text-[color:var(--ink-3)]">{label}</span>
      <style>{"@keyframes loadbar{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}"}</style>
    </div>
  </div>
);

const ErrorScreen = ({ error }) => (
  <div className="min-h-screen bg-base text-white flex items-center justify-center px-6">
    <Backdrop />
    <div role="alert" className="relative z-10 max-w-md sheet p-6">
      <p className="text-white text-[17px] font-medium mb-2">We couldn't load the studio.</p>
      <p className="text-[15px] text-[color:var(--ink-2)] mb-4">Check your connection and reload the page.</p>
      <p className="text-[12px] text-[color:var(--ink-3)] font-mono break-all">{String(error.message || error)}</p>
      <button onClick={() => window.location.reload()} className="btn btn-ghost mt-5">Reload</button>
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════
// ADMIN
// ═══════════════════════════════════════════════════════════

const AdminLogin = ({ onCancel }) => {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e?.preventDefault();
    if (!email || !pw) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) setError(error.message === "Invalid login credentials" ? "That email and password don't match a staff account." : error.message || "Sign-in failed");
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center px-5">
      <form onSubmit={submit} className="w-full max-w-md sheet sheet-raised p-7">
        <h1 className="display text-white text-[2rem]">Studio admin</h1>
        <p className="text-[15px] text-[color:var(--ink-2)] mt-2 mb-7">Sign in with your staff account.</p>
        <label className="field-label" htmlFor="adm-email">Email</label>
        <input id="adm-email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className="field mb-4" />
        <label className="field-label" htmlFor="adm-pw">Password</label>
        <input id="adm-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={!!error} className="field" />
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="flex gap-3 mt-7">
          <button type="button" onClick={onCancel} className="btn btn-ghost flex-1">Back to site</button>
          <button type="submit" disabled={busy} className="btn btn-primary flex-1">{busy ? "Signing in…" : "Sign in"}</button>
        </div>
      </form>
    </div>
  );
};

const isAdminPath = () => /^\/admin\/?$/.test(window.location.pathname);

export default function App() {
  const legal = legalPage();
  if (legal) return <Suspense fallback={<LoadingScreen label="Opening" />}><LegalPages page={legal} /></Suspense>;
  if (!isAdminPath()) return <PublicApp />;
  return DEMO_ADMIN ? <DemoAdminApp /> : <AdminApp />;
}

// /admin?demo: the admin on sample jobs, no sign-in. Changes stay in the tab.
function DemoAdminApp() {
  const shop = useShopData({ staff: true });
  useEffect(() => { applyTheme(shop.settings, { suffix: "Admin" }); }, [shop.settings]);
  if (shop.loading) return <LoadingScreen label="Opening the demo" />;
  if (shop.error) return <ErrorScreen error={shop.error} />;
  return (
    <div className="min-h-screen bg-base text-gray-100">
      <Backdrop />
      <Toaster />
      <div className="relative z-10">
        <Suspense fallback={<LoadingScreen label="Opening admin" />}>
          <AdminPanel shop={shop} demo onLock={() => window.location.assign("/")} />
        </Suspense>
      </div>
    </div>
  );
}

function AdminApp() {
  const [session, setSession] = useState(undefined);
  const [staffCheck, setStaffCheck] = useState({ userId: null, ok: false });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => setSession(sess));
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id || null;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase.rpc("is_staff").then(({ data, error }) => {
      if (active) setStaffCheck({ userId, ok: !error && data === true });
    });
    return () => { active = false; };
  }, [userId]);

  const isStaff = userId && staffCheck.userId === userId ? staffCheck.ok : null;
  const shop = useShopData({ staff: isStaff === true });
  useEffect(() => { applyTheme(shop.settings, { suffix: "Admin" }); }, [shop.settings]);

  const signOut = async () => {
    await supabase.auth.signOut();
    toast("Signed out");
  };

  if (session === undefined || (session && isStaff === null)) return <LoadingScreen label="Checking access" />;

  if (!session) {
    return (
      <div className="min-h-screen bg-base">
        <Backdrop />
        <Toaster />
        <AdminLogin onCancel={() => window.location.assign("/")} />
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-base text-white flex items-center justify-center px-6">
        <Backdrop />
        <div className="relative z-10 sheet max-w-md p-7">
          <p className="text-white text-[17px] font-medium mb-2">No staff access</p>
          <p className="text-[15px] text-[color:var(--ink-2)] mb-6">
            {session.user?.email} isn't a staff account for this studio. Ask the studio owner to add you.
          </p>
          <button onClick={signOut} className="btn btn-ghost">Sign out</button>
        </div>
      </div>
    );
  }

  if (shop.loading) return <LoadingScreen />;
  if (shop.error) return <ErrorScreen error={shop.error} />;

  return (
    <div className="min-h-screen bg-base text-gray-100">
      <Backdrop />
      <Toaster />
      <div className="relative z-10">
        <Suspense fallback={<LoadingScreen label="Opening admin" />}>
          <AdminPanel shop={shop} onLock={signOut} />
        </Suspense>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// PUBLIC SITE
// ═══════════════════════════════════════════════════════════

const BOOKING_ERRORS = [
  [/too many/i, "That's a lot of bookings in a short time. Wait an hour, or message the studio on WhatsApp."],
  [/vehicle size/i, "Go back to the first step and choose your car's size."],
  [/fully booked/i, "That day is fully booked. Pick another date."],
  [/valid phone/i, "Check your phone number. Include the country code if you're outside the UAE."],
  [/name/i, "Please enter your name."],
  [/plate/i, "Please enter your registration plate."],
  [/date/i, "Please choose a date from today onwards."],
];

function PublicApp() {
  const shop = useShopData();
  const skin = useStudioSkin();
  const settings = useMemo(() => applySkin(shop.settings, skin.data), [shop.settings, skin.data]);
  useEffect(() => { if (!shop.loading && !skin.loading) applyTheme(settings); }, [settings, shop.loading, skin.loading]);

  const [view, setView] = useState("home"); // home | book | track | done
  const [startPanels, setStartPanels] = useState([]);
  const [confirmation, setConfirmation] = useState(null);
  const [trackFirst, setTrackFirst] = useState(null); // { plate, phone, last4 } straight after booking

  const navigate = (v, lookup = null) => {
    setTrackFirst(lookup);
    setView(v);
    window.scrollTo({ top: 0 });
  };

  const submitBooking = async (form, { onSaved } = {}) => {
    const picked = form.packageIds.map((id) => shop.packages.find((p) => p.id === id)).filter(Boolean);
    const extra = form.packageIds.slice(1);
    const { data, error } = await supabase.rpc("create_booking", {
      p_customer_name:  form.customer.name,
      p_customer_phone: form.customer.phone,
      p_vehicle_make:   form.vehicle.make,
      p_vehicle_model:  form.vehicle.model,
      p_vehicle_year:   form.vehicle.year,
      p_vehicle_reg:    form.vehicle.reg,
      p_vehicle_size:   form.vehicle.size,
      p_package_id:     form.packageIds[0],
      ...(extra.length ? { p_extra_packages: extra } : {}),
      p_panels:         form.panels,
      p_addons:         form.addons,
      p_booking_date:   form.date,
    });

    if (error) {
      const friendly = BOOKING_ERRORS.find(([re]) => re.test(error.message || ""))?.[1];
      toast(friendly || "We couldn't save the booking. Check your details and try again.", "err");
      return false;
    }

    // Tell the studio on WhatsApp (server side; quietly does nothing until set up).
    if (data?.id) {
      fetch("/api/booking-alert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: data.id }),
        keepalive: true,
      }).catch(() => {});
    }

    setConfirmation({
      booking: data,
      packageLabel: picked.length
        ? picked.map((p) => `${packageName(p)}${form.filmNote && p.panel_select ? ` (${form.filmNote})` : ""}`).join(" + ")
        : "—",
      onRequest: picked.some((p) => packagePrice(p, form.vehicle.size, shop.settings?.size_multipliers) === null)
        || form.addons.some((id) => !(Number(shop.addons.find((a) => a.id === id)?.price) > 0)),
    });
    // Let the button show its tick before the page changes
    onSaved?.();
    await new Promise((resolve) => setTimeout(resolve, 650));
    navigate("done");
    return true;
  };

  const ready = !shop.loading && !skin.loading;
  if (ready && shop.error) return <ErrorScreen error={shop.error} />;

  const shopView = { ...shop, settings };

  return (
    <div className="min-h-screen bg-base text-[color:var(--ink)]">
      <Backdrop />
      <Toaster />
      <SkeletonHandoff ready={ready} skeleton={<HomeSkeleton notice={!!skin.slug} />}>
      <TopBar settings={settings} view={view} onNavigate={navigate} />

      {view === "home" && (
        <WelcomeScreen
          settings={settings}
          packages={shop.packages}
          panels={shop.panels}
          stages={shop.stages}
          onBook={(picked) => { setStartPanels(picked || []); navigate("book"); }}
          onTrack={() => navigate("track")}
        />
      )}
      {view === "book" && (
        <div className="relative z-10">
          <BookingFlow shop={shopView} onSubmit={submitBooking} initialPanels={startPanels} />
        </div>
      )}
      {view === "track" && (
        <div className="relative z-10">
          <TrackingView packages={shop.packages} stages={shop.stages} addons={shop.addons} settings={settings} initial={trackFirst} />
        </div>
      )}
      {view === "done" && confirmation && (
        <ConfirmationScreen
          data={confirmation}
          settings={settings}
          onTrack={() => navigate("track", {
            plate: confirmation.booking.vehicle_reg,
            phone: confirmation.booking.customer_phone || "",
            last4: String(confirmation.booking.customer_phone || "").replace(/\D/g, "").slice(-4),
          })}
          onHome={() => navigate("home")}
        />
      )}
      </SkeletonHandoff>
    </div>
  );
}
