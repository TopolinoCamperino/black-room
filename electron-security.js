const path = require('node:path');
const { fileURLToPath } = require('node:url');

const EXTERNAL_HTTPS_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'youtu.be',
    'themoviedb.org',
    'www.themoviedb.org'
]);
const YOUTUBE_EMBED_REFERER = 'https://blackroom.local/';
const YOUTUBE_EMBED_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com'
]);
const DEEP_LINK_LIMITS = Object.freeze({
    access_token: 12_000,
    refresh_token: 12_000,
    token: 12_000,
    token_hash: 12_000,
    expires_in: 20,
    token_type: 40,
    type: 40,
    error: 200,
    error_code: 200,
    error_description: 1_000
});

function normalizeRendererUrl(value) {
    if (typeof value !== 'string' || !value) return null;
    try {
        const url = new URL(value);
        const port = Number(url.port);
        if (
            url.protocol !== 'http:' ||
            url.hostname !== '127.0.0.1' ||
            !Number.isInteger(port) || port < 1 || port > 65_535 ||
            url.username || url.password || url.pathname !== '/' || url.search || url.hash
        ) return null;
        return url.origin;
    } catch {
        return null;
    }
}

function isAllowedRendererUrl(value, { rendererUrl, rendererRoot }) {
    if (typeof value !== 'string' || !value) return false;
    try {
        const target = new URL(value);
        if (rendererUrl) return target.origin === new URL(rendererUrl).origin;
        if (target.protocol !== 'file:' || !rendererRoot) return false;
        const targetPath = path.resolve(fileURLToPath(target));
        const root = path.resolve(rendererRoot);
        const relative = path.relative(root, targetPath);
        return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
    } catch {
        return false;
    }
}

function validateExternalUrl(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > 4_096) return null;
    try {
        const target = new URL(value);
        if (target.protocol === 'https:' && EXTERNAL_HTTPS_HOSTS.has(target.hostname)) {
            return target.href;
        }
        if (
            target.protocol === 'mailto:' &&
            /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(decodeURIComponent(target.pathname))
        ) return target.href;
    } catch {
        // URL non valida.
    }
    return null;
}

function identifyYouTubeEmbedRequest(value, requestHeaders = {}, resourceType = '') {
    try {
        const target = new URL(value);
        const isYouTube = target.protocol === 'https:' && (
            YOUTUBE_EMBED_HOSTS.has(target.hostname) ||
            target.hostname.endsWith('.youtube.com') ||
            target.hostname.endsWith('.youtube-nocookie.com')
        );
        if (!isYouTube || !target.pathname.startsWith('/embed/') || resourceType !== 'subFrame') {
            return requestHeaders;
        }

        const headers = { ...requestHeaders };
        for (const name of Object.keys(headers)) {
            if (name.toLowerCase() === 'referer') delete headers[name];
        }
        headers.Referer = YOUTUBE_EMBED_REFERER;
        return headers;
    } catch {
        return requestHeaders;
    }
}

function sanitizeDeepLinkParams(parameters) {
    const result = {};
    if (!parameters || typeof parameters !== 'object') return result;
    for (const [key, maximum] of Object.entries(DEEP_LINK_LIMITS)) {
        const value = parameters[key];
        if (typeof value === 'string' && value.length > 0 && value.length <= maximum) {
            result[key] = value;
        }
    }
    return result;
}

module.exports = {
    identifyYouTubeEmbedRequest,
    isAllowedRendererUrl,
    normalizeRendererUrl,
    sanitizeDeepLinkParams,
    validateExternalUrl
};
