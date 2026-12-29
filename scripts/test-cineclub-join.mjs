import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

const projectDirectory = resolve(import.meta.dirname, '..');
const cliPath = resolve(projectDirectory, 'node_modules', 'supabase', 'dist', 'supabase.js');
const remote = process.argv.includes('--remote');
let status;
if (remote) {
    dotenv.config({ path: resolve(projectDirectory, '.env'), quiet: true });
    status = {
        API_URL: process.env.SUPABASE_URL,
        ANON_KEY: process.env.SUPABASE_ANON_KEY,
        SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_KEY
    };
    if (!status.API_URL || !status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
        throw new Error('Configurazione Supabase remota incompleta.');
    }
} else {
    const result = spawnSync(process.execPath, [cliPath, 'status', '--output', 'json'], {
        cwd: projectDirectory, encoding: 'utf8', maxBuffer: 1024 * 1024
    });
    if (result.status !== 0) {
        process.stderr.write(result.stderr || 'Impossibile leggere lo stato Supabase locale.\n');
        process.exit(result.status || 1);
    }
    status = JSON.parse(result.stdout);
}
const adminClient = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false }
});
const suffix = Date.now();
const users = [];
const clubs = [];
let testError = null;

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

function assertNoError(error, message) {
    if (error) throw new Error(`${message}: ${error.message}`);
}

async function createSignedInUser(label) {
    const email = `cineclub-${label}-${suffix}@example.test`;
    const password = `Test-${suffix}-${label}-Aa!`;
    const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: `CineClub ${label}` }
    });
    assertNoError(error, `Creazione utente ${label}`);
    const user = data.user;
    users.push(user.id);
    const client = createClient(status.API_URL, status.ANON_KEY, {
        auth: { persistSession: false }
    });
    const { data: sessionData, error: signInError } = await client.auth.signInWithPassword({ email, password });
    assertNoError(signInError, `Login utente ${label}`);
    return { id: user.id, client, token: sessionData.session.access_token };
}

async function invokeJoin(token, code) {
    const response = await fetch(`${status.API_URL}/functions/v1/cineclub-join`, {
        method: 'POST',
        headers: {
            apikey: status.ANON_KEY,
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ code })
    });
    return { status: response.status, body: await response.json() };
}

