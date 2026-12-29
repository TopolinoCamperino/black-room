// Supabase client wrapper - redirects to custom implementation only
// Removed official client dependencies

import { SupabaseElectronClient } from './supabase-electron.js';

export function createSupabaseClient() {

    
    if (!window.supabaseConfig) {

        return null;
    }
    

    return new SupabaseElectronClient(window.supabaseConfig);
}

// Backward compatibility - deprecated, use authManager instead
export function getSupabaseClient() {

    return createSupabaseClient();
}

