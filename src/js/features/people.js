import { clearMovieCards } from '../../app/features/movies/render-movie-cards.ts';
import { renderFilmographyCards } from './filmography-cards.js';
import { setSanitizedHtml } from '../utils/safe-dom.js';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../utils/modal-accessibility.js';

const optimizedTmdbImage = (imageUrl, size = 'w342') => String(imageUrl || '')
    .replace(/\/t\/p\/(?:w\d+|original)\//, `/t/p/${size}/`);

const FILMOGRAPHY_INITIAL_COUNT = 8;
const sections = {
    'directed-movies': 'directedMovies',
    'directed-tv': 'directedTV',
    'acted-content': 'actedContent'
};

export const peopleFeatureMethods = {
async showPersonDetail(personId) {
        try {
            this.showLoading(true);

            // Check cache first
            const cacheKey = `person_${personId}`;
            let person = this.apiCache.get(cacheKey);

            if (!person) {
                person = await this.api.getPersonDetails(personId);
                // Cache for 15 minutes (longer for person details)
                this.apiCache.set(cacheKey, person, 15 * 60 * 1000);
            }

            // Mostra una pagina/modal dedicata per la persona
            this.showPersonPage(person);
            this.showLoading(false);
        } catch (error) {
            console.error('Error showing person detail:', error);
            this.showLoading(false);
        }
    },

showPersonPage(person) {
        this.clearFilmographyCards();
        if (this.currentPerson?.id !== person.id) this.expandedSections = {};
        this.currentPerson = person;
        this.showingAllMovies = false;
        this.personModalHistory = []; // Stack per navigazione back
        this.setPersonModalMode(true);

        const content = this.generatePersonContent(person);

        // Usa il modal manager per gestire il modal
        this.modalManager.show('movie-modal', content, {
            type: 'person',
            person: person
        });

        this.setupPersonModalListeners();
        activateModalAccessibility(document.getElementById('movie-modal'), '.person-modal-close');
    },

generatePersonContent(person) {
        const directedMovies = person.directedMovies || [];
        const directedTV = person.directedTV || [];
        const actedContent = person.actedContent || [];
        const isDirectorProfile = person.knownForDepartment === 'Directing';
        const totalContent = directedMovies.length + directedTV.length + (isDirectorProfile ? 0 : actedContent.length);
        const closeLabel = window.i18n.t('modal.close') || 'Chiudi';

        return `
            <button class="modal-close person-modal-close" type="button" aria-label="${closeLabel}" title="${closeLabel}">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
            <div class="person-detail">
                <header class="person-info-header">
                    <div class="person-photo">
                        <img src="${optimizedTmdbImage(person.profilePath) || this.getPersonPlaceholder()}" alt="${person.name}">
                    </div>
                    
                    <div class="person-profile-copy">
                        <div class="person-main-info">
                            <h1 id="modal-title">${person.name}</h1>
                            <div class="person-meta">
                                ${person.knownForDepartment ? `<span class="person-department"><i class="fas fa-clapperboard" aria-hidden="true"></i>${this.translateDepartment(person.knownForDepartment)}</span>` : ''}
                                ${person.birthday ? `<span class="person-birthday"><i class="fas fa-cake-candles" aria-hidden="true"></i><strong>${window.i18n.t('person.bornOn')}:</strong> ${this.formatDate(person.birthday)}</span>` : ''}
                                ${person.deathday ? `<span class="person-deathday"><i class="fas fa-calendar-check" aria-hidden="true"></i><strong>${window.i18n.t('person.diedOn')}:</strong> ${this.formatDate(person.deathday)}</span>` : ''}
                                ${person.placeOfBirth ? `<span class="person-birthplace"><i class="fas fa-location-dot" aria-hidden="true"></i><strong>${window.i18n.t('person.bornIn')}:</strong> ${person.placeOfBirth}</span>` : ''}
                            </div>
                        </div>
                        ${person.biography ? `<div class="person-header-biography">${this.renderPersonBiography(person.biography)}</div>` : ''}
                    </div>
                </header>
                
                <div class="person-filmography">
                    <div class="person-filmography-heading">
                        <h2>${window.i18n.t('person.filmography')}</h2>
                        <span class="person-content-count">${window.i18n.t('person.contentCount', { count: totalContent })}</span>
                    </div>
                    
                    ${this.renderFilmographySection(directedMovies, 'person.directedMovies', 'directed-movies')}
                    ${this.renderFilmographySection(directedTV, 'person.directedTV', 'directed-tv')}
                    ${isDirectorProfile ? '' : this.renderFilmographySection(actedContent, 'person.actedContent', 'acted-content')}
                </div>
            </div>
        `;
    },

renderPersonContent(person) {
        this.showPersonPage(person);
    },

renderPersonBiography(biography) {
        const maxLength = 400;
        const isLong = biography.length > maxLength;

        if (!isLong) {
            return `<p class="person-biography">${biography}</p>`;
        }

        const truncated = biography.substring(0, maxLength);
        const biographyId = 'person-biography-' + Date.now();

        return `
            <div class="person-biography-container">
                <p class="person-biography" id="${biographyId}">
                    <span class="biography-text">${truncated}...</span>
                    <span class="biography-full" style="display: none;">${biography}</span>
                </p>
                    <button type="button" class="biography-toggle" data-target="${biographyId}">
                    <i class="fas fa-chevron-down"></i>
                    <span class="toggle-text">${window.i18n.t('person.readMore') || 'leggi di più'}</span>
                </button>
            </div>
        `;
    },

toggleBiography(toggleBtn) {
        const targetId = toggleBtn.getAttribute('data-target');
        const biographyElement = document.getElementById(targetId);
        const biographyText = biographyElement.querySelector('.biography-text');
        const biographyFull = biographyElement.querySelector('.biography-full');
        const toggleText = toggleBtn.querySelector('.toggle-text');
        const toggleIcon = toggleBtn.querySelector('i');

        const isExpanded = biographyFull.style.display !== 'none';

        if (isExpanded) {
            // Collassa
            biographyText.style.display = 'inline';
            biographyFull.style.display = 'none';
            toggleText.textContent = window.i18n.t('person.readMore') || 'leggi di più';
            toggleIcon.className = 'fas fa-chevron-down';
        } else {
            // Espandi
            biographyText.style.display = 'none';
            biographyFull.style.display = 'inline';
            toggleText.textContent = window.i18n.t('person.readLess') || 'leggi meno';
            toggleIcon.className = 'fas fa-chevron-up';
        }
    },

setFilmographyExpanded(sectionId, expanded) {
        const section = document.querySelector(`#movie-modal .filmography-section[data-section="${sectionId}"]`);
        const button = section?.querySelector('.filmography-controls button');
        if (!button) return;
        this.expandedSections[sectionId] = expanded;
        this.renderFilmographySectionCards(section);
        const remaining = (this.currentPerson?.[sections[sectionId]]?.length ?? 0) - FILMOGRAPHY_INITIAL_COUNT;
        button.className = expanded ? 'show-less-btn' : 'show-more-btn';
        button.querySelector('i').className = expanded ? 'fas fa-chevron-up' : 'fas fa-chevron-down';
        button.querySelector('span').textContent = expanded
            ? window.i18n.t('person.showLess')
            : window.i18n.t('person.showMoreCount', { count: remaining });
    },

renderFilmographySectionCards(section) {
        const sectionId = section.dataset.section;
        const items = this.currentPerson?.[sections[sectionId]] ?? [];
        const year = item => Number.parseInt(item.year, 10)
            || Number.parseInt(item.releaseDate || item.release_date || item.first_air_date, 10)
            || 0;
        const sorted = [...items].sort((a, b) => year(b) - year(a));
        const visible = this.expandedSections?.[sectionId] ? sorted : sorted.slice(0, FILMOGRAPHY_INITIAL_COUNT);
        renderFilmographyCards(section.querySelector('.person-movies'), visible, this,
            movieId => this.showMovieFromPerson(movieId));
    },

clearFilmographyCards() {
        document.querySelectorAll('#movie-modal .person-movies').forEach(clearMovieCards);
    },

renderFilmographySection(items, titleKey, sectionId) {
        if (!items?.length) return '';
        const remaining = items.length - FILMOGRAPHY_INITIAL_COUNT;
        const expanded = this.expandedSections?.[sectionId];

        return `
            <div class="filmography-section" data-section="${sectionId}">
                ${sectionId === 'directed-movies' ? '' : `
                    <div class="filmography-section-heading">
                        <h3 class="section-title">${window.i18n.t(titleKey)}</h3>
                        <span class="filmography-count">${items.length}</span>
                    </div>
                `}
                <div class="movie-grid person-movies"></div>
                ${remaining > 0 ? `
                    <div class="filmography-controls">
                        <button class="${expanded ? 'show-less-btn' : 'show-more-btn'}" type="button" data-section="${sectionId}">
                            <i class="${expanded ? 'fas fa-chevron-up' : 'fas fa-chevron-down'}" aria-hidden="true"></i>
                            <span>${expanded ? window.i18n.t('person.showLess') : window.i18n.t('person.showMoreCount', { count: remaining })}</span>
                        </button>
                    </div>
                ` : ''}
            </div>
        `;
    },

setupPersonModalListeners() {
        const modal = document.getElementById('movie-modal');
        if (!modal) return;

        // Initialize expanded sections if not exists
        if (!this.expandedSections) {
            this.expandedSections = {};
        }

        if (modal._personModalClickHandler) {
            modal.removeEventListener('click', modal._personModalClickHandler);
        }
        modal._personModalClickHandler = (e) => {
            if (e.target === modal || e.target.closest('.modal-backdrop, .person-modal-close')) {
                this.closePersonModal();
                return;
            }
            const biography = e.target.closest('.biography-toggle');
            if (biography) this.toggleBiography(biography);
            const button = e.target.closest('.filmography-controls button');
            if (button) this.setFilmographyExpanded(button.dataset.section, button.classList.contains('show-more-btn'));
        };
        modal.addEventListener('click', modal._personModalClickHandler);

        modal.querySelectorAll('.filmography-section').forEach(section => this.renderFilmographySectionCards(section));

        // ESC key handling
        if (modal._personModalEscHandler) {
            document.removeEventListener('keydown', modal._personModalEscHandler);
        }
        modal._personModalEscHandler = (e) => {
            if (e.key === 'Escape' && !e.defaultPrevented && isTopModalAccessibility(modal)) {
                this.closePersonModal();
            }
        };
        document.addEventListener('keydown', modal._personModalEscHandler);
    },

async showMovieFromPerson(movieId) {
        try {
            // Store current person info before navigating
            const currentPerson = this.currentPerson;

            // Create referer to allow going back to person filmography
            const referer = {
                type: 'person',
                personId: currentPerson?.id,
                personName: currentPerson?.name,
                callback: () => {
                    console.log('Returning to person filmography:', currentPerson?.name);
                    // Re-show the person page
                    if (currentPerson) {
                        this.showPersonPage(currentPerson);
                    }
                }
            };

            await this.showMovieDetail(movieId, referer);
        } catch (error) {
            console.error('Error showing movie from person:', error);
        }
    },

closePersonModal() {
        deactivateModalAccessibility(document.getElementById('movie-modal'));
        // Usa il modal manager per chiudere il modal
        this.setPersonModalMode(false);
        this.modalManager.hide('movie-modal');

        // Reset stato
        this.currentPerson = null;
        this.showingAllMovies = false;
        this.personModalHistory = [];
        this.expandedSections = {};

        // Clear modal state
        this.modalManager.clearState('movie-modal');
    },

setPersonModalMode(enabled) {
        const modal = document.getElementById('movie-modal');
        modal?.classList.toggle('person-modal-mode', enabled);
        if (!enabled) {
            this.clearFilmographyCards();
            this.teardownPersonModalListeners();
        }
    },

teardownPersonModalListeners() {
        const modal = document.getElementById('movie-modal');
        if (!modal) return;

        if (modal._personModalClickHandler) {
            modal.removeEventListener('click', modal._personModalClickHandler);
            modal._personModalClickHandler = null;
        }
        if (modal._personModalEscHandler) {
            document.removeEventListener('keydown', modal._personModalEscHandler);
            modal._personModalEscHandler = null;
        }
    },

formatRuntime(minutes) {
        if (window.i18n) {
            return window.i18n.formatRuntime(minutes);
        }
        if (!minutes) return 'N/A';
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return `${hours}h ${mins}m`;
    },

translateDepartment(department) {
        const translations = {
            'Acting': window.i18n ? window.i18n.t('common.actor') || 'Attore/Attrice' : 'Attore/Attrice',
            'Directing': window.i18n ? window.i18n.t('common.director') || 'Regista' : 'Regista',
            'Writing': window.i18n ? window.i18n.t('common.writer') || 'Sceneggiatore' : 'Sceneggiatore',
            'Production': window.i18n ? window.i18n.t('common.producer') || 'Produttore' : 'Produttore'
        };
        return translations[department] || department;
    },

formatDate(dateString) {
        if (window.i18n) {
            return window.i18n.formatDate(dateString);
        }
        return new Date(dateString).toLocaleDateString('it-IT');
    },

getPersonPlaceholder() {
        return 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjMwMCIgdmlld0JveD0iMCAwIDIwMCAzMDAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIyMDAiIGhlaWdodD0iMzAwIiBmaWxsPSIjMkQyRDNBIi8+Cjx0ZXh0IHg9IjEwMCIgeT0iMTUwIiBmaWxsPSIjOEI4QjhEIiBmb250LWZhbWlseT0iQXJpYWwsIHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTYiIHRleHQtYW5jaG9yPSJtaWRkbGUiPk5vIFBob3RvPC90ZXh0Pgo8L3N2Zz4K';
    },

getMoviePlaceholder() {
        return 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjQ1MCIgdmlld0JveD0iMCAwIDMwMCA0NTAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIzMDAiIGhlaWdodD0iNDUwIiBmaWxsPSIjMkQyRDNBIi8+Cjx0ZXh0IHg9IjE1MCIgeT0iMjI1IiBmaWxsPSIjOEI4QjhEIiBmb250LWZhbWlseT0iQXJpYWwsIHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTYiIHRleHQtYW5jaG9yPSJtaWRkbGUiPk5vIEltYWdlPC90ZXh0Pgo8L3N2Zz4K';
    },

async reloadMovieContent() {
        // Forza il ricaricamento di tutti i contenuti dei film nella nuova lingua
        try {
            this.showLoading(true);

            switch (this.currentPage) {
                case 'home':
                    // Ricarica il tab corrente della home
                    this.loadedHomeTabs?.clear();
                    await this.loadHomeTabContent(this.currentHomeTab);
                    this.loadedHomeTabs?.add(this.currentHomeTab);
                    break;
                case 'watchlist':
                    await this.loadWatchlistPage();
                    break;
                case 'watched':
                    await this.loadWatchedPage();
                    break;
                case 'friendlist':
                    if (!document.getElementById('friends-vue-root')) await this.loadFriendlistData();
                    break;
                case 'stats':
                    await this.loadStatsPage();
                    break;
            }

            // Se la sottopagina di un amico e aperta, aggiorna i film localizzati senza
            // riportare l'utente all'elenco principale o cambiare il tab selezionato.
            const friendListsPage = document.getElementById('friend-lists-modal');
            if (friendListsPage && !friendListsPage.hidden && this.currentFriendListId) {
                console.log('Refreshing friend lists page for language switch:', this.currentFriendListId);
                await this.loadFriendModalLists(this.currentFriendListId);

                const since = document.getElementById('friend-lists-member-since');
                const date = this.currentFriendListFriend?.friendship_date;
                if (since && date) since.textContent = this.i18n.t('friends.myFriends.memberSince', { date: this.formatFriendDate(date) });
            }

            this.showLoading(false);
        } catch (error) {
            console.error('Error reloading movie content:', error);
            this.showLoading(false);
        }
    },

async showDirectorFilmography(directorName) {
        try {
            // Clean the director name to remove extra spaces, invisible characters
            const cleanedName = directorName.trim().replace(/\s+/g, ' ');
            console.log(`Showing filmography for: "${directorName}" -> cleaned: "${cleanedName}"`);
            this.showLoading(true);

            // First try with known IDs (reliable and fast)
            // Adding more IDs to reduce API dependency
            const knownDirectorIds = {
                'Quentin Tarantino': 138,
                'Christopher Nolan': 525,
                'Martin Scorsese': 1032,
                'Steven Spielberg': 488,
                'Denis Villeneuve': 8453,
                'David Fincher': 7467,
                'Ridley Scott': 578,
                'Paul Thomas Anderson': 7026,
                'Tim Burton': 510,
                'James Cameron': 2710,
                'Dan Trachtenberg': 568322, // 10 Cloverfield Lane, Prey - FIXED: was 1132154 (Lisi Tribble)
                'Dean DeBlois': 69797, // How to Train Your Dragon - FIXED: was 21298 (Ryan Kennedy)
                'Brad Furman': 144221, // The Lincoln Lawyer - FIXED: was 57130 (Todd Phillips)
                'Guillaume Pierret': 1188208, // Lost Bullet - FIXED: was 1404543 (Viktor Lonek)
                'Gavin O\'Connor': 77003, // The Accountant, Warrior - FIXED: was 57866 (404 error)

                // Additional common directors that might appear
                'Pedro Almodóvar': 5011,
                'Wong Kar-wai': 55934,
                'Akira Kurosawa': 5026,
                'Federico Fellini': 4582,
                'Ingmar Bergman': 11434,
                'Jean-Luc Godard': 1736,
                'François Truffaut': 1650, // FIXED: was 4027 (Frank Darabont - duplicate)
                'Andrei Tarkovsky': 11090,
                'Lars von Trier': 11187,
                'Woody Allen': 1243,
                'Stanley Kubrick': 240,
                'Alfred Hitchcock': 2636,
                'Francis Ford Coppola': 1776,
                'Billy Wilder': 3146, // FIXED: was 4027 (Frank Darabont)
                'Orson Welles': 5481,
                'John Ford': 7295,
                'Howard Hawks': 11435, // FIXED: was 2636 (Alfred Hitchcock - duplicate)
                'Robert Altman': 5602,
                'Sergio Leone': 4385,
                'Roberto Benigni': 284,
                'Paolo Sorrentino': 1039,
                'Matteo Garrone': 5966,
                'Luca Guadagnino': 95606,

                // For unrecognized directors, we'll still use API search
            };

            let directorId = knownDirectorIds[cleanedName];

            if (directorId) {
                console.log(`✅ Using known ID for ${directorName}: ${directorId} (from corrected mapping)`);
                this.showLoading(false);
                await this.showPersonDetail(directorId);
                return;
            }

            // If not in known list, try API search
            console.log(`'${cleanedName}' not in known list, trying API search...`);

            try {
                // For debugging: show exactly what we're searching for
                console.log(`Exact search string: "${cleanedName}" (length: ${cleanedName.length})`);
                console.log(`First char code: ${cleanedName.charCodeAt(0)}, Last char code: ${cleanedName.charCodeAt(cleanedName.length - 1)}`);

                let searchResults = await this.searchDirectorWithFallbacks(cleanedName);

                if (searchResults && searchResults.length > 0) {
                    console.log('Search results found:', searchResults.map(r => `${r.name} (ID: ${r.id})`));

                    let director = this.findBestDirectorMatch(searchResults, cleanedName);

                    if (director && director.id) {
                        console.log(`Best match selected: ${director.name} (ID: ${director.id})`);

                        // Ask user for confirmation if name doesn't match exactly
                        const isExactMatch = director.name.toLowerCase() === cleanedName.toLowerCase();
                        if (!isExactMatch) {
                            const confirmed = confirm(`Trovato "${director.name}" per la ricerca "${cleanedName}".\n\nConfermi che è il regista corretto?`);
                            if (!confirmed) {
                                this.showLoading(false);
                                alert(`Ricerca annullata.\n\nPuoi cercare "${cleanedName}" manualmente nella barra di ricerca principale.`);
                                return;
                            }
                        }

                        this.showLoading(false);
                        await this.showPersonDetail(director.personId || director.id);
                        return;
                    } else {
                        console.log('No suitable director found in search results');
                    }
                } else {
                    console.log('No search results returned');
                }
            } catch (apiError) {
                console.warn('API search failed:', apiError);
                this.showLoading(false);
                alert(`Errore durante la ricerca di "${cleanedName}": ${apiError.message}\n\nProva a cercarlo manualmente nella barra di ricerca principale.`);
                return;
            }

            // Final fallback: show message
            this.showLoading(false);
            alert(`Regista "${cleanedName}" non trovato.\n\nPuoi cercarlo manualmente:\n1. Usa la barra di ricerca principale\n2. Digita "${cleanedName}"\n3. Seleziona dai risultati`);

        } catch (error) {
            this.showLoading(false);
            console.error('Error showing director filmography:', error);
            alert(`Errore nel caricamento della filmografia di "${directorName}": ${error.message}`);
        }
    },

async searchDirectorWithFallbacks(directorName) {
        const searchVariations = [
            directorName, // Exact name
            directorName.split(' ').slice(-1)[0], // Last name only
            directorName.split(' ').slice(0, -1).join(' '), // First name(s) only
            directorName.replace(/['']/g, ''), // Remove apostrophes
            directorName.replace(/\s+/g, '+') // Replace spaces with +
        ];

        for (const variation of searchVariations) {
            try {
                console.log(`Trying search variation: "${variation}"`);
                // Pass language parameter explicitly
                const language = this.api.getApiLanguageCode();
                const results = await this.api.searchPeople(variation, language);

                if (results && results.length > 0) {
                    console.log(`Found ${results.length} results for "${variation}"`);

                    // Filter results to prioritize directors
                    const directors = results.filter(person =>
                        person.knownForDepartment === 'Directing' ||
                        person.department === 'Directing' ||
                        (person.knownFor && person.knownFor.some(work => work.crew &&
                            work.crew.some(crewMember => crewMember.job === 'Director')))
                    );

                    console.log(`Found ${directors.length} directors in results`);

                    if (directors.length > 0) {
                        return directors;
                    }

                    // If no specific directors found, return all results
                    return results;
                }
            } catch (error) {
                console.warn(`Search failed for variation "${variation}":`, error);
                continue;
            }
        }

        return [];
    },

findBestDirectorMatch(searchResults, originalName) {
        const lowerOriginal = originalName.toLowerCase();

        // Priority 1: Exact name match
        let match = searchResults.find(person =>
            person.name.toLowerCase() === lowerOriginal
        );
        if (match) return match;

        // Priority 2: Name contains all words from original
        const originalWords = lowerOriginal.split(' ').filter(word => word.length > 1);
        match = searchResults.find(person => {
            const personName = person.name.toLowerCase();
            return originalWords.every(word => personName.includes(word));
        });
        if (match) return match;

        // Priority 3: Original name contains person name
        match = searchResults.find(person =>
            lowerOriginal.includes(person.name.toLowerCase())
        );
        if (match) return match;

        // Priority 4: Person name contains original name
        match = searchResults.find(person =>
            person.name.toLowerCase().includes(lowerOriginal)
        );
        if (match) return match;

        // Priority 5: Best popularity score
        const sortedByPopularity = searchResults.sort((a, b) =>
            (b.popularity || 0) - (a.popularity || 0)
        );

        return sortedByPopularity[0];
    },

getEmptyState() {
        return `
            <div class="empty-state">
                <i class="fas fa-film"></i>
                <h3>${this.i18n.t('common.noMoviesFound')}</h3>
                <p>${this.i18n.t('common.startAdding')}</p>
            </div>
        `;
    }
};
