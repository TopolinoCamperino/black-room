import { logger } from './loggerService.js';
import { appDataLayer } from '../../app/data/app-data-layer.ts';

export class BaseService {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
    }

    async makeRequest(url, options = {}) {
        try {
            if (options.method && options.method !== 'GET') {
                throw new Error('Il servizio metadata accetta soltanto letture');
            }
            const prefix = `${this.baseUrl}/`;
            if (!url.startsWith(prefix)) throw new Error('URL metadata non valido');
            const [path, query = ''] = url.slice(prefix.length).split('?');
            const params = Object.fromEntries(new URLSearchParams(query));
            const data = await appDataLayer.movies.fetchMetadata(
                this.baseUrl,
                decodeURIComponent(path),
                params,
                options.signal
            );

            return data;
        } catch (error) {
            if (error?.name !== 'AbortError') {
                logger.error('API request failed:', { url, error: error.message });
            }
            throw error;
        }
    }

    getCurrentLanguage() {
        return window.i18n ? window.i18n.getCurrentLanguage() : 'it';
    }

    getApiLanguageCode() {
        const lang = this.getCurrentLanguage();
        return lang === 'en' ? 'en-US' : 'it-IT';
    }
}
