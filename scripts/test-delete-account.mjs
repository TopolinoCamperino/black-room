import {
    getLocalSupabase,
    invokeLocalFunction
} from './supabase-local-test-helpers.mjs';

const { status, adminClient, userClient } = getLocalSupabase();
const uniqueSuffix = Date.now();
const email = `delete-account-test-${uniqueSuffix}@example.test`;
const password = `Test-${uniqueSuffix}-Aa!`;
const fixtureMovieId = 1_700_000_000 + (uniqueSuffix % 100_000_000);
let userId = null;

try {
    const unauthenticated = await invokeLocalFunction(
        status,
        'delete-account',
        null,
        { method: 'DELETE' }
    );
    if (unauthenticated.status !== 401) {
        throw new Error(
            `Richiesta anonima: atteso 401, ricevuto ${unauthenticated.status}`
        );
    }

    const { data: createdUser, error: createError } =
        await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { display_name: 'Delete Account Test' }
        });
    if (createError) throw createError;
    userId = createdUser.user.id;

    const { data: sessionData, error: signInError } =
        await userClient.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;

    const { error: movieError } = await adminClient
        .from('movies_cache')
        .insert({ tmdb_id: fixtureMovieId, title: 'Fixture account deletion' });
    if (movieError) throw movieError;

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
            action: 'test_delete_account'
        });
    if (activityError) throw activityError;

    const result = await invokeLocalFunction(
        status,
        'delete-account',
        sessionData.session.access_token,
        { method: 'DELETE' }
    );
    if (result.status !== 200 || result.body?.success !== true) {
        throw new Error(
            `Eliminazione account rifiutata con stato ${result.status}: ${result.body?.error || 'risposta inattesa'}`
        );
    }

    const checks = await Promise.all([
        adminClient.from('user_profiles').select('id').eq('user_id', userId),
        adminClient.from('user_movies').select('id').eq('user_id', userId),
        adminClient.from('activity_log').select('id').eq('user_id', userId)
    ]);
    if (checks.some(({ error, data }) => error || data.length !== 0)) {
        throw new Error('Sono rimasti dati appartenenti all account eliminato.');
    }

    const { data: deletedUser } = await adminClient.auth.admin.getUserById(userId);
    if (deletedUser?.user) {
        throw new Error('L utente Auth esiste ancora dopo la cancellazione.');
    }

    userId = null;
    console.log('Edge Function delete-account: integrazione locale superata.');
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
}
