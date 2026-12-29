import '@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from '@supabase/supabase-js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'DELETE, POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function readKey(jsonName: string, legacyName: string): string | null {
  const jsonValue = Deno.env.get(jsonName);
  if (jsonValue) {
    try {
      const keys = JSON.parse(jsonValue) as Record<string, string>;
      if (keys.default) return keys.default;
    } catch {
      // Local development uses the legacy variable below.
    }
  }
  return Deno.env.get(legacyName) ?? null;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (!['DELETE', 'POST'].includes(request.method)) {
    return jsonResponse({ error: 'Metodo non consentito' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publishableKey = readKey(
    'SUPABASE_PUBLISHABLE_KEYS',
    'SUPABASE_ANON_KEY',
  );
  const secretKey = readKey(
    'SUPABASE_SECRET_KEYS',
    'SUPABASE_SERVICE_ROLE_KEY',
  );
  const authorization = request.headers.get('Authorization');

  if (!supabaseUrl || !publishableKey || !secretKey) {
    return jsonResponse({ error: 'Configurazione servizio incompleta' }, 500);
  }
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Autenticazione richiesta' }, 401);
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } =
    await userClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: 'Sessione non valida' }, 401);
  }

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const userId = userData.user.id;

  for (const [table, column] of [
    ['activity_log', 'user_id'],
    ['user_movies', 'user_id'],
  ] as const) {
    const { error } = await adminClient
      .from(table)
      .delete()
      .eq(column, userId);
    if (error) {
      return jsonResponse({ error: 'Impossibile eliminare i dati account' }, 500);
    }
  }

  const { error: deleteUserError } =
    await adminClient.auth.admin.deleteUser(userId);
  if (deleteUserError) {
    return jsonResponse({ error: 'Impossibile eliminare account' }, 500);
  }

  return jsonResponse({ success: true });
});
