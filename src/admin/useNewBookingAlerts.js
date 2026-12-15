// Watches the live bookings feed for bookings made after the admin opened.
import { useEffect, useRef, useState } from "react";
import { carOf, dayOf } from "./alertText";

function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.32);
    });
    setTimeout(() => ctx.close(), 900);
  } catch { /* sound is a nicety */ }
}

export function useNewBookingAlerts(bookings, enabled = true) {
  // Anything created after the admin opened (minus a little clock slack) is new.
  const [openedAt] = useState(() => Date.now() - 60_000);
  const seen = useRef(new Set());
  const [fresh, setFresh] = useState([]);

  useEffect(() => {
    if (!enabled || !bookings) return;
    const added = bookings.filter(
      (b) => {
        const t = new Date(b.created_at).getTime();
        return !seen.current.has(b.id) && t > openedAt && t < Date.now() + 5 * 60_000;
      }
    );
    bookings.forEach((b) => seen.current.add(b.id));
    if (!added.length) return;
    setFresh((f) => [...added, ...f].slice(0, 3));
    chime();
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
      added.forEach((b) => {
        try { new Notification(`New booking: ${b.customer_name}`, { body: `${carOf(b)} · ${dayOf(b.booking_date)}`, tag: `booking-${b.id}` }); } catch { /* ignore */ }
      });
    }
  }, [bookings, enabled, openedAt]);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = fresh.length ? `(${fresh.length}) ${base}` : base;
  }, [fresh.length]);

  return { fresh, dismiss: (id) => setFresh((f) => (id == null ? [] : f.filter((b) => b.id !== id))) };
}

