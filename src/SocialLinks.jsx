// SocialLinks.jsx — a studio's social profiles as icon links.
// The icon and label come from the link's domain; unknown sites get a globe.

import { siInstagram, siFacebook, siTiktok, siYoutube, siReddit, siWhatsapp, siX, siSnapchat, siGooglemaps, siThreads, siPinterest } from "simple-icons";
import { Globe } from "lucide-react";

// LinkedIn isn't in simple-icons; this is its plain "in" mark.
const LINKEDIN = { title: "LinkedIn", path: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4V21H3zM9.5 9.75h3.8v1.6h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5c0-1.2-.02-2.73-1.66-2.73-1.67 0-1.93 1.3-1.93 2.64V21h-4z" };

const SITES = [
  [/instagram\.com/, siInstagram],
  [/facebook\.com|fb\.com/, siFacebook],
  [/tiktok\.com/, siTiktok],
  [/youtube\.com|youtu\.be/, siYoutube],
  [/linkedin\.com/, LINKEDIN],
  [/reddit\.com/, siReddit],
  [/wa\.me|whatsapp\.com/, siWhatsapp],
  [/(^|\.)x\.com|twitter\.com/, { ...siX, title: "X" }],
  [/snapchat\.com/, siSnapchat],
  [/threads\.(net|com)/, siThreads],
  [/pinterest\./, siPinterest],
  [/maps\.app\.goo\.gl|google\.[a-z.]+\/maps|g\.page/, { ...siGooglemaps, title: "Google Maps" }],
];

function siteOf(url) {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
  const hit = SITES.find(([re]) => re.test(host + new URL(url).pathname));
  return hit ? hit[1] : { title: host, path: null };
}

export default function SocialLinks({ links, shopName }) {
  const items = (Array.isArray(links) ? links : [])
    .filter((u) => typeof u === "string" && /^https:\/\//.test(u))
    .map((url) => ({ url, site: siteOf(url) }))
    .filter((x) => x.site);
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap items-center gap-1 -ml-3" aria-label={`${shopName || "Studio"} on social media`}>
      {items.map(({ url, site }) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full text-[color:var(--ink-2)] hover:text-white focus-visible:text-white transition-colors"
            aria-label={site.title}
            title={site.title}
          >
            {site.path
              ? <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d={site.path} /></svg>
              : <Globe size={18} aria-hidden="true" />}
          </a>
        </li>
      ))}
    </ul>
  );
}
