// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { appFeatureLoader } from '../src/app/features/lazy-features';

describe('retry del caricamento feature', () => {
    it('non conserva una Promise risolta a null quando il relativo host non esiste', async () => {
        document.body.innerHTML = '';
        window.cineclubFeature = undefined;

        const first = appFeatureLoader.cineClub();
        await expect(first).resolves.toBeNull();
        const second = appFeatureLoader.cineClub();

        expect(second).not.toBe(first);
        await expect(second).resolves.toBeNull();
    });
});
