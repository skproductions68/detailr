// legalPaths.js — which paths show Detailr's own pricing and legal pages.
const LEGAL_PATHS = {
  "/pricing": "pricing",
  "/terms": "terms",
  "/privacy": "privacy",
  "/refunds": "refunds",
  "/refund": "refunds",
};
export const legalPage = () => LEGAL_PATHS[window.location.pathname.replace(/\/+$/, "") || "/"] || null;
