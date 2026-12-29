import type { Database } from '../../types/database.generated';
import type { SupabaseClient } from '@supabase/supabase-js';

type PublicTables = Database['public']['Tables'];

export type MovieCacheRow = PublicTables['movies_cache']['Row'];
export type UserMovieRow = PublicTables['user_movies']['Row'];
export type UserProfileRow = PublicTables['user_profiles']['Row'];

export type MovieListStatus = 'watched' | 'watchlist' | 'favorite';

export interface SupabaseOperationError {
    message: string;
    code?: string;
    details?: string;
    hint?: string;
}

export interface SupabaseOperationResult<T> {
    data: T;
    error: SupabaseOperationError | null;
    count?: number | null;
    status?: number;
}

export interface DataGateway {
    execute<T>(
        operation: (
            client: SupabaseClient<Database>
        ) => PromiseLike<SupabaseOperationResult<T | null>>
    ): Promise<T>;
    executeWithMeta<T>(
        operation: (
            client: SupabaseClient<Database>
        ) => PromiseLike<SupabaseOperationResult<T | null>>
    ): Promise<{ data: T; count: number | null; status: number }>;
    invoke<T>(
        functionName: string,
        options?: {
            method?: 'POST' | 'DELETE';
            body?: unknown;
            signal?: AbortSignal;
        }
    ): Promise<T>;
}
