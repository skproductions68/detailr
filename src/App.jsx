// App.jsx — root shell
// Two separate apps on one bundle:
//   /admin  → staff login page → Admin console (staff accounts only)
//   /*      → public site: Welcome → Book / Track
// The public site never loads bookings. The admin console only works for
// accounts listed in the `staff` table (enforced by database rules, not just UI).
// Global atmosphere (Backdrop) + toast feedback live in fx.jsx.

import { useState, useEffect } from "react";
import {
  Menu, X, ArrowRight, Home, Calendar, Search, Lock,
  Printer, MapPin, MessageCircle,
} from "lucide-react";
import { supabase } from "./supabase";
import { useShopData } from "./useShopData";
import { formatMoney } from "./currency";
import { Backdrop, Toaster, toast } from "./fx";
import { applyTheme, whatsappLink } from "./theme";
import BookingFlow from "./BookingFlow";
import TrackingView from "./TrackingView";
import AdminPanel from "./AdminPanel";

// ═══════════════════════════════════════════════════════════
// GLOBAL MOTION / ACCENT SYSTEM
// ═══════════════════════════════════════════════════════════

const ACCENT = "var(--accent)";

const StyleBlock = () => (
  <style>{`
    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(18px); }
      to   { opacity: 1; transform: none; }
    }
    @keyframes glossSweep {
      0%   { background-position: 200% center; }
      100% { background-position: -200% center; }
    }
    @keyframes marqueeScroll {
      from { transform: translateX(0); }
      to   { transform: translateX(-50%); }
    }
    @keyframes livePulse {
      0%, 100% { box-shadow: 0 0 0 0 rgb(var(--accent-rgb) / 0.55); }
      70%      { box-shadow: 0 0 0 7px rgb(var(--accent-rgb) / 0); }
    }
    @keyframes gridDrift {
      from { background-position: 0 0; }
      to   { background-position: 60px 60px; }
    }
    @keyframes ringDraw {
      from { stroke-dashoffset: 260; }
      to   { stroke-dashoffset: 0; }
    }
    .anim-fadeup { animation: fadeUp .7s cubic-bezier(.2,.7,.2,1) both; }
    .d1 { animation-delay: .05s; } .d2 { animation-delay: .18s; }
    .d3 { animation-delay: .32s; } .d4 { animation-delay: .48s; }
    .d5 { animation-delay: .64s; } .d6 { animation-delay: .8s; }
    .gloss-title {
      background-image: linear-gradient(105deg,
        #ffffff 38%, color-mix(in srgb, var(--accent) 30%, #ffffff) 46%, ${ACCENT} 50%, color-mix(in srgb, var(--accent) 30%, #ffffff) 54%, #ffffff 62%);
      background-size: 220% auto;
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      animation: glossSweep 6s linear infinite;
    }
    .live-dot { animation: livePulse 2.2s ease-out infinite; }
    .grid-drift { animation: gridDrift 14s linear infinite; }
    .marquee-track {
      display: inline-flex;
      white-space: nowrap;
      animation: marqueeScroll 30s linear infinite;
    }
    .step-anim { animation: fadeUp .35s ease both; }
    .ring-draw { stroke-dasharray: 260; animation: ringDraw 1s .2s cubic-bezier(.2,.7,.2,1) both; }
    /* CTA sheen */
    .cta-sheen { position: relative; overflow: hidden; }
    .cta-sheen::after {
      content: ""; position: absolute; inset: 0;
      background: linear-gradient(110deg, transparent 30%, rgba(0,0,0,0.08) 50%, transparent 70%);
      transform: translateX(-120%);
      transition: transform .7s ease;
    }
    .cta-sheen:hover::after { transform: translateX(120%); }
    @media (prefers-reduced-motion: reduce) {
      .anim-fadeup, .gloss-title, .live-dot, .grid-drift,
      .marquee-track, .step-anim, .ring-draw { animation: none !important; }
      .gloss-title { color: #fff; background: none; }
      .cta-sheen::after { display: none; }
    }
  `}</style>
);

// ═══════════════════════════════════════════════════════════
// WELCOME SCREEN
// ═══════════════════════════════════════════════════════════

const promoActive = (promo) =>
  promo?.title && (!promo.valid_until || new Date(promo.valid_until + "T23:59:59") >= new Date());

