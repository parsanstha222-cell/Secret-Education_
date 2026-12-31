// Supabase project configuration.
// The URL and publishable/anon key are intended for browser use; RLS protects all data.
// NEVER put a service_role key in this file or in any frontend code.
export const APP_CONFIG = {
  supabaseUrl: 'https://yawrffamsiarahpigpuf.supabase.co',
  supabaseAnonKey: 'sb_publishable_U6xFFUPV9vto6yPuOzrr7Q_VMknzMX0',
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
