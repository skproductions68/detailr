// useShopData.js
// Loads the shop's public config (packages, add-ons, vehicles, panels,
// stages, settings) and keeps it fresh via Supabase realtime.
// Bookings are customer data: they are only loaded when `staff` is true,
// and the database refuses them to anyone who isn't staff anyway.

import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabase";

const DEFAULT_SETTINGS = {
  id: 1,
  shop_name: "Detailr Studio",
  tagline: "Paint Protection Film",
  city: "",
  contact_phone: "",
  contact_email: "",
  currency: "AED",
  bay_limit: 6,
  size_multipliers: { Hatch: 1.0, Sedan: 1.0, Mid: 1.2, Large: 1.4 },
};

const CONFIG_TABLES = ["packages", "addons", "vehicles", "panels", "stages", "shop_settings"];

export function useShopData({ staff = false } = {}) {
  const [state, setState] = useState({
    packages: [],
    addons: [],
    vehicles: [],
    panels: [],
    stages: [],
    bookings: [],
    settings: DEFAULT_SETTINGS,
    loading: true,
    error: null,
  });

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      const [pkgs, ads, vhs, pns, stgs, set] = await Promise.all([
        supabase.from("packages").select("*").order("sort_order"),
        supabase.from("addons").select("*").order("sort_order"),
        supabase.from("vehicles").select("*").order("make").order("model"),
        supabase.from("panels").select("*").order("sort_order"),
        supabase.from("stages").select("*").order("sort_order"),
        supabase.from("shop_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      if (!mountedRef.current) return;
      setState((s) => ({
        ...s,
        packages: pkgs.data || [],
        addons: ads.data || [],
        vehicles: vhs.data || [],
        panels: pns.data || [],
        stages: stgs.data || [],
        settings: set.data || DEFAULT_SETTINGS,
        loading: false,
        error: pkgs.error || ads.error || vhs.error || pns.error || stgs.error || set.error || null,
      }));
    } catch (e) {
      if (!mountedRef.current) return;
      setState((s) => ({ ...s, loading: false, error: e }));
    }
  }, []);

  const loadBookings = useCallback(async () => {
    if (!staff) {
      setState((s) => ({ ...s, bookings: [] }));
      return;
    }
    const { data, error } = await supabase
      .from("bookings")
      .select("*")
      .order("created_at", { ascending: false });
    if (!mountedRef.current) return;
    setState((s) => ({ ...s, bookings: data || [], error: error || s.error }));
  }, [staff]);

  useEffect(() => {
    loadConfig();
    const ch = supabase.channel("detailr-config");
    CONFIG_TABLES.forEach((t) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: t }, () => loadConfig())
    );
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadConfig]);

  useEffect(() => {
    loadBookings();
    if (!staff) return;
    const ch = supabase
      .channel("detailr-bookings")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => loadBookings())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadBookings, staff]);

  const refresh = useCallback(() => Promise.all([loadConfig(), loadBookings()]), [loadConfig, loadBookings]);

  return { ...state, refresh };
}
