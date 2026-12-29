import { readFileSync, readdirSync } from 'node:fs';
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

    it('mantiene il menu del profilo e i risultati di ricerca nella barra unica', () => {
        const editorial = source('src/styles/redesign/editorial.css');
        const header = source('src/app/features/shell/ShellHeader.vue');
        const authMenu = source('src/app/features/auth/AuthMenu.vue');

        expect(header).toMatch(/id="shell-nav-vue-root"[\s\S]*<GlobalSearch[\s\S]*<NotificationCenter[\s\S]*class="user-menu"/);
        expect(authMenu).toMatch(/id="user-menu-content"[\s\S]*id="shell-sidebar-vue-root"[\s\S]*<LanguageSwitcher/);
        expect(editorial).toMatch(/\.user-menu-content\s*\{[^}]*overflow-y:\s*auto/);
        expect(editorial).toMatch(/\.search-results\s*\{[^}]*position:\s*fixed[^}]*top:\s*calc\(var\(--header-h\) \+ 8px\)/);
    });

    it('mantiene accessibili i pulsanti di esportazione su mobile', () => {
        const blackRoom = source('src/styles/redesign/black-room.css');
        const mobile = blackRoom.slice(blackRoom.indexOf('@media (max-width: 760px)'));
        expect(mobile).toMatch(/\.export-buttons \.account-btn\s*\{[^}]*flex:\s*1 1 0/);
    });

    it('mantiene una chiusura esplicita nel pannello inline di invito agli amici', () => {
        const index = source('src/index.html');
        const friends = source('src/app/features/friends/FriendsPage.vue');

        expect(index).toContain('id="friends-vue-root"');
        expect(index).not.toContain('friendship-management-modal');
        expect(friends).toMatch(/class="friends-hub__text-button" type="button" @click="closeInvite">\{\{ translate\('friendsHub\.closeInvite'/);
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
        const mobile = blackRoom.slice(blackRoom.indexOf('@media (max-width: 760px)'));

        expect(index).toMatch(/class="random-close-btn" type="button"[^>]* aria-label="Chiudi"[^>]* title="Chiudi"/);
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
        const search = source('src/app/components/CollectionSearch.vue');
        expect(proposals).toContain('search-id="cineclub-proposals-search"');
        expect(watched).toContain('search-id="cineclub-watched-search"');
        expect(collection).toMatch(/<CollectionSearch[^>]+:input-id="searchId"[^>]+:label="t\('searchFilmsPlaceholder', 'Cerca film\.\.\.'\)"/);
        expect(search).toMatch(/<input[^>]+:id="inputId"[^>]+:aria-label="label"/);
        expect(search).toMatch(/<button[^>]+:aria-controls="inputId \+ '-panel'"[^>]+:aria-label="label"/);
    });

    it('rende scorrevole il dettaglio film nei viewport mobili stretti', () => {
        const modals = source('src/styles/redesign/modals.css');
        const narrow = modals.slice(modals.indexOf('@media (max-width: 600px)'));

        expect(modals).toMatch(/#movie-modal \.modal-content\s*\{[^}]*max-height:\s*calc\(100dvh - \(2 \* var\(--sp-5\)\)\)/);
        expect(modals).toMatch(/#movie-modal \.modal-content\s*\{[^}]*overflow-y:\s*auto/);
        expect(narrow).toMatch(/#movie-modal \.movie-detail\s*\{[^}]*grid-template-columns:\s*92px minmax\(0,1fr\)/);
        expect(narrow).toMatch(/#movie-modal \.movie-info\s*\{[^}]*grid-column:\s*1 \/ -1/);
        expect(narrow).toMatch(/#movie-modal \.movie-detail-controls\s*\{[^}]*grid-column:\s*1 \/ -1/);
    });

    it('usa solo la scala dei caratteri e i punti di cambio condivisi', () => {
        const folder = 'src/styles/redesign';
        const vue = path => readdirSync(resolve(process.cwd(), path), { withFileTypes: true }).flatMap(entry =>
            entry.isDirectory() ? vue(`${path}/${entry.name}`) : entry.name.endsWith('.vue') ? [`${path}/${entry.name}`] : []);
        const css = [
            ...readdirSync(resolve(process.cwd(), folder))
                .filter(name => name.endsWith('.css') && !['tokens.css', 'fonts.css', 'icons.css'].includes(name))
                .map(name => source(`${folder}/${name}`)),
            ...['src/app/components', 'src/app/features'].flatMap(vue)
                .map(path => [...source(path).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n'))
        ].join('\n');

        expect(css.match(/font-size:\s*[\d.]+(?:px|rem)/g) ?? []).toEqual([]);
        const breakpoints = [...css.matchAll(/@media[^{]*max-width:\s*(\d+)px/g)].map(match => Number(match[1]));
        expect([...new Set(breakpoints)].filter(value => ![360, 420, 480, 600, 760, 980, 1180].includes(value))).toEqual([]);
    });
});
