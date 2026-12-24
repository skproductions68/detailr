import { createClient } from '@supabase/supabase-js';
import { createDemoClient, isDemoAdmin } from './demoClient.js';

export const SUPABASE_URL      = 'https://schuwlnuwaahmzauxayz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_AjUFc3GPqcOUwgW8m466cw_vKdF6cUt';

const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// /admin?demo runs the admin on sample jobs held in the browser only.
export const DEMO_ADMIN = isDemoAdmin();
export const supabase = DEMO_ADMIN ? createDemoClient(client) : client;
