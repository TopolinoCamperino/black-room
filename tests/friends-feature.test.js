// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { friendsFeatureMethods } from '../src/js/features/friends.js';

const translations = {
    'friends.user': 'Utente',
    'friends.unknownDate': 'Data sconosciuta',
    'friends.myFriends.count': '{{count}} amici',
    'friends.myFriends.countOne': '1 amico',
    'friends.myFriends.memberSince': 'Amico dal {{date}}',
    'friends.myFriends.noFriends': 'Nessun amico aggiunto',
    'friends.myFriends.noFriendsDescription': 'Aggiungi una persona.',
    'friends.lists.summary': 'Riepilogo liste',
    'friends.lists.watchlist': 'Da vedere',
    'friends.lists.watched': 'Visti',
    'friends.lists.open': 'Apri liste',
    'friends.lists.private': 'Liste private',
    'friends.lists.privateDescription': 'Liste non condivise',
    'friends.lists.viewingDetails': 'Dettagli della visione',
    'friends.lists.ratingLabel': 'Voto',
    'friends.lists.watchDateLabel': 'Data di visione',
    'friends.lists.watchLocationLabel': 'Luogo della visione',
    'friends.lists.reviewLabel': 'Commento',
    'friends.lists.notRated': 'Non valutato',
    'friends.actions.more': 'Altre azioni per {{name}}',
    'friends.actions.remove': 'Rimuovi amicizia',
    'friends.actions.removeConfirm': 'Rimuovere {{name}}?',
    'friends.notifications.removed': 'Amicizia rimossa',
    'friends.notifications.removeError': 'Errore rimozione',
    'friends.requests.noPending': 'Nessuna richiesta',
    'friends.requests.count': '{{count}} richieste',
    'friends.requests.receivedOn': 'Ricevuta il {{date}}',
    'friends.requests.accept': 'Accetta',
    'friends.requests.reject': 'Rifiuta',
    'pages.friendlist.friendListsOf': 'Liste di {{name}}'
};

function translate(key, params = {}) {
    return (translations[key] || key).replace(/\{\{(\w+)\}\}/g, (_, name) => params[name] ?? `{{${name}}}`);
}

function createFeature() {
    return {
        ...friendsFeatureMethods,
        i18n: { currentLanguage: 'it', t: translate },
        showNotification: vi.fn(),
        showConfirmationModalAsync: vi.fn().mockResolvedValue(true),
        loadFriendlistData: vi.fn().mockResolvedValue(undefined),
        loadFriendModalLists: vi.fn().mockResolvedValue(undefined)
    };
}

beforeEach(() => {
    document.body.innerHTML = `
        <div class="page-content">
            <div id="friendlist-overview">
                <span id="friends-count"></span>
                <div id="friends-list"></div>
            </div>
            <section id="friend-lists-modal" class="friend-lists-page-view" hidden aria-hidden="true">
                <button id="friend-lists-back"></button>
                <div id="friend-lists-avatar"></div>
                <h2 id="friend-lists-modal-title"></h2>
                <p id="friend-lists-member-since"></p>
                <button class="friend-tab active" data-tab="watchlist"></button>
                <button class="friend-tab" data-tab="watched"></button>
                <div id="friend-watchlist-tab" class="friend-tab-content active"></div>
                <div id="friend-watched-tab" class="friend-tab-content" hidden></div>
                <div id="friend-watchlist-movies"></div>
                <div id="friend-watched-movies"></div>
                <span id="friend-watchlist-count"></span>
                <span id="friend-watched-count"></span>
            </section>
        </div>
        <span id="pending-request-count" hidden></span>
        <span id="pending-modal-count"></span>
        <div id="pending-requests"></div>
        <button id="open-friendship-management" type="button">Apri</button>
        <div id="friendship-management-modal" class="modal" aria-hidden="true">
            <div class="modal-backdrop"></div>
            <div class="modal-content">
                <button class="modal-close" type="button">Chiudi</button>
                <input id="friend-username">
            </div>
        </div>
    `;
    window.database = { removeFriend: vi.fn().mockResolvedValue({ message: 'ok' }) };
});

