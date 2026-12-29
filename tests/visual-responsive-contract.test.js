import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = path => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('contratto responsive dell’interfaccia', () => {
    it('mantiene rettangolare il wrapper movie-card quando usa content-visibility', () => {
        const cards = source('src/styles/redesign/cards.css');
        const blackRoom = source('src/styles/redesign/black-room.css');
        const movieCard = cards.match(/\.movie-card\s*\{[^}]+\}/)?.[0] || '';
        const blackRoomMovieCard = blackRoom.match(/\.movie-card\s*\{[^}]+\}/)?.[0] || '';

        expect(movieCard).toContain('content-visibility: auto');
        expect(movieCard).toMatch(/border-radius:\s*0\s*;/);
        expect(blackRoomMovieCard).toMatch(/border-radius:\s*0\s*;/);
    });

    it('mantiene il pannello di autenticazione accessibile nelle finestre basse', () => {
        const pages = source('src/styles/redesign/pages.css');
        const authGate = pages.match(/\.auth-gate\s*\{[^}]+\}/)?.[0] || '';
        const authContent = pages.match(/\.auth-gate-content\s*\{[^}]+\}/)?.[0] || '';

        expect(authGate).toContain('align-items: flex-start');
        expect(authGate).toContain('overflow-y: auto');
        expect(authContent).toContain('margin-block: auto');
        expect(pages).toContain('@media (max-height: 720px)');
        expect(pages).toContain('height: 84px');
        expect(pages).toContain('.auth-gate .auth-gate-header .brand-logo--auth');
    });

    it('limita al solo logo della sidebar le riduzioni dei breakpoint stretti', () => {
        const editorial = source('src/styles/redesign/editorial.css');
        const responsive = editorial.slice(editorial.indexOf('@media (max-width:760px)'));

        expect(responsive).toContain('#app > .sidebar .logo.brand-lockup');
        expect(responsive).not.toMatch(/^\s*\.logo\.brand-lockup/m);
    });

    it('mantiene accessibile la navigazione principale anche nel CineClub', () => {
        const blackRoom = source('src/styles/redesign/black-room.css');
        const mobile = blackRoom.slice(blackRoom.indexOf('@media (max-width: 680px)'));
        const editorial = source('src/styles/redesign/editorial.css');
        const narrow = editorial.slice(editorial.indexOf('@media (max-width:760px)'));

        expect(editorial).toMatch(/body\.cineclub-active #app > \.sidebar\.sidebar--collapsed\s*\{[^}]*display:\s*flex/);
        expect(editorial).toContain('visibility: visible;');
        expect(narrow).toMatch(/\.nav-menu\s*\{[^}]*overflow-x:\s*auto/);
        expect(editorial).toContain('.nav-item > span:not(.count-badge)');
        expect(mobile).toMatch(/\.export-buttons \.account-btn\s*\{[^}]*flex:\s*1 1 0/);
        expect(narrow).toMatch(/\.search-results\s*\{[^}]*position:\s*fixed/);
        expect(narrow).toMatch(/\.search-results\s*\{[^}]*left:\s*16px/);
        expect(narrow).toContain('max-height: min(420px,calc(100dvh - 190px))');
    });

    it('mantiene una chiusura esplicita nel pannello inline di invito agli amici', () => {
        const index = source('src/index.html');
        const friends = source('src/app/features/friends/FriendsPage.vue');

        expect(index).toContain('id="friends-vue-root"');
        expect(index).not.toContain('friendship-management-modal');
        expect(friends).toMatch(/class="friends-hub__text-button" type="button" @click="inviteOpen = false">\{\{ translate\('friendsHub\.closeInvite'/);
    });

    it('traduce entrambe le direzioni di ordinamento per valutazione', () => {
        for (const language of ['it', 'en']) {
            const translations = source(`src/js/translations/${language}.js`);
            expect(translations).toMatch(/ratingDesc:\s*'[^']+'/);
            expect(translations).toMatch(/ratingAsc:\s*'[^']+'/);
        }
    });

    it('traduce tutti gli stati visibili dell’estrazione casuale', () => {
        const it = source('src/js/translations/it.js');
        const en = source('src/js/translations/en.js');

        expect(it).toContain("viewDetails: 'Dettagli'");
        expect(it).toContain("extracting: 'Estrazione in corso...'");
        expect(en).toContain("viewDetails: 'Details'");
        expect(en).toContain("extracting: 'Extracting...'");
    });

    it('mantiene il controllo di chiusura dell’estrazione dentro il viewport mobile', () => {
        const index = source('src/index.html');
        const blackRoom = source('src/styles/redesign/black-room.css');
        const mobile = blackRoom.slice(blackRoom.indexOf('@media (max-width: 680px)'));

        expect(index).toContain('class="random-close-btn" type="button" aria-label="Chiudi" title="Chiudi"');
        expect(mobile).toMatch(/\.random-close-btn\s*\{[^}]*top:\s*12px;[^}]*right:\s*12px/);
    });

    it('toglie i nomi dei votanti dal flusso delle card CineClub', () => {
        const pages = source('src/styles/redesign/cineclub.css');
        const votes = source('src/app/features/cineclub/CineClubVoteButtons.vue');

        expect(pages).toMatch(/\.vote-tooltip\s*\{[^}]*position:\s*absolute/);
        expect(pages).toMatch(/\.vote-tooltip\s*\{[^}]*visibility:\s*hidden/);
        expect(votes).toContain('class="vote-tooltip" aria-hidden="true"');
    });

    it('assegna un nome accessibile alle ricerche CineClub', () => {
        const proposals = source('src/app/features/cineclub/CineClubProposals.vue');
        const watched = source('src/app/features/cineclub/CineClubWatched.vue');
        const collection = source('src/app/features/cineclub/CineClubMovieCollection.vue');
        expect(proposals).toContain('search-id="cineclub-proposals-search"');
        expect(watched).toContain('search-id="cineclub-watched-search"');
        expect(collection).toMatch(/:id="searchId"[^>]+:aria-label="t\('searchFilms', 'Cerca film'\)"/);
    });

    it('rende scorrevole il dettaglio film nei viewport mobili stretti', () => {
        const modals = source('src/styles/redesign/modals.css');
        const narrow = modals.slice(modals.indexOf('@media (max-width: 560px)'));

        expect(modals).toMatch(/#movie-modal \.modal-content\s*\{[^}]*max-height:\s*calc\(100dvh - \(2 \* var\(--sp-5\)\)\)/);
        expect(modals).toMatch(/#movie-modal \.modal-content\s*\{[^}]*overflow-y:\s*auto/);
        expect(narrow).toMatch(/#movie-modal \.movie-detail\s*\{[^}]*grid-template-columns:\s*92px minmax\(0,1fr\)/);
        expect(narrow).toMatch(/#movie-modal \.movie-info\s*\{[^}]*grid-column:\s*1 \/ -1/);
        expect(narrow).toMatch(/#movie-modal \.movie-detail-controls\s*\{[^}]*grid-column:\s*1 \/ -1/);
    });
});
