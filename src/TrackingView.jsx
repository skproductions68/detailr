// TrackingView.jsx
// Customer lookup: registration plate + the phone number (last 4 digits) used to
// book. The database returns only that one booking (no phone, first name
// only) with its stage photos, via the track_booking() function. The page
// re-checks every 20 s while open so new stages and photos appear.

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { Camera, Check, Play, Search } from "lucide-react";
import { supabase } from "./supabase";
import { Lightbox } from "./fx";
import { Bone } from "./interactions";
import { finishedStageNames, isVideo, bookingPackageIds, bookingServicesLabel } from "./shopLogic";

const POLL_MS = 20000;
const MIN_SKELETON_MS = 350; // long enough to read as loading, not as a flicker

const lookUp = async (q) => {
  const { data, error } = await supabase.rpc("track_booking", { p_plate: q.plate, p_phone_last4: q.last4 });
  if (error) return { problem: /too many/i.test(error.message || "") ? "limit" : "offline" };
  return data ? { booking: data } : { problem: "none" };
};

const PROBLEMS = {
  none: ["No booking found", "Check the registration number and the mobile number you booked with."],
  limit: ["Too many tries", "Wait 15 minutes and try again, or message the studio."],
  offline: ["We couldn't check just now", "Check your connection and try again."],
};

const fmtDay = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

