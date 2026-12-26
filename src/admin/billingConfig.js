// billingConfig.js — Paddle settings for the "Your plan" checkout.
// The client-side token is public by design (Paddle.js runs in the browser).
// Server API keys never go here: they belong in Vercel environment variables.
// Fill in the two price IDs from Paddle (Catalog → Products → Prices).

export const PADDLE = {
  environment: "sandbox", // "production" once the live account is approved
  clientToken: import.meta.env.VITE_PADDLE_CLIENT_TOKEN || "test_343ecb307b1739121fb55f552d0",
  setupPriceId: import.meta.env.VITE_PADDLE_SETUP_PRICE_ID || "pri_01m9sjr2w3ft0mmgzm9j5xda4c",   // set-up, one-time ($409)
  monthlyPriceId: import.meta.env.VITE_PADDLE_MONTHLY_PRICE_ID || "pri_01m9sjsjkhn4y8kh1h0c68jxbd", // monthly: this sandbox price still charges $109, replace with the $99 one
};

// The one Detailr plan. Shown in admin (Your plan) and on the public /pricing page.
// Paddle bills in US dollars; AED is shown alongside at the pegged rate.
export const PLAN = {
  name: "Detailr Studio",
  setup: 409,
  monthly: 99,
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
export const usd = (n) => "$" + n.toLocaleString("en-US");
export const aedApprox = (n) => "about AED " + (Math.round((n * 3.6725) / 10) * 10).toLocaleString("en-US");

export const paddleReady = () => Boolean(PADDLE.clientToken && PADDLE.setupPriceId && PADDLE.monthlyPriceId);

let loading = null;
export function loadPaddle() {
  if (window.Paddle?.Checkout) return Promise.resolve(window.Paddle);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    s.async = true;
    s.onload = () => {
      const P = window.Paddle;
      if (PADDLE.environment === "sandbox") P.Environment.set("sandbox");
      P.Initialize({ token: PADDLE.clientToken });
      resolve(P);
    };
    s.onerror = () => { loading = null; reject(new Error("Couldn't load the payment page. Check your connection and try again.")); };
    document.head.appendChild(s);
  });
  return loading;
}
