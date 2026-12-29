export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly payload: unknown = null
    ) {
        super(message);
        this.name = 'ApiError';
    }
}
