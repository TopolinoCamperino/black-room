// Authentication Manager - Uses custom Supabase client only
// Removed official client dependencies

import { SupabaseElectronClient } from './supabase-electron.js';
import { SESSION_STORAGE_KEYS } from '../../app/session/session-storage.ts';
import { appDataLayer } from '../../app/data/app-data-layer.ts';

class AuthManager {
    constructor() {
        this.isInitialized = false;
        this.user = null;
        this.listeners = [];
        this.supabaseClient = null; // Will use custom client only
    }

    async init() {
        try {
            console.log('🔐 Initializing Auth Manager...');

            // Initialize custom Supabase client only
            await this.initializeCustomClient();

            // Nel browser, trasforma il callback HTTPS di Supabase in una sessione locale.
            const callbackResult = await this.supabaseClient.consumeAuthCallbackFromUrl();
            if (callbackResult.error) {
                console.error('Auth callback failed:', callbackResult.error);
            }

            // Setup session monitoring
            this.setupSessionMonitoring();

            // Check for existing session
            await this.checkExistingSession();

            this.isInitialized = true;
            console.log('✅ Auth Manager initialized successfully');

        } catch (error) {
            console.error('❌ Auth Manager initialization failed:', error);
            throw error;
        }
    }

    async initializeCustomClient() {
        console.log('Initializing custom Supabase client...');

        // Wait for config to be available
        if (!window.supabaseConfig) {
            console.log('Waiting for supabaseConfig...');
            await new Promise((resolve) => {
                const checkConfig = () => {
                    if (window.supabaseConfig) {
                        resolve();
                    } else {
                        setTimeout(checkConfig, 100);
                    }
                };
                checkConfig();
            });
        }

        // Initialize custom client
        this.supabaseClient = new SupabaseElectronClient(window.supabaseConfig);
        console.log('✅ Custom Supabase client initialized');
    }

