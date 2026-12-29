import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectFile = (path) =>
    readFileSync(resolve(process.cwd(), path), 'utf8');

const packageJson = JSON.parse(projectFile('package.json'));
const indexHtml = projectFile('src/index.html');
const electronSource = projectFile('electron-main.js');
const runtimeConfig = projectFile('src/app/config/runtime-config.ts');
const viteConfig = projectFile('vite.config.mts');
const bootstrap = projectFile('src/app/bootstrap.ts');
const lazyFeatures = projectFile('src/app/features/lazy-features.ts');
const legacyApp = projectFile('src/js/app.js');
const legacyI18n = projectFile('src/js/utils/i18n.js');
const bundledI18n = projectFile('src/js/utils/i18n-bundle.js');
const shellHeader = projectFile('src/app/features/shell/ShellHeader.vue');
const movieActions = projectFile('src/js/features/movie-actions.js');
const rendererVerifier = projectFile('scripts/verify-renderer-build.mjs');
const packageVerifier = projectFile('scripts/verify-packaged-app.mjs');

describe('contratto tooling fase 3', () => {
    it('usa Vite per sviluppo e build e TypeScript per il type-check', () => {
        expect(packageJson.scripts['dev:renderer']).toContain('vite');
        expect(packageJson.scripts['build:renderer']).toContain('vite build');
        expect(packageJson.scripts.typecheck).toBe('tsc --noEmit');
    });

    it('mantiene app.js dietro un bootstrap TypeScript compatibile', () => {
        expect(indexHtml).toContain('src="/app/bootstrap.ts" type="module"');
        expect(projectFile('src/app/bootstrap.ts')).toContain("../js/app.js");
        expect(bootstrap).toContain("import('../js/utils/effects.js')");
        expect(bootstrap).toContain("import('../js/utils/celebrations.js')");
        expect(bootstrap).not.toContain("import '../js/utils/i18n-bundle.js'");
    });

    it('carica direttamente il renderer Vite compilato in produzione', () => {
        expect(electronSource).toContain("path.join(this.rendererRoot(), 'index.html')");
        expect(electronSource).toContain('loadFile(rendererPath)');
        expect(electronSource).not.toContain('startServer');
        expect(packageJson.build.files).toContain('renderer-dist/**/*');
        expect(packageJson.build.files).not.toContain('src/**/*');
        expect(packageJson.build.electronLanguages).toEqual(['it', 'en-US']);
        expect(packageJson.build.files).not.toContain('node_modules/**/*');
        expect(viteConfig).toContain('sourcemap: false');
    });

    it('protegge i budget prestazionali del renderer e del pacchetto', () => {
        expect(rendererVerifier).toContain('rendererBytes: 2_200_000');
        expect(rendererVerifier).toContain('appBundleBytes: 260_000');
        expect(rendererVerifier).toContain('stylesheetBytes: 180_000');
        expect(rendererVerifier).toContain("['effects', 'celebrations']");
        expect(packageVerifier).toContain('MAX_ASAR_BYTES = 2_600_000');
    });

    it('conserva i contratti Electron per protocollo e deep link', () => {
        expect(electronSource).toContain("setAsDefaultProtocolClient('watchtracker'");
        expect(electronSource).toContain("webContents.send('auth-confirmed'");
        expect(electronSource).toContain("webContents.send('reset-password-received'");
    });

    it('carica la configurazione pubblica da Electron o dalla build Vite', () => {
        expect(runtimeConfig).toContain('getSupabaseConfig');
        expect(runtimeConfig).toContain('__SUPABASE_URL__');
        expect(runtimeConfig).not.toContain('/api/config/supabase');
        expect(viteConfig).not.toContain('proxy:');
        expect(viteConfig).not.toContain('localhost:3000');
        expect(electronSource).not.toContain('serverPort');
    });

    it('monta Vue in modo incrementale sulla feature Statistiche', () => {
        expect(viteConfig).toContain("from '@vitejs/plugin-vue'");
        expect(viteConfig).toContain('plugins: [vue()]');
        expect(indexHtml).toContain('id="statistics-vue-root"');
        expect(lazyFeatures).toContain("import('./statistics/mount-statistics')");
        expect(packageJson.devDependencies.vue).toBeDefined();
        expect(packageJson.devDependencies.pinia).toBeDefined();
        expect(legacyApp).toContain('await statistics.load()');
        expect(legacyApp).not.toContain('calculateDirectorsStats');
        expect(legacyApp).not.toContain('renderTopYearMovies');
        expect(legacyI18n).toContain("emptyState.closest('[data-v-app]')");
        expect(bundledI18n).toContain("emptyState.closest('[data-v-app]')");
    });

    it('migra CineClub a Vue senza ripristinare i controller legacy', () => {
        expect(indexHtml).toContain('id="cineclub-vue-root"');
        expect(lazyFeatures).toContain("import('./cineclub/mount-cineclub')");
        expect(legacyApp).toContain('window.cineclubFeature');
        expect(legacyApp).not.toContain('CineClubDashboard');
        expect(legacyApp).not.toContain("from './cineclub/");
        expect(projectFile('src/app/features/cineclub/mount-cineclub.ts')).toContain('appDataLayer.cineClub');
    });

    it('migra card e dettaglio film a Vue mantenendo bridge e selettori pubblici', () => {
        expect(indexHtml).toContain('id="movie-detail-vue-root"');
        expect(movieActions).toContain('renderMovieCards');
        expect(legacyApp).toContain('MovieDetailController');
        expect(legacyApp).not.toContain("from './components/movieCard.js'");
        expect(legacyApp).not.toContain("from './components/movieDetail.js'");
        expect(projectFile('src/app/features/movies/MovieCard.vue')).toContain('data-action="watched"');
        expect(projectFile('src/app/features/movies/MovieDetail.vue')).toContain('id="modal-title"');
        expect(existsSync(resolve(process.cwd(), 'src/js/components/movieCard.js'))).toBe(false);
        expect(existsSync(resolve(process.cwd(), 'src/js/components/movieDetail.js'))).toBe(false);
    });

    it('migra Da Vedere e Film Visti a Vue lasciando Supabase come fonte autorevole', () => {
        expect(indexHtml).toContain('id="watchlist-vue-root"');
        expect(indexHtml).toContain('id="watched-vue-root"');
        expect(lazyFeatures).toContain("import('./personal-lists/mount-personal-movie-lists')");
        expect(legacyApp).toContain("personalLists.load('watchlist')");
        expect(legacyApp).toContain("personalLists.load('watched')");
        expect(legacyApp).not.toContain('setupViewToggle');
        expect(legacyApp).not.toContain('setupListSearch');
        expect(legacyApp).not.toContain('filterMovieList');
        expect(legacyApp).not.toContain('handleMovieRemovalWithConfirmation');
        expect(projectFile('src/app/features/personal-lists/mount-personal-movie-lists.ts'))
            .toContain('appDataLayer.movies.list(type)');
        expect(projectFile('src/app/features/personal-lists/PersonalMovieListPage.vue'))
            .toContain(':id="`${listType}-movies`"');
    });

    it('migra autenticazione e profilo a Vue senza controller DOM legacy', () => {
        expect(indexHtml).toContain('id="auth-gate" class="auth-gate"');
        expect(shellHeader).toContain('id="auth-menu-vue-root"');
        expect(indexHtml).toContain('id="profile-vue-root"');
        expect(bootstrap).toContain('mountAuthFeature');
        expect(legacyApp).toContain('window.authFeature?.loadProfile()');
        expect(legacyApp).not.toContain('AuthComponent');
        expect(legacyApp).not.toContain('AuthGate');
        expect(projectFile('src/app/features/auth/mount-auth.ts')).toContain('appDataLayer.profile');
        expect(existsSync(resolve(process.cwd(), 'src/js/components/auth.js'))).toBe(false);
        expect(existsSync(resolve(process.cwd(), 'src/js/components/authGate.js'))).toBe(false);
    });

    it('migra navigazione, ricerca e lingua nella shell Vue', () => {
        expect(projectFile('src/app/features/auth/AuthMenu.vue')).toContain('id="shell-sidebar-vue-root"');
        expect(indexHtml).toContain('id="shell-header-vue-root"');
        expect(bootstrap).toContain('mountShellFeature');
        expect(legacyApp).not.toContain('setupNavigation()');
        expect(legacyApp).not.toContain('setupLanguageSwitcher()');
        expect(legacyApp).not.toContain("from './components/search.js'");
        expect(legacyApp).not.toContain("from './components/sidebar.js'");
        expect(existsSync(resolve(process.cwd(), 'src/js/components/search.js'))).toBe(false);
        expect(existsSync(resolve(process.cwd(), 'src/js/components/sidebar.js'))).toBe(false);
    });

    it('riduce app.js a coordinatore e separa i flussi legacy per dominio', () => {
        expect(legacyApp.split(/\r?\n/).length).toBeLessThan(450);
        expect(legacyApp).toContain("from './features/application-runtime.js'");
        for (const feature of ['feedback', 'friends', 'home', 'movie-actions', 'people']) {
            expect(legacyApp).toContain(`import('./features/${feature}.js')`);
            expect(existsSync(resolve(process.cwd(), `src/js/features/${feature}.js`))).toBe(true);
        }
        expect(legacyApp).not.toContain('innerHTML =');
        expect(movieActions).toContain('handlePersonalMovieListAction');
        expect(projectFile('src/js/features/friends.js')).toContain('loadFriendlistData');
        expect(projectFile('src/js/features/home.js')).toContain('loadHomeTabContent');
        expect(projectFile('src/js/features/people.js')).toContain('showPersonDetail');
    });
});