describe('sezione amici riprogettata', () => {
    it('sposta e ripristina il focus nel pannello di gestione amicizie', async () => {
        const feature = createFeature();
        const opener = document.getElementById('open-friendship-management');
        opener.focus();

        feature.showFriendshipManagementModal();
        await new Promise(resolve => window.setTimeout(resolve, 0));

        expect(document.getElementById('friendship-management-modal')?.getAttribute('aria-hidden')).toBe('false');
        expect(document.activeElement).toBe(document.getElementById('friend-username'));

        feature.hideFriendshipManagementModal();
        expect(document.activeElement).toBe(opener);
    });

    it('mostra foto profilo, conteggi aggregati e stato privacy nelle card', () => {
        const feature = createFeature();
        feature.loadFriendsList([
            {
                friendship_id: 12,
                friend_id: 'friend-public',
                friend_display_name: 'Giulia',
                friend_avatar_data: 'data:image/png;base64,avatar',
                friend_privacy_settings: { public_lists: true },
                friendship_date: '2026-01-10T00:00:00Z',
                watchlist_count: 7,
                watched_count: 21
            },
            {
                friendship_id: 13,
                friend_id: 'friend-private',
                friend_display_name: 'Silvia',
                friend_privacy_settings: { public_lists: false },
                friendship_date: '2026-02-10T00:00:00Z'
            }
        ]);

        const cards = [...document.querySelectorAll('.friend-card')];
        expect(cards).toHaveLength(2);
        expect(cards[0].querySelector('.friend-card-avatar')?.getAttribute('src'))
            .toBe('data:image/png;base64,avatar');
        expect(cards[0].querySelector('.friend-list-summary')?.textContent).toContain('7');
        expect(cards[0].querySelector('.friend-list-summary')?.textContent).toContain('21');
        expect(cards[0].querySelector('.friend-open-lists')).not.toBeNull();
        expect(cards[1].querySelector('.friend-private-state')?.textContent).toContain('Liste private');
        expect(cards[1].querySelector('.friend-open-lists')).toBeNull();
        expect(document.getElementById('friends-count')?.textContent).toBe('2 amici');
    });

    it('porta le richieste nel pannello sovrapposto e aggiorna il badge', () => {
        const feature = createFeature();
        feature.loadPendingRequests([{
            friendship_id: 22,
            requester_display_name: 'Marco',
            requester_avatar_data: 'data:image/png;base64,request-avatar',
            request_date: '2026-08-11T10:00:00Z'
        }]);

        const badge = document.getElementById('pending-request-count');
        expect(badge?.hidden).toBe(false);
        expect(badge?.textContent).toBe('1');
        expect(document.querySelector('.friend-request-avatar')?.getAttribute('src'))
            .toBe('data:image/png;base64,request-avatar');
        expect(document.querySelector('.friend-action-btn.accept')?.dataset.requestId).toBe('22');
    });

    it('apre le liste come sottopagina con foto e metadati dell’amico', () => {
        const feature = createFeature();
        feature.friendlistFriends = [{
            friend_id: 'friend-1',
            friend_display_name: 'Luca',
            friend_avatar_data: 'data:image/png;base64,luca',
            friendship_date: '2026-03-01T00:00:00Z'
        }];

        feature.showFriendListsModal('friend-1');

        expect(document.getElementById('friend-lists-modal')?.hidden).toBe(false);
        expect(document.getElementById('friend-lists-modal')?.classList.contains('modal')).toBe(false);
        expect(document.querySelector('#friend-lists-modal .modal-backdrop')).toBeNull();
        expect(document.getElementById('friendlist-overview')?.hidden).toBe(true);
        expect(document.getElementById('friend-lists-modal-title')?.textContent).toBe('Luca');
        expect(document.querySelector('#friend-lists-avatar img')?.getAttribute('src'))
            .toBe('data:image/png;base64,luca');
        expect(feature.loadFriendModalLists).toHaveBeenCalledWith('friend-1');
    });

    it('torna all’elenco amici senza lasciare una finestra sovrapposta', () => {
        const feature = createFeature();
        feature.setupFriendListsModal();
        feature.friendlistFriends = [{ friend_id: 'friend-1', friend_display_name: 'Luca' }];
        feature.showFriendListsModal('friend-1');

        document.getElementById('friend-lists-back')?.click();

        expect(document.getElementById('friend-lists-modal')?.hidden).toBe(true);
        expect(document.getElementById('friend-lists-modal')?.getAttribute('aria-hidden')).toBe('true');
        expect(document.getElementById('friendlist-overview')?.hidden).toBe(false);
    });

    it('apre i film dell’amico come una normale scheda, senza navigazione indietro', () => {
        const feature = createFeature();
        feature.showMovieDetail = vi.fn();
        const container = document.getElementById('friend-watchlist-movies');
        container.innerHTML = `
            <article class="movie-card friend-movie-card" data-movie-id="456">
                <button class="js-open-friend-movie" type="button"></button>
            </article>
        `;

        feature.setupFriendMovieCardListeners(container);
        container.querySelector('.js-open-friend-movie')?.click();

        expect(feature.showMovieDetail).toHaveBeenCalledOnce();
        expect(feature.showMovieDetail).toHaveBeenCalledWith('456');
    });

    it('carica e rilocalizza le liste dell’amico senza dipendere dalla feature persone', async () => {
        const feature = createFeature();
        feature.loadFriendModalLists = friendsFeatureMethods.loadFriendModalLists;
        feature.friendlistFriends = [{
            friend_id: 'friend-1',
            friend_privacy_settings: { public_lists: true, show_movie_details: true }
        }];
        feature.getCachedMovieDetails = vi.fn().mockResolvedValue({
            id: 123,
            title: 'Titolo localizzato',
            original_title: 'Original title'
        });
        window.database = {
            getFriendMovies: vi.fn().mockResolvedValue({
                movies: [{
                    id: 123,
                    title: 'Original title',
                    original_title: 'Original title',
                    status: 'watched',
                    user_rating: 8,
                    review: 'Ottimo',
                    watch_date: '2026-08-11',
                    platform: 'Cinema',
                    notes: 'Con amici'
                }]
            })
        };

        await feature.loadFriendModalLists('friend-1');

        expect(feature.getCachedMovieDetails).toHaveBeenCalledWith(123);
        expect(document.getElementById('friend-watchlist-count')?.textContent).toBe('0');
        expect(document.getElementById('friend-watched-count')?.textContent).toBe('1');
        const watchedCard = document.querySelector('#friend-watched-movies .movie-card');
        expect(watchedCard?.textContent).toContain('Titolo localizzato');
        expect(watchedCard?.querySelector('button[data-action="view-rating"]')).not.toBeNull();
        expect(watchedCard?.querySelector('img')?.getAttribute('src')).toContain('data:image/svg+xml');

        feature.initGlobalTooltip();
        watchedCard?.querySelector('button[data-action="view-rating"]')?.click();
        expect(document.getElementById('global-friend-tooltip')?.textContent).toContain('11 agosto 2026');
        expect(document.getElementById('global-friend-tooltip')?.textContent).toContain('Ottimo');
    });

    it('riusa la card Visti e apre i dettagli condivisi dal voto', async () => {
        const feature = createFeature();
        feature.showMovieDetail = vi.fn();
        feature.getMoviePlaceholder = vi.fn(() => 'placeholder.png');
        feature.formatDate = vi.fn(() => '11 agosto 2026');

        await feature.renderFriendMovieGrid('friend-watched-movies', [{
            id: 789,
            title: 'Film di prova',
            posterPath: '/poster.jpg',
            userRating: 8,
            watchDate: '2026-08-11T00:00:00Z',
            platform: 'Cinema',
            review: 'Molto bello'
        }], 'watched', true);

        const container = document.getElementById('friend-watched-movies');
        const infoButton = container.querySelector('button[data-action="view-rating"]');
        expect(infoButton?.textContent.trim()).toBe('8.0');
        expect(infoButton?.matches('.movie-poster .movie-rating--glass')).toBe(true);
        expect(container.querySelector('.movie-action-dial-trigger')).toBeNull();
        expect(container.textContent).not.toContain('11 agosto 2026');

        feature.initGlobalTooltip();
        infoButton?.click();

        const popover = document.getElementById('global-friend-tooltip');
        expect(popover?.hidden).toBe(false);
        expect(popover?.textContent).toContain('8.0/10');
        expect(popover?.textContent).toContain('11 agosto 2026');
        expect(popover?.textContent).toContain('Cinema');
        expect(popover?.textContent).toContain('Molto bello');
        expect(popover?.textContent).not.toContain('Dettagli della visione');
        expect(popover?.querySelector('.friend-viewing-popover-heading')).toBeNull();
        expect(infoButton?.getAttribute('aria-expanded')).toBe('true');
        expect(feature.showMovieDetail).not.toHaveBeenCalled();

        await feature.renderFriendMovieGrid('friend-watched-movies', [{
            id: 789, title: 'Film di prova', userRating: 8, review: 'Molto bello'
        }], 'watched', false);
        expect(container.querySelector('.movie-card')).not.toBeNull();
        expect(container.querySelector('.movie-rating')).toBeNull();
        expect(container.querySelector('.movie-action-dial-trigger')).toBeNull();
        expect(popover?.hidden).toBe(true);
        container.querySelector('.movie-title-button')?.click();
        expect(feature.showMovieDetail).toHaveBeenCalledWith('789');
    });

    it('rimuove la relazione usando friendship_id dopo la conferma', async () => {
        const feature = createFeature();

        await feature.removeFriend('42', 'Giulia');

        expect(feature.showConfirmationModalAsync).toHaveBeenCalledWith('Rimuovere Giulia?');
        expect(window.database.removeFriend).toHaveBeenCalledWith('42');
        expect(feature.loadFriendlistData).toHaveBeenCalledOnce();
        expect(feature.showNotification).toHaveBeenCalledWith('Amicizia rimossa', 'success');
    });
});
