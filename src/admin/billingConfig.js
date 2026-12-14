// billingConfig.js — Paddle settings for the "Your plan" checkout.
// The client-side token is public by design (Paddle.js runs in the browser).
// Server API keys never go here: they belong in Vercel environment variables.
// Fill in the two price IDs from Paddle (Catalog → Products → Prices).

export const PADDLE = {
  environment: "sandbox", // "production" once the live account is approved
  clientToken: import.meta.env.VITE_PADDLE_CLIENT_TOKEN || "test_343ecb307b1739121fb55f552d0",
  setupPriceId: import.meta.env.VITE_PADDLE_SETUP_PRICE_ID || "pri_01m9sjr2w3ft0mmgzm9j5xda4c",   // set-up, one-time ($409)
  monthlyPriceId: import.meta.env.VITE_PADDLE_MONTHLY_PRICE_ID || "pri_01m9sjsjkhn4y8kh1h0c68jxbd", // monthly ($109)
};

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
