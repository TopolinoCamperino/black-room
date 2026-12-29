import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../src/js/translations/en.js';
import italian from '../src/js/translations/it.js';

type Dictionary = Record<string, unknown>;

function flatten(value: Dictionary, prefix = ''): string[] {
    return Object.entries(value).flatMap(([key, entry]) => entry && typeof entry === 'object'
        ? flatten(entry as Dictionary, `${prefix}${key}.`)
        : [`${prefix}${key}`]);
}

function sources(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return entry.name === 'translations' ? [] : sources(path);
        return /\.(vue|ts|js|html)$/.test(entry.name) ? [path] : [];
    });
}

describe('testi tradotti', () => {
    const keys = { it: new Set(flatten(italian as Dictionary)), en: new Set(flatten(en as Dictionary)) };

    it('ha le stesse chiavi in italiano e in inglese', () => {
        expect([...keys.it].filter(key => !keys.en.has(key))).toEqual([]);
        expect([...keys.en].filter(key => !keys.it.has(key))).toEqual([]);
    });

    it('definisce ogni chiave scritta per esteso nel codice', () => {
        const missing = new Set<string>();
        for (const path of sources(resolve('src'))) {
            const text = readFileSync(path, 'utf8');
            const uses = text.matchAll(/(?:\bt|\btranslate|\btranslated)\??\.?\(\s*'([a-zA-Z0-9]+(?:\.[\w-]+)+)'\s*[,)]|data-i18n(?:-\w+)?="([^"]+)"/g);
            for (const match of uses) {
                const key = match[1] ?? match[2];
                // I componenti del CineClub aggiungono da soli il prefisso "cineclub.".
                if (key && !keys.it.has(key) && !keys.it.has(`cineclub.${key}`)) missing.add(key);
            }
        }
        expect([...missing].sort()).toEqual([]);
    });
});
