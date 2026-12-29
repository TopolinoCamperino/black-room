import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = path => readFileSync(resolve(process.cwd(), path), 'utf8');
const pages = ['src/index.html', 'src/confirm-email.html', 'src/reset-password.html'];

describe('hardening renderer ed Electron', () => {
    it('applica una CSP senza script inline a tutte le pagine', () => {
        for (const page of pages) {
            const html = source(page);
            expect(html, page).toContain('http-equiv="Content-Security-Policy"');
            expect(html, page).toContain("script-src 'self'");
            expect(html, page).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
            expect(html, page).not.toMatch(/\son(?:click|error|load|input|change)=/i);
        }
    });

    it('non carica script, font o icone da CDN', () => {
        const html = pages.map(source).join('\n');
        expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic|cdnjs\.cloudflare|cdn\.jsdelivr/i);
        const appCss = source('src/styles/redesign/app.css');
        expect(appCss).toContain("@import './icons.css'");
        expect(appCss).not.toContain('css/all.min.css');
        expect(appCss).not.toContain('css/brands.min.css');
        expect(appCss).not.toContain('css/regular.min.css');
        const iconsCss = source('src/styles/redesign/icons.css');
        expect(iconsCss).toContain('@fortawesome/fontawesome-free/css/solid.min.css');
        expect(iconsCss).toContain('.fa-film');
        expect(iconsCss).toContain('.fa-spin');
        expect(source('src/styles/redesign/fonts.css')).toContain('@fontsource/fredoka');
        expect(source('src/js/features/feedback.js')).toContain("import('@emailjs/browser')");
    });

    it('isola il renderer e valida permessi, navigazione e mittenti IPC', () => {
        const main = source('electron-main.js');
        expect(main).toContain('nodeIntegration: false');
        expect(main).toContain('contextIsolation: true');
        expect(main).toContain('sandbox: true');
        expect(main).toContain('webSecurity: true');
        expect(main).toContain('setPermissionRequestHandler');
        expect(main).toContain('assertTrustedSender(event)');
        expect(main).toContain('validateExternalUrl(url)');
        expect(main).not.toContain("spawn('cmd'");
        expect(main).not.toContain("contents.on('new-window'");
    });

    it('sanifica i template legacy che incorporano dati remoti', () => {
        expect(source('src/js/utils/safe-dom.js')).toContain('DOMPurify.sanitize');
        for (const file of [
            'src/js/features/application-runtime.js',
            'src/js/features/friends.js',
            'src/js/features/home.js',
            'src/js/features/people.js'
        ]) expect(source(file), file).toContain('setSanitizedHtml');

        const directorCard = source('src/js/components/directorCard.js');
        expect(directorCard).toContain('renderFilmographyCards(moviesGrid,');
        expect(directorCard).not.toMatch(/\.innerHTML\s*=/);
        expect(source('src/js/features/filmography-cards.js')).toContain('renderMovieCards(grid, movies');
    });

    it('impacchetta in asar anche il modulo delle policy Electron', () => {
        const manifest = JSON.parse(source('package.json'));
        expect(manifest.build.asar).toBe(true);
        expect(manifest.build.files).toContain('electron-security.js');
    });
});
