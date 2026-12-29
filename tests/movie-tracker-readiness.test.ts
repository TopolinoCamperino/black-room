// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMovieTracker } from '../src/app/legacy/movie-tracker-bridge';

afterEach(() => {
    window.movieTracker = undefined;
    window.movieTrackerReady = undefined;
});

describe('readiness del coordinatore legacy', () => {
    it('attende il completamento del bootstrap prima di restituire il tracker', async () => {
        let release!: (tracker: NonNullable<Window['movieTracker']>) => void;
        window.movieTracker = { isInitialized: false };
        window.movieTrackerReady = new Promise(resolve => { release = resolve; });
        const completed = vi.fn();

        const pending = getMovieTracker().then(tracker => completed(tracker));
        await Promise.resolve();
        expect(completed).not.toHaveBeenCalled();

        const readyTracker = { isInitialized: true };
        release(readyTracker);
        await pending;
        expect(completed).toHaveBeenCalledWith(readyTracker);
    });

    it('segnala esplicitamente un bootstrap mancante', async () => {
        await expect(getMovieTracker()).rejects.toThrow('MovieTracker non è stato creato');
    });
});
