const unauthorized = () => new Response('Accesso riservato', {
    status: 401,
    headers: {
        'Cache-Control': 'no-store',
        'WWW-Authenticate': 'Basic realm="MovieTracker sviluppo", charset="UTF-8"'
    }
});

const secureEqual = (left, right) => {
    const maxLength = Math.max(left.length, right.length);
    let difference = left.length ^ right.length;

    for (let index = 0; index < maxLength; index += 1) {
        difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
    }

    return difference === 0;
};

export const onRequest = async ({ env, next, request }) => {
    const expectedUsername = env.BASIC_AUTH_USERNAME;
    const expectedPassword = env.BASIC_AUTH_PASSWORD;

    if (!expectedUsername || !expectedPassword) {
        return new Response('Protezione del sito non configurata', {
            status: 503,
            headers: { 'Cache-Control': 'no-store' }
        });
    }

    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Basic ')) {
        return unauthorized();
    }

    let credentials;
    try {
        credentials = atob(authorization.slice(6));
    } catch {
        return unauthorized();
    }

    const separator = credentials.indexOf(':');
    if (separator < 0) {
        return unauthorized();
    }

    const username = credentials.slice(0, separator);
    const password = credentials.slice(separator + 1);
    if (!secureEqual(username, expectedUsername) || !secureEqual(password, expectedPassword)) {
        return unauthorized();
    }

    return next();
};
