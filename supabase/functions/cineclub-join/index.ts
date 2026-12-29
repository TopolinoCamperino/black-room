import '@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from '@supabase/supabase-js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function readPublishableKey(): string | null {
  const configuredKeys = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (configuredKeys) {
    try {
      const keys = JSON.parse(configuredKeys) as Record<string, string>;
      if (keys.default) return keys.default;
    } catch {
      // Continue with the legacy local-development variable.
    }
  }
  return Deno.env.get('SUPABASE_ANON_KEY') ?? null;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Metodo non consentito' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publishableKey = readPublishableKey();
  const authorization = request.headers.get('Authorization');
  if (!supabaseUrl || !publishableKey) {
    return jsonResponse({ error: 'Configurazione servizio incompleta' }, 500);
  }
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Autenticazione richiesta' }, 401);
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return jsonResponse({ error: 'Sessione non valida' }, 401);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Payload JSON non valido' }, 400);
  }
  const code = payload && typeof payload === 'object' ? (payload as { code?: unknown }).code : undefined;
  if (typeof code !== 'string' || code.trim().length === 0 || code.length > 128) {
    return jsonResponse({ error: 'Codice richiesto' }, 400);
  }

  const { data: club, error } = await userClient.rpc('join_cineclub', {
    code_param: code.trim(),
  });
  if (error) {
    if (error.code === '42501') return jsonResponse({ error: 'Accesso non consentito' }, 403);
    if (error.code === '22023') return jsonResponse({ error: 'Codice non valido' }, 400);
    return jsonResponse({ error: 'Impossibile unirsi al CineClub' }, 500);
  }

  return jsonResponse({ success: true, club });
});
