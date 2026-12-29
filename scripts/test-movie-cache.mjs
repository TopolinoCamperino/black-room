import {
    getLocalSupabase,
    invokeLocalFunction
} from './supabase-local-test-helpers.mjs';

const { status, adminClient, userClient } = getLocalSupabase();
const uniqueSuffix = Date.now();
const email = `movie-cache-test-${uniqueSuffix}@example.test`;
const password = `Test-${uniqueSuffix}-Aa!`;
const movieId = 550;
let userId = null;
let movieExisted = false;

try {
    const unauthenticated = await invokeLocalFunction(
        status,
        'movie-cache',
        null,
        { body: { movieId } }
    );
    if (unauthenticated.status !== 401) {
        throw new Error(
            `Richiesta anonima: atteso 401, ricevuto ${unauthenticated.status}`
        );
    }

    const { data: existingMovie, error: existingError } = await adminClient
        .from('movies_cache')
        .select('tmdb_id')
        .eq('tmdb_id', movieId)
        .maybeSingle();
    if (existingError) throw existingError;
    movieExisted = Boolean(existingMovie);

    const { data: createdUser, error: createError } =
        await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { display_name: 'Movie Cache Test' }
        });
    if (createError) throw createError;
    userId = createdUser.user.id;

    const { data: sessionData, error: signInError } =
        await userClient.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;

    if (process.env.SKIP_PROVIDER_INTEGRATION === 'true') {
        const invalidPayload = await invokeLocalFunction(
            status,
            'movie-cache',
            sessionData.session.access_token,
            { body: { movieId: 0 } }
        );
        if (invalidPayload.status !== 400) {
            throw new Error(
                `Validazione movie-cache: atteso 400, ricevuto ${invalidPayload.status}`
            );
        }
        console.log('Edge Function movie-cache: confini CI superati (provider non contattato).');
    } else {
        const result = await invokeLocalFunction(
            status,
            'movie-cache',
            sessionData.session.access_token,
            { body: { movieId, language: 'it-IT' } }
        );
        if (result.status !== 200 || result.body?.movie?.tmdb_id !== movieId) {
            throw new Error(
                `Cache film rifiutata con stato ${result.status}: ${result.body?.error || 'risposta inattesa'}`
            );
        }

        const { data: cachedMovie, error: cacheError } = await adminClient
            .from('movies_cache')
            .select('tmdb_id,title')
            .eq('tmdb_id', movieId)
            .single();
        if (cacheError || cachedMovie.tmdb_id !== movieId || !cachedMovie.title) {
            throw cacheError || new Error('Film non trovato nella cache locale.');
        }

        console.log('Edge Function movie-cache: integrazione locale superata.');
    }
} finally {
    if (userId) await adminClient.auth.admin.deleteUser(userId);
    if (!movieExisted) {
        await adminClient.from('movies_cache').delete().eq('tmdb_id', movieId);
    }
}
