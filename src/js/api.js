import { TmdbService } from './services/tmdbService.js';
import { OmdbService } from './services/omdbService.js';
import { TopRatedCache, DirectorsCache } from './services/cacheService.js';
import { logger } from './services/loggerService.js';
import directorsSummaryUrl from '../../data/directors-summary.json?url';

const normalizeDirectorName = (name) => String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();

export class API {
    constructor() {
        this.tmdbService = new TmdbService();
        this.omdbService = new OmdbService();
        this.topRatedCache = new TopRatedCache();
        this.directorsCache = new DirectorsCache();
        this.directorFilmographySummaryCache = new Map();
        this.topRatedFallbacks = new Map();

        // Bind methods to maintain 'this' context if passed around
        this.processMovieResults = this.tmdbService.processMovieResults.bind(this.tmdbService);
    }

    getCurrentLanguage() {
        return this.tmdbService.getCurrentLanguage();
    }

    getApiLanguageCode() {
        return this.tmdbService.getApiLanguageCode();
    }

    // Proxy methods to services
    async getRecentPopularMovies(sortBy) {
        return await this.tmdbService.getRecentPopularMovies(sortBy);
    }

    async searchMovies(query, options) {
        return await this.tmdbService.searchMovies(query, options);
    }

    async searchPeople(query, options) {
        return await this.tmdbService.searchPeople(query, options);
    }

    async getMovieDetails(movieId) {
        try {
            const [tmdbData, videos, credits] = await Promise.all([
                this.tmdbService.getMovieDetails(movieId),
                this.tmdbService.getMovieVideos(movieId),
                this.tmdbService.getMovieCredits(movieId)
            ]);

            let omdbData = null;
            if (tmdbData.imdb_id) {
                try {
                    omdbData = await this.omdbService.getMovieDetails(tmdbData.imdb_id);
                } catch (error) {
                    console.warn('OMDb request failed:', error);
                }
            }

            return this.mergeMovieData(tmdbData, omdbData, videos, credits);
        } catch (error) {
            logger.error('Error getting movie details:', error);
            throw error;
        }
    }

    async getPersonDetails(personId) {
        try {
            const [details, movieCredits, tvCredits] = await Promise.all([
                this.tmdbService.getPersonDetails(personId),
                this.tmdbService.getPersonMovieCredits(personId),
                this.tmdbService.getPersonTvCredits(personId)
            ]);

            return this.processPersonDetails(details, movieCredits, tvCredits);
        } catch (error) {
            logger.error('Error getting person details:', error);
            throw error;
        }
    }

    processPersonDetails(details, movieCredits, tvCredits) {
        const processCredits = (credits, type) => {
            if (!credits) return { cast: [], crew: [] };

            const cast = (credits.cast || []).map(item => ({
                ...item,
                media_type: type,
                year: item.release_date || item.first_air_date ?
                    new Date(item.release_date || item.first_air_date).getFullYear() : 'N/A',
                posterPath: item.poster_path ? `${this.tmdbService.imageBaseUrl}${item.poster_path}` : null
            })).filter(item => this.tmdbService.isValidMovie(item));

            const crew = (credits.crew || []).map(item => ({
                ...item,
                media_type: type,
                year: item.release_date || item.first_air_date ?
                    new Date(item.release_date || item.first_air_date).getFullYear() : 'N/A',
                posterPath: item.poster_path ? `${this.tmdbService.imageBaseUrl}${item.poster_path}` : null
            })).filter(item => this.tmdbService.isValidMovie(item));

            return { cast, crew };
        };

        const movies = processCredits(movieCredits, 'movie');
        const tv = processCredits(tvCredits, 'tv');

        // Combine and sort logic
        const directedMovies = movies.crew
            .filter(item => item.job === 'Director')
            .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

        const directedTV = tv.crew
            .filter(item => item.job === 'Director' || item.job === 'Executive Producer') // Often creators are Exec Producers
            .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

        const actedMovies = movies.cast;
        const actedTV = tv.cast;

        const actedContent = [...actedMovies, ...actedTV]
            .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

        // Deduplicate
        const uniqueDirectedMovies = Array.from(new Map(directedMovies.map(m => [m.id, m])).values());
        const uniqueDirectedTV = Array.from(new Map(directedTV.map(m => [m.id, m])).values());
        const uniqueActed = Array.from(new Map(actedContent.map(m => [m.id, m])).values());

        const allWorks = [...uniqueDirectedMovies, ...uniqueDirectedTV, ...uniqueActed];

        return {
            id: details.id,
            name: details.name,
            biography: details.biography || '',
            birthday: details.birthday,
            deathday: details.deathday,
            placeOfBirth: details.place_of_birth,
            profilePath: details.profile_path ? `${this.tmdbService.imageBaseUrl}${details.profile_path}` : null,
            knownForDepartment: details.known_for_department,
            popularity: details.popularity || 0,
            images: details.images || {},

            // Lists for UI
            directedMovies: uniqueDirectedMovies,
            directedTV: uniqueDirectedTV,
            actedContent: uniqueActed,
            movies: allWorks // Used for count
        };
    }

