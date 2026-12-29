import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

const fromProjectRoot = (path: string) =>
    fileURLToPath(new URL(path, import.meta.url));
export default defineConfig(({ mode }) => {
    const projectRoot = fromProjectRoot('./');
    const env = loadEnv(mode, projectRoot, '');
    const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || '';
    const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '';

    return ({
    root: fromProjectRoot('./src'),
    base: './',
    publicDir: fromProjectRoot('./public'),
    plugins: [vue()],
    define: {
        __SUPABASE_URL__: JSON.stringify(supabaseUrl),
        __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey)
    },
    server: {
        host: '127.0.0.1',
        port: 5173,
        strictPort: true
    },
    build: {
        cssTarget: ['chrome128', 'edge128', 'firefox128', 'safari18'],
        outDir: fromProjectRoot('./renderer-dist'),
        emptyOutDir: true,
        sourcemap: false,
        rollupOptions: {
            input: {
                app: fromProjectRoot('./src/index.html'),
                confirmEmail: fromProjectRoot('./src/confirm-email.html'),
                resetPassword: fromProjectRoot('./src/reset-password.html')
            },
            output: {
                manualChunks(id) {
                    if (/\/node_modules\/(?:vue|@vue|pinia)\//.test(id)) return 'vue-vendor';
                    return undefined;
                }
            }
        }
    }
    });
});
