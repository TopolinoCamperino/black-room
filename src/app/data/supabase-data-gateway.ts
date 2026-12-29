import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadSupabaseConfig, type SupabasePublicConfig } from '../config/runtime-config';
import type { Database } from '../../types/database.generated';
import { ApiError } from './api-error';
import type {
    DataGateway,
    SupabaseOperationResult
} from './contracts';

export interface AuthTokenProvider {
    getAccessToken(): Promise<string | null>;
    refreshAuthState?(): Promise<unknown>;
}

interface GatewayOptions {
    auth?: AuthTokenProvider;
    configLoader?: () => Promise<SupabasePublicConfig>;
    fetcher?: typeof fetch;
}

function resultStatus(result: SupabaseOperationResult<unknown>): number {
    return typeof result.status === 'number' ? result.status : 500;
}

async function parseBody(response: Response): Promise<unknown> {
    if (response.status === 204) return undefined;
    const text = await response.text();
    if (!text) return undefined;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

export class SupabaseDataGateway implements DataGateway {
    private readonly auth?: AuthTokenProvider;
    private readonly configLoader: () => Promise<SupabasePublicConfig>;
    private readonly fetcher: typeof fetch;
    private configPromise: Promise<SupabasePublicConfig> | null = null;
    private clientPromise: Promise<SupabaseClient<Database>> | null = null;

    constructor(options: GatewayOptions = {}) {
        this.auth = options.auth;
        this.configLoader = options.configLoader ?? loadSupabaseConfig;
        this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
    }

    async execute<T>(
        operation: (
            client: SupabaseClient<Database>
        ) => PromiseLike<SupabaseOperationResult<T | null>>
    ): Promise<T> {
        return (await this.executeWithMeta(operation)).data;
    }

    async executeWithMeta<T>(
        operation: (
            client: SupabaseClient<Database>
        ) => PromiseLike<SupabaseOperationResult<T | null>>
    ): Promise<{ data: T; count: number | null; status: number }> {
        return this.withRefreshRetry(async () => {
            const client = await this.createAuthenticatedClient();
            const result = await operation(client);
            const status = resultStatus(result);
            if (result.error) {
                throw new ApiError(result.error.message, status, result.error);
            }
            return {
                data: result.data as T,
                count: result.count ?? null,
                status
            };
        });
    }

    async invoke<T>(
        functionName: string,
        options: {
            method?: 'POST' | 'DELETE';
            body?: unknown;
            signal?: AbortSignal;
        } = {}
    ): Promise<T> {
        return this.withRefreshRetry(async () => {
            const config = await this.getConfig();
            const accessToken = await this.auth?.getAccessToken();
            const headers = new Headers({
                Accept: 'application/json',
                apikey: config.anonKey,
                Authorization: `Bearer ${accessToken ?? config.anonKey}`
            });
            let body: BodyInit | undefined;
            if (options.body !== undefined) {
                headers.set('Content-Type', 'application/json');
                body = JSON.stringify(options.body);
            }

            const response = await this.fetcher(
                `${config.url.replace(/\/$/, '')}/functions/v1/${encodeURIComponent(functionName)}`,
                {
                    method: options.method ?? 'POST',
                    headers,
                    body,
                    signal: options.signal
                }
            );
            const payload = await parseBody(response);
            if (!response.ok) {
                const candidate = payload as { error?: string; message?: string } | null;
                throw new ApiError(
                    candidate?.message ?? candidate?.error
                        ?? `Edge Function non riuscita (${response.status})`,
                    response.status,
                    payload
                );
            }
            return payload as T;
        });
    }

    private async getConfig(): Promise<SupabasePublicConfig> {
        this.configPromise ??= this.configLoader();
        return this.configPromise;
    }

    private async createAuthenticatedClient(): Promise<SupabaseClient<Database>> {
        this.clientPromise ??= this.createClient();
        return this.clientPromise;
    }

    private async createClient(): Promise<SupabaseClient<Database>> {
        const config = await this.getConfig();
        return createClient<Database>(config.url, config.anonKey, {
            accessToken: async () => this.auth?.getAccessToken() ?? null
        });
    }

    private async withRefreshRetry<T>(operation: () => Promise<T>): Promise<T> {
        try {
            return await operation();
        } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 401 || !this.auth?.refreshAuthState) {
                throw error;
            }
            await this.auth.refreshAuthState();
            return operation();
        }
    }
}
