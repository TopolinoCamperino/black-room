type MovieTracker = NonNullable<Window['movieTracker']>;

export async function getMovieTracker(): Promise<MovieTracker> {
    if (window.movieTrackerReady) return window.movieTrackerReady;
    if (window.movieTracker) return window.movieTracker;
    throw new Error('MovieTracker non è stato creato');
}