try {
    const anonymousResponse = await fetch(`${status.API_URL}/functions/v1/cineclub-join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'invalid' })
    });
    assert(anonymousResponse.status === 401, `Richiesta anonima: atteso 401, ricevuto ${anonymousResponse.status}`);

    const alice = await createSignedInUser('alice');
    const bob = await createSignedInUser('bob');
    const outsider = await createSignedInUser('outsider');

    for (const payload of [null, [], { code: 42 }, { code: '' }]) {
        const invalidPayload = await fetch(`${status.API_URL}/functions/v1/cineclub-join`, {
            method: 'POST',
            headers: { apikey: status.ANON_KEY, Authorization: `Bearer ${bob.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        assert(invalidPayload.status === 400, 'Un payload senza codice testuale deve ricevere 400.');
    }

    const { data: aliceClub, error: aliceClubError } = await alice.client.rpc('create_cineclub', {
        name_param: `Club Alice ${suffix}`
    });
    assertNoError(aliceClubError, 'Creazione club Alice');
    clubs.push(aliceClub.id);
    assert(aliceClub.role === 'admin' && aliceClub.created_by === alice.id, 'Il creatore deve risultare admin del proprio club.');
    assert(typeof aliceClub.invite_code === 'string' && aliceClub.invite_code.length > 0, 'Il club deve avere un codice invito.');

    const { data: bobClub, error: bobClubError } = await bob.client.rpc('create_cineclub', {
        name_param: `Club Bob ${suffix}`
    });
    assertNoError(bobClubError, 'Creazione club Bob');
    clubs.push(bobClub.id);
    assert(bobClub.role === 'admin', 'Il creatore del secondo club deve risultare admin.');

    const { data: aliceRegistry, error: registryError } = await alice.client.rpc('get_my_cineclubs');
    assertNoError(registryError, 'Lettura registry Alice');
    assert(aliceRegistry.length === 1 && aliceRegistry[0].id === aliceClub.id, 'Alice deve vedere soltanto il proprio club.');
    assert(aliceRegistry[0].invite_code === aliceClub.invite_code, 'Il codice invito deve restare stabile nel registry.');

    const badJoin = await invokeJoin(bob.token, 'codice-errato');
    assert(badJoin.status === 400, `Codice errato: atteso 400, ricevuto ${badJoin.status}`);

    const firstJoin = await invokeJoin(bob.token, ` ${aliceClub.invite_code.toLowerCase()} `);
    assert(firstJoin.status === 200 && firstJoin.body?.club?.id === aliceClub.id, 'Il codice valido deve aggiungere Bob al club Alice.');
    assert(firstJoin.body.club.role === 'member', 'Un invitato deve avere il ruolo member.');
    const joinedAt = firstJoin.body.club.joined_at;

    const repeatedJoin = await invokeJoin(bob.token, aliceClub.invite_code);
    assert(repeatedJoin.status === 200, 'Il join ripetuto deve essere idempotente.');
    assert(repeatedJoin.body.club.role === 'member' && repeatedJoin.body.club.joined_at === joinedAt, 'Il join ripetuto non deve promuovere né riscrivere la membership.');
    assert(repeatedJoin.body.club.invite_code === aliceClub.invite_code, 'Il codice invito non deve cambiare quando si ripete il join.');

    const { data: bobRegistry, error: bobRegistryError } = await bob.client.rpc('get_my_cineclubs');
    assertNoError(bobRegistryError, 'Lettura registry Bob');
    assert(bobRegistry.length === 2, 'Bob deve poter appartenere a più club.');
    assert(bobRegistry.some((club) => club.id === aliceClub.id && club.role === 'member'), 'Bob deve risultare member nel club Alice.');
    assert(bobRegistry.some((club) => club.id === bobClub.id && club.role === 'admin'), 'Bob deve conservare il ruolo admin nel club creato da lui.');

    const proposalA = {
        club_id: aliceClub.id,
        tmdb_id: 970000 + (suffix % 1000),
        title: 'Proposta di Alice',
        proposed_by: alice.id
    };
    const { data: insertedProposalA, error: proposalAError } = await alice.client
        .from('cineclub_proposals').insert(proposalA).select('id').single();
    assertNoError(proposalAError, 'Inserimento proposta Alice');
    const proposalB = {
        club_id: bobClub.id,
        tmdb_id: proposalA.tmdb_id,
        title: 'Proposta di Bob',
        proposed_by: bob.id
    };
    const { error: proposalBError } = await bob.client.from('cineclub_proposals').insert(proposalB);
    assertNoError(proposalBError, 'Inserimento proposta nel secondo club');

    const { data: bobSeesAliceClub, error: bobReadError } = await bob.client
        .from('cineclub_proposals').select('id').eq('club_id', aliceClub.id);
    assertNoError(bobReadError, 'Lettura proposte come member');
    assert(bobSeesAliceClub.some((row) => row.id === insertedProposalA.id), 'Il member deve leggere i dati del club di cui fa parte.');

    const { data: aliceSeesOwnClub, error: aliceReadError } = await alice.client
        .from('cineclub_proposals').select('id').eq('club_id', aliceClub.id);
    assertNoError(aliceReadError, 'Lettura proposte come admin');
    assert(aliceSeesOwnClub.some((row) => row.id === insertedProposalA.id), 'L’admin deve leggere i dati del proprio club.');
    const { data: outsiderRows, error: outsiderReadError } = await outsider.client
        .from('cineclub_proposals').select('id').eq('club_id', aliceClub.id);
    assertNoError(outsiderReadError, 'Query RLS utente non membro');
    assert(outsiderRows.length === 0, 'Un non membro non deve leggere proposte di club.');
    const { data: outsiderClubs, error: outsiderClubsError } = await outsider.client.from('cineclubs').select('id');
    assertNoError(outsiderClubsError, 'Directory club non membro');
    assert(outsiderClubs.length === 0, 'Un non membro non deve leggere club o codici invito.');

    const { error: memberRatingError } = await bob.client.from('cineclub_film_ratings').insert({
        club_id: aliceClub.id,
        tmdb_id: proposalA.tmdb_id,
        title: 'Rating member',
        user_id: bob.id,
        rating: 8
    });
    assertNoError(memberRatingError, 'Inserimento rating proprio da member');
    const { error: adminImpersonationError } = await alice.client.from('cineclub_film_ratings').insert({
        club_id: aliceClub.id,
        tmdb_id: proposalA.tmdb_id,
        title: 'Rating impersonato',
        user_id: bob.id,
        rating: 7
    });
    assert(adminImpersonationError, 'Il ruolo admin non deve permettere rating a nome di altri membri.');

    const { error: moveClubError } = await bob.client.from('cineclub_proposals')
        .update({ club_id: bobClub.id }).eq('id', insertedProposalA.id);
    assert(moveClubError, 'Un member non deve poter spostare una proposta tra club.');
    const { error: adminMoveError } = await alice.client.from('cineclub_proposals')
        .update({ club_id: bobClub.id }).eq('id', insertedProposalA.id);
    assert(adminMoveError, 'L’admin non deve poter spostare una proposta tra club.');

    const { error: mismatchedVoteError } = await adminClient.from('cineclub_votes').insert({
        club_id: bobClub.id,
        proposal_id: insertedProposalA.id,
        user_id: bob.id,
        vote_type: 'like'
    });
    assert(mismatchedVoteError?.code === '23503', 'La FK composita deve rifiutare voti legati a una proposta di un altro club.');

} catch (error) {
    testError = error;
} finally {
    const cleanupErrors = [];
    for (const clubId of clubs) {
        const { error } = await adminClient.from('cineclubs').delete().eq('id', clubId);
        if (error) cleanupErrors.push(error);
    }
    for (const userId of users) {
        const { error } = await adminClient.auth.admin.deleteUser(userId);
        if (error) cleanupErrors.push(error);
    }
    if (cleanupErrors.length) {
        testError = new AggregateError([...(testError ? [testError] : []), ...cleanupErrors], 'Pulizia fixture CineClub fallita.');
    }
}
if (testError) throw testError;
console.log(`Edge Function cineclub-join e isolamento multi-club: integrazione ${remote ? 'remota' : 'locale'} superata.`);
