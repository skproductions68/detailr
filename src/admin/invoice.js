// admin/invoice.js
// Builds a PDF invoice for a finished job, in the browser, from data the app
// already has. Nothing is stored: the invoice number comes from the booking
// number and the date from when the job was finished, so the same booking
// always gives the same invoice.
//
// Prices are treated as VAT-inclusive (the UAE requires consumer prices to be
// shown with VAT), and the VAT share is broken out on the invoice.

import { finishedStageNames, panelLabel, packageName } from "../shopLogic";
import { supabase } from "../supabase";

// Standard VAT rates by currency. A studio in a country without VAT shows none.
const VAT_BY_CURRENCY = { AED: 5, SAR: 15, BHD: 10, OMR: 5 };
// The studio's own rate if it set one, otherwise the usual rate for its currency.
export const vatRateFor = (settings) =>
  settings?.vat_rate != null && settings.vat_rate !== "" ? Number(settings.vat_rate) : VAT_BY_CURRENCY[settings?.currency] || 0;

// What's been paid and what's still owed on a booking
export function paymentState(b) {
  const total = Number(b.total_price) || 0;
  const paid = Number(b.amount_paid) || 0;
  const due = Math.max(0, total - paid);
  let label = "Not paid";
  if (total > 0 && paid >= total) label = "Paid";
  else if (paid > 0) label = "Part paid";
  return { total, paid, due, label };
}

export async function loadPayments(bookingId) {
  const { data } = await supabase.from("payments").select("*").eq("booking_id", bookingId).order("paid_at");
  return data || [];
}

export const invoiceNumber = (b) => `INV-${String(b.id).padStart(5, "0")}`;

// A job gets an invoice once it reaches the first finished stage
// (e.g. "Ready for collection") and has a price.
export function hasInvoice(b, stages) {
  return finishedStageNames(stages).has(b.status) && Number(b.total_price) > 0;
}