const WelcomeScreen = ({ settings, packages, onBook, onTrack }) => {
  const marqueeItems = [
    ...(packages || []).map((p) => `${p.brand || ""} ${p.name}`.trim()),
    "Live Job Tracking",
    "Stage-by-Stage Photos",
    "Online Booking",
    settings?.city ? `${settings.city}` : null,
  ].filter(Boolean);
  const ticker = marqueeItems.length ? [...marqueeItems, ...marqueeItems] : [];
  const promo = promoActive(settings?.promo) ? settings.promo : null;
  const place = settings?.address_label || settings?.city;
  const chat = whatsappLink(settings?.whatsapp, `Hi ${settings?.shop_name || ""}, I'd like to ask about protecting my car.`);

  return (
    <div className="relative min-h-screen text-white overflow-hidden">
      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-6 pt-20 pb-24">
        {/* Eyebrow */}
        <div className="anim-fadeup d1 flex items-center gap-2.5 text-[10px] font-mono text-gray-400 tracking-[0.3em] sm:tracking-[0.4em] uppercase mb-9 glass px-3.5 py-2 text-center">
          <span
            className="live-dot inline-block w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{ background: ACCENT }}
          />
          STUDIO OPEN{place ? ` · ${place}` : ""}
        </div>

        {settings?.logo_url && (
          <img
            src={settings.logo_url}
            alt={`${settings.shop_name || "Studio"} logo`}
            className="anim-fadeup d1 h-16 md:h-20 w-auto object-contain mb-6"
          />
        )}

        {/* Title with gloss sweep */}
        <h1 className="anim-fadeup d2 gloss-title display tracking-tight text-[clamp(2.6rem,10vw,7.5rem)] leading-[0.9] text-center mb-4">
          {(settings?.shop_name || "Detailr").toUpperCase()}
        </h1>

        <p className="anim-fadeup d3 text-gray-400 text-xs md:text-sm font-mono tracking-[0.32em] uppercase mb-12 text-center">
          {settings?.tagline || "Paint Protection Film"}
        </p>

        {promo && (
          <div className="anim-fadeup d3 glass border-accent/40 px-5 py-4 mb-10 max-w-md w-full">
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-accent mb-2">{promo.title}</div>
            <div className="grid gap-1.5">
              {(promo.items || []).map((it) => (
                <div key={it.label} className="flex justify-between text-sm">
                  <span className="text-gray-300">{it.label}</span>
                  <span className="text-price font-semibold">{formatMoney(it.price, settings?.currency)}</span>
                </div>
              ))}
            </div>
            {promo.valid_until && (
              <div className="text-[10px] text-gray-500 font-mono mt-2">Valid until {promo.valid_until}</div>
            )}
          </div>
        )}

        {/* Big CTA */}
        <button
          onClick={onBook}
          className="anim-fadeup d4 cta-sheen group relative bg-white text-black px-12 md:px-16 py-6 md:py-7 text-base md:text-lg font-bold tracking-[0.25em] uppercase hover:bg-gray-100 transition-all flex items-center gap-6 shadow-[0_0_60px_rgba(255,255,255,0.08)]"
        >
          <span>Book Now</span>
          <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
          <span className="absolute -top-1 -left-1 w-3 h-3 border-t border-l border-white transition-colors group-hover:border-accent" />
          <span className="absolute -top-1 -right-1 w-3 h-3 border-t border-r border-white transition-colors group-hover:border-accent" />
          <span className="absolute -bottom-1 -left-1 w-3 h-3 border-b border-l border-white transition-colors group-hover:border-accent" />
          <span className="absolute -bottom-1 -right-1 w-3 h-3 border-b border-r border-white transition-colors group-hover:border-accent" />
        </button>

        {/* Secondary actions */}
        <div className="anim-fadeup d5 mt-10 flex flex-col sm:flex-row items-center gap-6">
          <button
            onClick={onTrack}
            className="text-gray-400 hover:text-white text-xs uppercase tracking-widest border-b border-transparent hover:border-white/40 pb-1 transition-colors flex items-center gap-2"
          >
            <Search size={12} /> Track an existing booking
          </button>
          {chat && (
            <a
              href={chat}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-400 hover:text-white text-xs uppercase tracking-widest border-b border-transparent hover:border-white/40 pb-1 transition-colors flex items-center gap-2"
            >
              <MessageCircle size={12} /> Chat on WhatsApp
            </a>
          )}
        </div>
      </div>

      {/* Services marquee */}
      {ticker.length > 0 && (
        <div className="anim-fadeup d6 absolute bottom-0 inset-x-0 border-t border-white/10 py-3 overflow-hidden bg-black/55 backdrop-blur-sm">
          <div className="marquee-track">
            {ticker.map((item, i) => (
              <span
                key={i}
                className="text-[10px] font-mono text-gray-500 tracking-[0.3em] uppercase px-6 flex items-center gap-6"
              >
                {item}
                <span style={{ color: ACCENT }}>✦</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// BOOKING CONFIRMATION (replaces the old alert())
// ═══════════════════════════════════════════════════════════

const ConfirmationScreen = ({ data, settings, onTrack, onHome }) => {
  const { booking, packageLabel, onRequest } = data;
  const fmt = (n) => formatMoney(n, settings?.currency);
  const totalLabel = onRequest
    ? booking.total_price > 0 ? `${fmt(booking.total_price)} + quote` : "Quote on WhatsApp"
    : fmt(booking.total_price);

  // The studio still closes the sale in chat: hand the customer a ready-made message.
  const waText = [
    `Hi ${settings?.shop_name || ""}, I just booked online.`,
    `Name: ${booking.customer_name}`,
    `Car: ${[booking.vehicle_year, booking.vehicle_make, booking.vehicle_model].filter(Boolean).join(" ")} (${booking.vehicle_reg})`,
    `Package: ${packageLabel}`,
    `Preferred date: ${booking.booking_date}`,
    onRequest ? "Please send me a quote." : `Online total: ${fmt(booking.total_price)}`,
  ].join("\n");
  const wa = whatsappLink(settings?.whatsapp, waText);

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center px-5 py-16">
      <div className="anim-fadeup w-full max-w-lg glass p-8 md:p-10 relative">
        <span className="absolute -top-1 -left-1 w-3 h-3 border-t border-l border-white/60" />
        <span className="absolute -top-1 -right-1 w-3 h-3 border-t border-r border-white/60" />
        <span className="absolute -bottom-1 -left-1 w-3 h-3 border-b border-l border-white/60" />
        <span className="absolute -bottom-1 -right-1 w-3 h-3 border-b border-r border-white/60" />

        {/* Animated check */}
        <div className="flex justify-center mb-6">
          <svg width="74" height="74" viewBox="0 0 74 74" fill="none" aria-hidden="true">
            <circle cx="37" cy="37" r="34" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
            <circle cx="37" cy="37" r="34" style={{ stroke: ACCENT }} strokeWidth="1.5" className="ring-draw"
              strokeLinecap="round" transform="rotate(-90 37 37)" />
            <path d="M24 38.5 L33 47 L51 28" stroke="#fff" strokeWidth="3"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <div className="text-center mb-8">
          <div className="text-[10px] font-mono text-gray-500 tracking-[0.35em] uppercase mb-2">
            Booking Confirmed
          </div>
          <h2 className="display text-3xl text-white">YOU'RE IN.</h2>
          <p className="text-gray-400 text-sm mt-2">
            We'll have the bay ready, {booking.customer_name?.split(" ")[0] || "driver"}.
          </p>
        </div>

        {/* Summary */}
        <div className="border border-white/10 divide-y divide-white/8 text-sm mb-8">
          {[
            ["Reference",  <span className="font-mono text-white tracking-widest">{booking.vehicle_reg}</span>],
            ["Vehicle",    <span className="text-white">{booking.vehicle_make} {booking.vehicle_model}</span>],
            ["Package",    <span className="text-white">{packageLabel}</span>],
            ["Date",       <span className="font-mono text-white">{booking.booking_date}</span>],
            ["Total",      <span className="text-price text-base">{totalLabel}</span>],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between items-center px-4 py-3">
              <span className="text-[10px] font-mono uppercase tracking-widest text-gray-500">{k}</span>
              {v}
            </div>
          ))}
        </div>

        <p className="text-[11px] text-gray-500 mb-6 leading-relaxed text-center">
          Track your car any time with your plate and the last 4 digits of your
          phone, including photos of each stage as our team works on it.
        </p>

        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-2.5 px-5 py-4 bg-accent text-black text-xs font-bold uppercase tracking-[0.2em] hover:bg-accent-strong transition-colors flex items-center justify-center gap-2"
          >
            <MessageCircle size={15} /> Confirm on WhatsApp
          </a>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            onClick={onTrack}
            className="px-5 py-3.5 bg-white text-black text-xs font-bold uppercase tracking-[0.2em] hover:bg-gray-200 transition-colors flex items-center justify-center gap-2"
          >
            <MapPin size={14} /> Track My Car
          </button>
          <button
            onClick={() => window.print()}
            className="px-5 py-3.5 border border-white/20 text-white text-xs uppercase tracking-[0.2em] hover:border-white transition-colors flex items-center justify-center gap-2"
          >
            <Printer size={14} /> Save Receipt
          </button>
        </div>
        <button
          onClick={onHome}
          className="w-full mt-3 py-2 text-gray-500 hover:text-white text-[11px] uppercase tracking-widest transition-colors"
        >
          Back to home
        </button>
      </div>

      {/* Print-only receipt */}
      <div id="print-receipt">
        <div style={{ borderBottom: "2px solid #000", paddingBottom: 12, marginBottom: 16 }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 1 }}>
            {(settings?.shop_name || "Detailr").toUpperCase()}
          </div>
          <div style={{ fontSize: 11, color: "#555" }}>
            {settings?.tagline}{settings?.city ? ` · ${settings.city}` : ""}
            {settings?.contact_phone ? ` · ${settings.contact_phone}` : ""}
          </div>
        </div>
        <div style={{ fontSize: 13, lineHeight: 2 }}>
          <strong>Booking receipt</strong><br />
          Reference: {booking.vehicle_reg}<br />
          Customer: {booking.customer_name} · {booking.customer_phone}<br />
          Vehicle: {booking.vehicle_make} {booking.vehicle_model} ({booking.vehicle_year})<br />
          Package: {packageLabel}<br />
          Appointment: {booking.booking_date}<br />
          <span style={{ fontSize: 16 }}>Total: {totalLabel}</span>
        </div>
        <div style={{ marginTop: 18, fontSize: 10, color: "#777" }}>
          Track your vehicle online with your plate and the last 4 digits of your phone.
          Issued {new Date().toLocaleDateString()}.
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// SIDEBAR
// ═══════════════════════════════════════════════════════════

const Sidebar = ({ open, onClose, view, onNavigate, shopName }) => {
  const items = [
    ["home",  "Home",         <Home size={16} />],
    ["book",  "Book Now",     <Calendar size={16} />],
    ["track", "Track My Car", <Search size={16} />],
  ];

  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />
      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 w-80 max-w-[85vw] bg-base/95 backdrop-blur-xl border-r border-white/10 transform transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <div className="display tracking-tight text-white text-sm">
            {(shopName || "DETAILR").toUpperCase()}
            <span className="text-gray-600 font-normal text-xs tracking-normal ml-1.5" style={{ fontVariationSettings: '"wdth" 100', fontWeight: 400 }}>Menu</span>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>

        <nav className="p-3" key={String(open)}>
          {items.map(([key, label, icon], i) => (
            <button
              key={key}
              style={open ? { animationDelay: `${80 + i * 55}ms` } : undefined}
              onClick={() => { onNavigate(key); onClose(); }}
              className={`${open ? "anim-fadeup" : ""} w-full text-left px-4 py-3.5 text-sm uppercase tracking-wider flex items-center gap-3 border-l-2 transition-all ${
                view === key
                  ? "border-accent text-white bg-white/5"
                  : "border-transparent text-gray-500 hover:text-white hover:border-white/30 hover:bg-white/[0.03]"
              }`}
            >
              <span className="opacity-70">{icon}</span>
              {label}
            </button>
          ))}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-white/10 text-[10px] font-mono text-gray-700 tracking-widest">
          DETAILR · v1.1
        </div>
      </aside>
    </>
  );
};

// ═══════════════════════════════════════════════════════════
// ADMIN LOGIN (Supabase Auth)
// ═══════════════════════════════════════════════════════════

const AdminLogin = ({ onCancel }) => {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email || !pw) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) setError(error.message || "Sign-in failed");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center px-6">
      <div className="anim-fadeup w-full max-w-md glass p-8 relative">
        <span className="absolute -top-1 -left-1 w-3 h-3 border-t border-l border-white" />
        <span className="absolute -top-1 -right-1 w-3 h-3 border-t border-r border-white" />
        <span className="absolute -bottom-1 -left-1 w-3 h-3 border-b border-l border-white" />
        <span className="absolute -bottom-1 -right-1 w-3 h-3 border-b border-r border-white" />

        <div className="flex items-center gap-2 text-[10px] font-mono text-gray-500 tracking-widest mb-2">
          <Lock size={11} /> STAFF LOGIN
        </div>
        <h2 className="text-2xl text-white font-light mb-1">Studio Admin</h2>
        <p className="text-gray-500 text-sm mb-8">Sign in with your staff account</p>

        <label className="text-[10px] uppercase text-gray-500 tracking-wider font-mono">Email</label>
        <input
          type="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="you@studio.com"
          className="w-full bg-transparent border-b border-white/20 focus:border-white text-white py-3 text-base focus:outline-none transition-colors mb-5"
        />

        <label className="text-[10px] uppercase text-gray-500 tracking-wider font-mono">Password</label>
        <input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="••••••••"
          className={`w-full bg-transparent border-b text-white py-3 text-base focus:outline-none transition-colors font-mono tracking-widest ${
            error ? "border-red-500" : "border-white/20 focus:border-white"
          }`}
        />
        {error && (
          <p className="text-red-500 text-xs mt-2 font-mono uppercase tracking-wider">✕ {error}</p>
        )}

        <div className="flex gap-2 mt-8">
          <button
            onClick={onCancel}
            className="flex-1 px-6 py-3 text-sm uppercase tracking-wider border border-white/20 text-white hover:border-white transition-all"
          >
            Back to site
          </button>
          <button
            onClick={submit}
            disabled={busy}
            className="flex-1 px-6 py-3 text-sm uppercase tracking-wider bg-white text-black hover:bg-gray-200 transition-all font-bold disabled:opacity-50"
          >
            {busy ? "Signing in…" : "Sign In"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// ROOT APP
// ═══════════════════════════════════════════════════════════

const isAdminPath = () => /^\/admin\/?$/.test(window.location.pathname);

const LoadingScreen = ({ label = "Connecting to studio" }) => (
  <div className="min-h-screen bg-base text-white flex items-center justify-center">
    <StyleBlock />
    <Backdrop />
    <div className="relative z-10 flex flex-col items-center gap-4">
      <div className="flex items-center gap-2.5 text-[10px] font-mono text-gray-400 tracking-[0.35em] uppercase">
        <span className="live-dot inline-block w-1.5 h-1.5 rounded-full" style={{ background: "var(--accent)" }} />
        {label}
      </div>
      <div className="w-40 h-px bg-white/10 overflow-hidden">
        <div className="h-full w-1/3 bg-white/60 grid-drift" style={{ animation: "marqueeScroll 1.2s linear infinite" }} />
      </div>
    </div>
  </div>
);

const ErrorScreen = ({ error }) => (
  <div className="min-h-screen bg-base text-white flex items-center justify-center px-6">
    <div className="max-w-lg border border-red-900/50 bg-red-950/20 p-6">
      <div className="text-[10px] font-mono text-red-500 tracking-widest uppercase mb-2">
        ✕ DATABASE ERROR
      </div>
      <p className="text-white text-sm mb-2">Couldn't load studio data.</p>
      <p className="text-gray-500 text-xs font-mono break-all">{String(error.message || error)}</p>
    </div>
  </div>
);

export default function App() {
  return isAdminPath() ? <AdminApp /> : <PublicApp />;
}

// ── /admin: staff login → admin console ─────────────────────
function AdminApp() {
  // undefined = still checking, null = signed out
  const [session, setSession] = useState(undefined);
  // Staff check result, tagged with the user it was made for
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

  // null = still checking for the current user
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
        <StyleBlock />
        <Backdrop />
        <Toaster />
        <AdminLogin onCancel={() => window.location.assign("/")} />
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-base text-white flex items-center justify-center px-6">
        <StyleBlock />
        <Backdrop />
        <div className="relative z-10 glass max-w-md p-8 text-center">
          <div className="text-[10px] font-mono text-red-500 tracking-widest uppercase mb-2">✕ No staff access</div>
          <p className="text-gray-300 text-sm mb-6">
            {session.user?.email} isn't a staff account for this studio. Ask the studio owner to add you.
          </p>
          <button onClick={signOut} className="px-6 py-3 text-sm uppercase tracking-wider bg-white text-black font-bold">
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (shop.loading) return <LoadingScreen />;
  if (shop.error) return <ErrorScreen error={shop.error} />;

  return (
    <div className="min-h-screen bg-base text-gray-100">
      <StyleBlock />
      <Backdrop />
      <Toaster />
      <div className="relative z-10">
        <AdminPanel shop={shop} onLock={signOut} />
      </div>
    </div>
  );
}

// ── Public site: welcome / book / track ─────────────────────
function PublicApp() {
  const shop = useShopData();
  useEffect(() => { applyTheme(shop.settings); }, [shop.settings]);

  const [view, setView] = useState("home"); // home | book | track | done
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  // Booking submit — the database prices it, checks the bay limit and
  // returns only this new booking.
  const submitBooking = async (form) => {
    const pkg = shop.packages.find((p) => p.id === form.packageId);

    const { data, error } = await supabase.rpc("create_booking", {
      p_customer_name:  form.customer.name,
      p_customer_phone: form.customer.phone,
      p_vehicle_make:   form.vehicle.make,
      p_vehicle_model:  form.vehicle.model,
      p_vehicle_year:   form.vehicle.year,
      p_vehicle_reg:    form.vehicle.reg,
      p_vehicle_size:   form.vehicle.size,
      p_package_id:     form.packageId,
      p_panels:         form.panels,
      p_addons:         form.addons,
      p_booking_date:   form.date,
    });

    if (error) {
      toast("Booking failed: " + error.message, "err");
      return false;
    }

    setConfirmation({
      booking: data,
      packageLabel: pkg ? `${pkg.brand || ""} ${pkg.name}`.trim() : "—",
      onRequest: !!pkg?.price_on_request,
    });
    setView("done");
    return true;
  };

  if (shop.loading) return <LoadingScreen />;
  if (shop.error) return <ErrorScreen error={shop.error} />;

  return (
    <div className="min-h-screen bg-base text-gray-100">
      <StyleBlock />
      <Backdrop />
      <Toaster />

      {shop.settings?.demo_notice && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-accent text-black text-[10px] sm:text-[11px] font-mono uppercase tracking-widest text-center px-3 py-1.5 print:hidden">
          {shop.settings.demo_notice}
        </div>
      )}

      {/* Floating hamburger */}
      <button
        onClick={() => setSidebarOpen(true)}
        className="fixed top-5 left-5 z-30 p-2.5 glass hover:border-white/40 text-white transition-colors print:hidden"
        aria-label="Open menu"
      >
        <Menu size={18} />
      </button>

      {/* Home indicator */}
      {view !== "home" && (
        <button
          onClick={() => setView("home")}
          className="fixed top-5 right-5 z-30 px-3 py-2 glass hover:border-white/40 text-white text-[10px] font-mono uppercase tracking-widest transition-colors print:hidden"
        >
          {(shop.settings?.shop_name || "Detailr").toUpperCase()}
        </button>
      )}

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        view={view}
        onNavigate={setView}
        shopName={shop.settings?.shop_name}
      />

      {view === "home" && (
        <WelcomeScreen
          settings={shop.settings}
          packages={shop.packages}
          onBook={() => setView("book")}
          onTrack={() => setView("track")}
        />
      )}
      {view === "book" && (
        <div className="relative z-10">
          <BookingFlow shop={shop} onSubmit={submitBooking} />
        </div>
      )}
      {view === "track" && (
        <div className="relative z-10">
          <TrackingView packages={shop.packages} stages={shop.stages} addons={shop.addons} settings={shop.settings} />
        </div>
      )}
      {view === "done" && confirmation && (
        <ConfirmationScreen
          data={confirmation}
          settings={shop.settings}
          onTrack={() => setView("track")}
          onHome={() => setView("home")}
        />
      )}
    </div>
  );
}