    mergeMovieData(tmdb, omdb, videos, credits) {
        const director = credits.crew.find(person => person.job === 'Director');
        const writers = credits.crew.filter(person => person.department === 'Writing').map(p => p.name).slice(0, 3);
        const cast = credits.cast.slice(0, 10).map(actor => ({
            id: actor.id,
            name: actor.name,
            character: actor.character,
            profilePath: actor.profile_path ? `${this.tmdbService.imageBaseUrl}${actor.profile_path}` : null
        }));

        const trailer = videos.find(v => v.type === 'Trailer' && v.site === 'YouTube');

        return {
            id: tmdb.id,
            imdbId: tmdb.imdb_id,
            title: tmdb.title,
            originalTitle: tmdb.original_title,
            overview: tmdb.overview,
            releaseDate: tmdb.release_date,
            year: tmdb.release_date ? new Date(tmdb.release_date).getFullYear() : 'N/A',
            runtime: tmdb.runtime,
            status: tmdb.status,
            tagline: tmdb.tagline,
            budget: tmdb.budget,
            revenue: tmdb.revenue,
            genres: tmdb.genres,
            posterPath: tmdb.poster_path ? `${this.tmdbService.imageBaseUrl}${tmdb.poster_path}` : null,
            backdropPath: tmdb.backdrop_path ? `${this.tmdbService.backdropBaseUrl}${tmdb.backdrop_path}` : null,
            rating: tmdb.vote_average,
            voteCount: tmdb.vote_count,
            popularity: tmdb.popularity,
            director: director ? director.name : 'N/A',
            directorId: director ? director.id : null,
            writers: writers,
            cast: cast,
            trailerKey: trailer ? trailer.key : null,

            // OMDb Data
            ratings: omdb ? omdb.Ratings : [],
            metascore: omdb ? omdb.Metascore : 'N/A',
            awards: omdb ? omdb.Awards : 'N/A',
            rated: omdb ? omdb.Rated : 'N/A',
            boxOffice: omdb ? omdb.BoxOffice : 'N/A',
            production: omdb ? omdb.Production : 'N/A'
        };
    }

    async getMovieRecommendations(movieId) {
        return await this.tmdbService.getMovieRecommendations(movieId);
    }

    async getGenres() {
        return await this.tmdbService.getGenres();
    }

    async getMoviesByGenre(genreId, page) {
        return await this.tmdbService.getMoviesByGenre(genreId, page);
    }

    async getCultMovies() {
        return await this.tmdbService.getCultMovies();
    }

