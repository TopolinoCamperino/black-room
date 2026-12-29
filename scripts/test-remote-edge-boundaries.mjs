import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: resolve(import.meta.dirname, '..', '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_KEY;
if (!supabaseUrl || !anonKey || !serviceKey) {
    throw new Error('Configurazione Supabase remota incompleta.');
}

const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
});
const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
});
const uniqueSuffix = Date.now();
const email = `remote-boundary-test-${uniqueSuffix}@example.test`;
const password = `Test-${uniqueSuffix}-Aa!`;
const canonicalMovieId = 550;
const fixtureMovieId = 1_600_000_000 + (uniqueSuffix % 100_000_000);
let canonicalMovieExisted = false;
let userId = null;

async function invoke(name, accessToken, { method = 'POST', body } = {}) {
    const headers = {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
    };
    const response = await fetch(`${supabaseUrl}/functions/v1/${name}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const text = await response.text();
    let responseBody = {};
    try {
        responseBody = text ? JSON.parse(text) : {};
    } catch {
        responseBody = {};
    }
    return { status: response.status, body: responseBody };
}

try {
    const { data: existingMovie, error: existingError } = await adminClient
        .from('movies_cache')
        .select('tmdb_id')
        .eq('tmdb_id', canonicalMovieId)
        .maybeSingle();
    if (existingError) throw existingError;
    canonicalMovieExisted = Boolean(existingMovie);

    const { data: createdUser, error: createError } =
        await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { display_name: 'Remote Boundary Test' }
        });
    if (createError) throw createError;
    userId = createdUser.user.id;

    const { data: sessionData, error: signInError } =
        await userClient.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    const accessToken = sessionData.session.access_token;

    const tmdbMetadata = await invoke('movie-metadata', accessToken, {
        body: {
            provider: 'tmdb',
            path: `movie/${canonicalMovieId}`,
            params: { language: 'it-IT' }
        }
    });
    if (tmdbMetadata.status !== 200 || tmdbMetadata.body?.id !== canonicalMovieId) {
        throw new Error(
            `Metadata TMDb remote rifiutati con stato ${tmdbMetadata.status}.`
        );
    }

    const topRatedMetadata = await invoke('movie-metadata', accessToken, {
        body: {
            provider: 'tmdb',
            path: 'movie/top_rated',
            params: { language: 'it-IT', page: '1' }
        }
    });
    if (topRatedMetadata.status !== 200 || !Array.isArray(topRatedMetadata.body?.results)) {
        throw new Error(
            `Top Rated TMDb remoto rifiutato con stato ${topRatedMetadata.status}.`
        );
    }

    const omdbMetadata = await invoke('movie-metadata', accessToken, {
        body: {
            provider: 'omdb',
            path: '',
            params: { i: 'tt0137523', plot: 'short' }
        }
    });
    if (omdbMetadata.status !== 200 || omdbMetadata.body?.Response !== 'True') {
        throw new Error(
            `Metadata OMDb remote rifiutati con stato ${omdbMetadata.status}.`
        );
    }

    const { error: deniedDirectoryError } = await userClient
        .rpc('get_cineclub_members');
    if (deniedDirectoryError?.code !== '42501') {
        throw new Error('La directory non ha rifiutato un utente non membro.');
    }

    const { error: membershipError } = await adminClient
        .from('user_profiles')
        .update({ is_cineclub_member: true })
        .eq('user_id', userId);
    if (membershipError) throw membershipError;

    const { data: members, error: directoryError } = await userClient
        .rpc('get_cineclub_members');
    if (directoryError || !Array.isArray(members)) {
        throw directoryError || new Error('Directory CineClub non disponibile.');
    }

    const cacheResult = await invoke('movie-cache', accessToken, {
        body: { movieId: canonicalMovieId, language: 'it-IT' }
    });
    if (
        cacheResult.status !== 200 ||
        cacheResult.body?.movie?.tmdb_id !== canonicalMovieId
    ) {
        throw new Error(
            `Cache remota rifiutata con stato ${cacheResult.status}.`
        );
    }

    const { error: fixtureError } = await adminClient
        .from('movies_cache')
        .insert({ tmdb_id: fixtureMovieId, title: 'Remote deletion fixture' });
    if (fixtureError) throw fixtureError;

    const { error: userMovieError } = await adminClient
        .from('user_movies')
        .insert({
            user_id: userId,
            movie_id: fixtureMovieId,
            status: 'watchlist'
        });
    if (userMovieError) throw userMovieError;

    const { error: activityError } = await adminClient
        .from('activity_log')
        .insert({
            user_id: userId,
            movie_id: fixtureMovieId,
            action: 'remote_delete_account_test'
        });
    if (activityError) throw activityError;

    const deleteResult = await invoke('delete-account', accessToken, {
        method: 'DELETE'
    });
    if (deleteResult.status !== 200 || deleteResult.body?.success !== true) {
        throw new Error(
            `Cancellazione remota rifiutata con stato ${deleteResult.status}.`
        );
    }

    const ownershipChecks = await Promise.all([
        adminClient.from('user_profiles').select('id').eq('user_id', userId),
        adminClient.from('user_movies').select('id').eq('user_id', userId),
        adminClient.from('activity_log').select('id').eq('user_id', userId)
    ]);
    if (ownershipChecks.some(({ error, data }) => error || data.length !== 0)) {
        throw new Error('La cancellazione remota ha lasciato dati utente.');
    }

    const { data: deletedUser } = await adminClient.auth.admin.getUserById(userId);
    if (deletedUser?.user) {
        throw new Error('L utente Auth remoto non e stato eliminato.');
    }

    userId = null;
    console.log('Confini Edge/RPC: smoke test remoto superato.');
} finally {
    if (userId) {
        await adminClient.from('activity_log').delete().eq('user_id', userId);
        await adminClient.from('user_movies').delete().eq('user_id', userId);
        await adminClient.auth.admin.deleteUser(userId);
    }
    await adminClient
        .from('movies_cache')
        .delete()
        .eq('tmdb_id', fixtureMovieId);
    if (!canonicalMovieExisted) {
        await adminClient
            .from('movies_cache')
            .delete()
            .eq('tmdb_id', canonicalMovieId);
    }
}
