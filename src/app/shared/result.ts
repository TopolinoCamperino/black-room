export type Result<T, E = Error> =
    | { ok: true; value: T }
    | { ok: false; error: E };

export interface ApiErrorPayload {
    error: string;
    message?: string;
    code?: string;
}
