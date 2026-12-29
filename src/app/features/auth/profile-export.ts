type ExportMovie = Record<string, unknown>;

function csvCell(value: unknown): string {
    const normalized = String(value ?? '').replace(/"/g, '""');
    return `"${normalized}"`;
}

function movieValue(movie: ExportMovie, key: string): unknown {
    const cached = movie.movies_cache;
    if (cached && typeof cached === 'object' && !Array.isArray(cached)) {
        const cachedValue = (cached as Record<string, unknown>)[key];
        if (cachedValue !== undefined && cachedValue !== null) return cachedValue;
    }
    return movie[key];
}

export function profileExportToCsv(data: unknown): string {
    const record = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    const rows = [['ID Film', 'Titolo', 'Stato', 'Valutazione', 'Recensione', 'Data']];
    const append = (items: unknown, status: string) => {
        if (!Array.isArray(items)) return;
        for (const item of items) {
            if (!item || typeof item !== 'object') continue;
            const movie = item as ExportMovie;
            rows.push([
                movieValue(movie, 'tmdb_id') ?? movie.movie_id ?? movie.id ?? '',
                movieValue(movie, 'title') ?? '',
                status,
                movie.rating ?? '',
                movie.review ?? movie.notes ?? '',
                movie.watch_date ?? movie.date_added ?? ''
            ].map(value => String(value ?? '')));
        }
    };
    append(record.watched, 'Visto');
    append(record.watchlist, 'Da Vedere');
    append(record.favorites, 'Preferito');
    return rows.map(row => row.map(csvCell).join(',')).join('\n');
}