    setupSessionMonitoring() {
        // Monitor session changes using custom client
        if (this.supabaseClient && this.supabaseClient.onAuthStateChange) {
            this.supabaseClient.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_IN' && session?.user) {
                    this.user = session.user;
                    appDataLayer.setCurrentUser(this.user.id);
                    this.notifyListeners('login', this.user);
                } else if (event === 'SIGNED_OUT') {
                    this.user = null;
                    this.notifyListeners('logout', null);
                }
            });
        }
    }

    async checkExistingSession() {
        try {
            const session = await this.supabaseClient.getSession();

            if (session?.user) {
                const previousUserId = this.user?.id;
                const isNewUser = previousUserId && previousUserId !== session.user.id;

                // Only clear cache if switching between different users (not on first load)
                if (isNewUser) {
                    console.log('🔄 Different user detected in session, clearing caches...');
                    await appDataLayer.clearUser(previousUserId);
                    this.clearAllCaches();
                    this.forceDataReload();
                }

                this.user = session.user;
                appDataLayer.setCurrentUser(this.user.id);
                this.notifyListeners('login', this.user);
            } else {
                console.log('❌ No existing session found');
            }

        } catch (error) {
            console.error('Session check failed:', error);
        }
    }

    async signIn(email, password, rememberMe = true) {
        try {
            // PULISCI IMMEDIATAMENTE TUTTA LA CACHE PRIMA DEL LOGIN
            console.log('🧹 Clearing all caches before login...');
            this.clearAllCaches();

            const result = await this.supabaseClient.signInWithPassword({
                email,
                password
            });

            if (result.error) {
                console.error('Login error:', result.error);
                throw new Error(result.error.message);
            }

            if (result.user) {
                this.user = result.user;
                appDataLayer.setCurrentUser(this.user.id);
                // Listener notification is handled by SupabaseElectronClient callback
                // this.notifyListeners('login', this.user);
                return { success: true, user: this.user };
            }

            throw new Error('Login failed - no user returned');

        } catch (error) {
            console.error('Login failed:', error);
            throw error;
        }
    }

    async signUp(email, password, { displayName }) {
        try {
            const result = await this.supabaseClient.signUp({
                email,
                password,
                options: {
                    data: {
                        display_name: displayName
                    }
                }
            });

            if (result.error) {
                console.error('Registration error:', result.error);
                throw new Error(result.error.message);
            }

            console.log('✅ Registration successful. Check email for confirmation.');
            return {
                success: true,
                emailConfirmationRequired: true,
                data: result,
                user: result.user
            };

        } catch (error) {
            console.error('Registration failed:', error);
            throw error;
        }
    }

    async resetPasswordForEmail(email) {
        try {
            // Use custom client only - no dual path logic
            const result = await this.supabaseClient.resetPasswordForEmail(email);

            if (result.error) {
                console.error('Reset password error:', result.error);
                throw new Error(result.error.message);
            }

            console.log('✅ Password reset email sent successfully');
            return {
                success: true,
                message: 'Email di reset password inviata. Controlla la tua casella di posta.'
            };

        } catch (error) {
            console.error('Reset password failed:', error);
            throw error;
        }
    }

    async updatePassword(newPassword, accessToken = null) {
        try {
            console.log('🔑 Updating password for current user');

            // If accessToken is provided (for password reset), use it
            if (accessToken) {
                console.log('🔑 Using access token for password reset');
                const result = await this.supabaseClient.updateUserWithToken(accessToken, {
                    password: newPassword
                });

                if (result.error) {
                    console.error('Update password error:', result.error);
                    throw new Error(result.error.message);
                }
            } else {
                // Standard password update for authenticated user
                const result = await this.supabaseClient.updateUser({
                    password: newPassword
                });

                if (result.error) {
                    console.error('Update password error:', result.error);
                    throw new Error(result.error.message);
                }
            }

            console.log('✅ Password updated successfully');
            return { success: true, message: 'Password aggiornata con successo' };

        } catch (error) {
            console.error('Update password failed:', error);
            throw error;
        }
    }

    async updateEmail(email) {
        const result = await this.supabaseClient.updateUser({ email });
        if (result.error) throw new Error(result.error.message);
        if (result.user) this.user = result.user;
        return result.user ?? this.user;
    }

    async updateUserMetadata(changes) {
        const result = await this.supabaseClient.updateUser({ data: changes });
        if (result.error) throw new Error(result.error.message);
        if (result.user) this.user = result.user;
        return result.user ?? this.user;
    }

    async deleteAccount() {
        try {
            console.log('⚠️ Deleting user account...');

            await appDataLayer.profile.deleteAccountData();

            console.log('✅ Account data deleted successfully');

            // 2. Sign out the user
            await this.logout();

            return { success: true };

        } catch (error) {
            console.error('Delete account warning:', error);
            // Even if backend fails, try to logout locally
            await this.logout();
            throw error;
        }
    }

    async logout() {

        try {
            console.log('🚪 Logging out user...');
            const userId = this.user?.id ?? appDataLayer.users.current();

            const result = await this.supabaseClient.signOut();

            if (result.error) {
                console.error('Logout error:', result.error);
                throw new Error(result.error.message);
            }

            if (userId) await appDataLayer.clearUser(userId);
            appDataLayer.setCurrentUser(null);
            this.user = null;
            console.log('✅ Logout successful');

            // Pulisci tutte le cache
            this.clearAllCaches();

            return { success: true };

        } catch (error) {
            console.error('Logout failed:', error);
            throw error;
        }
    }

    clearAllCaches() {
        console.log('🧹 Clearing all caches (Aggressive Mode)...');

        // 1. Save preferences and session we want to keep
        const language = localStorage.getItem(SESSION_STORAGE_KEYS.language);
        const rememberMe = localStorage.getItem(SESSION_STORAGE_KEYS.rememberMe);
        const supabaseSession = localStorage.getItem(SESSION_STORAGE_KEYS.supabaseSession); // CRITICAL: Preserve auth session

        // 2. NUKE EVERYTHING from localStorage
        // This is the only way to be 100% sure we don't leave debris
        localStorage.clear();

        // 3. Restore preferences and session
        if (language) localStorage.setItem(SESSION_STORAGE_KEYS.language, language);
        if (rememberMe) localStorage.setItem(SESSION_STORAGE_KEYS.rememberMe, rememberMe);
        if (supabaseSession) localStorage.setItem(SESSION_STORAGE_KEYS.supabaseSession, supabaseSession); // Restore session

        console.log('🧹 LocalStorage wiped (preferences and session preserved)');

        // 4. Clear memory caches
        if (window.userMoviesCache) window.userMoviesCache.clear();
        if (window.avatarCache) window.avatarCache.clear();
        if (window.TopRatedCache) window.TopRatedCache.clear();
        if (window.apiCache) window.apiCache.clear();
        if (window.movieDetailsCache) window.movieDetailsCache.clear();
        if (window.authTokenCache) window.authTokenCache.clear();
        if (window.friendlistCache) window.friendlistCache.clear();
        if (window.statsCache) window.statsCache.clear();

        // 5. Force Database cache clear if available
        if (window.movieTracker && window.movieTracker.database) {
            if (window.movieTracker.database.invalidateDataCache) {
                window.movieTracker.database.invalidateDataCache();
            }
        }

        // 6. Clear session storage as well (just in case)
        sessionStorage.clear();

        console.log('✅ All caches cleared successfully');
    }





    // Alias for signOut (for compatibility with components that call signOut)
    async signOut() {
        return await this.logout();
    }

    getCurrentUser() {
        return this.user;
    }

    isUserAuthenticated() {
        return this.user !== null;
    }

    isAuthenticated() {
        return !!this.user;
    }

    getUserEmail() {
        return this.user?.email || null;
    }

    getDisplayName() {
        return this.user?.user_metadata?.display_name || this.user?.email || 'User';
    }

    async getAccessToken() {
        try {
            const session = await this.supabaseClient.getSession();
            return session?.access_token || null;
        } catch (error) {
            console.error('Failed to get access token:', error);
            return null;
        }
    }

    async checkAuthState() {
        try {
            const session = await this.supabaseClient.getSession();
            if (session?.user) {
                this.user = session.user;
                return true;
            }
            return false;
        } catch (error) {
            console.error('Auth state check failed:', error);
            return false;
        }
    }

    async refreshAuthState() {
        await this.checkExistingSession();
    }

    addListener(callback) {
        this.listeners.push(callback);
    }

    removeListener(callback) {
        this.listeners = this.listeners.filter(listener => listener !== callback);
    }

    notifyListeners(event, user) {
        this.listeners.forEach(callback => {
            try {
                callback(event, user);
            } catch (error) {
                console.error('Auth listener error:', error);
            }
        });
    }
}

// Export singleton instance
export const authManager = new AuthManager();

// Make globally available
window.authManager = authManager;
