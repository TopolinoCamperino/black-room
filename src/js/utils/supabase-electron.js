// Custom Supabase client implementation for Electron
// Unified client that bypasses official Supabase redirectTo issues

import {
    authCallbackParameters,
    authRedirectUrl,
    clearAuthCallbackFromAddressBar,
    isElectronRuntime
} from './runtime-urls.js';

export class SupabaseElectronClient {
    constructor(config) {
        this.config = config;
        this.authCallback = null;
        this._refreshTimer = null;
    }

    // Auth state change listener
    onAuthStateChange(callback) {
        this.authCallback = callback;
        return { data: { subscription: {} } };
    }

    /**
     * Schedule a proactive token refresh 5 minutes before expiry.
     * Mirrors the behaviour of the official @supabase/supabase-js client.
     * @param {number|null} expiresAt - Unix timestamp (seconds)
     */
    _scheduleRefresh(expiresAt) {
        if (this._refreshTimer) {
            clearTimeout(this._refreshTimer);
            this._refreshTimer = null;
        }
        if (!expiresAt) return;

        const now = Math.floor(Date.now() / 1000);
        const secondsUntilExpiry = expiresAt - now;
        // Refresh 5 min before expiry; if less than 5 min remain, refresh in 10 s
        const refreshInMs = Math.max(10_000, (secondsUntilExpiry - 300) * 1000);

        this._refreshTimer = setTimeout(async () => {
            try {
                const raw = localStorage.getItem('supabase_session');
                if (!raw) return;
                const session = JSON.parse(raw);
                if (!session.refresh_token) return;

                const result = await this.refreshSession(session.refresh_token);
                if (result.session) {
                    // Reschedule with new expiry
                    this._scheduleRefresh(result.session.expires_at);
                    if (this.authCallback) {
                        this.authCallback('TOKEN_REFRESHED', result.session);
                    }
                }
            } catch (_) {
                // Silent — next getSession() call will handle lazy refresh
            }
        }, refreshInMs);
    }

    async checkDisplayNameExists(displayName) {


        try {
            // The RPC checks normalized nicknames in the canonical profile table.
            const response = await fetch(`${this.config.url}/rest/v1/rpc/check_display_name_exists`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.config.anonKey,
                    'Authorization': `Bearer ${this.config.anonKey}`
                },
                body: JSON.stringify({
                    display_name_param: displayName
                })
            });

            if (response.ok) {
                const exists = await response.json();
                return exists;
            }

