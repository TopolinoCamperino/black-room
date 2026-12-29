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
  if (request.method !== 'POST') {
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
  const tmdbApiKey = Deno.env.get('TMDB_API_KEY');
  const authorization = request.headers.get('Authorization');

  if (!supabaseUrl || !publishableKey || !secretKey || !tmdbApiKey) {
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

  let payload: { movieId?: unknown; tmdb_id?: unknown; language?: unknown };
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Payload JSON non valido' }, 400);
  }

  const movieId = Number(payload.movieId ?? payload.tmdb_id);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return jsonResponse({ error: 'movieId non valido' }, 400);
  }

  const language = typeof payload.language === 'string'
    ? payload.language
    : 'it-IT';
  if (!/^[a-z]{2}-[A-Z]{2}$/.test(language)) {
    return jsonResponse({ error: 'Lingua non valida' }, 400);
  }

  const tmdbUrl = new URL(`https://api.themoviedb.org/3/movie/${movieId}`);
  tmdbUrl.searchParams.set('api_key', tmdbApiKey);
  tmdbUrl.searchParams.set('language', language);
  tmdbUrl.searchParams.set(
    'append_to_response',
    'credits,videos,external_ids',
  );

  const tmdbResponse = await fetch(tmdbUrl, {
    headers: { Accept: 'application/json' },
  });
  if (tmdbResponse.status === 404) {
    return jsonResponse({ error: 'Film non trovato' }, 404);
  }
  if (!tmdbResponse.ok) {
    return jsonResponse({ error: 'Servizio metadata non disponibile' }, 502);
  }

  const movie = await tmdbResponse.json();
  const director = movie.credits?.crew?.find(
    (person: { job?: string }) => person.job === 'Director',
  )?.name ?? null;
  const trailer = movie.videos?.results?.find(
    (video: { site?: string; type?: string; official?: boolean }) =>
      video.site === 'YouTube' &&
      video.type === 'Trailer' &&
      video.official === true,
  ) ?? movie.videos?.results?.find(
    (video: { site?: string; type?: string }) =>
      video.site === 'YouTube' && video.type === 'Trailer',
  );

  const movieRecord = {
    tmdb_id: movie.id,
    title: movie.title || movie.original_title || 'Titolo non disponibile',
    original_title: movie.original_title ?? null,
    overview: movie.overview ?? null,
    release_date: movie.release_date ?? null,
    runtime: movie.runtime ?? null,
    rating: movie.vote_average ?? null,
    vote_count: movie.vote_count ?? null,
    popularity: movie.popularity ?? null,
    poster_path: movie.poster_path ?? null,
    backdrop_path: movie.backdrop_path ?? null,
    genres: Array.isArray(movie.genres) ? movie.genres : [],
    director,
    movie_cast: Array.isArray(movie.credits?.cast)
      ? movie.credits.cast.slice(0, 12).map((person: Record<string, unknown>) => ({
        id: person.id,
        name: person.name,
        character: person.character,
        profile_path: person.profile_path,
        order: person.order,
      }))
      : [],
    trailer_key: trailer?.key ?? null,
    imdb_id: movie.external_ids?.imdb_id ?? movie.imdb_id ?? null,
  };

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: cachedMovie, error: cacheError } = await adminClient
    .from('movies_cache')
    .upsert(movieRecord, { onConflict: 'tmdb_id' })
    .select()
    .single();

  if (cacheError || !cachedMovie) {
    return jsonResponse({ error: 'Impossibile aggiornare la cache film' }, 500);
  }

  return jsonResponse({ movie: cachedMovie });
});
