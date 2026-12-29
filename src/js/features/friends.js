import { coverStyle } from '../../app/features/friends/friend-covers.ts';
import { setSanitizedHtml } from '../utils/safe-dom.js';
import { activateModalAccessibility, deactivateModalAccessibility } from '../utils/modal-accessibility.js';
import { clearMovieCards, renderMovieCards } from '../../app/features/movies/render-movie-cards.ts';
import { MOVIE_POSTER_PLACEHOLDER } from '../../app/features/movies/movie-format.ts';

const friendPosterUrl = (posterPath) => {
    const value = String(posterPath || '');
    if (!value) return '';
    if (/^https?:\/\//i.test(value)) {
        return value.replace(/\/t\/p\/(?:w\d+|original)\//, '/t/p/w342/');
    }
    return `https://image.tmdb.org/t/p/w342/${value.replace(/^\/+/, '')}`;
};

const FRIEND_AVATAR_FALLBACK = 'U';

function isEmbeddedAvatar(value) {
    return typeof value === 'string' && value.startsWith('data:image/');
}

function getFriendPageScroller() {
    return document.querySelector('.page-content');
}

export const friendsFeatureMethods = {
    initGlobalTooltip() {
        if (!document.getElementById('global-friend-tooltip')) {
            const tooltip = document.createElement('div');
            tooltip.id = 'global-friend-tooltip';
            tooltip.className = 'friend-tooltip';
            tooltip.hidden = true;
            tooltip.setAttribute('role', 'dialog');
            tooltip.setAttribute('aria-label', this.i18n.t('friends.lists.viewingDetails'));
            document.body.appendChild(tooltip);
        }

        if (this.friendTooltipListenersSetup) return;
        this.friendTooltipListenersSetup = true;

        const tooltip = document.getElementById('global-friend-tooltip');
        let activeTrigger = null;

        const closePopover = restoreFocus => {
            if (tooltip.hidden) return;
            tooltip.hidden = true;
            tooltip.classList.remove('show');
            activeTrigger?.setAttribute('aria-expanded', 'false');
            if (restoreFocus && activeTrigger?.isConnected) activeTrigger.focus();
            activeTrigger = null;
        };

        this.closeFriendViewingDetails = closePopover;
        this.toggleFriendViewingDetails = (movie, trigger) => {
            if (activeTrigger === trigger && !tooltip.hidden) {
                closePopover(false);
                return;
            }
            const ratingValue = Number.isFinite(movie.userRating)
                ? `${movie.userRating.toFixed(1)}/10`
                : this.i18n.t('friends.lists.notRated');
            const date = movie.watchDate ? this.formatFriendDate(movie.watchDate) : this.i18n.t('friends.unknownDate');
            const { platform, review } = movie;
            tooltip.setAttribute('aria-label', this.i18n.t('friends.lists.viewingDetails'));
            setSanitizedHtml(tooltip, `
                <div class="friend-viewing-popover-content">
                    <dl class="friend-viewing-details-list">
                        <div>
                            <dt><i class="fas fa-star" aria-hidden="true"></i>${this.i18n.t('friends.lists.ratingLabel')}</dt>
                            <dd>${ratingValue}</dd>
                        </div>
                        <div>
                            <dt><i class="fas fa-calendar-alt" aria-hidden="true"></i>${this.i18n.t('friends.lists.watchDateLabel')}</dt>
                            <dd>${date}</dd>
                        </div>
                        ${platform ? `<div>
                            <dt><i class="fas fa-location-dot" aria-hidden="true"></i>${this.i18n.t('friends.lists.watchLocationLabel')}</dt>
                            <dd>${platform}</dd>
                        </div>` : ''}
                    </dl>
                    ${review ? `<div class="friend-viewing-review">
                        <span>${this.i18n.t('friends.lists.reviewLabel')}</span>
                        <p>“${review}”</p>
                    </div>` : ''}
                </div>
            `);

            activeTrigger?.setAttribute('aria-expanded', 'false');
            activeTrigger = trigger;
            activeTrigger.setAttribute('aria-expanded', 'true');
            tooltip.hidden = false;
            tooltip.classList.add('show');

            const rect = trigger.getBoundingClientRect();
            const edge = 12;
            let top = rect.bottom + 10;
            let left = rect.right - tooltip.offsetWidth;
            if (top + tooltip.offsetHeight > window.innerHeight - edge) {
                top = rect.top - tooltip.offsetHeight - 10;
            }
            left = Math.max(edge, Math.min(left, window.innerWidth - tooltip.offsetWidth - edge));
            top = Math.max(edge, top);

            tooltip.style.top = `${top}px`;
            tooltip.style.left = `${left}px`;
        };

        document.body.addEventListener('click', event => {
            if (!event.target.closest('#global-friend-tooltip')) closePopover(false);
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') closePopover(true);
        });
        window.addEventListener('scroll', () => closePopover(false), true);
        window.addEventListener('resize', () => closePopover(false));
    },

    async loadFriendlistPage() {
        try {
            if (document.getElementById('friends-vue-root')) {
                this.setupFriendListsModal();
                this.hideFriendListsModal(false);
                this.friendListsTrigger = null;
                this.friendOverviewScrollTop = 0;
                const feature = window.friendsFeature || await window.appFeatureLoader?.friends();
                await feature?.load();
                return;
            }

            if (!window.authManager || !window.authManager.isUserAuthenticated()) {
                const container = document.getElementById('friends-list');
                if (container) {
                    setSanitizedHtml(container, `
                        <div class="empty-state friendlist-empty-state">
                            <i class="fas fa-users"></i>
                            <h3>${this.i18n.t('friends.authRequired.title')}</h3>
                            <p>${this.i18n.t('friends.authRequired.description')}</p>
                        </div>
                    `);
                }
                return;
            }

            this.setupFriendlistListeners();
            this.setupFriendshipManagementModal();
            this.setupFriendListsModal();
            this.hideFriendListsModal(false);
            await this.loadFriendlistData();
        } catch (error) {
            console.error('Error loading friendlist:', error);
        }
    },

    async openFriendFromVue(friend, button, tab = 'watchlist') {
        if (!friend?.userId) return;
        const authManager = window.authManager;
        const userId = authManager?.user?.id;
        const isSameAuthenticatedUser = () => Boolean(
            userId
            && window.authManager === authManager
            && authManager?.isUserAuthenticated?.()
            && authManager.user?.id === userId
        );
        if (!isSameAuthenticatedUser()) return;

        try {
            const response = await window.database.getFriends();
            if (!isSameAuthenticatedUser()) return;
            this.friendlistFriends = response?.friends || [];
            this.friendListsTrigger = button || null;
            this.showFriendListsModal(friend.userId, friend.displayName || '', tab);
        } catch (error) {
            if (!isSameAuthenticatedUser()) return;
            console.error('Error loading the raw friend directory entry:', error);
            this.showNotification(this.i18n.t('friends.notifications.loadError'), 'error');
        }
    },

    setupFriendlistListeners() {
        if (this.friendlistListenersSetup) return;
        this.friendlistListenersSetup = true;

        document.getElementById('send-friend-request')?.addEventListener('click', () => {
            this.handleSendFriendRequest();
        });

        document.getElementById('friend-username')?.addEventListener('keydown', event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            this.handleSendFriendRequest();
        });

        document.getElementById('pending-requests')?.addEventListener('click', async event => {
            const acceptButton = event.target.closest('.friend-action-btn.accept');
            const rejectButton = event.target.closest('.friend-action-btn.reject');
            if (acceptButton) {
                await this.handleAcceptFriendRequest(acceptButton.dataset.requestId);
            } else if (rejectButton) {
                await this.handleRejectFriendRequest(rejectButton.dataset.requestId);
            }
        });

        document.getElementById('friends-list')?.addEventListener('click', async event => {
            const openButton = event.target.closest('.friend-open-lists');
            const menuButton = event.target.closest('.friend-more-button');
            const removeButton = event.target.closest('.friend-remove-action');

            if (openButton) {
                this.closeFriendCardMenus();
                this.friendListsTrigger = openButton;
                this.showFriendListsModal(openButton.dataset.friendId);
                return;
            }

            if (menuButton) {
                event.stopPropagation();
                const card = menuButton.closest('.friend-card');
                const menu = card?.querySelector('.friend-card-menu');
                const shouldOpen = menu?.hidden !== false;
                this.closeFriendCardMenus();
                if (menu && shouldOpen) {
                    menu.hidden = false;
                    menuButton.setAttribute('aria-expanded', 'true');
                }
                return;
            }

            if (removeButton) {
                event.stopPropagation();
                const friendId = removeButton.closest('.friend-card')?.dataset.friendId;
                const friend = this.friendlistFriends?.find(item => String(item.friend_id) === String(friendId));
                await this.removeFriend(
                    removeButton.dataset.friendshipId,
                    friend?.friend_display_name || this.i18n.t('friends.user')
                );
            }
        });

        document.addEventListener('click', event => {
            if (!event.target.closest('.friend-card-actions')) this.closeFriendCardMenus();
        });
    },

    setupFriendshipManagementModal() {
        if (this.friendshipManagementModalSetup) return;
        const modal = document.getElementById('friendship-management-modal');
        const openButton = document.getElementById('open-friendship-management');
        if (!modal || !openButton) return;

        this.friendshipManagementModalSetup = true;
        openButton.addEventListener('click', () => this.showFriendshipManagementModal());
        modal.querySelector('.modal-close')?.addEventListener('click', () => this.hideFriendshipManagementModal());
        modal.querySelector('.modal-backdrop')?.addEventListener('click', () => this.hideFriendshipManagementModal());
    },

    showFriendshipManagementModal() {
        const modal = document.getElementById('friendship-management-modal');
        if (!modal) return;
        modal.classList.add('show');
        activateModalAccessibility(modal, '#friend-username');
    },

    hideFriendshipManagementModal() {
        const modal = document.getElementById('friendship-management-modal');
        if (!modal) return;
        modal.classList.remove('show');
        deactivateModalAccessibility(modal);
    },

    async handleSendFriendRequest() {
        const input = document.getElementById('friend-username');
        const button = document.getElementById('send-friend-request');
        const email = input?.value.trim() || '';

        if (!email) {
            this.showNotification(this.i18n.t('friends.notifications.invalidAddress'), 'warning');
            input?.focus();
            return;
        }

        try {
            if (button) button.disabled = true;
            const response = await window.database.sendFriendRequest(email);
            this.showNotification(
                response.message || this.i18n.t('friends.notifications.requestSent'),
                'success'
            );
            input.value = '';
            await this.loadFriendlistData();
        } catch (error) {
            console.error('Error sending friend request:', error);
            let errorMessage = this.i18n.t('friends.notifications.requestError');

            if (error.message?.includes('body:')) {
                try {
                    const body = JSON.parse(error.message.split('body:')[1].trim());
                    if (body.error) errorMessage = body.error;
                } catch (parseError) {
                    console.warn('Failed to parse friend request error body:', parseError);
                }
            } else if (error.response?.data?.error) {
                errorMessage = error.response.data.error;
            } else if (error.message) {
                errorMessage = error.message;
            }

            const type = /già inviata|già amici|esiste già/i.test(errorMessage) ? 'info' : 'error';
            this.showNotification(errorMessage, type);
        } finally {
            if (button) button.disabled = false;
        }
    },

    async loadFriendlistData() {
        try {
            const [friendsResponse, requestsResponse] = await Promise.all([
                window.database.getFriends(),
                window.database.getPendingRequests()
            ]);
            const friends = friendsResponse.friends || [];
            const requests = requestsResponse.requests || [];

            this.friendlistFriends = friends;
            this.loadPendingRequests(requests);
            this.loadFriendsList(friends);
        } catch (error) {
            console.error('Error loading friendlist data:', error);
            this.friendlistFriends = [];
            this.loadPendingRequests([]);
            this.loadFriendsList([]);
            this.showNotification(this.i18n.t('friends.notifications.loadError'), 'error');
        }
    },

    getFriendLocale() {
        return this.i18n.currentLanguage === 'en' ? 'en-US' : 'it-IT';
    },

    formatFriendDate(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return this.i18n.t('friends.unknownDate');
        return date.toLocaleDateString(this.getFriendLocale(), {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    },

    renderFriendAvatar(avatarData, displayName, className = 'friend-avatar-img') {
        const safeName = displayName || this.i18n.t('friends.user');
        if (isEmbeddedAvatar(avatarData)) {
            return `<img src="${avatarData}" alt="${safeName}" class="${className}">`;
        }
        const initial = safeName.charAt(0).toUpperCase() || FRIEND_AVATAR_FALLBACK;
        return `<div class="${className} ${className}-fallback" aria-hidden="true">${initial}</div>`;
    },

    loadPendingRequests(requests) {
        const container = document.getElementById('pending-requests');
        const badge = document.getElementById('pending-request-count');
        const modalCount = document.getElementById('pending-modal-count');
        if (!container || container.closest('[data-v-app]')) return;

        const count = requests.length;
        if (badge) {
            badge.textContent = String(count);
            badge.hidden = count === 0;
            badge.setAttribute('aria-label', this.i18n.t('friends.requests.count', { count }));
        }
        if (modalCount) modalCount.textContent = String(count);

        if (count === 0) {
            setSanitizedHtml(container, `
                <div class="empty-state friend-requests-empty">
                    <i class="fas fa-user-check"></i>
                    <p>${this.i18n.t('friends.requests.noPending')}</p>
                </div>
            `);
            return;
        }

        const requestsHTML = requests.map(request => {
            const name = request.requester_display_name || this.i18n.t('friends.user');
            const avatarHTML = this.renderFriendAvatar(request.requester_avatar_data, name, 'friend-request-avatar');
            const receivedOn = this.i18n.t('friends.requests.receivedOn', {
                date: this.formatFriendDate(request.request_date)
            });

            return `
                <article class="friend-request-item">
                    <div class="friend-request-person">
                        ${avatarHTML}
                        <div class="friend-details">
                            <h5>${name}</h5>
                            <p>${receivedOn}</p>
                        </div>
                    </div>
                    <div class="friend-actions">
                        <button class="friend-action-btn accept" type="button"
                            data-request-id="${request.friendship_id}">
                            <i class="fas fa-check" aria-hidden="true"></i>
                            <span>${this.i18n.t('friends.requests.accept')}</span>
                        </button>
                        <button class="friend-action-btn reject" type="button"
                            data-request-id="${request.friendship_id}">
                            <i class="fas fa-times" aria-hidden="true"></i>
                            <span>${this.i18n.t('friends.requests.reject')}</span>
                        </button>
                    </div>
                </article>
            `;
        }).join('');

        setSanitizedHtml(container, requestsHTML);
    },

    loadFriendsList(friends) {
        const container = document.getElementById('friends-list');
        const countLabel = document.getElementById('friends-count');
        if (!container || container.closest('[data-v-app]')) return;

        const countKey = friends.length === 1 ? 'friends.myFriends.countOne' : 'friends.myFriends.count';
        if (countLabel) countLabel.textContent = this.i18n.t(countKey, { count: friends.length });

        if (friends.length === 0) {
            setSanitizedHtml(container, `
                <div class="empty-state friendlist-empty-state">
                    <i class="fas fa-user-group"></i>
                    <h3>${this.i18n.t('friends.myFriends.noFriends')}</h3>
                    <p>${this.i18n.t('friends.myFriends.noFriendsDescription')}</p>
                </div>
            `);
            return;
        }

        const friendsHTML = friends.map(friend => {
            const name = friend.friend_display_name || this.i18n.t('friends.user');
            const avatarHTML = this.renderFriendAvatar(friend.friend_avatar_data, name, 'friend-card-avatar');
            const privacy = friend.friend_privacy_settings || {};
            const publicLists = privacy.public_lists !== false;
            const watchlistCount = Number(friend.watchlist_count ?? 0);
            const watchedCount = Number(friend.watched_count ?? 0);
            const friendshipId = friend.friendship_id ?? '';
            const memberSince = this.i18n.t('friends.myFriends.memberSince', {
                date: this.formatFriendDate(friend.friendship_date)
            });

            const listSummary = publicLists ? `
                <div class="friend-list-summary" aria-label="${this.i18n.t('friends.lists.summary')}">
                    <div><strong>${watchlistCount}</strong><span>${this.i18n.t('friends.lists.watchlist')}</span></div>
                    <div><strong>${watchedCount}</strong><span>${this.i18n.t('friends.lists.watched')}</span></div>
                </div>
            ` : `
                <div class="friend-private-state">
                    <i class="fas fa-lock" aria-hidden="true"></i>
                    <span>${this.i18n.t('friends.lists.private')}</span>
                </div>
            `;

            const openButton = publicLists ? `
                <button class="friend-open-lists" type="button" data-friend-id="${friend.friend_id}">
                    <i class="fas fa-clapperboard" aria-hidden="true"></i>
                    <span>${this.i18n.t('friends.lists.open')}</span>
                </button>
            ` : `<span class="friend-private-caption">${this.i18n.t('friends.lists.privateDescription')}</span>`;

            return `
                <article class="friend-card" data-friend-id="${friend.friend_id}"
                    data-friendship-id="${friendshipId}">
                    <div class="friend-card-header">
                        ${avatarHTML}
                        <div class="friend-card-person">
                            <h4>${name}</h4>
                            <p>${memberSince}</p>
                        </div>
                    </div>
                    ${listSummary}
                    <div class="friend-card-footer">
                        ${openButton}
                        <div class="friend-card-actions">
                            <button class="friend-more-button" type="button" aria-expanded="false"
                                aria-label="${this.i18n.t('friends.actions.more', { name })}">
                                <i class="fas fa-ellipsis" aria-hidden="true"></i>
                            </button>
                            <div class="friend-card-menu" hidden>
                                <button class="friend-remove-action" type="button"
                                    data-friendship-id="${friendshipId}">
                                    <i class="fas fa-user-minus" aria-hidden="true"></i>
                                    <span>${this.i18n.t('friends.actions.remove')}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        setSanitizedHtml(container, friendsHTML);
    },

    closeFriendCardMenus() {
        document.querySelectorAll('.friend-card-menu').forEach(menu => {
            menu.hidden = true;
            menu.closest('.friend-card-actions')?.querySelector('.friend-more-button')
                ?.setAttribute('aria-expanded', 'false');
        });
    },

    setupFriendListsModal() {
        if (this.friendListsModalSetup) return;
        const page = document.getElementById('friend-lists-modal');
        if (!page) return;

        this.friendListsModalSetup = true;
        document.getElementById('friend-lists-back')
            ?.addEventListener('click', () => this.hideFriendListsModal());
        page.querySelectorAll('.friend-tab').forEach(tab => {
            tab.addEventListener('click', () => this.switchFriendModalTab(tab.dataset.tab));
        });

        document.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            this.closeFriendCardMenus();
            if (document.getElementById('friendship-management-modal')?.classList.contains('show')) {
                this.hideFriendshipManagementModal();
            }
        });
    },

    updateFriendListsAvatar(friend) {
        const container = document.getElementById('friend-lists-avatar');
        if (!container) return;
        const name = friend?.friend_display_name || this.currentFriendListName || this.i18n.t('friends.user');

        if (isEmbeddedAvatar(friend?.friend_avatar_data)) {
            setSanitizedHtml(container, `<img src="${friend.friend_avatar_data}" alt="${name}">`);
            container.classList.add('has-image');
        } else {
            container.textContent = name.charAt(0).toUpperCase() || FRIEND_AVATAR_FALLBACK;
            container.classList.remove('has-image');
        }
    },

    showFriendListsModal(friendId, friendName = '', tab = 'watchlist') {
        const page = document.getElementById('friend-lists-modal');
        const overview = document.getElementById('friendlist-overview');
        const title = document.getElementById('friend-lists-modal-title');
        if (!page || !overview || !title) return;

        const friend = this.friendlistFriends?.find(item => String(item.friend_id) === String(friendId));
        const name = friend?.friend_display_name || friendName || this.i18n.t('friends.user');
        const scroller = getFriendPageScroller();
        if (!overview.hidden) this.friendOverviewScrollTop = scroller?.scrollTop || 0;
        this.currentFriendListId = friendId;
        this.currentFriendListName = name;
        this.currentFriendListFriend = friend || null;
        this.friendListsPageOpen = true;

        for (const [property, value] of Object.entries(coverStyle(friend?.friend_privacy_settings?.cover_id))) {
            page.style.setProperty(property, value);
        }
        title.textContent = name;
        const memberSince = document.getElementById('friend-lists-member-since');
        if (memberSince) {
            memberSince.textContent = friend?.friendship_date
                ? this.i18n.t('friends.myFriends.memberSince', { date: this.formatFriendDate(friend.friendship_date) })
                : '';
        }
        this.updateFriendListsAvatar(friend);
        this.switchFriendModalTab(tab);
        document.getElementById('friend-watchlist-count')?.replaceChildren('0');
        document.getElementById('friend-watched-count')?.replaceChildren('0');
        overview.hidden = true;
        page.hidden = false;
        page.setAttribute('aria-hidden', 'false');
        if (scroller) scroller.scrollTop = 0;
        requestAnimationFrame(() => document.getElementById('friend-lists-back')?.focus());
        this.loadFriendModalLists(friendId);
    },

    hideFriendListsModal(restoreFocus = true) {
        const page = document.getElementById('friend-lists-modal');
        const overview = document.getElementById('friendlist-overview');
        if (!page || !overview || page.hidden) return;

        this.closeFriendViewingDetails?.(false);
        page.hidden = true;
        page.setAttribute('aria-hidden', 'true');
        overview.hidden = false;
        this.friendListsPageOpen = false;

        requestAnimationFrame(() => {
            const scroller = getFriendPageScroller();
            if (scroller) scroller.scrollTop = this.friendOverviewScrollTop || 0;
            if (restoreFocus && this.friendListsTrigger?.isConnected) this.friendListsTrigger.focus();
        });
    },

    switchFriendModalTab(tabName) {
        this.closeFriendViewingDetails?.(false);
        this.currentFriendListTab = tabName;
        document.querySelectorAll('#friend-lists-modal .friend-tab').forEach(tab => {
            const active = tab.dataset.tab === tabName;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('#friend-lists-modal .friend-tab-content').forEach(content => {
            const active = content.id === `friend-${tabName}-tab`;
            content.classList.toggle('active', active);
            content.hidden = !active;
        });
    },

    renderFriendListState(containerId, state) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (containerId === 'friend-watched-movies') {
            this.closeFriendViewingDetails?.(false);
            clearMovieCards(container);
        }

        const states = {
            loading: {
                icon: 'fa-spinner fa-spin',
                title: this.i18n.t('friends.lists.loading'),
                description: this.i18n.t('friends.lists.loadingDescription')
            },
            private: {
                icon: 'fa-lock',
                title: this.i18n.t('friends.lists.private'),
                description: this.i18n.t('friends.lists.privateDescription')
            },
            error: {
                icon: 'fa-triangle-exclamation',
                title: this.i18n.t('common.error'),
                description: this.i18n.t('friends.errorLoadingLists')
            }
        };
        const content = states[state];
        setSanitizedHtml(container, `
            <div class="empty-state friend-list-state friend-list-state-${state}">
                <i class="fas ${content.icon}"></i>
                <h3>${content.title}</h3>
                <p>${content.description}</p>
            </div>
        `);
    },

    async loadFriendModalLists(friendId) {
        document.getElementById('friend-watchlist-count')?.replaceChildren('0');
        document.getElementById('friend-watched-count')?.replaceChildren('0');
        this.renderFriendListState('friend-watchlist-movies', 'loading');
        this.renderFriendListState('friend-watched-movies', 'loading');

        try {
            let friend = this.friendlistFriends?.find(item => String(item.friend_id) === String(friendId));
            if (!friend) {
                const response = await window.database.getFriends();
                this.friendlistFriends = response.friends || [];
                friend = this.friendlistFriends.find(item => String(item.friend_id) === String(friendId));
            }

            const privacy = friend?.friend_privacy_settings || {};
            const publicLists = privacy.public_lists !== false;
            const showDetails = privacy.show_movie_details !== false;
            if (!publicLists) {
                this.renderFriendListState('friend-watchlist-movies', 'private');
                this.renderFriendListState('friend-watched-movies', 'private');
                return;
            }

            const response = await window.database.getFriendMovies(friendId);
            const friendMovies = await this.reLocalizeMovies(response.movies || []);
            const watchlistMovies = friendMovies.filter(movie => movie.status === 'watchlist');
            const watchedMovies = friendMovies.filter(movie => movie.status === 'watched');

            document.getElementById('friend-watchlist-count').textContent = String(watchlistMovies.length);
            document.getElementById('friend-watched-count').textContent = String(watchedMovies.length);
            await this.renderFriendMovieGrid('friend-watchlist-movies', watchlistMovies, 'watchlist', showDetails);
            await this.renderFriendMovieGrid('friend-watched-movies', watchedMovies, 'watched', showDetails);
        } catch (error) {
            console.error('Error loading friend modal lists:', error);
            this.renderFriendListState('friend-watchlist-movies', 'error');
            this.renderFriendListState('friend-watched-movies', 'error');
            this.showNotification(this.i18n.t('friends.errorLoadingLists'), 'error');
        }
    },

    async loadFriendLists(friendId) {
        return this.loadFriendModalLists(friendId);
    },

    async reLocalizeMovies(movies) {
        if (!movies || movies.length === 0) return [];

        const moviesToUpdate = movies.filter(movie =>
            !movie.title ||
            movie.title === movie.original_title ||
            movie.title.includes('Unknown')
        );
        if (moviesToUpdate.length === 0) return movies;

        const updatedMovies = [];
        const maxConcurrent = 3;
        for (let index = 0; index < moviesToUpdate.length; index += maxConcurrent) {
            const batch = moviesToUpdate.slice(index, index + maxConcurrent);
            const results = await Promise.all(batch.map(async movie => {
                try {
                    const updated = await this.getCachedMovieDetails(movie.id || movie.tmdb_id);
                    if (!updated) return movie;
                    return {
                        ...movie,
                        ...updated,
                        userRating: movie.userRating ?? movie.user_rating,
                        userReview: movie.userReview || movie.review,
                        addedAt: movie.addedAt || movie.date_added,
                        watchDate: movie.watchDate || movie.watch_date,
                        platform: movie.platform,
                        notes: movie.notes
                    };
                } catch (error) {
                    console.warn(`Could not update movie ${movie.id || movie.tmdb_id}:`, error);
                    return movie;
                }
            }));
            updatedMovies.push(...results);
        }

        return movies.map(movie =>
            updatedMovies.find(updated =>
                (updated.id || updated.tmdb_id) === (movie.id || movie.tmdb_id)
            ) || movie
        );
    },

    async removeFriend(friendshipId, friendName) {
        if (!friendshipId) {
            this.showNotification(this.i18n.t('friends.notifications.removeError'), 'error');
            return;
        }

        const message = this.i18n.t('friends.actions.removeConfirm', { name: friendName });
        const confirmed = typeof this.showConfirmationModalAsync === 'function'
            ? await this.showConfirmationModalAsync(message)
            : window.confirm(message);
        if (!confirmed) return;

        try {
            await window.database.removeFriend(friendshipId);
            this.closeFriendCardMenus();
            this.showNotification(this.i18n.t('friends.notifications.removed'), 'success');
            await this.loadFriendlistData();
        } catch (error) {
            console.error('Error removing friend:', error);
            this.showNotification(this.i18n.t('friends.notifications.removeError'), 'error');
        }
    },

    async handleAcceptFriendRequest(requestId) {
        try {
            await window.database.respondToFriendRequest(requestId, 'accept');
            this.showNotification(this.i18n.t('friends.requests.accepted'), 'success');
            await this.loadFriendlistData();
        } catch (error) {
            console.error('Error accepting friend request:', error);
            this.showNotification(
                error.response?.data?.error || this.i18n.t('friends.requests.errorAccepting'),
                'error'
            );
        }
    },

    async handleRejectFriendRequest(requestId) {
        try {
            await window.database.respondToFriendRequest(requestId, 'reject');
            this.showNotification(this.i18n.t('friends.requests.rejected'), 'info');
            await this.loadFriendlistData();
        } catch (error) {
            console.error('Error rejecting friend request:', error);
            this.showNotification(
                error.response?.data?.error || this.i18n.t('friends.requests.errorRejecting'),
                'error'
            );
        }
    },

    async renderFriendMovieGrid(containerId, movies, listType, showDetails = true) {
        try {
            const container = document.getElementById(containerId);
            if (!container) return;

            if (listType === 'watched') {
                this.closeFriendViewingDetails?.(false);
                if (movies?.length) {
                    const cards = movies.map(movie => {
                        const rating = showDetails ? movie.userRating ?? movie.user_rating : null;
                        return {
                            id: movie.id ?? movie.tmdb_id,
                            title: movie.title,
                            posterPath: movie.posterPath ?? movie.poster_path,
                            releaseDate: movie.releaseDate ?? movie.release_date,
                            userRating: rating == null || rating === '' ? null : Number(rating),
                            watchDate: showDetails ? movie.watchDate ?? movie.watch_date : null,
                            platform: showDetails ? movie.platform : null,
                            review: showDetails ? movie.userReview ?? movie.review : null
                        };
                    });
                    if (showDetails) this.initGlobalTooltip();
                    renderMovieCards(container, cards, {
                        currentListType: 'watched',
                        sharedWatched: true,
                        showRating: showDetails,
                        onOpen: movie => this.showMovieDetail(String(movie.id)),
                        onAction: showDetails ? (_action, movie, trigger) => this.toggleFriendViewingDetails(movie, trigger) : undefined
                    });
                    return;
                }
                clearMovieCards(container);
            }

            if (!movies?.length) {
                setSanitizedHtml(container, `
                    <div class="empty-state friend-list-state">
                        <i class="fas fa-film"></i>
                        <h3>${this.i18n.t('common.noMoviesFound')}</h3>
                        <p>${this.i18n.t('friends.noMoviesDescription')}</p>
                    </div>
                `);
                return;
            }

            const moviesHTML = movies.map(movie => {
                const posterSrc = movie.posterPath
                    ? friendPosterUrl(movie.posterPath)
                    : MOVIE_POSTER_PLACEHOLDER;
                return `
                    <article class="movie-card friend-movie-card" data-movie-id="${movie.id}">
                        <button class="friend-movie-poster-button js-open-friend-movie" type="button"
                            aria-label="${movie.title}">
                            <div class="movie-poster">
                                <img src="${posterSrc}" alt="${movie.title}" loading="lazy">
                            </div>
                        </button>
                        <div class="movie-info friend-movie-caption">
                            <button class="friend-movie-title-button js-open-friend-movie" type="button">
                                <h3 class="movie-title">${movie.title}</h3>
                            </button>
                        </div>
                    </article>
                `;
            }).join('');

            setSanitizedHtml(container, moviesHTML);
            this.setupFriendMovieCardListeners(container);
        } catch (error) {
            console.error('Error rendering friend movie grid:', error);
            this.renderFriendListState(containerId, 'error');
        }
    },

    setupFriendMovieCardListeners(container) {
        container.querySelectorAll('.js-open-friend-movie').forEach(control => {
            control.addEventListener('click', () => {
                const movieId = control.closest('.friend-movie-card')?.dataset.movieId;
                if (!movieId) return;
                this.showMovieDetail(movieId);
            });
        });
    }
};
