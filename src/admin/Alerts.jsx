// New-booking alerts inside the admin: a banner that stays until dismissed,
// a short chime, a count on the tab title, and a system notification when the
// browser allows it. Bookings arrive through the live bookings feed.
import { useState } from "react";
import { carOf, dayOf } from "./alertText";
import { Bell, BellRing, X } from "lucide-react";

export function AlertBell({ count }) {
  const supported = typeof Notification !== "undefined";
  const [perm, setPerm] = useState(supported ? Notification.permission : "unsupported");
  if (!supported || perm === "denied") return null;
  const on = perm === "granted";
  return (
    <button
      type="button"
      className="chip !min-h-[36px] relative"
      title={on ? "Booking alerts are on" : "Get a notification on this device when a customer books"}
      onClick={() => { if (!on) Notification.requestPermission().then(setPerm); }}
      aria-label={on ? `Booking alerts on${count ? `, ${count} new` : ""}` : "Turn on booking alerts"}
    >
      {on ? <BellRing size={14} aria-hidden="true" /> : <Bell size={14} aria-hidden="true" />}
      <span className="hidden sm:inline">{on ? "Alerts on" : "Turn on alerts"}</span>
      {count > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-black text-[11px] font-semibold grid place-items-center tnum">{count}</span>
      )}
    </button>
  );
}

export function NewBookingBanner({ fresh, onOpen, onDismiss }) {
  if (!fresh.length) return null;
  return (
    <div className="border-t border-[color:var(--line-soft)] bg-[rgb(var(--accent-rgb)/0.1)]" role="status" aria-live="polite">
      {fresh.map((b) => (
        <div key={b.id} className="flex items-center gap-3 px-4 sm:px-6 py-2">
          <BellRing size={16} className="shrink-0 text-[color:var(--accent-text)]" aria-hidden="true" />
          <p className="flex-1 min-w-0 text-[14px] leading-snug text-white line-clamp-2">
            New booking: <span className="font-semibold">{b.customer_name}</span>
            <span className="block sm:inline text-[13px] sm:text-[14px] text-[color:var(--ink-2)]"><span className="hidden sm:inline"> · </span>{carOf(b)} · {dayOf(b.booking_date)}</span>
          </p>
          <button type="button" className="chip !min-h-[34px]" onClick={() => { onOpen(b); onDismiss(b.id); }}>Open</button>
          <button type="button" className="p-2 text-[color:var(--ink-3)] hover:text-white" aria-label="Dismiss" onClick={() => onDismiss(b.id)}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
