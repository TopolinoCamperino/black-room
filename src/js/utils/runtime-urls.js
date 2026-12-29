const AUTH_REDIRECTS = Object.freeze({
    signup: 'index.html',
    recovery: 'reset-password.html',
    emailChange: 'index.html'
});

export function webPageUrl(page, currentUrl = window.location.href) {
    return new URL(page, new URL('.', currentUrl)).toString();
}

export function authRedirectUrl(kind) {
    const redirect = AUTH_REDIRECTS[kind];
    if (!redirect) throw new Error(`Tipo di redirect Auth non supportato: ${kind}`);
    return webPageUrl(redirect);
}

export function authCallbackParameters(currentUrl = window.location.href) {
    const url = new URL(currentUrl);
    const parameters = new URLSearchParams(url.search);
    for (const [key, value] of new URLSearchParams(url.hash.replace(/^#/, ''))) {
        parameters.set(key, value);
    }
    return parameters;
}

export function clearAuthCallbackFromAddressBar() {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    window.history.replaceState({}, document.title, window.location.pathname);
}