    async getTopRatedMovies(sortBy = 'rating.desc') {
        const language = this.getApiLanguageCode();
        const fallbackKey = `${sortBy}:${language}`;

        try {
            const movies = await this.topRatedCache.getTopRatedMovies(
                sortBy,
                'excellent',
                language,
                async () => {
                    const pages = [1, 2, 3, 4, 5];
                    const results = [];
                    for (let offset = 0; offset < pages.length; offset += 2) {
                        const batch = pages.slice(offset, offset + 2);
                        const batchResults = await Promise.all(batch.map(page =>
                            this.tmdbService.makeRequest(
                                `${this.tmdbService.baseUrl}/movie/top_rated?language=${language}&page=${page}`
                            )
                        ));
                        results.push(...batchResults);
                    }
                    const rawMovies = results.flatMap(data => data?.results || []);
                    const uniqueMovies = Array.from(
                        new Map(rawMovies.map(movie => [movie.id, movie])).values()
                    ).filter(movie => movie.vote_average >= 8.0 && movie.vote_count >= 500);
                    const byRating = (a, b) => (a.vote_average || 0) - (b.vote_average || 0);
                    const byReleaseDate = (a, b) =>
                        (Date.parse(a.release_date || '') || 0) - (Date.parse(b.release_date || '') || 0);
                    const comparators = {
                        'rating.asc': byRating,
                        'rating.desc': (a, b) => byRating(b, a),
                        'release_date.asc': byReleaseDate,
                        'release_date.desc': (a, b) => byReleaseDate(b, a)
                    };
                    uniqueMovies.sort(comparators[sortBy] || comparators['rating.desc']);

                    return this.tmdbService.processMovieResults(uniqueMovies.slice(0, 100));
                }
            );

            this.topRatedFallbacks.set(fallbackKey, movies);
            return movies;
        } catch (error) {
            logger.error('Error loading top rated movies:', error);
            return this.topRatedFallbacks.get(fallbackKey) || [];
        }
    }

    async getTopDirectors() {
        try {
            return await this.directorsCache.getDirectorsList(async () => {
                const response = await fetch(directorsSummaryUrl);
                if (!response.ok) return [];
                const data = await response.json();

                return data.directors.map(director => ({
                    ...director,
                    score: Number(director.score) || 0
                })).sort((a, b) => (b.score - a.score) || (b.popularity - a.popularity));
            });
        } catch (error) {
            logger.error('Error loading top directors:', error);
            return [];
        }
    }

    async getDirectorFilmographySummaries(directorNames = []) {
        const names = Array.from(new Set(
            directorNames
                .map(name => String(name || '').trim())
                .filter(Boolean)
        ));
        if (names.length === 0) return [];

        const catalog = await this.getTopDirectors();
        const catalogByName = new Map();
        catalog.forEach((director) => {
            [director.name, director.matchedName, director.searchedName]
                .filter(Boolean)
                .forEach(name => catalogByName.set(normalizeDirectorName(name), director));
        });

        const resolveDirector = async (directorName) => {
            const key = normalizeDirectorName(directorName);
            const cached = this.directorFilmographySummaryCache.get(key);
            if (cached && cached.expiresAt > Date.now()) return cached.value;

            const catalogDirector = catalogByName.get(key);
            if (catalogDirector) {
                const summary = {
                    director: directorName,
                    directorId: Number(catalogDirector.id) || null,
                    filmographyCount: Number.isInteger(catalogDirector.directedMovieCount)
                        ? catalogDirector.directedMovieCount
                        : null,
                    profilePath: catalogDirector.profilePath || null
                };
                this.directorFilmographySummaryCache.set(key, {
                    value: summary,
                    expiresAt: Date.now() + 24 * 60 * 60 * 1000
                });
                return summary;
            }

            try {
                const people = await this.tmdbService.searchPeople(directorName);
                const exact = people.find(person =>
                    normalizeDirectorName(person.name) === key &&
                    person.knownForDepartment === 'Directing'
                );
                const person = exact
                    || people.find(candidate => candidate.knownForDepartment === 'Directing')
                    || people.find(candidate => normalizeDirectorName(candidate.name) === key);
                const personId = Number(person?.personId);
                if (!person || !Number.isInteger(personId) || personId <= 0) return null;

                const credits = await this.tmdbService.getPersonMovieCredits(personId);
                const directedMovies = (credits?.crew || []).filter(movie =>
                    movie.job === 'Director' && this.tmdbService.isValidMovie(movie)
                );
                const filmographyCount = new Set(directedMovies.map(movie => movie.id)).size;
                const summary = {
                    director: directorName,
                    directorId: personId,
                    filmographyCount,
                    profilePath: person.profilePath || null
                };
                this.directorFilmographySummaryCache.set(key, {
                    value: summary,
                    expiresAt: Date.now() + 24 * 60 * 60 * 1000
                });
                return summary;
            } catch (error) {
                logger.warn(`Filmografia non disponibile per ${directorName}:`, error);
                return null;
            }
        };

        const summaries = [];
        let cursor = 0;
        const workers = Array.from({ length: Math.min(3, names.length) }, async () => {
            while (cursor < names.length) {
                const directorName = names[cursor++];
                const summary = await resolveDirector(directorName);
                if (summary) summaries.push(summary);
            }
        });
        await Promise.all(workers);
        return summaries;
    }

