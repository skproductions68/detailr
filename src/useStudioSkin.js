// useStudioSkin.js
// Reads ?studio=<slug> and loads that demo skin through get_studio_skin().
// The slug is remembered for the browser session so the skin survives
// moving between screens. ?studio=off clears it. If the skin doesn't exist
// (or the database doesn't have skins yet) the base studio is shown.

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

const KEY = "detailr:studio";

function currentSlug() {
  const q = new URLSearchParams(window.location.search).get("studio");
  if (q !== null) {
    const slug = q.trim().toLowerCase();
    if (!slug || slug === "off") { sessionStorage.removeItem(KEY); return ""; }
    sessionStorage.setItem(KEY, slug);
    return slug;
  }
  return sessionStorage.getItem(KEY) || "";
}

export function useStudioSkin() {
  const [slug] = useState(currentSlug);
  const [state, setState] = useState({ data: null, loading: !!slug });

  useEffect(() => {
    if (!slug) return;
    let active = true;
    supabase.rpc("get_studio_skin", { p_slug: slug }).then(({ data, error }) => {
      if (!active) return;
      if (error || !data) sessionStorage.removeItem(KEY);
      setState({ data: error ? null : data || null, loading: false });
    });
    return () => { active = false; };
  }, [slug]);

  return { slug, ...state };
}
