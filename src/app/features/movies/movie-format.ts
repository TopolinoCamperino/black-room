import type {
    LegacyI18nBridge,
    MovieCountry,
    MovieGenre,
    MoviePerson
} from './movie.contract';

export const MOVIE_POSTER_PLACEHOLDER =
    'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjQ1MCIgdmlld0JveD0iMCAwIDMwMCA0NTAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIzMDAiIGhlaWdodD0iNDUwIiBmaWxsPSIjMkQyRDNBIi8+Cjx0ZXh0IHg9IjE1MCIgeT0iMjI1IiBmaWxsPSIjOEI4QjhEIiBmb250LWZhbWlseT0iQXJpYWwsIHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTYiIHRleHQtYW5jaG9yPSJtaWRkbGUiPk5vIEltYWdlPC90ZXh0Pgo8L3N2Zz4K';

const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const lowPerformanceImages = (): boolean => window.performanceManager?.isLowPerformance?.() === true;

export function tmdbImageUrl(path: string | null | undefined, size: string): string {
    const value = path?.trim();
    if (!value) return '';
    if (/^(?:data:|blob:)/i.test(value)) return value;

    const absolute = value.startsWith('//') ? `https:${value}` : value;
    if (/^https?:\/\//i.test(absolute)) {
        return absolute.replace(/\/t\/p\/(?:w\d+|original)\//, `/t/p/${size}/`);
    }

    return `${TMDB_IMAGE_BASE_URL}/${size}/${value.replace(/^\/+/, '')}`;
}

export function legacyI18n(): LegacyI18nBridge | null {
    const candidate = window.i18n as LegacyI18nBridge | undefined;
    return candidate && typeof candidate.t === 'function' ? candidate : null;
}

export function translate(
    key: string,
    fallback: string,
    params?: Record<string, unknown>
): string {
    const i18n = legacyI18n();
    const translated = i18n?.t(key, params);
    if (translated && translated !== key) return translated;
    return fallback.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) =>
        params?.[name] === undefined ? placeholder : String(params[name]));
}

export function gridPosterUrl(posterPath?: string | null): string {
    if (!posterPath) return MOVIE_POSTER_PLACEHOLDER;
    return tmdbImageUrl(posterPath, lowPerformanceImages() ? 'w185' : 'w342');
}

export function posterUrl(posterPath?: string | null): string {
    if (!posterPath) return MOVIE_POSTER_PLACEHOLDER;
    return tmdbImageUrl(posterPath, lowPerformanceImages() ? 'w342' : 'w500');
}

export function thumbnailUrl(imagePath?: string | null): string {
    if (!imagePath) return '';
    return tmdbImageUrl(imagePath, lowPerformanceImages() ? 'w92' : 'w185');
}

export function formatReleaseDate(value?: string | null): string {
    const i18n = legacyI18n();
    if (i18n?.formatDate) return i18n.formatDate(value);
    if (!value) return 'Data non disponibile';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Data non valida';
    return date.toLocaleDateString('it-IT', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

export function formatRuntime(minutes?: number | null): string {
    const i18n = legacyI18n();
    if (i18n?.formatRuntime) return i18n.formatRuntime(minutes);
    if (!minutes) return 'N/A';
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function formatRating(rating?: number | string | null): string {
    if (rating === null || rating === undefined || rating === '') {
        return translate('common.notAvailable', 'N/A');
    }
    const parsed = Number.parseFloat(String(rating));
    return Number.isFinite(parsed) ? `${parsed.toFixed(1)}/10` : translate('common.notAvailable', 'N/A');
}

export function formatCurrency(amount?: number | null): string {
    const i18n = legacyI18n();
    if (i18n?.formatCurrency) return i18n.formatCurrency(amount);
    if (!amount) return 'N/A';
    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(amount);
}

export function genreName(genre: MovieGenre | string): string {
    return typeof genre === 'string' ? genre : genre.name;
}

export function peopleNames(people?: MoviePerson[] | null, limit = people?.length ?? 0): string {
    return people?.slice(0, limit).map(person => person.name).join(', ') ?? '';
}

export function countryNames(countries?: MovieCountry[] | null): string {
    return countries?.map(country => country.name).join(', ') ?? '';
}
