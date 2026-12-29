export class UserContext {
    private userId: string | null = null;

    setUser(userId: string | null): void {
        this.userId = userId;
    }

    current(): string | null {
        return this.userId;
    }

    require(): string {
        if (!this.userId) {
            throw new Error('Operazione dati disponibile solo dopo il login');
        }
        return this.userId;
    }
}
