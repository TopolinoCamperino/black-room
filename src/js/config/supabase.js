// Compatibility bridge while legacy modules move into src/app.
import {
    appEnvironment,
    loadSupabaseConfig
} from '../../app/config/runtime-config.ts';

export { appEnvironment, loadSupabaseConfig };

export const supabaseConfigReady = loadSupabaseConfig().catch((error) => {
    console.error('Impossibile caricare la configurazione Supabase:', error);
    return null;
});
