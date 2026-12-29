import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { I18n } from '../src/js/utils/i18n.js';
import itTranslations from '../src/js/translations/it.js';
import enTranslations from '../src/js/translations/en.js';

function translationKeys(value, prefix = '') {
    return Object.entries(value).flatMap(([key, entry]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        return entry && typeof entry === 'object'
            ? translationKeys(entry, path)
            : [path];
    });
}

function sourceFiles(directory) {
    return readdirSync(directory).flatMap(name => {
        const path = resolve(directory, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        if (path.endsWith('i18n-bundle.js') || path.includes(`${resolve(process.cwd(), 'src/js/translations')}`)) return [];
        return /\.(?:html|js|ts|vue)$/.test(name) ? [path] : [];
    });
}

describe('contratto delle traduzioni attive', () => {
    it.each(['it', 'en'])('notifica i listener dopo il caricamento asincrono iniziale (%s)', async language => {
        const storedLanguage = localStorage.getItem('movietracker_language');
        localStorage.setItem('movietracker_language', language);
        const i18n = new I18n();
        const listener = vi.fn(() => {
            expect(i18n.t('search.placeholder')).toBe(
                (language === 'it' ? itTranslations : enTranslations).search.placeholder
            );
            expect(document.documentElement.lang).toBe(language);
        });
        i18n.addListener(listener);
        expect(listener).not.toHaveBeenCalled();

        await i18n.init();

        expect(listener).toHaveBeenCalledExactlyOnceWith(language);
        expect(document.documentElement.lang).toBe(language);
        expect(i18n.t('search.placeholder')).toBe(
            (language === 'it' ? itTranslations : enTranslations).search.placeholder
        );
        i18n.removeListener(listener);
        if (storedLanguage === null) localStorage.removeItem('movietracker_language');
        else localStorage.setItem('movietracker_language', storedLanguage);
    });

    it('notifica la lingua rilevata dal browser dopo il caricamento iniziale', async () => {
        const storedLanguage = localStorage.getItem('movietracker_language');
        localStorage.removeItem('movietracker_language');
        const browserLanguage = vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
        const i18n = new I18n();
        const listener = vi.fn();
        i18n.addListener(listener);
        expect(i18n.getCurrentLanguage()).toBe('it');

        await i18n.init();

        expect(listener).toHaveBeenCalledExactlyOnceWith('en');
        expect(document.documentElement.lang).toBe('en');
        expect(localStorage.getItem('movietracker_language')).toBe('en');
        i18n.removeListener(listener);
        browserLanguage.mockRestore();
        if (storedLanguage === null) localStorage.removeItem('movietracker_language');
        else localStorage.setItem('movietracker_language', storedLanguage);
    });

    it('mantiene la stessa struttura in italiano e inglese', () => {
        expect(translationKeys(itTranslations).sort()).toEqual(translationKeys(enTranslations).sort());
    });

    it('copre tutte le chiavi data-i18n della shell statica', () => {
        const index = readFileSync(resolve(process.cwd(), 'src/index.html'), 'utf8');
        const dataKeys = [...index.matchAll(/data-i18n="([^"]+)"/g)].map(match => match[1]);
        const activeKeys = new Set(translationKeys(itTranslations));
        const missing = [...new Set(dataKeys.filter(key => !activeKeys.has(key)))].sort();

        expect(missing).toEqual([]);
    });

    it('copre tutte le chiavi letterali usate dal renderer', () => {
        const usedKeys = sourceFiles(resolve(process.cwd(), 'src')).flatMap(path => {
            const source = readFileSync(path, 'utf8');
            const calls = [...source.matchAll(/(?:\btranslate|\.t)\(\s*['"]([^'"]+)['"]/g)]
                .map(match => match[1]);
            const attributes = [...source.matchAll(/data-i18n="([^"]+)"/g)]
                .map(match => match[1]);
            return [...calls, ...attributes];
        });
        const activeKeys = new Set(translationKeys(itTranslations));
        const missing = [...new Set(usedKeys.filter(key => !activeKeys.has(key)))].sort();

        expect(missing).toEqual([]);
    });

    it('non modifica nodi posseduti da Vue', () => {
        document.body.innerHTML = `
            <div data-v-app>
                <button data-i18n="buttons.cancel" data-i18n-title="viewRating.close"
                    title="Titolo Vue">Testo Vue</button>
            </div>
            <button id="legacy" data-i18n="buttons.cancel">Testo legacy</button>
        `;
        const i18n = new I18n();
        i18n.translations = { it: itTranslations, en: enTranslations };
        i18n.currentLanguage = 'it';

        i18n.updateButtons();
        i18n.updateStaticElements();

        expect(document.querySelector('[data-v-app] button').textContent).toBe('Testo Vue');
        expect(document.querySelector('[data-v-app] button').title).toBe('Titolo Vue');
        expect(document.getElementById('legacy').textContent).toBe('Annulla');
    });

    it('interpolates zero and preserves placeholders without parameters', () => {
        const i18n = new I18n();
        i18n.translations = { it: itTranslations, en: enTranslations };
        i18n.currentLanguage = 'it';

        expect(i18n.t('counts.films', { count: 0 })).toBe('0 film');
        expect(i18n.interpolate('{{missing}} film', {})).toBe('{{missing}} film');
    });
});
