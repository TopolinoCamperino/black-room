import { BaseService } from './baseService.js';

export class TmdbService extends BaseService {
    constructor() {
        super('tmdb');
        this.imageBaseUrl = 'https://image.tmdb.org/t/p/w500';
        this.backdropBaseUrl = 'https://image.tmdb.org/t/p/w1280';
    }

    isValidMovie(movie) {
        if (!movie || !movie.title) return false;

        const title = movie.title.toLowerCase();
        const overview = (movie.overview || '').toLowerCase();

        const excludeKeywords = [
            'late night', 'tonight show', 'talk show', 'documentary',
            'behind the scenes', 'making of', 'featurette', 'interview',
            'segment', 'special', 'tv movie', 'television', 'series', 'episode'
        ];

        const hasExcludedKeywords = excludeKeywords.some(keyword =>
            title.includes(keyword) || overview.includes(keyword)
        );

        if (hasExcludedKeywords) return false;
        if (!movie.release_date) return false;
        if (movie.runtime && movie.runtime < 40) return false;
        if (movie.popularity && movie.popularity < 0.1) return false;

        return true;
    }

    processMovieResults(movies) {
        if (!movies) return [];
        return movies.map(movie => ({
            id: movie.id,
            title: movie.title,
            originalTitle: movie.original_title,
            overview: movie.overview,
            releaseDate: movie.release_date,
            posterPath: movie.poster_path ? `${this.imageBaseUrl}${movie.poster_path}` : null,
            backdropPath: movie.backdrop_path ? `${this.backdropBaseUrl}${movie.backdrop_path}` : null,
            genreIds: movie.genre_ids,
            genres: movie.genres,
            rating: movie.vote_average,
            voteCount: movie.vote_count,
            popularity: movie.popularity,
            adult: movie.adult,
            video: movie.video,
            voteAverage: movie.vote_average,
            originalLanguage: movie.original_language
        }));
    }

    processPersonResults(people) {
        if (!people) return [];
        return people.map(person => {
            const filteredKnownFor = (person.known_for || []).filter(work =>
                work.media_type === 'movie' && this.isValidMovie(work)
            );

            return {
                id: `person-${person.id}`,
                personId: person.id,
                type: 'person',
                name: person.name,
                title: person.name,
                profilePath: person.profile_path ? `${this.imageBaseUrl}${person.profile_path}` : null,
                knownFor: filteredKnownFor,
                knownForDepartment: person.known_for_department,
                popularity: person.popularity || 0,
                department: person.known_for_department === 'Directing' ? 'Regista' :
                    person.known_for_department === 'Acting' ? 'Attore/Attrice' :
                        person.known_for_department || 'N/A'
            };
        });
    }

    async getRecentPopularMovies(sortBy = 'popularity.desc') {
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
        const minDate = threeMonthsAgo.toISOString().split('T')[0];
        const today = new Date().toISOString().split('T')[0];

        const language = this.getApiLanguageCode();
        const performanceSettings = window.performanceManager?.getSettings() || { concurrency: 3 };
        const maxPages = Math.min(3, performanceSettings.concurrency);

        const promises = [];
        for (let page = 1; page <= maxPages; page++) {
            const url = `${this.baseUrl}/discover/movie?language=${language}&page=${page}&primary_release_date.gte=${minDate}&primary_release_date.lte=${today}&sort_by=${sortBy}&vote_count.gte=50`;
            promises.push(this.makeRequest(url));
        }

        const results = await Promise.all(promises);
        const allMovies = results.flatMap(data => data.results);
        const movies = this.processMovieResults(allMovies);

        if (sortBy === 'title.asc') {
            return movies.sort((a, b) => a.title.localeCompare(b.title, 'it'));
        }

        const uniqueMovies = movies.filter((movie, index, self) =>
            index === self.findIndex(m => m.id === movie.id)
        );

        return uniqueMovies.slice(0, 60);
    }

    async searchMovies(query, options = {}) {
        if (!query.trim()) return [];
        const language = this.getApiLanguageCode();
        const signal = options.signal;

        const [movieResults, personResults] = await Promise.all([
            this.searchMoviesByTitle(query, language, { maxPages: 1, signal }),
            this.searchPeople(query, { maxPages: 1, signal })
        ]);

        const combinedResults = [...movieResults, ...personResults];

        return combinedResults
            .sort((a, b) => b.popularity - a.popularity)
            .slice(0, options.maxResults || 12);
    }

    async searchMoviesByTitle(query, language, options = {}) {
        const promises = [];
        const maxPages = Math.max(1, Number(options.maxPages) || 3);
        for (let p = 1; p <= maxPages; p++) {
            const url = `${this.baseUrl}/search/movie?language=${language}&query=${encodeURIComponent(query)}&page=${p}`;
            promises.push(this.makeRequest(url, { signal: options.signal }));
        }

        const results = await Promise.all(promises);
        const allMovies = results.flatMap(data => data.results || []);
        return this.processMovieResults(allMovies);
    }

