import { BaseService } from './baseService.js';

export class OmdbService extends BaseService {
    constructor() {
        super('omdb');
    }

    async getMovieDetails(imdbId) {
        const url = `${this.baseUrl}/?i=${imdbId}&plot=full`;
        return await this.makeRequest(url);
    }
}