const money = (n, currency) =>
  `${currency} ${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

async function imageData(url) {
  if (!url || /\.svg(\?|$)/i.test(url)) return null;
  try {
    const blob = await (await fetch(url)).blob();
    if (!/image\/(png|jpe?g)/.test(blob.type)) return null;
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = dataUrl;
    });
    return { dataUrl, w: img.naturalWidth, h: img.naturalHeight, type: blob.type.includes("png") ? "PNG" : "JPEG" };
  } catch {
    return null;
  }
}

export async function buildInvoicePdf(b, { pkg, pkgs, addons = [], panels = [], settings = {}, payments }) {
  if (!payments) payments = await loadPayments(b.id);
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const currency = settings.currency || "AED";
  const W = 210, L = 18, R = W - 18;
  const ink = [20, 20, 22], mid = [95, 95, 100], soft = [150, 150, 155], line = [222, 222, 226];
  let y = 20;

  // Studio
  const logo = await imageData(settings.logo_url);
  if (logo) {
    const h = 12, w = Math.min(50, (logo.w / logo.h) * h);
    doc.addImage(logo.dataUrl, logo.type, L, y - 4, w, h);
    y += 12;
  }
  doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(...ink);
  doc.text(settings.shop_name || "Studio", L, y + 2);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...mid);
  const studioLines = [settings.address_label || settings.city, settings.contact_phone || settings.whatsapp, settings.contact_email,
    (settings.tax_number || "").trim() && `TRN ${settings.tax_number.trim()}`].filter(Boolean);
  studioLines.forEach((t, i) => doc.text(String(t), L, y + 8 + i * 4.5));

  // Invoice heading
  const issued = b.completed_at || new Date().toISOString();
  doc.setFont("helvetica", "bold").setFontSize(22).setTextColor(...ink);
  const trn = (settings.tax_number || "").trim();
  doc.text(trn ? "Tax Invoice" : "Invoice", R, 22, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...mid);
  doc.text(invoiceNumber(b), R, 29, { align: "right" });
  doc.text(fmtDate(issued), R, 34, { align: "right" });

  y = Math.max(y + 10 + studioLines.length * 4.5, 48);
  doc.setDrawColor(...line).setLineWidth(0.3).line(L, y, R, y);
  y += 9;

  // Customer and vehicle
  const col2 = L + 92;
  doc.setFontSize(8.5).setTextColor(...soft);
  doc.text("Billed to", L, y);
  doc.text("Vehicle", col2, y);
  doc.setFontSize(10.5).setTextColor(...ink);
  doc.text(b.customer_name || "—", L, y + 6);
  doc.text([b.vehicle_year, b.vehicle_make, b.vehicle_model].filter(Boolean).join(" ") || "—", col2, y + 6);
  doc.setFontSize(9.5).setTextColor(...mid);
  doc.text(b.customer_phone || "", L, y + 11.5);
  doc.text([b.vehicle_reg, b.vehicle_color].filter(Boolean).join(" · "), col2, y + 11.5);
  y += 25;

  // Line items
  doc.setFillColor(245, 245, 247).rect(L, y - 5, R - L, 8, "F");
  doc.setFontSize(8.5).setTextColor(...mid);
  doc.text("Description", L + 3, y);
  doc.text("Amount", R - 3, y, { align: "right" });
  y += 9;

  const total = Number(b.total_price) || 0;
  const name = pkgs?.length > 1 ? pkgs.map(packageName).join(" + ") : pkg ? packageName(pkg) : b.package_id;
  doc.setFontSize(10.5).setTextColor(...ink);
  doc.text(doc.splitTextToSize(name, 120), L + 3, y);
  doc.text(money(total, currency), R - 3, y, { align: "right" });
  y += 5.5;
  doc.setFontSize(9).setTextColor(...mid);
  const details = [];
  const cats = [...new Set((pkgs?.length ? pkgs : [pkg]).map((p) => p?.category).filter(Boolean))];
  if (cats.length) details.push(cats.join(", "));
  const nPanels = (b.panels || []).length;
  if (nPanels) {
    const labels = (b.panels || []).map((id) => panelLabel(panels.find((p) => p.id === id)) || id.replace(/_/g, " "));
    details.push(nPanels >= panels.length && panels.length ? "Full body, all panels" : `${nPanels} panels: ${labels.join(", ")}`);
  }
  if (pkg?.warranty) details.push(`Warranty: ${pkg.warranty}`);
  details.forEach((t) => {
    const wrapped = doc.splitTextToSize(t, 125);
    doc.text(wrapped, L + 3, y);
    y += wrapped.length * 4.3;
  });
  const extras = (b.addons || []).map((id) => addons.find((a) => a.id === id)?.name || id.replace(/_/g, " "));
  if (extras.length) {
    y += 2;
    doc.setFontSize(10).setTextColor(...ink);
    doc.text("Add-ons", L + 3, y);
    doc.setFontSize(9).setTextColor(...mid);
    doc.text("Included", R - 3, y, { align: "right" });
    y += 4.6;
    doc.text(doc.splitTextToSize(extras.join(", "), 125), L + 3, y);
    y += 5;
  }
  y += 4;
  doc.setDrawColor(...line).line(L, y, R, y);
  y += 8;

  // Totals
  const rate = vatRateFor(settings);
  const tx = R - 70;
  const row = (label, value, bold) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(bold ? 11.5 : 9.5).setTextColor(...(bold ? ink : mid));
    doc.text(label, tx, y);
    doc.text(value, R - 3, y, { align: "right" });
    y += bold ? 8 : 6;
  };
  if (rate) {
    const vat = Math.round((total * rate) / (100 + rate) * 100) / 100;
    row("Subtotal (excl. VAT)", money(total - vat, currency));
    row(`VAT ${rate}%`, money(vat, currency));
  }
  doc.setDrawColor(...line).line(tx, y - 3, R, y - 3);
  y += 2;
  row(rate ? `Total incl. VAT` : "Total", money(total, currency), true);

  // Payments received and balance
  if (payments.length) {
    y += 2;
    payments.forEach((p) => {
      const label = `${p.kind === "deposit" ? "Deposit" : p.kind === "refund" ? "Refund" : "Paid"} ${new Date(p.paid_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} (${p.method})`;
      row(label, `${p.kind === "refund" ? "" : "-"}${money(p.amount, currency)}`);
    });
    const paid = payments.reduce((s, p) => s + (p.kind === "refund" ? -p.amount : p.amount), 0);
    doc.setDrawColor(...line).line(tx, y - 3, R, y - 3);
    y += 2;
    row("Balance due", money(Math.max(0, total - paid), currency), true);
  }

  // Footer
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...soft);
  doc.text(`Thank you for choosing ${settings.shop_name || "us"}.`, L, 280);
  doc.text(invoiceNumber(b), R, 280, { align: "right" });

  return doc.output("blob");
}

const fileName = (b) => `${invoiceNumber(b)}-${String(b.vehicle_reg || "").replace(/\s+/g, "")}.pdf`;

export async function downloadInvoice(b, ctx) {
  const blob = await buildInvoicePdf(b, ctx);
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName(b) });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Phones: hand the PDF straight to WhatsApp (or any app) through the share sheet.
export const canShareFiles = () =>
  typeof navigator !== "undefined" && !!navigator.canShare &&
  navigator.canShare({ files: [new File([""], "x.pdf", { type: "application/pdf" })] });

export async function shareInvoice(b, ctx) {
  const blob = await buildInvoicePdf(b, ctx);
  const file = new File([blob], fileName(b), { type: "application/pdf" });
  try {
    await navigator.share({ files: [file], title: invoiceNumber(b) });
  } catch (e) {
    if (e?.name !== "AbortError") throw e;
  }
}
