import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
    identifyYouTubeEmbedRequest,
    isAllowedRendererUrl,
    normalizeRendererUrl,
    sanitizeDeepLinkParams,
    validateExternalUrl
} = require('../electron-security.js');

describe('confini di sicurezza Electron', () => {
    it('accetta soltanto il server Vite locale esplicito', () => {
        expect(normalizeRendererUrl('http://127.0.0.1:5173/')).toBe('http://127.0.0.1:5173');
        expect(normalizeRendererUrl('https://attacker.test/')).toBeNull();
        expect(normalizeRendererUrl('http://localhost:5173/')).toBeNull();
        expect(normalizeRendererUrl('http://127.0.0.1:5173/path')).toBeNull();
    });

    it('impedisce navigazioni file fuori da renderer-dist', () => {
        const root = resolve(process.cwd(), 'renderer-dist');
        expect(isAllowedRendererUrl(pathToFileURL(resolve(root, 'index.html')).href, {
            rendererUrl: null,
            rendererRoot: root
        })).toBe(true);
        expect(isAllowedRendererUrl(pathToFileURL(resolve(root, '..', 'package.json')).href, {
            rendererUrl: null,
            rendererRoot: root
        })).toBe(false);
    });

    it('usa una allowlist per URL esterni e mailto', () => {
        expect(validateExternalUrl('https://www.youtube.com/watch?v=abc')).toContain('youtube.com');
        expect(validateExternalUrl('mailto:test@example.com?subject=Bug')).toContain('mailto:');
        expect(validateExternalUrl('https://attacker.test/')).toBeNull();
        expect(validateExternalUrl('file:///C:/Windows/System32/calc.exe')).toBeNull();
    });

    it('identifica soltanto gli embed YouTube eseguiti dal renderer locale', () => {
        const headers = identifyYouTubeEmbedRequest('https://www.youtube.com/embed/abc', {
            Referer: 'file:///renderer-dist/index.html',
            Accept: 'text/html'
        }, 'subFrame');
        expect(headers).toMatchObject({
            Referer: 'https://blackroom.local/',
            Accept: 'text/html'
        });

        const untouched = { Accept: 'application/json' };
        expect(identifyYouTubeEmbedRequest('https://api.example.test/data', untouched)).toBe(untouched);
        expect(identifyYouTubeEmbedRequest(
            'https://www.youtube.com/youtubei/v1/player',
            untouched,
            'xhr'
        )).toBe(untouched);
        expect(identifyYouTubeEmbedRequest(
            'https://www.youtube.com/embed/abc',
            untouched,
            'script'
        )).toBe(untouched);
    });

    it('inoltra soltanto parametri deep link previsti e limitati', () => {
        expect(sanitizeDeepLinkParams({
            access_token: 'token',
            refresh_token: 'refresh',
            injected: '<script>',
            error_description: 'x'.repeat(1_001)
        })).toEqual({ access_token: 'token', refresh_token: 'refresh' });
    });
});
