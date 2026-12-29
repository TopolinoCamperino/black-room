import { defineStore } from 'pinia';

export const useSessionStore = defineStore('session', {
    state: () => ({
        authenticated: false,
        userId: null as string | null
    }),
    actions: {
        setSession(authenticated: boolean, userId: string | null = null) {
            this.authenticated = authenticated;
            this.userId = authenticated ? userId : null;
        }
    }
});
