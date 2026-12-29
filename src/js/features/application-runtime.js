import { setSanitizedHtml } from '../utils/safe-dom.js';

export const applicationRuntimeMethods = {
/**
     * Create API cache for response caching
     */
    createApiCache() {
        return {
            cache: new Map(),
            ttl: 5 * 60 * 1000, // 5 minutes TTL
            maxSize: 100,

            get(key) {
                const item = this.cache.get(key);
                if (!item) return null;

                // Check if expired
                if (Date.now() > item.expires) {
                    this.cache.delete(key);
                    return null;
                }

                return item.data;
            },

            set(key, data, customTtl) {
                // Clean up if cache is too large
                if (this.cache.size >= this.maxSize) {
                    const firstKey = this.cache.keys().next().value;
                    this.cache.delete(firstKey);
                }

                const ttl = customTtl || this.ttl;
                this.cache.set(key, {
                    data,
                    expires: Date.now() + ttl,
                    created: Date.now()
                });
            },

            has(key) {
                return this.get(key) !== null;
            },

            delete(key) {
                return this.cache.delete(key);
            },

            clear() {
                this.cache.clear();
            },

            size() {
                return this.cache.size;
            },

            // Clean expired items
            cleanup() {
                const now = Date.now();
                for (const [key, item] of this.cache.entries()) {
                    if (now > item.expires) {
                        this.cache.delete(key);
                    }
                }
            }
        };
    },

/**
     * Create modal manager singleton for efficient modal handling
     */
    createModalManager() {
        return {
            activeModal: null,
            originalContent: null,
            modalStates: new Map(),

            show(modalId, content, options = {}) {
                const modal = document.getElementById(modalId);
                if (!modal) return false;

                // Save original content if not already saved
                if (!this.originalContent) {
                    const modalContent = modal.querySelector('.modal-content');
                    this.originalContent = modalContent.innerHTML;
                }

                // Set content
                if (content) {
                    const modalContent = modal.querySelector('.modal-content');
                    setSanitizedHtml(modalContent, content);
                }

                // Show modal
                modal.classList.add('show');
                document.body.style.overflow = 'hidden';
                this.activeModal = modalId;

                // Save state
                this.modalStates.set(modalId, {
                    content,
                    options,
                    timestamp: Date.now()
                });

                return true;
            },

            hide(modalId) {
                const modal = document.getElementById(modalId || this.activeModal);
                if (!modal) return false;

                modal.classList.remove('show');
                document.body.style.overflow = '';

                // Restore original content if needed
                if (this.originalContent && modalId === 'movie-modal') {
                    const modalContent = modal.querySelector('.modal-content');
                    setSanitizedHtml(modalContent, this.originalContent);
                }

                this.activeModal = null;
                return true;
            },

            isOpen(modalId) {
                return modalId ? this.modalStates.has(modalId) : this.activeModal !== null;
            },

            getState(modalId) {
                return this.modalStates.get(modalId);
            },

            clearState(modalId) {
                this.modalStates.delete(modalId);
            },

            reset() {
                this.activeModal = null;
                this.originalContent = null;
                this.modalStates.clear();
            }
        };
    },

/**
     * Setup automatic cache cleanup
     */
    setupCacheCleanup() {
        // Clean cache every 10 minutes
        this.cacheCleanupTimer = setInterval(() => {
            this.apiCache.cleanup();
        }, 10 * 60 * 1000);
    },

/**
     * Cleanup event listeners to prevent memory leaks
     */
    cleanup() {
        // Remove all event delegation handlers
        if (this.eventDelegationHandlers) {
            this.eventDelegationHandlers.forEach(({ element, handler }) => {
                element.removeEventListener('click', handler);
            });
            this.eventDelegationHandlers.clear();
        }

        // Clear any timers or intervals
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
        }
        if (this.cacheCleanupTimer) {
            clearInterval(this.cacheCleanupTimer);
        }

        // Cleanup display management
        try {
            // No specific cleanup needed for display manager currently
        } catch (error) {
            console.error('Error cleaning up display management:', error);
        }

        // Reset modal manager
        if (this.modalManager) {
            this.modalManager.reset();
        }

        // Clear API cache
        if (this.apiCache) {
            this.apiCache.clear();
        }

        // Clear cached data
        this.currentMovies = [];
        this.currentPerson = null;
        this.personModalHistory = [];
        this.expandedSections = {};
    },

showLoading(show) {
        const loading = document.getElementById('loading');
        if (!loading) return;
        loading.setAttribute('aria-hidden', String(!show));
        if (show) {
            loading.classList.add('show');
        } else {
            loading.classList.remove('show');
        }
    },

showNotification(message, type = 'success') {
        // Global debounce for all notifications (prevent duplicates within 1 second)
        if (!this.lastNotifications) {
            this.lastNotifications = new Map();
        }

        const notificationKey = `${message}_${type}`;
        const now = Date.now();
        const lastTime = this.lastNotifications.get(notificationKey);

        if (lastTime && (now - lastTime < 1000)) {
            return;
        }

        this.lastNotifications.set(notificationKey, now);

        // Define colors based on type
        const typeStyles = {
            success: {
                icon: 'fas fa-check-circle'
            },
            warning: {
                icon: 'fas fa-exclamation-triangle'
            },
            error: {
                icon: 'fas fa-times-circle'
            },
            info: {
                icon: 'fas fa-info-circle'
            }
        };

        const style = typeStyles[type] || typeStyles.success;

        // Get or create notification container
        let container = document.getElementById('notification-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'notification-container';
            container.setAttribute('aria-label', 'Notifiche');
            document.body.appendChild(container);
        }

        // Create a toast notification with icon
        const toast = document.createElement('div');
        toast.className = `notification ${type}`;
        toast.setAttribute('role', type === 'error' || type === 'warning' ? 'alert' : 'status');

        const icon = document.createElement('i');
        icon.className = style.icon;
        icon.setAttribute('aria-hidden', 'true');
        const text = document.createElement('span');
        text.textContent = String(message);
        toast.append(icon, text);

        container.appendChild(toast);

        // Remove after 3 seconds
        setTimeout(() => {
            toast.classList.add('is-leaving');
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
                // Remove container if empty
                if (container.childNodes.length === 0) {
                    if (container.parentNode) {
                        container.parentNode.removeChild(container);
                    }
                }
            }, 300);
        }, 3000);
    },

handleResize() {
        // Hook conservato per gli adattamenti responsive che richiedono JS.
    }
};
