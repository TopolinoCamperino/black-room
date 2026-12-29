export class I18n {
    constructor() {
        this.currentLanguage = this.getStoredLanguage() || 'it';
        this.translations = {};
        this.listeners = [];
        this.initPromise = null;

        void this.init();
    }

    init() {
        this.initPromise ??= this.initialize();
        return this.initPromise;
    }

    async initialize() {
        try {
            await this.loadTranslations();
            this.setupLanguageDetection();
            document.documentElement.lang = this.currentLanguage;
            this.notifyListeners();
        } catch {
            // Silent fail
        }
    }

    async loadTranslations() {
        try {
            const [itTranslations, enTranslations] = await Promise.all([
                import('../translations/it.js').then(module => module.default),
                import('../translations/en.js').then(module => module.default)
            ]);

            this.translations = {
                it: itTranslations,
                en: enTranslations
            };
        } catch {
            this.translations = { it: {}, en: {} };
        }
    }

    setupLanguageDetection() {
        if (!this.getStoredLanguage()) {
            const browserLang = navigator.language.split('-')[0];
            if (browserLang === 'en') {
                this.currentLanguage = 'en';
                this.storeLanguage('en');
            }
        }
    }

    getStoredLanguage() {
        return localStorage.getItem('movietracker_language');
    }

    storeLanguage(language) {
        localStorage.setItem('movietracker_language', language);
    }

    getCurrentLanguage() {
        return this.currentLanguage;
    }

    async setLanguage(language) {
        if (language === this.currentLanguage) return;

        this.currentLanguage = language;
        this.storeLanguage(language);

        document.documentElement.lang = language;

        this.notifyListeners();

        this.updatePageContent();
    }

    t(key, params = {}) {
        const keys = key.split('.');
        let translation = this.translations[this.currentLanguage];

        for (const k of keys) {
            if (translation && typeof translation === 'object') {
                translation = translation[k];
            } else {
                translation = undefined;
                break;
            }
        }

        if (translation === undefined) {
            translation = this.translations['it'];
            for (const k of keys) {
                if (translation && typeof translation === 'object') {
                    translation = translation[k];
                } else {
                    translation = key;
                    break;
                }
            }
        }

        if (typeof translation === 'string' && Object.keys(params).length > 0) {
            return this.interpolate(translation, params);
        }

        return translation || key;
    }

    interpolate(template, params) {
        return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
            return params[key] !== undefined ? params[key] : match;
        });
    }

    addListener(callback) {
        this.listeners.push(callback);
    }

    removeListener(callback) {
        const index = this.listeners.indexOf(callback);
        if (index > -1) {
            this.listeners.splice(index, 1);
        }
    }

    notifyListeners() {
        this.listeners.forEach(callback => {
            try {
                callback(this.currentLanguage);
            } catch {
                // Silent fail
            }
        });
    }

    isVueOwned(element) {
        return Boolean(element?.closest?.('[data-v-app]'));
    }

    updatePageContent() {
        this.updateNavigation();
        this.updateHomeTabs();
        this.updateSearchPlaceholder();
        this.updatePageHeaders();
        this.updateButtons();
        this.updateStats();
        this.updateEmptyStates();
        this.updateModalContent();
        this.updateFriendsSection();
        this.updateProfileSection();
        this.updateStaticElements();
    }

    updateNavigation() {
        const navItems = [
            { selector: '[data-page="home"] span', key: 'navigation.home' },
            { selector: '[data-page="watchlist"] span', key: 'navigation.watchlist' },
            { selector: '[data-page="watched"] span', key: 'navigation.watched' },
            { selector: '[data-page="stats"] span', key: 'navigation.stats' },
            { selector: '[data-page="friendlist"] span', key: 'navigation.friends' }
        ];

        navItems.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element && !this.isVueOwned(element)) {
                element.textContent = this.t(key);
            }
        });

        const randomBtn = document.querySelector('.random-movie-btn span');
        if (randomBtn && !this.isVueOwned(randomBtn)) {
            randomBtn.textContent = this.t('navigation.randomMovie');
        }
    }

    updateHomeTabs() {
        const tabs = [
            { selector: '[data-tab="recent"]', key: 'home.tabs.recent' },
            { selector: '[data-tab="top-rated"]', key: 'home.tabs.topRated' }
        ];

        tabs.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element && !this.isVueOwned(element)) {
                const textElement = element.querySelector(':not(i)');
                if (textElement && textElement.nodeType === Node.TEXT_NODE) {
                    textElement.textContent = this.t(key);
                } else {
                    const icon = element.querySelector('i');
                    element.innerHTML = '';
                    if (icon) element.appendChild(icon);
                    element.appendChild(document.createTextNode(this.t(key)));
                }
            }
        });

        const sectionHeaders = [
            { selector: '#recent-tab .section-header h2', key: 'home.sections.recent.title' },
            { selector: '#top-rated-tab .section-header h2', key: 'home.sections.topRated.title' },
            { selector: '#top-rated-tab .section-description', key: 'home.sections.topRated.description' }
        ];

        sectionHeaders.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element && !this.isVueOwned(element)) {
                element.textContent = this.t(key);
            }
        });

        const sortLabel = document.querySelector('label[for="movies-sort"]');
        if (sortLabel && !this.isVueOwned(sortLabel)) {
            sortLabel.textContent = this.t('home.sortBy');
        }

        const topRatedSortLabel = document.querySelector('label[for="top-rated-sort"]');
        if (topRatedSortLabel && !this.isVueOwned(topRatedSortLabel)) {
            topRatedSortLabel.textContent = this.t('home.sortBy');
        }

        this.updateSortOptions();
    }

    updateSortOptions() {
        const sortSelect = document.getElementById('movies-sort');
        if (sortSelect) {
            const options = sortSelect.querySelectorAll('option');
            const sortKeys = [
                'home.sort.popularity',
                'home.sort.releaseDateDesc',
                'home.sort.releaseDateAsc'
            ];

            options.forEach((option, index) => {
                if (sortKeys[index]) {
                    option.textContent = this.t(sortKeys[index]);
                }
            });
        }

        const topRatedSortSelect = document.getElementById('top-rated-sort');
        if (topRatedSortSelect) {
            const options = topRatedSortSelect.querySelectorAll('option');
            const topRatedSortKeys = [
                'home.sort.ratingDesc',
                'home.sort.ratingAsc',
                'home.sort.releaseDateDesc',
                'home.sort.releaseDateAsc'
            ];

            options.forEach((option, index) => {
                if (topRatedSortKeys[index]) {
                    option.textContent = this.t(topRatedSortKeys[index]);
                }
            });
        }
    }

    updateSearchPlaceholder() {
        const searchInput = document.querySelector('.search-input');
        if (searchInput && !this.isVueOwned(searchInput)) {
            searchInput.placeholder = this.t('search.placeholder');
        }

        const listSearchInputs = [
            { selector: '#watchlist-search', key: 'search.watchlistPlaceholder' },
            { selector: '#watched-search', key: 'search.watchedPlaceholder' }
        ];

        listSearchInputs.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element && !this.isVueOwned(element)) {
                element.placeholder = this.t(key);
            }
        });
    }

    updatePageHeaders() {
        const headers = [
            { selector: '#watchlist-page .page-header h2', key: 'pages.watchlist.title' },
            { selector: '#watched-page .page-header h2', key: 'pages.watched.title' },
            { selector: '#stats-page .page-header h2', key: 'pages.stats.title' }
        ];

        headers.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element && !this.isVueOwned(element)) {
                element.textContent = this.t(key);
            }
        });
    }

    updateButtons() {
        const buttons = [
            { selector: '#confirmation-cancel', key: 'buttons.cancel' },
            { selector: '#confirmation-confirm', key: 'buttons.confirm' }
        ];

        buttons.forEach(({ selector, key }) => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                if (this.isVueOwned(element)) return;
                const icon = element.querySelector('i');
                const text = this.t(key);

                if (icon) {
                    element.innerHTML = '';
                    element.appendChild(icon.cloneNode(true));
                    element.appendChild(document.createTextNode(' ' + text));
                } else {
                    element.textContent = text;
                }
            });
        });

        // Also update any elements with data-i18n explicitly
        const i18nElements = document.querySelectorAll('[data-i18n]');
        i18nElements.forEach(element => {
            if (this.isVueOwned(element)) return;
            const key = element.getAttribute('data-i18n');
            const icon = element.querySelector('i');

            if (icon) {
                const text = this.t(key);
                element.innerHTML = '';
                element.appendChild(icon.cloneNode(true));
                element.appendChild(document.createTextNode(' ' + text));
            } else {
                element.textContent = this.t(key);
            }
        });

        // Also update movie card buttons specific tooltips
        this.updateMovieCardButtons();
    }

    updateMovieCardButtons() {
        const tooltips = [
            { selector: '.movie-actions .watched-btn', key: 'movieCard.addToWatchedTitle' },
            { selector: '.movie-actions .watchlist-btn', key: 'movieCard.addToWatchlistTitle' },
            { selector: '.movie-actions .remove-btn', key: 'movieCard.removeTitle' },
            { selector: '.movie-actions .rating-btn', key: 'movieCard.viewRatingTitle' },
            { selector: '.movie-actions .move-to-watched', key: 'movieCard.moveToWatchedTitle' }
        ];

        tooltips.forEach(({ selector, key }) => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                if (this.isVueOwned(element)) return;
                element.setAttribute('title', this.t(key));
            });
        });
    }

    updateDirectorsFilters() {
        // Populate and update sort options
        const directorsSort = document.getElementById('directors-sort');
        if (directorsSort) {
            const currentSortValue = directorsSort.value || 'alphabetical';

            // Clear existing options
            directorsSort.innerHTML = '';

            // Add new options
            const sortOptions = [
                { value: 'alphabetical', key: 'home.sections.topDirectors.filters.alphabetical' },
                { value: 'recent', key: 'home.sections.topDirectors.filters.recent' },
                { value: 'classic', key: 'home.sections.topDirectors.filters.classic' },
                { value: 'popularity', key: 'home.sections.topDirectors.filters.popularity' }
            ];

            sortOptions.forEach(option => {
                const optionElement = document.createElement('option');
                optionElement.value = option.value;
                optionElement.textContent = this.t(option.key);
                directorsSort.appendChild(optionElement);
            });

            directorsSort.value = currentSortValue;
        }

        // Populate and update era options
        const directorsEra = document.getElementById('directors-era');
        if (directorsEra) {
            const currentEraValue = directorsEra.value || 'all';

            // Clear existing options
            directorsEra.innerHTML = '';

            // Add new options
            const eraOptions = [
                { value: 'all', key: 'home.sections.topDirectors.filters.allEras' },
                { value: 'silent', key: 'home.sections.topDirectors.filters.silent' },
                { value: 'golden', key: 'home.sections.topDirectors.filters.golden' },
                { value: 'new-wave', key: 'home.sections.topDirectors.filters.newWave' },
                { value: 'modern', key: 'home.sections.topDirectors.filters.modern' },
                { value: 'contemporary', key: 'home.sections.topDirectors.filters.contemporary' }
            ];

            eraOptions.forEach(option => {
                const optionElement = document.createElement('option');
                optionElement.value = option.value;
                optionElement.textContent = this.t(option.key);
                directorsEra.appendChild(optionElement);
            });

            directorsEra.value = currentEraValue;
        }
    }

    updateStats() {
        // La schermata Statistiche migrata a Vue gestisce autonomamente il proprio DOM.
        if (document.querySelector('#statistics-vue-root[data-v-app]')) return;

        const statLabels = [
            { selector: '#total-watched + .stat-label', key: 'stats.moviesWatched' },
            { selector: '#total-runtime + .stat-label', key: 'stats.totalTime' },
            { selector: '#avg-rating + .stat-label', key: 'stats.averageRating' }
        ];

        statLabels.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
                element.textContent = this.t(key);
            }
        });
    }

    updateEmptyStates() {
        const emptyStates = document.querySelectorAll('.empty-state');
        emptyStates.forEach(emptyState => {
            if (emptyState.closest('[data-v-app]')) return;
            if (emptyState.matches('.friendlist-empty-state, .friend-list-state, .friend-requests-empty')) return;

            const title = emptyState.querySelector('h3');
            const description = emptyState.querySelector('p');

            if (title) title.textContent = this.t('common.noMoviesFound');
            if (description) description.textContent = this.t('common.startAdding');
        });
    }

    updateModalContent() {
        const modalElements = [
            { selector: '.confirmation-header h3', key: 'modal.confirmTitle' },
            { selector: '.modal-close', attribute: 'title', key: 'modal.close' }
        ];

        modalElements.forEach(({ selector, key, attribute }) => {
            const element = document.querySelector(selector);
            if (element) {
                if (attribute) {
                    element.setAttribute(attribute, this.t(key));
                } else {
                    element.textContent = this.t(key);
                }
            }
        });
    }

    updateFriendsSection() {
        const elements = [
            { selector: '#friendlist-page .page-header h2', key: 'friends.title' },
            { selector: '.friendlist-heading-copy p', key: 'friends.subtitle' },
            { selector: '#open-friendship-management span[data-i18n]', key: 'friends.management.addFriend' },
            { selector: '.friendship-modal-kicker', key: 'friends.management.kicker' },
            { selector: '#friendship-management-title', key: 'friends.management.title' },
            { selector: '.friend-input-label', key: 'friends.management.addFriend' },
            { selector: '#send-friend-request span', key: 'friends.management.sendRequest' },
            { selector: '.friendship-section-heading h4', key: 'friends.management.pendingRequests' },
            { selector: '#friends-list-title', key: 'friends.myFriends.title' },
            { selector: '#friend-lists-back span[data-i18n]', key: 'pages.friendlist.backToFriends' },
            { selector: '.friend-tab[data-tab="watchlist"] span[data-i18n]', key: 'friends.lists.watchlist' },
            { selector: '.friend-tab[data-tab="watched"] span[data-i18n]', key: 'friends.lists.watched' }
        ];

        elements.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) element.textContent = this.t(key);
        });

        const input = document.getElementById('friend-username');
        if (input) {
            input.placeholder = this.t('friends.management.placeholder');
        }
    }

    updateProfileSection() {
        if (document.querySelector('#profile-vue-root[data-v-app]')) return;

        // Privacy settings
        const updatePrivacyItem = (id, labelKey, descKey) => {
            const el = document.getElementById(id);
            if (!el) return;
            const parent = el.closest('.privacy-item');
            if (parent) {
                const label = parent.querySelector('.privacy-label span:first-child');
                if (label) label.textContent = this.t(labelKey);
                const desc = parent.querySelector('.privacy-desc');
                if (desc) desc.textContent = this.t(descKey);
            }
        };

        updatePrivacyItem('lists-visibility', 'profile.privacy.publicLists.label', 'profile.privacy.publicLists.desc');
        updatePrivacyItem('movie-details-visibility', 'profile.privacy.movieDetails.label', 'profile.privacy.movieDetails.desc');

        // Account settings buttons and descriptions
        const updateAccountItem = (btnId, titleKey, descKey, btnKey) => {
            const btn = document.getElementById(btnId);
            if (!btn) return;
            const parent = btn.closest('.account-item');
            if (parent) {
                const title = parent.querySelector('.account-title');
                if (title) title.textContent = this.t(titleKey);
                const desc = parent.querySelector('.account-desc');
                if (desc) desc.textContent = this.t(descKey);
            }

            // Update button text
            const icon = btn.querySelector('i');
            const text = this.t(btnKey || 'profile.account.edit');
            btn.innerHTML = '';
            if (icon) btn.appendChild(icon.cloneNode(true));
            btn.appendChild(document.createTextNode(' ' + text));
        };

        updateAccountItem('change-email-btn', 'profile.account.changeEmail.title', 'profile.account.changeEmail.desc');
        updateAccountItem('change-password-btn', 'profile.account.changePassword.title', 'profile.account.changePassword.desc');
        updateAccountItem('export-csv-btn', 'profile.account.export.title', 'profile.account.export.desc', 'profile.account.edit');
        updateAccountItem('export-json-btn', 'profile.account.export.title', 'profile.account.export.desc', 'profile.account.edit');
        updateAccountItem('delete-account-btn', 'profile.account.delete.title', 'profile.account.delete.desc', 'profile.account.deleteBtn');

        const profilePrivacyTitle = document.querySelector('.profile-privacy h3');
        if (profilePrivacyTitle) profilePrivacyTitle.textContent = this.t('profile.privacy.title');

        const accountSettingsTitle = document.getElementById('account-settings-title');
        if (accountSettingsTitle) accountSettingsTitle.textContent = this.t('profile.account.title');
    }

    updateStaticElements() {
        const elements = document.querySelectorAll('[data-i18n]');
        elements.forEach(el => {
            if (this.isVueOwned(el)) return;
            const key = el.getAttribute('data-i18n');
            const translation = this.t(key);

            // Handle elements with icons
            const icon = el.querySelector('i');
            if (icon) {
                // Find and update only text nodes
                let textNodeFound = false;
                Array.from(el.childNodes).forEach(node => {
                    if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) {
                        node.nodeValue = translation;
                        textNodeFound = true;
                    }
                });

                // If no text node found, append one
                if (!textNodeFound) {
                    el.appendChild(document.createTextNode(translation));
                }
            } else {
                el.textContent = translation;
            }
        });

        // Handle placeholders and titles
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            if (this.isVueOwned(el)) return;
            el.placeholder = this.t(el.getAttribute('data-i18n-placeholder'));
        });

        document.querySelectorAll('[data-i18n-title]').forEach(el => {
            if (this.isVueOwned(el)) return;
            el.title = this.t(el.getAttribute('data-i18n-title'));
        });
    }

    formatDate(dateString) {
        if (!dateString) return this.t('common.dateNotAvailable');

        try {
            const date = new Date(dateString);
            const locale = this.currentLanguage === 'en' ? 'en-US' : 'it-IT';

            return date.toLocaleDateString(locale, {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        } catch {
            return this.t('common.invalidDate');
        }
    }

    formatCurrency(amount) {
        if (!amount || amount === 0) return this.t('common.notAvailable');

        const locale = this.currentLanguage === 'en' ? 'en-US' : 'it-IT';

        return new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(amount);
    }

    formatRuntime(minutes) {
        if (!minutes) return this.t('common.notAvailable');

        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;

        if (this.currentLanguage === 'en') {
            return `${hours}h ${mins}m`;
        } else {
            return `${hours}h ${mins}m`;
        }
    }

    static getInstance() {
        if (!I18n.instance) {
            I18n.instance = new I18n();
        }
        return I18n.instance;
    }
}

export const i18n = I18n.getInstance();
window.i18n = i18n;