    async searchPeople(query, options = {}) {
        const language = this.getApiLanguageCode();
        const promises = [];
        const maxPages = Math.max(1, Number(options.maxPages) || 2);
        for (let p = 1; p <= maxPages; p++) {
            const url = `${this.baseUrl}/search/person?language=${language}&query=${encodeURIComponent(query)}&page=${p}`;
            promises.push(this.makeRequest(url, { signal: options.signal }));
        }

        const results = await Promise.all(promises);
        const allPeople = results.flatMap(data => data.results || []);
        return this.processPersonResults(allPeople);
    }

    async getMovieDetails(movieId) {
        const language = this.getApiLanguageCode();
        const url = `${this.baseUrl}/movie/${movieId}?language=${language}`;
        return await this.makeRequest(url);
    }

    async getMovieVideos(movieId) {
        const language = this.getApiLanguageCode();
        const url = `${this.baseUrl}/movie/${movieId}/videos?language=${language}`;
        const data = await this.makeRequest(url);

        // If no videos found in current language and language is not English, try fallback to English
        if ((!data.results || data.results.length === 0) && language !== 'en-US') {
            console.log(`No videos found for language ${language}, falling back to en-US`);
            const fallbackUrl = `${this.baseUrl}/movie/${movieId}/videos?language=en-US`;
            const fallbackData = await this.makeRequest(fallbackUrl);
            return fallbackData.results;
        }

        return data.results;
    }

    async getMovieCredits(movieId) {
        const url = `${this.baseUrl}/movie/${movieId}/credits`;
        return await this.makeRequest(url);
    }

    async getMovieRecommendations(movieId) {
        const language = this.getApiLanguageCode();
        const url = `${this.baseUrl}/movie/${movieId}/recommendations?language=${language}&page=1`;
        const data = await this.makeRequest(url);
        return this.processMovieResults(data.results);
    }

    async getGenres() {
        const language = this.getApiLanguageCode();
        const url = `${this.baseUrl}/genre/movie/list?language=${language}`;
        const data = await this.makeRequest(url);
        return data.genres;
    }

    async getMoviesByGenre(genreId, page = 1) {
        const language = this.getApiLanguageCode();
        const url = `${this.baseUrl}/discover/movie?language=${language}&with_genres=${genreId}&page=${page}&sort_by=popularity.desc`;
        const data = await this.makeRequest(url);
        return this.processMovieResults(data.results);
    }

    async requestInBatches(urls, concurrency = 2) {
        const results = [];
        const batchSize = Math.max(1, Number(concurrency) || 1);
        for (let offset = 0; offset < urls.length; offset += batchSize) {
            const batch = urls.slice(offset, offset + batchSize);
            results.push(...await Promise.all(batch.map(url => this.makeRequest(url))));
        }
        return results;
    }

    async getCultMovies() {
        const language = this.getApiLanguageCode();
        const urls = [
            `${this.baseUrl}/discover/movie?language=${language}&primary_release_date.lte=1999-12-31&vote_average.gte=7.5&vote_count.gte=800&sort_by=vote_average.desc&page=1`,
            `${this.baseUrl}/discover/movie?language=${language}&primary_release_date.lte=1999-12-31&vote_average.gte=7.5&vote_count.gte=800&sort_by=vote_average.desc&page=2`,
            `${this.baseUrl}/discover/movie?language=${language}&primary_release_date.gte=1970-01-01&primary_release_date.lte=1999-12-31&vote_average.gte=7.0&vote_count.gte=1500&sort_by=popularity.desc&page=1`,
            `${this.baseUrl}/discover/movie?language=${language}&with_genres=27,878,80,53&vote_average.gte=6.5&vote_count.gte=1000&sort_by=vote_average.desc&page=1`,
            `${this.baseUrl}/discover/movie?language=${language}&primary_release_date.gte=2000-01-01&primary_release_date.lte=2010-12-31&vote_average.gte=7.8&vote_count.gte=2000&sort_by=vote_count.desc&page=1`
        ];
        const results = await this.requestInBatches(urls, 2);
        const allMovies = results.flatMap(data => data.results);

        const uniqueMovies = allMovies.filter((movie, index, self) =>
            index === self.findIndex(m => m.id === movie.id)
        );

        const processedMovies = this.processMovieResults(uniqueMovies);

        return processedMovies
            .sort((a, b) => (b.rating * 0.6 + Math.log(b.popularity) * 0.4) - (a.rating * 0.6 + Math.log(a.popularity) * 0.4))
            .slice(0, 100);
    }

    async getPersonDetails(personId) {
        const language = this.getApiLanguageCode();
        return await this.makeRequest(`${this.baseUrl}/person/${personId}?language=${language}`);
    }

    async getPersonMovieCredits(personId) {
        const language = this.getApiLanguageCode();
        return await this.makeRequest(`${this.baseUrl}/person/${personId}/movie_credits?language=${language}`);
    }

    async getPersonTvCredits(personId) {
        const language = this.getApiLanguageCode();
        return await this.makeRequest(`${this.baseUrl}/person/${personId}/tv_credits?language=${language}`);
    }
}
