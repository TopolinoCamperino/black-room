// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

describe('traguardi dei film visti', () => {
    beforeEach(() => {
        window.burstConfetti = vi.fn();
        window.i18n = { t: (key, params) => `${key}:${params.count}` };
    });
    afterEach(() => {
        delete window.burstConfetti;
        delete window.i18n;
    });

    it.each([[0, false], [9, false], [10, true], [11, false], [50, true], [100, true], [150, false], [300, true]])(
        'con %i film visti i coriandoli compaiono: %s', async (count, celebrates) => {
            const showNotification = vi.fn();
            await movieActionFeatureMethods.celebrateWatchedMilestone.call({
                database: { getWatchedMovies: async () => Array.from({ length: count }) },
                showNotification
            });
            expect(window.burstConfetti).toHaveBeenCalledTimes(celebrates ? 1 : 0);
            expect(showNotification).toHaveBeenCalledTimes(celebrates ? 1 : 0);
        }
    );
});
