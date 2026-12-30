// Supabase project configuration.
// The URL and publishable/anon key are intended for browser use; RLS protects all data.
// NEVER put a service_role key in this file or in any frontend code.
export const APP_CONFIG = {
  supabaseUrl: 'https://YOUR_PROJECT_REF.supabase.co',
  supabaseAnonKey: 'YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY',
  appName: 'Secret Education Finance & Management',
  pageSize: 25,
  defaultCurrency: 'NPR'
};

export function isConfigured() {
  return APP_CONFIG.supabaseUrl.startsWith('https://') &&
    !APP_CONFIG.supabaseUrl.includes('YOUR_PROJECT_REF') &&
    APP_CONFIG.supabaseAnonKey.length > 20 &&
    !APP_CONFIG.supabaseAnonKey.includes('YOUR_SUPABASE');
}
