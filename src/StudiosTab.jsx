// StudiosTab.jsx — demo generator (staff only)
// Paste a studio's website → /api/studio-scan reads its name, logo, colours,
// font and WhatsApp → staff check it → saved as a row in studio_skins with the
// logo in the studio-assets bucket → share <site>/?studio=<slug>.

import { useEffect, useState } from "react";
import { Copy, ExternalLink, Loader2, Search, Trash2 } from "lucide-react";
import { supabase } from "./supabase";
import { toast } from "./fx";
import { KNOWN_FONTS, contrast } from "./theme";

const slugify = (s) =>
  String(s || "").toLowerCase().replace(/\.(ae|com|co|net|org|io)\b/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

function darken(hex, f = 0.72) {
  const n = parseInt(hex.slice(1), 16);
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f).toString(16).padStart(2, "0")).join("");
}

const EMPTY = { slug: "", shop_name: "", tagline: "", city: "", whatsapp: "", logo: "", accent: "#4f8cff", font: "Archivo", source_url: "" };
const inputCls = "w-full bg-black border border-white/15 text-white px-3 py-2.5 text-sm rounded-md focus:outline-none focus:border-white";
const linkFor = (slug) => `${window.location.origin}/?studio=${slug}`;

export default function StudiosTab() {
  const [url, setUrl] = useState("");
  const [scan, setScan] = useState(null);
  const [busy, setBusy] = useState("");
  const [draft, setDraft] = useState(EMPTY);
  const [list, setList] = useState([]);
  const [missing, setMissing] = useState(false);

  const load = async () => {
    const { data, error } = await supabase.from("studio_skins").select("*").order("updated_at", { ascending: false });
    if (error) { setMissing(/studio_skins/.test(error.message)); return; }
    setList(data || []);
  };
  useEffect(() => {
    let active = true;
    supabase.from("studio_skins").select("*").order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setMissing(/studio_skins/.test(error.message));
        else setList(data || []);
      });
    return () => { active = false; };
  }, []);

  const runScan = async () => {
    if (!url.trim()) return;
    setBusy("scan");
    setScan(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/studio-scan", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${session?.access_token || ""}` },
        body: JSON.stringify({ url }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Scan failed. On a local dev server the scan only works through `vercel dev`.");
      setScan(out);
      const font = out.fonts.find((f) => KNOWN_FONTS.includes(f)) || "Archivo";
      setDraft({
        slug: slugify(out.name || new URL(out.source_url).hostname.replace(/^www\./, "")),
        shop_name: out.name || "",
        tagline: "",
        city: "",
        whatsapp: out.whatsapp || "",
        logo: out.logos[0]?.dataUrl || "",
        accent: out.colors[0] || "#4f8cff",
        font,
        source_url: out.source_url,
      });
    } catch (e) {
      toast(e.message, "err");
    }
    setBusy("");
  };

  const save = async () => {
    const slug = slugify(draft.slug);
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) return toast("Use 2–40 lowercase letters, numbers or dashes for the link name", "err");
    if (!draft.shop_name.trim()) return toast("Enter the studio name", "err");
    setBusy("save");
    try {
      let logo_url = draft.logo && !draft.logo.startsWith("data:") ? draft.logo : "";
      if (draft.logo.startsWith("data:")) {
        const blob = await (await fetch(draft.logo)).blob();
        const ext = (blob.type.split("/")[1] || "png").replace("svg+xml", "svg").replace("x-icon", "ico").replace("vnd.microsoft.icon", "ico");
        const path = `skins/${slug}/logo-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("studio-assets").upload(path, blob, { contentType: blob.type, upsert: true });
        if (upErr) throw upErr;
        logo_url = supabase.storage.from("studio-assets").getPublicUrl(path).data.publicUrl;
      }
      const row = {
        slug,
        shop_name: draft.shop_name.trim(),
        tagline: draft.tagline.trim(),
        city: draft.city.trim(),
        whatsapp: draft.whatsapp.trim(),
        logo_url: logo_url || "",
        source_url: draft.source_url || "",
        theme: { accent: draft.accent, accent_strong: darken(draft.accent), bg: "#0b0d0f", surface: "#121518", font: draft.font, display_font: draft.font },
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("studio_skins").upsert(row);
      if (error) throw error;
      toast("Demo saved");
      setDraft((d) => ({ ...d, slug, logo: logo_url || "" }));
      load();
    } catch (e) {
      toast(e.message || "Couldn't save the demo", "err");
    }
    setBusy("");
  };

  const remove = async (slug) => {
    if (!window.confirm(`Delete the demo for ${slug}? Its link stops working.`)) return;
    const { error } = await supabase.from("studio_skins").delete().eq("slug", slug);
    if (error) toast(error.message, "err"); else { toast("Demo deleted"); load(); }
  };

  const copy = async (slug) => {
    await navigator.clipboard.writeText(linkFor(slug));
    toast("Link copied");
  };

  const lowContrast = contrast(draft.accent, "#0b0d0f") < 3;

  if (missing) {
    return (
      <div className="max-w-2xl border border-white/10 rounded-lg p-6 text-sm text-gray-300">
        Demo studios need the <code>studio_skins</code> table. Apply the migration
        <code> 20261213000300_studio_skins.sql</code> in Supabase, then reload.
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-10">
      <section>
        <h2 className="text-xl text-white font-semibold">Make a demo for a studio</h2>
        <p className="text-sm text-gray-400 mt-1 max-w-2xl">
          Paste the studio's website. We read its name, logo, colours and WhatsApp number, you check them, and you get a link
          that shows this booking site in their brand. Prices and services stay the demo catalogue.
        </p>
        <div className="mt-5 flex flex-col sm:flex-row gap-2 max-w-2xl">
          <label htmlFor="scan-url" className="sr-only">Studio website</label>
          <input id="scan-url" className={inputCls} placeholder="studio-website.com" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runScan()} />
          <button onClick={runScan} disabled={busy === "scan"} className="px-5 py-2.5 rounded-md bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
            {busy === "scan" ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Scan website
          </button>
        </div>
      </section>

      {(scan || draft.shop_name) && (
        <section className="grid lg:grid-cols-[1fr,320px] gap-8 items-start">
          <div className="grid sm:grid-cols-2 gap-4">
            <L label="Studio name"><input className={inputCls} value={draft.shop_name} onChange={(e) => setDraft({ ...draft, shop_name: e.target.value })} /></L>
            <L label="Link name"><input className={inputCls} value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: slugify(e.target.value) })} /></L>
            <L label="Tagline (optional)"><input className={inputCls} value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} placeholder={scan?.description?.slice(0, 60) || ""} /></L>
            <L label="City (optional)"><input className={inputCls} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></L>
            <L label="WhatsApp for this demo"><input className={inputCls} value={draft.whatsapp} onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })} placeholder="Studio's number, else yours is used" /></L>
            <L label="Font">
              <select className={inputCls} value={draft.font} onChange={(e) => setDraft({ ...draft, font: e.target.value })}>
                {KNOWN_FONTS.map((f) => <option key={f} value={f}>{f}{scan?.fonts?.includes(f) ? " (on their site)" : ""}</option>)}
              </select>
            </L>
            <div className="sm:col-span-2">
              <div className="text-xs text-gray-400 mb-2">Accent colour</div>
              <div className="flex flex-wrap items-center gap-2">
                {[...new Set([...(scan?.colors || []), draft.accent])].map((c) => (
                  <button key={c} onClick={() => setDraft({ ...draft, accent: c })} aria-pressed={draft.accent === c} aria-label={c}
                    className={`w-10 h-10 rounded-md border-2 ${draft.accent === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />
                ))}
                <input type="color" value={draft.accent} onChange={(e) => setDraft({ ...draft, accent: e.target.value })} className="w-10 h-10 bg-transparent" aria-label="Pick another colour" />
                <span className="text-xs text-gray-500 font-mono">{draft.accent}</span>
              </div>
              {lowContrast && <p className="text-xs text-amber-400 mt-2">This colour is dark on the black page. Pick a brighter one so buttons stand out.</p>}
            </div>
            {scan?.logos?.length > 0 && (
              <div className="sm:col-span-2">
                <div className="text-xs text-gray-400 mb-2">Logo</div>
                <div className="flex flex-wrap gap-2">
                  {scan.logos.map((l) => (
                    <button key={l.src} onClick={() => setDraft({ ...draft, logo: l.dataUrl })} aria-pressed={draft.logo === l.dataUrl}
                      className={`h-16 min-w-[64px] px-3 rounded-md bg-neutral-900 border-2 flex items-center justify-center ${draft.logo === l.dataUrl ? "border-white" : "border-white/10"}`}>
                      <img src={l.dataUrl} alt={l.kind} className="max-h-10 max-w-[140px] object-contain" />
                    </button>
                  ))}
                  <button onClick={() => setDraft({ ...draft, logo: "" })} aria-pressed={!draft.logo} className={`h-16 px-3 rounded-md border-2 text-xs text-gray-400 ${!draft.logo ? "border-white" : "border-white/10"}`}>Name only</button>
                </div>
              </div>
            )}
            <div className="sm:col-span-2 flex gap-2">
              <button onClick={save} disabled={busy === "save"} className="px-5 py-2.5 rounded-md bg-white text-black text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
                {busy === "save" && <Loader2 size={15} className="animate-spin" />} Save demo
              </button>
            </div>
          </div>

          {/* Live preview chip */}
          <div className="rounded-xl border border-white/10 p-5" style={{ background: "#0b0d0f", fontFamily: draft.font }}>
            <div className="h-10 flex items-center">
              {draft.logo ? <img src={draft.logo} alt="" className="max-h-9 max-w-[160px] object-contain" /> : <span className="text-white font-bold">{draft.shop_name}</span>}
            </div>
            <div className="mt-6 text-3xl font-bold text-white tracking-tight leading-none">{draft.shop_name || "Studio"}</div>
            {draft.tagline && <div className="mt-2 text-gray-300">{draft.tagline}</div>}
            <div className="mt-5 inline-flex px-5 h-11 items-center rounded-full font-semibold" style={{ background: draft.accent, color: contrast(draft.accent, "#000") >= contrast(draft.accent, "#fff") ? "#06080a" : "#fff" }}>
              Book a session
            </div>
          </div>
        </section>
      )}

      <section>
        <h2 className="text-lg text-white font-semibold">Saved demos</h2>
        {list.length === 0 ? (
          <p className="text-sm text-gray-500 mt-2">None yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/10 border border-white/10 rounded-lg">
            {list.map((s) => (
              <li key={s.slug} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="w-4 h-4 rounded-full shrink-0" style={{ background: s.theme?.accent || "#888" }} />
                {s.logo_url ? <img src={s.logo_url} alt="" className="h-6 max-w-[90px] object-contain" /> : null}
                <span className="text-white text-sm">{s.shop_name}</span>
                <code className="text-xs text-gray-500">?studio={s.slug}</code>
                <span className="ml-auto flex gap-1">
                  <IconBtn label="Copy link" onClick={() => copy(s.slug)}><Copy size={15} /></IconBtn>
                  <a href={linkFor(s.slug)} target="_blank" rel="noopener noreferrer" className="p-2.5 text-gray-400 hover:text-white" aria-label="Open demo"><ExternalLink size={15} /></a>
                  <IconBtn label="Edit" onClick={() => setDraft({ slug: s.slug, shop_name: s.shop_name, tagline: s.tagline || "", city: s.city || "", whatsapp: s.whatsapp || "", logo: s.logo_url || "", accent: s.theme?.accent || "#4f8cff", font: s.theme?.font || "Archivo", source_url: s.source_url || "" })}>
                    <span className="text-xs">Edit</span>
                  </IconBtn>
                  <IconBtn label="Delete" onClick={() => remove(s.slug)}><Trash2 size={15} /></IconBtn>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const L = ({ label, children }) => (
  <label className="block">
    <span className="block text-xs text-gray-400 mb-1.5">{label}</span>
    {children}
  </label>
);
const IconBtn = ({ label, onClick, children }) => (
  <button onClick={onClick} aria-label={label} className="p-2.5 text-gray-400 hover:text-white">{children}</button>
);