    calculateDirectorScore(director) {
        const movies = director.directedMovies || [];
        const validMovies = movies.filter(movie =>
            movie.vote_average >= 7.0 &&
            movie.vote_count >= 100
        );

        if (validMovies.length === 0) return 0;

        const avgRating = validMovies.reduce((sum, m) => sum + m.vote_average, 0) / validMovies.length;
        const totalVotes = validMovies.reduce((sum, m) => sum + m.vote_count, 0);

        return (avgRating * 0.7) + (Math.log10(totalVotes) * 0.3);
    }

    async getPersonDetailsLight(personId) {
        try {
            const language = this.getApiLanguageCode();

            return await this.directorsCache.getDirectorDetails(
                personId,
                'excellent',
                async () => {
                    const [personData, movieCredits] = await Promise.all([
                        this.tmdbService.getPersonDetails(personId),
                        this.tmdbService.getPersonMovieCredits(personId)
                    ]);

                    const directedMoviesRaw = movieCredits.crew ?
                        movieCredits.crew.filter(movie => movie.job === 'Director' && this.tmdbService.isValidMovie(movie)) : [];

                    const uniqueDirectedMovies = Array.from(
                        new Map(directedMoviesRaw.map(movie => [movie.id, movie])).values()
                    );

                    // Filter by quality
                    const filteredMovies = uniqueDirectedMovies.filter(movie =>
                        movie.vote_average >= 7.5 && movie.vote_count >= 500
                    );

                    const lightFilmography = {
                        directedMovies: filteredMovies.map(movie => ({
                            id: movie.id,
                            title: movie.title,
                            vote_average: movie.vote_average,
                            vote_count: movie.vote_count,
                            popularity: movie.popularity || 0,
                            release_date: movie.release_date
                        })),
                        directedTV: [],
                        actedContent: []
                    };

                    return {
                        id: personData.id,
                        name: personData.name,
                        biography: personData.biography || '',
                        birthday: personData.birthday,
                        deathday: personData.deathday,
                        placeOfBirth: personData.place_of_birth,
                        profilePath: personData.profile_path ? `${this.tmdbService.imageBaseUrl}${personData.profile_path}` : null,
                        knownForDepartment: personData.known_for_department,
                        popularity: personData.popularity || 0,
                        score: this.calculateDirectorScore({ directedMovies: filteredMovies }),
                        ...lightFilmography
                    };
                }
            );
        } catch (error) {
            logger.error('Error getting person details (light):', error);
            return null;
        }
    }
}
