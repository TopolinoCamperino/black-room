const AUTH_REDIRECTS = Object.freeze({
    signup: {
        electron: 'watchtracker://auth/callback',
        web: 'index.html'
    },
    recovery: {
        electron: 'watchtracker://reset-password',
        web: 'reset-password.html'
    },
    emailChange: {
        electron: 'watchtracker://auth/callback',
        web: 'index.html'
    }
});

export function isElectronRuntime() {
    return typeof window !== 'undefined' && Boolean(window.electronAPI);
}

export function webPageUrl(page, currentUrl = window.location.href) {
    return new URL(page, new URL('.', currentUrl)).toString();
}

export function authRedirectUrl(kind) {
    const redirect = AUTH_REDIRECTS[kind];
    if (!redirect) throw new Error(`Tipo di redirect Auth non supportato: ${kind}`);
    return isElectronRuntime() ? redirect.electron : webPageUrl(redirect.web);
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
