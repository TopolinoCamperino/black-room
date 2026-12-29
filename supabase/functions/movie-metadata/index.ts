import '@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from '@supabase/supabase-js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const tmdbPaths = [
  /^discover\/movie$/,
  /^search\/(movie|person)$/,
  /^movie\/top_rated$/,
  /^trending\/movie\/week$/,
  /^movie\/upcoming$/,
  /^movie\/\d+(\/(videos|credits|recommendations))?$/,
  /^genre\/movie\/list$/,
  /^person\/\d+(\/(movie_credits|tv_credits))?$/,
];
const tmdbParams = new Set([
  'language', 'page', 'query', 'sort_by', 'with_genres',
  'primary_release_date.gte', 'primary_release_date.lte',
  'vote_average.gte', 'vote_count.gte',
]);
const omdbParams = new Set(['i', 'plot']);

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
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Metodo non consentito' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const publishableKey = readKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
  const authorization = request.headers.get('Authorization');
  if (!supabaseUrl || !publishableKey) return jsonResponse({ error: 'Configurazione incompleta' }, 500);
  if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Autenticazione richiesta' }, 401);

  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return jsonResponse({ error: 'Sessione non valida' }, 401);

  let payload: {
    provider?: unknown;
    path?: unknown;
    params?: unknown;
  };
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Payload JSON non valido' }, 400);
  }

  const provider = payload.provider;
  const path = typeof payload.path === 'string'
    ? payload.path.replace(/^\/+|\/+$/g, '')
    : '';
  const params = payload.params && typeof payload.params === 'object' && !Array.isArray(payload.params)
    ? payload.params as Record<string, unknown>
    : {};

  let upstream: URL;
  let allowedParams: Set<string>;
  if (provider === 'tmdb') {
    if (!tmdbPaths.some((pattern) => pattern.test(path))) {
      return jsonResponse({ error: 'Percorso TMDb non consentito' }, 400);
    }
    const apiKey = Deno.env.get('TMDB_API_KEY');
    if (!apiKey) return jsonResponse({ error: 'Servizio TMDb non configurato' }, 500);
    upstream = new URL(`https://api.themoviedb.org/3/${path}`);
    upstream.searchParams.set('api_key', apiKey);
    allowedParams = tmdbParams;
  } else if (provider === 'omdb') {
    if (path) return jsonResponse({ error: 'Percorso OMDb non consentito' }, 400);
    const apiKey = Deno.env.get('OMDB_API_KEY');
    if (!apiKey) return jsonResponse({ error: 'Servizio OMDb non configurato' }, 500);
    upstream = new URL('https://www.omdbapi.com/');
    upstream.searchParams.set('apikey', apiKey);
    allowedParams = omdbParams;
  } else {
    return jsonResponse({ error: 'Provider non valido' }, 400);
  }

  for (const [key, value] of Object.entries(params)) {
    const upcomingRegion = provider === 'tmdb' && path === 'movie/upcoming' && key === 'region';
    if ((!allowedParams.has(key) && !upcomingRegion) || typeof value !== 'string' ||
      value.length > 256 || (upcomingRegion && !/^[A-Z]{2}$/.test(value))) {
      return jsonResponse({ error: `Parametro non consentito: ${key}` }, 400);
    }
    upstream.searchParams.set(key, value);
  }

  const response = await fetch(upstream, { headers: { Accept: 'application/json' } });
  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