            // Fallback: if RPC doesn't exist, assume name is available
            return false;
        } catch (error) {

            return false;
        }
    }

    async signUp({ email, password, options = {} }) {


        // Check if display name already exists
        if (options.data?.display_name) {
            const displayNameExists = await this.checkDisplayNameExists(options.data.display_name);
            if (displayNameExists) {
                throw new Error('Display name already taken');
            }
        }

        try {
            const signupUrl = new URL(`${this.config.url}/auth/v1/signup`);
            signupUrl.searchParams.set('redirect_to', authRedirectUrl('signup'));
            const response = await fetch(signupUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.config.anonKey,
                    'Authorization': `Bearer ${this.config.anonKey}`
                },
                body: JSON.stringify({
                    email,
                    password,
                    data: options.data || {}
                })
            });

            const data = await response.json();

            if (!response.ok) {
                // A concurrent signup may have reserved the name after our preflight.
                if (options.data?.display_name && await this.checkDisplayNameExists(options.data.display_name)) {
                    return { user: null, session: null, error: new Error('Display name already taken') };
                }
                return { user: null, session: null, error: new Error(data.message || 'SignUp failed') };
            }



            // Check if email confirmation is required (normal case)
            // Also enforce check: if session exists but email not confirmed, treat as confirmation required
            const isEmailConfirmed = data.user && data.user.email_confirmed_at;

            if ((data.user && !data.session) || (data.session && !isEmailConfirmed)) {
                if (data.session) {
                    console.warn('⛔ Registration: Session granted but email not confirmed. Blocking auto-login.');
                }

                return {
                    user: data.user,
                    session: null,
                    error: null,
                    emailConfirmationRequired: true
                };
            }

            // Auto-login case (only if confirmed)
            if (data.session && this.authCallback) {
                // IMPORTANT: Persist session to localStorage just like signInWithPassword
                // This ensures getSession() returns the correct token for subsequent requests
                const sessionData = {
                    access_token: data.session.access_token,
                    refresh_token: data.session.refresh_token,
                    expires_at: data.session.expires_at,
                    user: data.session.user
                };
                localStorage.setItem('supabase_session', JSON.stringify(sessionData));
                this._scheduleRefresh(data.session.expires_at);

                this.authCallback('SIGNED_IN', data.session);
            }

            return { user: data.user, session: data.session, error: null };

        } catch (error) {

            return { user: null, session: null, error };
        }
    }

    async signInWithPassword({ email, password }) {


        try {
            const response = await fetch(`${this.config.url}/auth/v1/token?grant_type=password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.config.anonKey,
                    'Authorization': `Bearer ${this.config.anonKey}`
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {

                return { user: null, session: null, error: new Error(data.error_description || data.message || 'SignIn failed') };
            }



            // Store session for persistence and schedule proactive refresh
            if (data.access_token) {
                const sessionData = {
                    access_token: data.access_token,
                    refresh_token: data.refresh_token,
                    expires_at: data.expires_at,
                    user: data.user
                };
                localStorage.setItem('supabase_session', JSON.stringify(sessionData));
                this._scheduleRefresh(data.expires_at);
            }

            // Trigger auth state change
            if (this.authCallback) {
                this.authCallback('SIGNED_IN', {
                    access_token: data.access_token,
                    refresh_token: data.refresh_token,
                    expires_at: data.expires_at,
                    user: data.user
                });
            }

            return {
                user: data.user,
                session: {
                    access_token: data.access_token,
                    refresh_token: data.refresh_token,
                    expires_at: data.expires_at,
                    user: data.user
                },
                error: null
            };

        } catch (error) {

            return { user: null, session: null, error };
        }
    }

    async signOut() {


        try {
            // Get current session for logout API call
            const session = await this.getSession();

            if (session?.access_token) {
                // Call Supabase logout endpoint
                await fetch(`${this.config.url}/auth/v1/logout`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${session.access_token}`,
                        'apikey': this.config.anonKey
                    }
                });
            }

            // Clear local session
            localStorage.removeItem('supabase_session');

            // Trigger auth state change
            if (this.authCallback) {
                this.authCallback('SIGNED_OUT', null);
            }


            return { error: null };

        } catch (error) {

            // Still clear local session even if API call fails
            localStorage.removeItem('supabase_session');

            if (this.authCallback) {
                this.authCallback('SIGNED_OUT', null);
            }

            return { error: null }; // Don't fail signout
        }
    }

    async getSession() {
        try {
            const sessionData = localStorage.getItem('supabase_session');
            if (!sessionData) {
                return null;
            }

            const session = JSON.parse(sessionData);

            // Check if session is expired
            if (session.expires_at && session.expires_at < Math.floor(Date.now() / 1000)) {


                // Try to refresh the session
                const refreshResult = await this.refreshSession(session.refresh_token);
                if (refreshResult.session) {
                    return refreshResult.session;
                } else {
                    // Refresh failed, clear session
                    localStorage.removeItem('supabase_session');
                    return null;
                }
            }

            // Session valid — ensure proactive refresh is scheduled (e.g. after app restart)
            if (!this._refreshTimer) {
                this._scheduleRefresh(session.expires_at);
            }
            return session;

        } catch (error) {

            return null;
        }
    }

    async refreshSession(refreshToken) {
        try {
            const response = await fetch(`${this.config.url}/auth/v1/token?grant_type=refresh_token`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.config.anonKey,
                    'Authorization': `Bearer ${this.config.anonKey}`
                },
                body: JSON.stringify({
                    refresh_token: refreshToken
                })
            });

            const data = await response.json();

            if (!response.ok) {

                return { session: null, error: new Error(data.message || 'Refresh failed') };
            }

            // Store new session and reschedule proactive refresh
            const newSession = {
                access_token: data.access_token,
                refresh_token: data.refresh_token,
                expires_at: data.expires_at,
                user: data.user
            };

            localStorage.setItem('supabase_session', JSON.stringify(newSession));
            this._scheduleRefresh(data.expires_at);

            return { session: newSession, error: null };

        } catch (error) {

            return { session: null, error };
        }
    }

    async resetPasswordForEmail(email) {

        try {
            const recoveryUrl = new URL(`${this.config.url}/auth/v1/recover`);
            recoveryUrl.searchParams.set('redirect_to', authRedirectUrl('recovery'));
            const response = await fetch(recoveryUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.config.anonKey,
                    'Authorization': `Bearer ${this.config.anonKey}`
                },
                body: JSON.stringify({ email })
            });



            const data = await response.json();


            if (!response.ok) {

                return { error: new Error(data.message || 'Reset password failed') };
            }


            return { error: null };

        } catch (error) {

            return { error };
        }
    }

    async updateUser(updates) {
        try {
            const session = await this.getSession();
            if (!session?.access_token) {
                throw new Error('No active session');
            }

            const userUrl = new URL(`${this.config.url}/auth/v1/user`);
            if (updates.email) {
                userUrl.searchParams.set('redirect_to', authRedirectUrl('emailChange'));
            }
            const response = await fetch(userUrl, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session.access_token}`,
                    'apikey': this.config.anonKey
                },
                body: JSON.stringify(updates)
            });

            const data = await response.json();

            if (!response.ok) {
                console.error('❌ Supabase updateUser error details:', data);
                return { user: null, error: new Error(data.message || data.error_description || 'Update user failed') };
            }

            // Update stored session with new user data
            const currentSession = await this.getSession();
            if (currentSession) {
                currentSession.user = data;
                localStorage.setItem('supabase_session', JSON.stringify(currentSession));
            }

            return { user: data, error: null };

        } catch (error) {
            return { user: null, error };
        }
    }

    async updateUserEmail(newEmail) {
        try {
            const session = await this.getSession();
            if (!session?.access_token) {
                throw new Error('No active session');
            }

            const userUrl = new URL(`${this.config.url}/auth/v1/user`);
            userUrl.searchParams.set('redirect_to', authRedirectUrl('emailChange'));
            const response = await fetch(userUrl, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session.access_token}`,
                    'apikey': this.config.anonKey
                },
                body: JSON.stringify({
                    email: newEmail
                })
            });

            const data = await response.json();

            if (!response.ok) {
                return { user: null, error: new Error(data.message || 'Update email failed') };
            }

            return { user: data, error: null };

        } catch (error) {
            return { user: null, error };
        }
    }

    async confirmEmailChange(token) {
        try {
            const response = await fetch(`${this.config.url}/auth/v1/verify`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.config.anonKey
                },
                body: JSON.stringify({
                    token_hash: token,
                    type: 'email_change'
                })
            });

            const data = await response.json();

            if (!response.ok) {
                return { user: null, error: new Error(data.message || data.error_description || 'Email confirmation failed') };
            }

            return { user: data.user, error: null };

        } catch (error) {
            return { user: null, error };
        }
    }

    async updateUserWithToken(accessToken, updates) {


        try {
            const response = await fetch(`${this.config.url}/auth/v1/user`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`,
                    'apikey': this.config.anonKey
                },
                body: JSON.stringify(updates)
            });

            const data = await response.json();

            if (!response.ok) {

                return { user: null, error: new Error(data.message || 'Update user failed') };
            }


            return { user: data, error: null };

        } catch (error) {

            return { user: null, error };
        }
    }

    async setSession(sessionData) {


        try {
            if (sessionData?.access_token) {
                localStorage.setItem('supabase_session', JSON.stringify(sessionData));

                if (this.authCallback) {
                    this.authCallback('SIGNED_IN', sessionData);
                }
            }

            return { session: sessionData, error: null };

        } catch (error) {

            return { session: null, error };
        }
    }

    async consumeAuthCallbackFromUrl() {
        if (isElectronRuntime()) return { session: null, error: null };

        const parameters = authCallbackParameters();
        if (parameters.get('type') === 'recovery') {
            return { session: null, error: null };
        }

        const callbackError = parameters.get('error_description') || parameters.get('error');
        if (callbackError) {
            clearAuthCallbackFromAddressBar();
            return { session: null, error: new Error(callbackError) };
        }

        const accessToken = parameters.get('access_token');
        const refreshToken = parameters.get('refresh_token');
        if (!accessToken || !refreshToken) return { session: null, error: null };

        try {
            const response = await fetch(`${this.config.url}/auth/v1/user`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'apikey': this.config.anonKey
                }
            });
            const user = await response.json();
            if (!response.ok) {
                throw new Error(user.message || user.error_description || 'Conferma email non valida');
            }

            const expiresAt = Number(parameters.get('expires_at')) ||
                Math.floor(Date.now() / 1000) + Number(parameters.get('expires_in') || 3600);
            const session = {
                access_token: accessToken,
                refresh_token: refreshToken,
                expires_at: expiresAt,
                user
            };
            localStorage.setItem('supabase_session', JSON.stringify(session));
            this._scheduleRefresh(expiresAt);
            clearAuthCallbackFromAddressBar();
            return { session, error: null };
        } catch (error) {
            clearAuthCallbackFromAddressBar();
            return { session: null, error };
        }
    }
}