export default function TrackingView({ packages, stages, addons = [], settings, initial = null }) {
  const [plate, setPlate] = useState(initial?.plate || "");
  const [phone, setPhone] = useState(initial?.phone || "");
  const [query, setQuery] = useState(null); // the lookup that found the booking on screen
  const [booking, setBooking] = useState(null);
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(!!initial);
  const [lightbox, setLightbox] = useState(null);
  const latest = useRef(0);

  // Only the last 4 digits are sent, so spaces, + and country code don't matter
  const digits = phone.replace(/\D/g, "");
  const canSearch = plate.trim() && digits.length >= 4;

  const run = useCallback(async (q) => {
    const turn = ++latest.current;
    const [res] = await Promise.all([lookUp(q), new Promise((r) => setTimeout(r, MIN_SKELETON_MS))]);
    if (turn !== latest.current) return; // a newer search has started
    setBusy(false);
    setBooking(res.booking || null);
    setProblem(res.problem || null);
    setQuery(res.booking ? q : null);
  }, []);

  const search = (e) => {
    e?.preventDefault();
    if (!canSearch || busy) return;
    setBusy(true);
    setProblem(null);
    setBooking(null);
    run({ plate: plate.trim(), last4: digits.slice(-4) });
  };

  // Straight after booking, the plate and digits are already known
  useEffect(() => {
    const turns = latest;
    if (initial) run(initial);
    return () => { turns.current++; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the found booking fresh while the page is open
  useEffect(() => {
    if (!query) return;
    const t = setInterval(async () => {
      const res = await lookUp(query);
      if (res.booking) setBooking(res.booking);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [query]);

  const photos = useMemo(() => booking?.photos || [], [booking]);
  const photosByStage = useMemo(() => {
    const m = {};
    photos.forEach((p) => { (m[p.stage] = m[p.stage] || []).push(p); });
    return m;
  }, [photos]);

  const stageIndex = booking ? stages.findIndex((s) => s.name === booking.status) : -1;
  const picked = booking ? bookingPackageIds(booking).map((id) => packages.find((p) => p.id === id)).filter(Boolean) : [];
  const pkg = picked.find((p) => p.warranty) || picked[0] || null;
  const isFinished = booking ? finishedStageNames(stages).has(booking.status) : false;

  return (
    <main className="max-w-2xl mx-auto px-5 sm:px-8 pt-6 sm:pt-12 pb-24">
      <h1 className="display text-white text-[clamp(2rem,6vw,3rem)]">Track your car</h1>
      <p className="mt-2 text-[16px] text-[color:var(--ink-2)]">Enter your registration number and the mobile number you booked with.</p>

      <form onSubmit={search} className="mt-8 grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="t-plate" className="field-label">Registration number</label>
          <input id="t-plate" className="field font-mono tracking-wider uppercase" autoCapitalize="characters" autoComplete="off" maxLength={20}
            placeholder="A 12345" value={plate} onChange={(e) => { setPlate(e.target.value); setProblem(null); }} />
        </div>
        <div>
          <label htmlFor="t-phone" className="field-label">Mobile number</label>
          <input id="t-phone" type="tel" className="field tracking-wider" autoComplete="tel" maxLength={25}
            placeholder="050 123 4567" value={phone} onChange={(e) => { setPhone(e.target.value.replace(/[^\d+\s()-]/g, "")); setProblem(null); }} />
        </div>
        <button type="submit" disabled={!canSearch || busy} className="btn btn-primary !min-h-[52px] sm:col-span-2">
          <Search size={17} aria-hidden="true" /> Find my car
        </button>
      </form>

      <div aria-live="polite">
        {busy && <ResultSkeleton />}

        {!busy && problem && (
          <div className="sheet mt-8 p-6 handoff-in">
            <p className="text-[17px] font-medium text-white">{PROBLEMS[problem][0]}</p>
            <p className="mt-1 text-[15px] text-[color:var(--ink-2)]">{PROBLEMS[problem][1]}</p>
          </div>
        )}
      </div>

      {!busy && booking && (
        <div className="handoff-in">
          <div className="sheet mt-8 p-5 sm:p-6">
            <h2 className="text-[22px] font-semibold text-white leading-tight">{[booking.vehicle_year, booking.vehicle_make, booking.vehicle_model].filter(Boolean).join(" ")}</h2>
            <p className="mt-1 font-mono tracking-wider text-[15px] text-[color:var(--ink-2)]">{booking.vehicle_reg}</p>
            <dl className="mt-4 pt-4 border-t border-[color:var(--line-soft)] grid gap-2 text-[15px]">
              {[
                picked.length && [picked.length > 1 ? "Services" : "Service", bookingServicesLabel(booking, packages)],
                booking.booking_date && ["Booked for", fmtDay(booking.booking_date)],
                booking.first_name && ["Name", booking.first_name],
              ].filter(Boolean).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[6.5rem,minmax(0,1fr)] gap-3">
                  <dt className="text-[color:var(--ink-3)]">{k}</dt>
                  <dd className="text-white">{v}</dd>
                </div>
              ))}
            </dl>
            {stageIndex >= 0 && (
              <div className="mt-5" role="img" aria-label={`Stage ${stageIndex + 1} of ${stages.length}: ${booking.status}`}>
                <div className="flex gap-1">
                  {stages.map((s, i) => <span key={s.id} className={`h-1 flex-1 rounded-full ${i <= stageIndex ? "bg-accent" : "bg-white/10"}`} />)}
                </div>
              </div>
            )}
          </div>

          {isFinished && (
            <p className="mt-4 rounded-[var(--radius)] bg-accent/[0.12] border border-accent/50 px-5 py-4 text-[16px] font-medium text-white flex items-center gap-3">
              <Check size={18} className="shrink-0 text-[color:var(--accent-text)]" aria-hidden="true" /> Your car is ready to collect
            </p>
          )}

          <div className="mt-10 flex items-baseline justify-between gap-4">
            <h2 className="text-[20px] font-semibold text-white">Progress</h2>
            {photos.length > 0 && (
              <span className="text-[14px] text-[color:var(--ink-3)] inline-flex items-center gap-1.5 tnum"><Camera size={14} aria-hidden="true" /> {photos.length} photo{photos.length !== 1 ? "s" : ""}</span>
            )}
          </div>
          <ol className="mt-5">
            {stages.map((stage, i) => {
              const done = i < stageIndex || (i === stageIndex && isFinished);
              const active = i === stageIndex && !isFinished;
              const stagePhotos = photosByStage[stage.name] || [];
              return (
                <li key={stage.id} className="flex gap-4" aria-current={i === stageIndex ? "step" : undefined}>
                  <div className="flex flex-col items-center">
                    <span className={`w-8 h-8 rounded-full grid place-items-center text-[14px] font-semibold tnum shrink-0 ${
                      done ? "bg-accent" : active ? "border-2 border-accent text-white pulse" : "border border-white/15 text-[color:var(--ink-3)]"}`}
                      style={done ? { color: "var(--on-accent)" } : undefined}>
                      {done ? <Check size={16} strokeWidth={3} aria-label="Done" /> : i + 1}
                    </span>
                    {i < stages.length - 1 && <span className={`w-0.5 flex-1 my-1 min-h-[24px] rounded-full ${i < stageIndex ? "bg-accent/60" : "bg-white/10"}`} />}
                  </div>
                  <div className="pb-6 pt-1 flex-1 min-w-0">
                    <p className={`text-[16px] ${active ? "text-white font-semibold" : done ? "text-[color:var(--ink)]" : "text-[color:var(--ink-3)]"}`}>
                      {stage.name}{active && <span className="ml-2 text-[14px] font-medium text-[color:var(--accent-text)]">Now</span>}
                    </p>
                    {active && stage.description && <p className="mt-1 text-[15px] leading-relaxed text-[color:var(--ink-2)]">{stage.description}</p>}
                    {stagePhotos.length > 0 && (
                      <div className="mt-3 grid grid-cols-3 gap-2 max-w-sm">
                        {stagePhotos.map((p) => (
                          <button key={p.id} type="button" onClick={() => setLightbox(p)}
                            className="relative aspect-square overflow-hidden rounded-[10px] border border-[color:var(--line)] bg-white/[0.05]"
                            aria-label={`View ${stage.name} ${isVideo(p.url) ? "video" : "photo"}`}>
                            {isVideo(p.url) ? (
                              <>
                                <video src={p.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                <span className="absolute inset-0 grid place-items-center bg-black/30 text-white"><Play size={20} fill="currentColor" aria-hidden="true" /></span>
                              </>
                            ) : (
                              <img src={p.url} alt="" loading="lazy" className="w-full h-full object-cover" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {isFinished && pkg?.warranty && <WarrantyCard booking={booking} pkg={pkg} addons={addons} settings={settings} />}
        </div>
      )}

      <Lightbox photo={lightbox} onClose={() => setLightbox(null)} />
    </main>
  );
}

// Same shape as a found booking, so the real one lands in place.
const ResultSkeleton = () => (
  <div role="status">
    <span className="sr-only">Looking for your booking</span>
    <div className="sheet mt-8 p-5 sm:p-6">
      <Bone className="w-3/5 h-6" />
      <Bone className="w-28 h-4 mt-3" />
      <Bone className="w-full h-4 mt-8" />
      <Bone className="w-2/3 h-4 mt-3" />
      <Bone className="w-full h-1 mt-6" />
    </div>
    <Bone className="w-28 h-6 mt-10" />
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="flex items-center gap-4 mt-6">
        <Bone className="w-8 h-8 !rounded-full" />
        <Bone className="w-40 h-4" />
      </div>
    ))}
  </div>
);

function WarrantyCard({ booking, pkg, addons = [], settings }) {
  const issued = booking.completed_at ? new Date(booking.completed_at) : new Date();
  const extras = (booking.addons || [])
    .map((id) => addons.find((a) => a.id === id)?.name)
    .filter(Boolean);
  const certNo = `${(settings?.shop_name || "DTL").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase()}-${String(booking.id).padStart(5, "0")}`;

  return (
    <div className="mt-4 rounded-[var(--radius-lg)] relative overflow-hidden border border-accent/40 bg-gradient-to-br from-surface to-base p-6">
      <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-accent/10 blur-2xl pointer-events-none" />
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <div className="text-[14px] text-[color:var(--accent-text)] mb-1">Warranty certificate</div>
          <div className="text-white text-[19px] font-semibold">{`${pkg.brand || ""} ${pkg.name}`.trim()}</div>
        </div>
        {settings?.logo_url && (
          <img src={settings.logo_url} alt="" className="h-9 w-auto object-contain flex-shrink-0" />
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {[
          ["Vehicle", `${booking.vehicle_year || ""} ${booking.vehicle_make} ${booking.vehicle_model}`.trim()],
          ["Plate", booking.vehicle_reg],
          booking.vehicle_color ? ["Colour", booking.vehicle_color] : null,
          ["Coverage", pkg.warranty],
          ["Issued", issued.toLocaleDateString()],
          ["Certificate", certNo],
        ].filter(Boolean).map(([k, v]) => (
          <div key={k}>
            <dt className="text-[13px] text-[color:var(--ink-3)]">{k}</dt>
            <dd className="text-white text-[15px] mt-0.5 break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {extras.length > 0 && (
        <p className="text-[14px] text-[color:var(--ink-2)] mt-4">Also applied: {extras.join(", ")}</p>
      )}
      <p className="text-[13px] text-[color:var(--ink-3)] mt-4 leading-relaxed">
        Issued by {settings?.shop_name || "the studio"}{settings?.address_label ? `, ${settings.address_label}` : ""}.
        Keep this page or a screenshot as proof of installation.
      </p>
    </div>
  );
}
