import { APP_CONFIG, isConfigured } from './config.js';

let client = null;
export function getSupabase() {
  if (!isConfigured()) return null;
  if (!window.supabase?.createClient) throw new Error('Supabase JavaScript client did not load. Check your internet connection.');
  if (!client) client = window.supabase.createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return client;
}
export { isConfigured };
