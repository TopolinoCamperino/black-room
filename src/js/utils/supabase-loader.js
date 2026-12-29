// Supabase loader - redirects to custom implementation only
// Removed official client loading dependencies

import { SupabaseElectronClient } from './supabase-electron.js';

export async function loadSupabaseClient() {
    
    
    // Wait for config to be available
    if (!window.supabaseConfig) {

        await new Promise((resolve) => {
            const checkConfig = () => {
                if (window.supabaseConfig) {
                    resolve();
                } else {
                    setTimeout(checkConfig, 100);
                }
            };
            checkConfig();
        });
    }
    
    
    const client = new SupabaseElectronClient(window.supabaseConfig);
    
    // Make globally available for backward compatibility
    window.supabaseClient = client;
    
    return client;
}

// Backward compatibility
export function getSupabaseClient() {

    return window.supabaseClient || null;
}

