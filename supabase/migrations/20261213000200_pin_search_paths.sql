-- Pin search_path on helper functions (Supabase advisor 0011).
alter function public.clean_plate(text)                              set search_path = public;
alter function public.digits_last4(text)                             set search_path = public;
alter function public.package_price(public.packages, text, jsonb)    set search_path = public;
alter function public.stamp_completed()                              set search_path = public;
