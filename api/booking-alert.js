// api/booking-alert.js — Vercel serverless function
// POST { id } right after a customer books. Sends a WhatsApp message about
// that booking to the numbers in shop_private.alert_whatsapp, at most once
// per booking and only within 15 minutes of it being made, so the endpoint
// can't be used to resend old bookings or spam the manager.
//
// Server env vars (Vercel → Settings → Environment Variables), never in code:
//   SUPABASE_SERVICE_ROLE_KEY   reads the booking and the alert numbers
//   WHATSAPP_TOKEN              Meta WhatsApp Cloud API permanent token
//   WHATSAPP_PHONE_NUMBER_ID    the sending number's ID from Meta
//   WHATSAPP_TEMPLATE           approved template name (default new_booking)
//   WHATSAPP_TEMPLATE_LANG      template language code (default en)
// Without them the function does nothing and answers 204.

import process from "node:process";
import { SUPABASE_URL } from "../src/supabase.js";

const GRAPH = "https://graph.facebook.com/v21.0";
const WINDOW_MIN = 15;

const digits = (s) => String(s || "").replace(/\D/g, "");
const clip = (s, n = 60) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return (t.length > n ? t.slice(0, n - 1) + "…" : t) || "-";
};

async function db(path, key, init = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`db ${r.status}`);
  return r.status === 204 ? null : r.json();
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!key || !token || !phoneId) return res.status(204).end();

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id" });

  try {
    // Claim the booking: only a fresh one that hasn't been announced yet.
    const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
    const rows = await db(
      `bookings?id=eq.${id}&alert_sent_at=is.null&created_at=gt.${encodeURIComponent(since)}` +
        `&select=id,customer_name,customer_phone,vehicle_year,vehicle_make,vehicle_model,booking_date,package_id,extra_packages`,
      key,
      { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ alert_sent_at: new Date().toISOString() }) }
    );
    const b = rows?.[0];
    if (!b) return res.status(204).end();

    const ids = [...new Set([b.package_id, ...(Array.isArray(b.extra_packages) ? b.extra_packages : [])].filter(Boolean).map(String))];
    const [priv, pkg] = await Promise.all([
      db("shop_private?id=eq.1&select=alert_whatsapp", key),
      ids.length ? db(`packages?id=in.(${ids.map((id) => `"${encodeURIComponent(id)}"`).join(",")})&select=id,name,brand`, key) : Promise.resolve([]),
    ]);
    const to = [...new Set((priv?.[0]?.alert_whatsapp || []).map(digits).filter((n) => n.length >= 8))];
    if (!to.length) return res.status(204).end();

    const byId = Object.fromEntries((pkg || []).map((p) => [p.id, `${p.brand || ""} ${p.name}`.trim()]));
    const service = ids.map((id) => byId[id]).filter(Boolean).join(" + ") || "-";
    const car = [b.vehicle_year, b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ");
    const params = [b.customer_name, b.customer_phone, car, service, b.booking_date, `#${b.id}`]
      .map((t, i) => ({ type: "text", text: clip(t, i === 3 ? 160 : 60) }));

    const results = await Promise.allSettled(to.map((n) =>
      fetch(`${GRAPH}/${encodeURIComponent(phoneId)}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: n,
          type: "template",
          template: {
            name: process.env.WHATSAPP_TEMPLATE || "new_booking",
            language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" },
            components: [{ type: "body", parameters: params }],
          },
        }),
      }).then(async (r) => { if (!r.ok) throw new Error(`whatsapp ${r.status} ${(await r.text()).slice(0, 200)}`); })
    ));
    const failed = results.filter((r) => r.status === "rejected");
    failed.forEach((f) => console.error("booking-alert", id, f.reason?.message));
    return res.status(200).json({ sent: to.length - failed.length, failed: failed.length });
  } catch (e) {
    console.error("booking-alert", id, e.message);
    return res.status(500).json({ error: "alert failed" });
  }
}
