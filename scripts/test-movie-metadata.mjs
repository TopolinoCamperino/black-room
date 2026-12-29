import {
    getLocalSupabase,
    invokeLocalFunction
} from './supabase-local-test-helpers.mjs';

const { status, adminClient, userClient } = getLocalSupabase();
const uniqueSuffix = Date.now();
const email = `movie-metadata-test-${uniqueSuffix}@example.test`;
const password = `Test-${uniqueSuffix}-Aa!`;
let userId = null;

try {
    const unauthenticated = await invokeLocalFunction(
        status,
        'movie-metadata',
        null,
        { body: { provider: 'tmdb', path: 'movie/550', params: {} } }
    );
    if (unauthenticated.status !== 401) {
        throw new Error(`Richiesta anonima: atteso 401, ricevuto ${unauthenticated.status}`);
    }

    const { data: createdUser, error: createError } =
        await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { display_name: 'Movie Metadata Test' }
        });
    if (createError) throw createError;
    userId = createdUser.user.id;

    const { data: sessionData, error: signInError } =
        await userClient.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    const token = sessionData.session.access_token;

    const forbidden = await invokeLocalFunction(
        status,
        'movie-metadata',
        token,
        { body: { provider: 'tmdb', path: 'configuration', params: {} } }
    );
    if (forbidden.status !== 400) {
        throw new Error(`Allowlist TMDb: atteso 400, ricevuto ${forbidden.status}`);
    }

    if (process.env.SKIP_PROVIDER_INTEGRATION === 'true') {
        console.log('Edge Function movie-metadata: confini CI superati (provider non contattato).');
    } else {
        const result = await invokeLocalFunction(
            status,
            'movie-metadata',
            token,
            {
                body: {
                    provider: 'tmdb',
                    path: 'movie/550',
                    params: { language: 'it-IT' }
                }
            }
        );
        if (result.status !== 200 || result.body?.id !== 550) {
            throw new Error(
                `Metadata TMDb rifiutati con stato ${result.status}: ${result.body?.error || 'risposta inattesa'}`
            );
        }

        const topRated = await invokeLocalFunction(
            status,
            'movie-metadata',
            token,
            {
                body: {
                    provider: 'tmdb',
                    path: 'movie/top_rated',
                    params: { language: 'it-IT', page: '1' }
                }
            }
        );
        if (topRated.status !== 200 || !Array.isArray(topRated.body?.results)) {
            throw new Error(
                `Top Rated TMDb rifiutato con stato ${topRated.status}: ${topRated.body?.error || 'risposta inattesa'}`
            );
        }

        console.log('Edge Function movie-metadata: integrazione locale superata.');
    }
} finally {
    if (userId) await adminClient.auth.admin.deleteUser(userId);
}
