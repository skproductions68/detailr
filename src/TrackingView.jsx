// TrackingView.jsx
// Customer lookup: registration plate + last 4 digits of the phone used to
// book. The database returns only that one booking (no phone, first name
// only) with its stage photos, via the track_booking() function. The page
// re-checks every 20 s while open so new stages and photos appear.

import { useState, useMemo, useEffect, useCallback } from "react";
import { Camera, Search } from "lucide-react";
import { supabase } from "./supabase";
import { Lightbox } from "./fx";
import { finishedStageNames, isVideo, bookingPackageIds, bookingServicesLabel } from "./shopLogic";

const POLL_MS = 20000;

export default function TrackingView({ packages, stages, addons = [], settings }) {
  const [plate, setPlate] = useState("");
  const [last4, setLast4] = useState("");
  const [query, setQuery] = useState(null); // { plate, last4 } once searched
  const [booking, setBooking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  const searched = query !== null;
  const canSearch = plate.trim() && /^\d{4}$/.test(last4);

  const fetchBooking = useCallback(async (q) => {
    const { data, error } = await supabase.rpc("track_booking", {
      p_plate: q.plate,
      p_phone_last4: q.last4,
    });
    return error ? null : data;
  }, []);

  const search = async () => {
    if (!canSearch) return;
    const q = { plate: plate.trim(), last4 };
    setBusy(true);
    const b = await fetchBooking(q);
    setBusy(false);
    setQuery(q);
    setBooking(b);
  };

  // Keep the found booking fresh while the page is open
  useEffect(() => {
    if (!query || !booking) return;
    const t = setInterval(async () => {
      const b = await fetchBooking(query);
      if (b) setBooking(b);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [query, booking, fetchBooking]);

  const photos = useMemo(() => booking?.photos || [], [booking]);

  const photosByStage = useMemo(() => {
    const m = {};
    photos.forEach((p) => { (m[p.stage] = m[p.stage] || []).push(p); });
    return m;
  }, [photos]);

  const stageNames = stages.map((s) => s.name);
  const stageIndex = booking ? stageNames.indexOf(booking.status) : -1;
  const picked = booking ? bookingPackageIds(booking).map((id) => packages.find((p) => p.id === id)).filter(Boolean) : [];
  const pkg = picked.find((p) => p.warranty) || picked[0] || null;
  const finished = finishedStageNames(stages);

  return (
    <div className="max-w-xl mx-auto px-5 sm:px-6 py-20">
      <div className="mb-10">
        <div className="text-[10px] text-gray-500 uppercase tracking-[0.35em] mb-2 font-mono">Live Status</div>
        <h1 className="display text-3xl text-white">TRACK YOUR VEHICLE</h1>
        <p className="text-gray-400 text-sm mt-2">Enter your registration plate and the last 4 digits of the phone number you booked with.</p>
      </div>

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-2 sm:gap-0 mb-10">
        <input
          value={plate}
          onChange={(e) => { setPlate(e.target.value); setQuery(null); }}
          onKeyDown={(e) => e.key === "Enter" && search()}
          placeholder="Plate, e.g. BHP-999"
          aria-label="Registration plate"
          className="flex-1 min-w-0 glass sm:border-r-0 text-white text-xl px-5 py-4 focus:outline-none focus:border-white/50 uppercase tracking-widest placeholder-gray-700 font-mono transition-colors"
        />
        <input
          value={last4}
          onChange={(e) => { setLast4(e.target.value.replace(/\D/g, "").slice(0, 4)); setQuery(null); }}
          onKeyDown={(e) => e.key === "Enter" && search()}
          inputMode="numeric"
          placeholder="Last 4"
          aria-label="Last 4 digits of your phone number"
          className="sm:w-32 min-w-0 glass sm:border-r-0 text-white text-xl px-5 py-4 focus:outline-none focus:border-white/50 tracking-widest placeholder-gray-700 font-mono transition-colors"
        />
        <button
          onClick={search}
          disabled={!canSearch || busy}
          className="bg-white text-black px-6 sm:px-7 py-4 text-sm font-bold tracking-widest uppercase hover:bg-gray-100 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Search size={14} /> {busy ? "…" : "Find"}
        </button>
      </div>

      {/* Not found */}
      {searched && !booking && plate.trim() && (
        <div className="glass p-8 text-center">
          <div className="text-gray-500 text-[10px] font-mono tracking-widest mb-2">NO RECORD FOUND</div>
          <p className="text-gray-400 text-sm">
            Plate <span className="font-mono text-white">{plate.toUpperCase()}</span> with those phone digits has no booking.
            <br />Please verify your number or contact the studio.
          </p>
        </div>
      )}

      {/* Found */}
      {booking && (
        <div className="glass step-anim">
          <div className="p-6 border-b border-white/8 flex justify-between items-start gap-4">
            <div>
              <h2 className="text-xl text-white font-light">{booking.vehicle_make} {booking.vehicle_model}</h2>
              <p className="text-gray-500 font-mono text-sm mt-1">{booking.vehicle_reg} · {booking.vehicle_year}</p>
            </div>
            {pkg && (
              <div className="text-right flex-shrink-0">
                <div className="text-[10px] text-gray-600 uppercase tracking-wider mb-0.5">{picked.length > 1 ? "Services" : "Package"}</div>
                <div className="text-xs font-mono text-gray-300">{bookingServicesLabel(booking, packages)}</div>
              </div>
            )}
          </div>

          {/* Pipeline */}
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="text-[10px] text-gray-500 uppercase tracking-[0.3em] font-mono">Service Pipeline</div>
              {photos.length > 0 && (
                <div className="text-[10px] text-gray-500 uppercase tracking-widest font-mono flex items-center gap-1.5">
                  <Camera size={11} /> {photos.length} photo{photos.length !== 1 ? "s" : ""}
                </div>
              )}
            </div>
            <div>
              {stages.map((stage, i) => {
                const done = i < stageIndex;
                const active = i === stageIndex;
                const last = i === stages.length - 1;
                const stagePhotos = photosByStage[stage.name] || [];
                return (
                  <div key={stage.id} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 flex-shrink-0 transition-all ${
                        done   ? "bg-white border-white text-black"
                             : active ? "border-accent text-white live-dot"
                             : "border-white/10 text-gray-700"
                      }`}>
                        {done ? "✓" : i + 1}
                      </div>
                      {!last && (
                        <div className={`w-px flex-1 my-1 min-h-[28px] ${done ? "bg-white/40" : "bg-white/8"}`} />
                      )}
                    </div>
                    <div className="pb-7 flex-1 min-w-0">
                      <div className={`text-sm font-medium pt-0.5 ${
                        done ? "text-gray-500" : active ? "text-white" : "text-gray-700"
                      }`}>
                        {stage.name}
                      </div>
                      {active && <div className="text-[10px] font-mono text-accent mt-0.5 tracking-widest">IN PROGRESS</div>}
                      {done   && <div className="text-[10px] font-mono text-green-500/70 mt-0.5 tracking-widest">COMPLETE</div>}
                      {active && stage.description && (
                        <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">{stage.description}</p>
                      )}

                      {/* Stage photos and clips */}
                      {stagePhotos.length > 0 && (
                        <div className="mt-3 grid grid-cols-3 gap-1.5 max-w-xs">
                          {stagePhotos.map((p) => (
                            <button
                              key={p.id}
                              onClick={() => setLightbox(p)}
                              className="relative aspect-square overflow-hidden border border-white/10 hover:border-white/50 transition-colors group"
                              aria-label={`View ${stage.name} ${isVideo(p.url) ? "video" : "photo"}`}
                            >
                              {isVideo(p.url) ? (
                                <>
                                  <video src={p.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white text-lg">▶</span>
                                </>
                              ) : (
                                <img
                                  src={p.url}
                                  alt={p.caption || stage.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {finished.has(booking.status) && (
              <div className="mt-2 p-4 bg-green-900/20 border border-green-800/50 text-green-400 text-sm text-center tracking-wide">
                ✓ Your vehicle is ready for collection
              </div>
            )}
          </div>

          {/* Warranty card at handover */}
          {finished.has(booking.status) && pkg?.warranty && (
            <WarrantyCard booking={booking} pkg={pkg} addons={addons} settings={settings} />
          )}

          <div className="px-6 py-3 border-t border-white/5 flex justify-between text-[10px] text-gray-600 font-mono">
            <span>Booked: {booking.booking_date}</span>
            {booking.first_name && <span>{booking.first_name}</span>}
          </div>
        </div>
      )}

      <Lightbox photo={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}

function WarrantyCard({ booking, pkg, addons = [], settings }) {
  const issued = booking.completed_at ? new Date(booking.completed_at) : new Date();
  const extras = (booking.addons || [])
    .map((id) => addons.find((a) => a.id === id)?.name)
    .filter(Boolean);
  const certNo = `${(settings?.shop_name || "DTL").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase()}-${String(booking.id).padStart(5, "0")}`;

  return (
    <div className="mx-6 mb-6 relative overflow-hidden border border-accent/40 bg-gradient-to-br from-surface to-base p-6">
      <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-accent/10 blur-2xl pointer-events-none" />
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-accent mb-1">Warranty certificate</div>
          <div className="text-white text-lg font-medium">{`${pkg.brand || ""} ${pkg.name}`.trim()}</div>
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
            <dt className="text-[10px] font-mono uppercase tracking-widest text-gray-500">{k}</dt>
            <dd className="text-white font-mono text-xs mt-0.5">{v}</dd>
          </div>
        ))}
      </dl>
      {extras.length > 0 && (
        <p className="text-[11px] text-gray-400 mt-4">Also applied: {extras.join(", ")}</p>
      )}
      <p className="text-[10px] text-gray-500 mt-4 leading-relaxed">
        Issued by {settings?.shop_name || "the studio"}{settings?.address_label ? `, ${settings.address_label}` : ""}.
        Keep this page or a screenshot as proof of installation.
      </p>
    </div>
  );
}
