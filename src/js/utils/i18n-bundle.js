// Translation data
const translations = {
    it: {
        redesign: {
            detail: {
                synopsis: 'Sinossi', facts: 'Scheda tecnica',
                actions: 'Azioni film',
                back: 'Indietro',
                inWatchlist: 'Nella tua lista Da Vedere',
                stateWatchlist: 'Da vedere',
                stateWatched: 'Visto',
                stateNone: 'Non in lista',
                notRated: 'Non ancora valutato',
                similar: 'Film simili',
                tmdbRating: 'Valutazione TMDb',
                watchTrailer: 'Guarda il trailer',
                yourRating: 'Il tuo voto',
            },
            collection: {
                subtitle: "Archivio personale",
                sortLabel: "Ordina per",
                sortAdded: "Ordine di aggiunta",
                sortTitle: "Titolo (A-Z)",
                sortYear: "Anno (più recente)",
                sortRating: "Voto TMDb (più alto)",
                viewGrid: "Griglia",
                viewList: "Elenco",
                noResults: "Nessun film corrisponde alla ricerca",
                clearSearch: "Cancella ricerca",
                inspectorLabel: "Dettagli film selezionato",
                markWatched: "Segna come visto",
                rate: "Valutazione",
                tmdbRating: "Voto TMDb",
                propose: "Proponi al CineClub",
                addWatchDate: "Aggiungi data di visione",
                remove: "Rimuovi",
                details: "Dettagli completi",
                columnActions: 'Azioni',
                columnFilm: 'Film',
                columnRuntime: 'Durata',
                columnYear: 'Anno',
                directedBy: 'Di {{director}}',
                listCount: '{{count}} film nella tua lista',
                markWatchedRow: 'Segna visto',
                shownCount: '{{visible}} di {{total}} film',
            },
            home: {
                watchlistTitle: "Da Vedere",
                details: "Dettagli film",
                openWatchlist: "Apri Da Vedere",
                carouselControls: "Film da vedere",
                previousMovie: "Film precedente",
                nextMovie: "Film successivo",
            }
        },
        randomMovie: {
            watchlistSource: "Dalla tua lista Da Vedere",
            drawAgain: "Estrai un altro",
            drawnFilm: "Film estratto",
            noPoster: "Poster non disponibile",
            posterAlt: "Locandina di {{title}}",
            emptyTitle: "Nessun film da estrarre",
            emptyHint: "Aggiungi un film alla lista Da Vedere, poi riprova.",
            errorTitle: "Estrazione non riuscita",
            errorHint: "Non è stato possibile caricare il film. Riprova.",
        },
        friendsHub: {
            eyebrow: 'La tua rete', title: 'Amici', invite: 'Invita un amico',
            authTitle: 'Accedi per gestire i tuoi amici', authText: 'Le richieste e le liste condivise appariranno qui.',
            navigation: 'Sezioni amici', friendsTab: 'Amici', requestsTab: 'Richieste',
            loadError: 'Impossibile caricare amici e richieste. Riprova.', actionError: 'Operazione non riuscita. Riprova.',
            inviteTitle: 'Invia una richiesta', inviteDescription: 'Inserisci il nickname o l’email con cui il tuo amico usa Black Room.',
            identifierLabel: 'Nickname o email del tuo amico', identifierPlaceholder: 'Nickname o email', invalidIdentifier: 'Inserisci un nickname o un indirizzo email.',
            ambiguousNickname: 'Più utenti hanno questo nickname. Usa l’email.', userNotFound: 'Nessun utente trovato. Controlla nickname o email.',
            existingRequest: 'Siete già amici o c’è già una richiesta in attesa.',
            sending: 'Invio…', send: 'Invia', closeInvite: 'Chiudi', requestSent: 'Richiesta inviata.', loading: 'Caricamento…',
            search: 'Cerca tra i tuoi amici', searchPlaceholder: 'Cerca amici', friendActions: 'Azioni per {{name}}', friendStats: '{{watchlist}} da vedere · {{watched}} visti',
            privateLists: 'Liste private', privateDescription: 'Questo amico ha scelto di non condividere le proprie liste.',
            removeConfirm: 'Conferma rimozione', removeQuestion: 'Rimuovere {{name}}?', remove: 'Rimuovi', cancel: 'Annulla',
            removeFriendNamed: 'Rimuovi {{name}}', friendRemoved: 'Amicizia rimossa.', viewLists: 'Vedi le liste',
            noSearchResults: 'Nessun amico trovato', tryAnotherSearch: 'Prova con un altro nome o indirizzo email.',
            noFriends: 'La tua lista è ancora vuota', noFriendsText: 'Invita qualcuno per scoprire cosa sta guardando e condividere le liste.',
            inviteFirst: 'Invita il primo amico', received: 'In arrivo', requestedAt: 'Richiesta ricevuta',
            requestAccepted: 'Richiesta accettata.', accept: 'Accetta', working: 'Attendi…', decline: 'Rifiuta',
            noReceived: 'Non hai richieste in arrivo.', sent: 'Inviate', awaitingResponse: 'In attesa di risposta',
            cancelRequest: 'Annulla richiesta', requestCancelled: 'Richiesta annullata.', noSent: 'Non hai richieste inviate in attesa.'
        },
        cineclub: {
            homeCarousel: {
                home: 'Home', title: 'Le prossime serate del CineClub', event: 'Evento programmato',
                next: 'Scheda successiva', previous: 'Scheda precedente',
                position: '{current} / {total}', eventDetails: 'Dettagli evento', filmDetails: 'Dettagli film',
                noEvents: 'Nessun evento in programma. Calendarizza un film da vedere per organizzare la prossima visione.',
                ranking: 'Classifica generale', rankingDescription: 'Tutti i film valutati dal club, per voto medio.', noRatings: 'I film valutati dal club compariranno qui.'
            },
            calendar: {
                upcoming: 'Eventi programmati', openEvent: 'Dettagli evento', openEventFor: 'Apri evento: {title}',
                openFilm: 'Apri il dettaglio di {title}', confirmedOne: '1 confermato', confirmedCount: '{count} confermati',
                "schedule": "Calendarizza",
                "scheduled": "Calendarizzato",
                "scheduledOn": "Calendarizzato per {date}",
                "tab": "Calendario",
                "dayTitle": "Visioni del CineClub",
                "title": "Calendario del CineClub",
                "navigate": "Naviga il calendario",
                "today": "Oggi",
                "previous": "Mese precedente",
                "next": "Mese successivo",
                "oneEvent": "1 proiezione",
                "eventCount": "{count} proiezioni",
                "scheduledLegend": "Proiezioni in programma",
                "awaiting": "In attesa",
                "accepted": "Partecipo",
                "pending": "Neutro",
                "declined": "Non partecipo",
                "loadError": "Impossibile caricare le proiezioni. Riprova.",
                "unavailable": "Questa proiezione non è disponibile nel CineClub.",
                "openError": "Impossibile aprire la proiezione. Potresti non essere tra gli invitati.",
                "saveError": "La modifica non è stata salvata. Riprova.",
                "retry": "Riprova",
                "loading": "Caricamento proiezioni…",
                "empty": "Nessuna proiezione in questo giorno. Scegli un film dalle proposte e organizza la prossima serata.",
                "cancelled": "Annullata",
                "yourResponse": "La tua risposta",
                "respond": "Rispondi all’invito",
                "participants": "Invitati",
                "edit": "Modifica",
                "cancelScreening": "Annulla proiezione",
                "cancelQuestion": "Annullare questa proiezione?",
                "keep": "Mantieni",
                "confirmCancel": "Sì, annulla",
                "membersError": "Impossibile caricare i membri. Riprova.",
                "cannotEdit": "Questa proiezione non può essere modificata.",
                "dateRequired": "Scegli data e ora.",
                "invalidTime": "Questa data o ora non esiste nel fuso orario indicato. Scegli un altro orario.",
                "futureRequired": "Scegli una data e un’ora future.",
                "locationLimit": "Il luogo può contenere al massimo 300 caratteri.",
                "membersRequired": "Carica i membri prima di scegliere gli invitati.",
                "selectRecipient": "Seleziona almeno una persona da invitare.",
                "editTitle": "Modifica proiezione",
                "scheduleTitle": "Organizza una proiezione",
                "close": "Chiudi",
                "date": "Data",
                "time": "Ora",
                "timezone": "Fuso orario",
                "location": "Luogo (facoltativo)",
                "locationPlaceholder": "Es. a casa di…",
                "recipients": "Chi inviti?",
                "allMembers": "Tutti i membri",
                "choosePeople": "Scegli persone",
                "membersLoading": "Caricamento membri…",
                "onlyYou": "Per ora sei l’unico membro del CineClub.",
                "creatorIncluded": "Chi organizza è sempre incluso.",
                "resetHint": "Cambiare data, ora o luogo azzera le conferme degli altri invitati.",
                "dismiss": "Indietro",
                "saving": "Salvataggio…",
                "save": "Salva proiezione"
            },
            watchedClubRemoveHint: "Salvando rimuoverai la tua registrazione solo dal club selezionato.",
            watchedClubUncheckedHint: "Attiva la spunta per registrare questa visione nel club scelto.",
            proposalChooseTitle: "Scegli il CineClub",
            proposalChooseHint: "Scegli il CineClub per “{{title}}”.",
            proposalAlreadyLiked: "Like attivo",
            selectClub: "CineClub",
            chooseClubPlaceholder: "Scegli un club",
            proposalConfirm: "Proponi al club",
            noClubsForAction: "Crea un club o entra con un invito nella sezione CineClub per proporre un film.",
            cancel: "Annulla",
            watchedWithClub: "Visto con CineClub",
            checkingClubFilm: "Controllo del film nel club…",
            alreadyWatchedClub: "Hai già registrato questo film con il club selezionato.",
            watchedClubHint: "Il film e la tua valutazione saranno salvati nel club scelto.",
            clubFilmError: "Impossibile verificare il film nel club. Riprova.",
            clubSelectionRequired: "Scegli un CineClub per continuare.",
            proposalSaved: "“{{title}}” proposto a {{club}}",
            removeProposalConfirm: "Vuoi togliere il tuo like a “{{title}}” in {{club}}?",
            proposalRemoved: "Like rimosso da “{{title}}” in {{club}}",
            proposalChangeError: "Impossibile aggiornare la proposta. Riprova.",
            watchedClubSaveError: "Il film è salvato nella lista personale, ma la registrazione nel club non è riuscita. Riprova.",
            proposedChooseAnother: "Questo film è già stato proposto in un CineClub. Puoi gestire il tuo like.",
            proposalTargetHint: "Puoi proporre questo film scegliendo uno dei tuoi CineClub.",
            lobbyIntro: "Crea un club o entra con un invito.",
            addClub: "Aggiungi club",
            myClubs: "I tuoi club",
            loadingClubs: "Caricamento dei tuoi club…",
            clubsError: "Impossibile caricare i tuoi club.",
            noClubs: "Nessun club",
            noClubsHint: "Non fai ancora parte di un club. Creane uno per i tuoi amici o usa il codice che hai ricevuto.",
            createClub: "Crea un club",
            createClubHint: "Scegli il nome. Il codice per invitare gli amici sarà disponibile nel club.",
            clubName: "Nome del club",
            clubNamePlaceholder: "Es. Il cinema del venerdì",
            creatingClub: "Creazione…",
            joinClub: "Entra con un codice",
            joinClubHint: "Hai già un invito? Inserisci il codice condiviso da un membro del club.",
            joiningClub: "Ingresso…",
            clubNameInvalid: "Inserisci un nome da 2 a 80 caratteri.",
            createClubError: "Impossibile creare il club. Riprova.",
            joinClubError: "Impossibile entrare. Controlla il codice e riprova.",
            yourClub: "Il tuo CineClub",
            admin: "Admin",
            copyCode: "Copia codice",
            inviteFriend: "Invita un amico",
            inviteAction: 'Invita',
            inviteShareHint: "Condividi il codice per entrare in {club}.",
            codeCopied: "Codice copiato",
            copyCodeError: "Seleziona il codice per copiarlo manualmente.",
            staticCodeHint: "Condividilo per invitare amici. Il codice resta sempre lo stesso.",
            clubProgram: "In programma",
            you: "Tu",
            clubChangedPersonalOnly: "Club CineClub cambiato: il film è stato salvato solo nella lista personale",
            unknownError: "Errore sconosciuto",
            error: "Errore",
            usersTitle: "Utenti ({count})",
            usersError: "Impossibile caricare gli utenti del club.",
            memberNoFilms: "Nessun film visto con il club ancora.",
            filmNotFound: "Film CineClub non trovato",
            loadingRatings: "Caricamento valutazioni...",
            ratingsError: "Impossibile caricare le valutazioni.",
            ratingsFor: "Valutazioni di {title}",
            noRating: "Nessuna valutazione",
            ratingsTitle: "Valutazioni ({count})",
            screeningParticipants: "Partecipanti",
            screeningParticipantsFor: "Partecipanti · {title}",
            otherSharedWatches: "Visioni senza una proiezione associata",
            screeningAttendance: "Presenze e voti",
            attendanceLoadError: "Impossibile aggiornare le presenze.",
            noScreeningHistory: "Nessuna partecipazione registrata per questo film.",
            attendanceCount: "{count} presenti",
            attendanceOne: "1 presente",
            attendanceMember: "Membro",
            attendanceUnrated: "Senza voto",
            attendanceEmpty: "Nessuna presenza confermata.",
            noMemberRatings: "Nessun membro ha ancora valutato questo film.",
            watchedTitle: "Visti",
            voteError: "Voto non salvato",
            randomFilm: "Film casuale",
            searchFilmsPlaceholder: "Cerca film...",
            searchFilms: "Cerca film",
            clearSearch: "Cancella ricerca",
            filmCount: "{count} film",
            sortBy: "Ordina per:",
            mostVoted: "Più votati",
        mostPreferences: "Più preferenze",
        fewestPreferences: "Meno preferenze",
        likeFor: "Mi piace: {{title}}",
            leastVoted: "Meno votati",
            noSearchResults: "Nessun film trovato per “{query}”.",
            like: "Mi piace",
            neutral: "Neutrale",
            dislike: "Non mi piace",
            noVoters: "Nessuno",
            newestWatchDate: "Data di visione (più recente)",
            oldestWatchDate: "Data di visione (meno recente)",
            watchedError: "Impossibile caricare i film visti.",
            noWatchedFilms: "Nessun film ancora visto insieme. Il primo film guardato comparirà qui!",
            proposeGuide: "Cerca il film nella barra in alto, apri la scheda e scegli “Proponi al CineClub”.",
            dismissGuide: "Chiudi suggerimento",
            inviteTitle: "Accedi al CineClub",
            inviteSubtitle: "Inserisci il codice invito per accedere al CineClub.",
            inviteCodeLabel: "Codice invito",
            inviteCodePlaceholder: "Incolla il codice invito",
            inviteRequired: "Inserisci un codice",
            joinError: "Errore di rete, riprova",
            close: "Chiudi",
            confirm: "Conferma",
            viewToggle: "Visualizzazione",
            gridView: "Griglia",
            listView: "Lista",
            navigation: "Navigazione CineClub",
            backLibrary: "Libreria",
            backClub: "CineClub",
            search: "Cerca nei film del CineClub",
            propose: "Proponi un film",
            summary: "Membri: {{members}} · Da vedere: {{proposals}} · Visti insieme: {{watched}}",
            toWatch: "Da vedere",
            watchedTogether: "Visti insieme",
            seeAll: "Vedi tutti",
            previous: "Film precedenti",
            next: "Film successivi",
            loading: "Caricamento film…",
            collectionError: "Impossibile caricare questa raccolta.",
            retry: "Riprova",
            noResults: "Nessun film trovato.",
            noProposals: "Nessuna proposta: cerca un film da proporre al club.",
            noWatched: "I film visti insieme compariranno qui.",
            proposedBy: "Proposto da {{name}}",
            member: "Membro",
            notRated: "Ancora da valutare",
            averageRating: 'Voto medio del club',
            statistics: 'Statistiche', openStatistics: 'Apri statistiche',
        ratingCount: "{{count}} voti",
            dashboardError: "Impossibile caricare membri e classifica.",
            members: "Membri",
            sessionsDescending: "Sessioni · ordine decrescente",
            noMembers: "Nessun membro trovato.",
            membersError: "Impossibile caricare i membri del club. Riprova.",
            sessions: "{{count}} sessioni",
            topFilms: "Top 10 del club",
            ratingSummary: "Voto medio · numero di valutazioni",
            noRatings: "Nessun film valutato ancora.",
            clubMembers: 'Membri del club',
            memberCountOne: '1 persona',
            memberCount: '{count} persone',
            details: 'Dettagli',
            loadingError: 'Impossibile caricare i film del club.',
            moreProposals: 'Altre proposte',
            preferences: '{{count}} preferenze',
            removePreference: 'Rimuovi preferenza',
            reviews: 'Recensioni',
            tagline: 'Il cinema, insieme.',
            vote: 'Vota',
            voteFilm: 'Vota il film',
            voteFor: 'Vota {{title}}',
        },
        navigation: {
            label: 'Navigazione film',
            home: 'Film',
            watchlist: 'Da Vedere',
            watched: 'Visti',
            stats: 'Statistiche',
            friendlist: 'Amici',
            randomMovie: 'Film Casuale',
            cineClub: 'CineClub'
        },

        view: {
            grid: 'Visualizzazione a griglia',
            list: 'Visualizzazione a elenco'
        },
        
        home: {
            tabs: {
                recent: 'Ultime Uscite',
                trending: 'In tendenza',
                upcoming: 'Prossime uscite',
                topDirectors: 'Grandi Registi'
            },

            sections: {
                recent: {
                    title: 'Ultime Uscite (3 mesi)',
                },
                trending: { title: 'Film di tendenza della settimana' },
                upcoming: { title: 'Prossime uscite' },
                topDirectors: {
                    title: 'I Grandi Registi',
                    filters: {
                        sortBy: 'Ordina per:',
                        alphabetical: 'Ordine Alfabetico',
                        recent: 'Più Recenti',
                        classic: 'Classici',
                        popularity: 'Popolarità',
                        era: 'Epoca:',
                        allEras: 'Tutte le Epoche',
                        silent: 'Era del Silenzio (1890-1930)',
                        golden: 'Era d\'Oro (1930-1960)',
                        newWave: 'Nuova Onda (1960-1980)',
                        modern: 'Era Moderna (1980-2000)',
                        contemporary: 'Contemporanei (2000-oggi)',
                        reset: 'Reset',
                        resetSuccess: 'Filtri resettati'
                    }
                }
            },
            
            sortBy: 'Ordina per:',
            
            sort: {
                popularity: 'Popolarità (maggiore)',
                releaseDateDesc: 'Data di uscita (più recenti)',
                releaseDateAsc: 'Data di uscita (meno recenti)',
                ratingDesc: 'Valutazione (maggiore)',
                ratingAsc: 'Valutazione (minore)'
            },

            pagination: {
                previous: 'Precedente',
                next: 'Successiva',
                status: 'Pagina {{page}} di {{total}}'
            }
        },
        
        pages: {
            watchlist: {
                title: 'Da Vedere'
            },
            watched: {
                title: 'Film Visti',
                missingDatesFilter: 'Film senza data di visione',
                noMissingDates: 'Tutti i film hanno una data di visione',
                showAll: 'Mostra tutti'
            },
            stats: {
                title: 'Statistiche'
            },
            friendlist: {
                title: 'Amici',
                backToFriends: 'Torna agli amici',
                friendshipManagement: 'Gestione Amicizie',
                addFriend: 'Aggiungi Amico',
                pendingRequests: 'Richieste in Attesa',
                yourFriends: 'I Tuoi Amici',
                friendLists: 'Liste Amici',
                selectFriend: 'Seleziona Amico:',
                chooseFriend: 'Scegli un amico...',
                watchlist: 'Da Vedere',
                watched: 'Visti',
                inCommon: 'In Comune',
                viewingDetails: 'Dettagli della visione',
                ratingLabel: 'Voto',
                watchDateLabel: 'Data di visione',
                watchLocationLabel: 'Luogo della visione',
                reviewLabel: 'Commento',
                notRated: 'Non valutato',
                sendRequest: 'Invia Richiesta',
                accept: 'Accetta',
                reject: 'Rifiuta',
                remove: 'Rimuovi',
                block: 'Blocca',
                noPendingRequests: 'Nessuna richiesta in attesa',
                noFriends: 'Nessun amico aggiunto',
                friendRequestSent: 'Richiesta di amicizia inviata!',
                enterUsername: 'Inserisci un username o email',
                requestError: 'Errore nell\'invio della richiesta'
            }
        },
        
        search: {
            placeholder: 'Cerca film, attori, registi...',
            watchlistPlaceholder: 'Cerca nella tua lista...',
            watchedPlaceholder: 'Cerca nei film visti...',
            searching: 'Ricerca in corso...',
            minQuery: 'Inserisci almeno 2 caratteri per cercare',
            noResults: 'Nessun film trovato',
            error: 'Errore nella ricerca. Riprova.'
        },
        
        buttons: {
            watched: 'Visto',
            watchlist: 'Da Vedere',
            cancel: 'Annulla',
            confirm: 'Conferma',
            back: 'Torna indietro',
            close: 'Chiudi',
            clearSearch: 'Cancella ricerca',
            propose: 'Proponi',
            reportIssue: 'Segnala bug o feedback',
            notNow: 'Non ora',
            remove: 'Rimuovi',
            moveToWatched: 'Sposta in Visti',
            moveToWatchlist: 'Sposta in Da Vedere',
            randomMovie: 'Film Casuale',
            viewDetails: 'Dettagli',
            markWatched: 'Segna come Visto'
        },
        
        stats: {
            moviesWatched: 'Film Visti',
            totalTime: 'Tempo Totale',
            averageRating: 'Voto Medio',
            yourStatistics: 'Le Tue Statistiche',
            directors: 'Registi',
            topMoviesYear: 'Top 5 Film {{year}}',
            topMoviesAllTime: 'Top 5 Film Assoluti',
            authRequiredTitle: 'Accedi per vedere le tue statistiche',
            authRequiredText: 'Registrati o accedi per visualizzare le tue statistiche personali',
            noRatedThisYear: 'Nessun film valutato quest’anno',
            noRatedMovies: 'Nessun film valutato',
            subtitle: 'Il tuo rapporto con il cinema, in un colpo d’occhio',
            period: 'Periodo visualizzato',
            allPeriod: 'Tutto',
            allTime: 'Sempre',
            thisYear: 'Nel {{year}}',
            last12Months: 'Attività negli ultimi 12 mesi',
            activityByMonths: 'Attività per mese',
            activityPeriod: 'Periodo dell’attività mensile',
            averagePerMonth: 'Media · {{value}} film/mese',
            moviesWatchedPeriod: 'Periodo dei film visti',
            totalTimePeriod: 'Periodo del tempo totale',
            decadesPeriod: 'Periodo dei film per decennio',
            undatedMovies: '{{count}} film senza data di visione',
            undatedExcluded: 'Esclusi dalle statistiche per anno e mese',
            completeViewingDates: 'Completa i dati',
            datedMovies: '{{count}} con data',
            noDatedActivity: 'Nessun film con una data di visione per questo periodo',
            movies: 'film',
            monthlyActivity: 'Numero di film visti per mese',
            bestMovies: 'I tuoi film migliori',
            rankingPeriod: 'Periodo della classifica',
            filmographyCompletion: 'Completamento filmografie',
            directorsWithWatchedMovies: 'Registi di cui hai visto almeno un film',
            allDirectorFilmographies: 'Filmografie dei registi',
            allDirectorFilmographiesSubtitle: 'Tutti i registi ordinati dalla filmografia più completata alla meno completata',
            sortedByCompletion: 'Ordinati per percentuale di completamento',
            viewAllFilmographies: 'Vedi tutto',
            additionalDirectors: 'Altri {{count}} registi',
            backToStatistics: 'Torna alle statistiche',
            unavailable: 'Non disponibile',
            moviesByDecade: 'Film per decennio',
            byReleaseYear: 'In base all’anno di uscita',
            today: 'oggi',
            before1980: 'Prima del 1980',
            empty: 'Nessuna statistica disponibile'
        },
        
        common: {
            noMoviesFound: 'Nessun film trovato',
            startAdding: 'Inizia ad aggiungere film alle tue liste!',
            retry: 'Riprova',
            dateNotAvailable: 'Data non disponibile',
            invalidDate: 'Data non valida',
            notAvailable: 'N/A',
            loading: 'Caricamento...',
            error: 'Errore nel caricamento',
            extracting: 'Estrazione in corso...',
            actor: 'Attore/Attrice',
            director: 'Regista',
            writer: 'Sceneggiatore',
            producer: 'Produttore',
            works: 'opere'
        },
        
        modal: {
            confirmTitle: 'Conferma Spostamento',
            close: 'Chiudi',
            director: 'Regista',
            cast: 'Cast',
            countries: 'Paesi',
            budget: 'Budget',
            revenue: 'Incassi',
            trailer: 'Trailer',
            noTrailer: "Trailer non disponibile per questo film.",
            noDescription: 'Nessuna descrizione disponibile.',
            cineClubTitle: 'CineClub',
            cineClubPromptTitle: 'Proponi al CineClub',
            cineClubProposalStatus: 'Puoi proporre questo film per una prossima visione del club.',
            cineClubProposedStatus: 'Questo film è già stato proposto al CineClub.',
            cineClubMemberOnly: 'La proposta è disponibile per i membri del CineClub.',
            proposeToCineClub: 'Proponi al CineClub',
            cineClubProposed: 'Proposto al CineClub',
            yourViewing: 'La tua visione',
            reviewDescription: 'Consulta voto, data e recensione che hai salvato.',
            viewReview: 'Visualizza recensione',
            yourRating: 'La tua valutazione',
            addReview: 'Aggiungi una recensione personale...',
            saveRating: 'Salva Valutazione'
        },

        watchedForm: {
            addRating: "Aggiungi un voto (facoltativo)",
            update: "Aggiorna",
            title: 'Aggiungi ai Film Visti',
            rating: 'Il tuo voto',
            ratingHelper: 'Da 0 a 10',
            comment: 'Commento personale',
            commentPlaceholder: 'Scrivi il tuo commento sul film...',
            watchDate: 'Data di visione',
            watchLocation: 'Luogo della visione',
            locationPlaceholder: 'Es. Cinema Odeon, Casa, Netflix...',
            save: 'Aggiungi ai Visti',
            cancel: 'Annulla'
        },

        viewRating: {
            title: 'La tua valutazione',
            watchDate: 'Data di visione:',
            watchLocation: 'Luogo:',
            comment: '💭 Il tuo commento',
            close: 'Chiudi',
            edit: 'Modifica valutazione',
            noComment: 'Nessun commento aggiunto'
        },
        
        notifications: {
            title: "Notifiche",
            unreadCount: "{{count}} non lette",
            open: "Apri notifiche",
            unread: "non lette",
            close: "Chiudi notifiche",
            filter: "Filtra notifiche",
            all: "Tutte",
            unreadOnly: "Non lette",
            refresh: "Aggiorna",
            markAllRead: "Segna tutte come lette",
            loading: "Caricamento notifiche…",
            loadError: "Impossibile caricare le notifiche.",
            retry: "Riprova",
            empty: "Non ci sono notifiche da mostrare.",
            markRead: "Segna come letta",
            retryMarkRead: "Riprova a segnare come letta",
            markReadError: "Impossibile segnare come letta.",
            loadMore: "Carica altre",
            friendRequest: "{{actor}} ti ha inviato una richiesta di amicizia",
            friendAccepted: "{{actor}} ha accettato la tua richiesta",
            clubMemberJoined: "{{actor}} si è unito a {{club}}",
            clubProposal: "{{actor}} ha proposto {{movie}} in {{club}}",
            clubWatched: "{{actor}} ha segnato {{movie}} come visto in {{club}}",
            clubReview: "{{actor}} ha lasciato una recensione per {{movie}} in {{club}}",
            clubScreeningInvite: "{{actor}} ti ha invitato a vedere {{movie}} con {{club}}",
            clubScreeningUpdated: "{{actor}} ha aggiornato la visione di {{movie}} in {{club}}",
            clubScreeningCancelled: "{{actor}} ha annullato la visione di {{movie}} in {{club}}",
            clubScreeningRatingRequest: "Hai visto {{movie}} con {{club}}. Vuoi lasciare un voto?",
            clubScreeningResponse: "{{actor}} per {{movie}} in {{club}}: {{response}}",
            screeningAccepted: "Partecipa",
            screeningNeutral: "Neutro",
            screeningDeclined: "Non partecipa",
            someone: "Qualcuno",
            club: "il club",
            movie: "un film",
            friendsCategory: "Amicizie",
            clubCategory: "Club",
            openError: "Questo contenuto non è più disponibile. Riprova.",
            movieAdded: 'Film {{action}}',
            movieRemoved: 'Film rimosso dalla lista',
            movieMoved: 'Film spostato in {{list}}',
            ratingSaved: 'Valutazione salvata!',
            errorRating: 'Errore nel salvare la valutazione',
            errorRemoving: 'Errore nella rimozione del film',
            errorMoving: 'Errore nello spostamento del film',
            noMoviesInWatchlist: 'Nessun film nella watchlist!',
            watchedDataUnavailable: 'Dati della visione non disponibili',
            watchedDataLoadError: 'Errore nel caricamento dei dati della visione'
        },
        
        actions: {
            addedToWatched: 'aggiunto ai visti',
            addedToWatchlist: 'aggiunto alla watchlist',
            watched: 'Visto!',
            watchlist: 'In Lista!',
            done: 'Fatto!'
        },
        
        confirmations: {
            removeWatched: 'Vuoi davvero rimuovere "{{title}}" dalla lista dei film visti? Questa azione non può essere annullata.',
            removeFromWatchlist: 'Vuoi davvero rimuovere "{{title}}" dalla lista? Questa azione non può essere annullata.',
            moveToWatchlist: 'Vuoi spostare "{{title}}" nuovamente in "Da Vedere"? Il film risulta attualmente come visto.',
            moveFromWatchedToWatchlist: '"{{title}}" è già stato visto. Vuoi spostarlo in "Da Vedere"?',
            moveToWatched: 'Vuoi spostare "{{title}}" da "Da Vedere" a "Visti"?',
            proposeToCineClub: '"{{title}}" è stato aggiunto a Da Vedere. Vuoi proporlo anche al CineClub?',
            moveToList: 'Vuoi spostare "{{title}}" in "{{action}}"?'
        },
        
        movieCard: {
            quickActionsTitle: 'Azioni film',
            removeTitle: 'Rimuovi dalla lista',
            moveToWatchedTitle: 'Sposta in Visti',
            moveToWatchlistTitle: 'Sposta in Da Vedere',
            addToWatchedTitle: 'Aggiungi a Visti',
            addToWatchlistTitle: 'Aggiungi a Da Vedere',
            viewRatingTitle: 'Visualizza valutazione',
            completeWatchDateTitle: 'Aggiungi la data di visione',
            noImage: 'Nessuna immagine'
        },
        
        genres: {
            28: 'Azione',
            12: 'Avventura',
            16: 'Animazione',
            35: 'Commedia',
            80: 'Crime',
            99: 'Documentario',
            18: 'Drammatico',
            10751: 'Famiglia',
            14: 'Fantasy',
            36: 'Storia',
            27: 'Horror',
            10402: 'Musica',
            9648: 'Mistero',
            10749: 'Romance',
            878: 'Fantascienza',
            10770: 'TV Movie',
            53: 'Thriller',
            10752: 'Guerra',
            37: 'Western',
            unknown: 'Sconosciuto'
        },
        
        counts: {
            films: '{{count}} film',
            filmsFiltered: '{{visible}} di {{total}} film'
        },

        warnings: {
            alreadyInList: 'Film già presente in questa lista',
            alreadyWatched: 'Film già in lista',
            alreadyFavorite: 'Film già nei preferiti'
        },

        auth: {
            emailConfirmationBody: "Abbiamo inviato un link di verifica a:",
            emailConfirmationNextStep: "Aprilo per confermare l’indirizzo, poi torna qui per accedere.",
            emailConfirmationClose: "Ho capito",
            login: 'Accedi',
            register: 'Registrati',
            email: 'Email',
            password: 'Password',
            confirmPassword: 'Conferma Password',
            displayName: 'Nome Utente',
            forgotPassword: 'Password dimenticata?',
            resetPassword: 'Reimposta Password',
            sendResetEmail: 'Invia Email di Reset',
            backToLogin: 'Torna al Login',
            signOut: 'Esci',
            profile: 'Profilo',
            createAccount: 'Crea Account',
            alreadyHaveAccount: 'Hai già un account?',
            dontHaveAccount: 'Non hai un account?',
            signInInstead: 'Accedi invece',
            registerInstead: 'Registrati invece',
            welcomeBack: 'Bentornato!',
            welcome: 'Benvenuto in Black Room',
            welcomeToApp: 'Benvenuto nel tuo tracker personale di film',
            signInToContinue: 'Accedi per continuare',
            createAccountToStart: 'Crea un account per iniziare',
            rememberMe: 'Ricordami',
            authenticationRequired: 'Accedi per salvare film nelle tue liste',
            profileUpdated: 'Profilo aggiornato!',
            passwordResetSent: 'Email di reset inviata!',
            checkYourEmail: 'Controlla la tua email',
            emailConfirmationSent: 'Email di conferma inviata',
            emailConfirmationInstructions: 'Clicca sul link nell\'email per confermare il tuo account',
            errors: {
                invalidEmail: 'Email non valida',
                passwordTooShort: 'La password deve essere di almeno 6 caratteri',
                passwordsNotMatch: 'Le password non corrispondono',
                emailRequired: 'Email richiesta',
                passwordRequired: 'Password richiesta',
                displayNameRequired: 'Nome utente richiesto',
                userNotFound: 'Utente non trovato',
                wrongPassword: 'Password errata',
                emailAlreadyInUse: 'Email già in uso',
                displayNameTaken: 'Questo nickname è già in uso',
                networkError: 'Errore di rete',
                unknownError: 'Errore sconosciuto'
            }
        },

        privacy: {
            title: 'Impostazioni Privacy',
            profileVisibility: 'Visibilità Profilo',
            profileVisibilityDesc: 'Rendi il tuo profilo visibile agli altri utenti',
            publicLists: 'Liste Pubbliche',
            publicListsDesc: 'Rendi le tue liste visibili agli altri',
            movieDetails: 'Dettagli Film',
            movieDetailsDesc: 'Mostra rating e note sui film',
            on: 'Attivo',
            off: 'Disattivo',
            settingsSaved: 'Impostazioni privacy salvate!',
            settingsError: 'Errore nel salvataggio delle impostazioni privacy'
        },

        profile: {
            covers: {
                'poster-01': 'Paris, Texas · Travis',
                'poster-02': 'La cosa',
                'poster-03': 'Paris, Texas · Jane',
                'poster-04': 'Possession',
                'poster-05': 'Shining',
                'poster-06': 'Ritorno al futuro',
                'poster-07': 'Fight Club',
                'poster-08': 'Stalker',
                'poster-09': '2001: Odissea nello spazio',
                'poster-10': 'Drive',
                'poster-11': 'The Brutalist',
                'poster-12': 'The Lighthouse',
                'poster-13': 'Lei',
                'poster-14': 'Matrix',
                'poster-15': 'The Fall',
                'poster-16': 'Blade Runner',
                'poster-17': 'Cure',
                'poster-18': 'Mishima: Una vita in quattro capitoli',
                'poster-19': 'Non è un paese per vecchi',
                'poster-20': 'Lo squalo',
                'poster-21': 'Pulp Fiction',
                'poster-22': 'Guerre stellari',
                'poster-23': 'Magnetic Rose',
                'poster-24': 'Parasite',
                'poster-25': 'Perfect Blue',
                'poster-26': 'In the Mood for Love',
            },
            title: 'Profilo',
            accountSettings: 'Impostazioni Account',
            changeEmail: 'Cambia Email',
            changePassword: 'Cambia Password',
            exportLists: 'Esporta Liste',
            deleteAccount: 'Elimina Account',
            edit: 'Modifica',
            save: 'Salva',
            cancel: 'Annulla',
            currentEmail: 'Email Attuale',
            newEmail: 'Nuova Email',
            currentPassword: 'Password Attuale',
            newPassword: 'Nuova Password',
            confirmNewPassword: 'Conferma Nuova Password',
            confirmPassword: 'Conferma Password',
            updateEmail: 'Aggiorna Email',
            updatePassword: 'Aggiorna Password',
            exportFormat: 'Formato Esportazione',
            exportCSV: 'Esporta CSV',
            exportJSON: 'Esporta JSON',
            deleteAccountTitle: 'Elimina Account',
            deleteAccountWarning: 'Attenzione: Questa azione è irreversibile!',
            deleteAccountConfirm: 'Sei sicuro di voler eliminare il tuo account?',
            deleteAccountInfo: 'Tutti i tuoi dati verranno eliminati definitivamente.',
            confirmDelete: 'Conferma Eliminazione',
            memberSince: 'Membro dal:',
            emailChangeInfo: 'La password è richiesta per confermare la tua identità. Riceverai un\'email di conferma alla nuova email per completare il cambio',
            passwordChangeInfo: 'Inserisci la nuova password e confermala',
            exportInfo: 'Esporta tutti i tuoi dati in formato CSV o JSON',
            deleteInfo: 'Elimina definitivamente il tuo account e tutti i dati associati',
            emailConfirmationSent: 'Email di conferma inviata! Controlla la tua casella email e clicca sul link per confermare il cambio.',
            passwordUpdated: 'Password aggiornata con successo!',
            exportCompleted: 'Esportazione completata!',
            accountDeleted: 'Account eliminato con successo!',
            errors: {
                passwordMismatch: 'Le password non coincidono',
                passwordTooShort: 'La password deve essere di almeno 6 caratteri',
                invalidEmail: 'Formato email non valido',
                emailRequired: 'Tutti i campi sono obbligatori',
                passwordRequired: 'Password richiesta per confermare il cambio email',
                sameEmail: 'La nuova email deve essere diversa da quella attuale',
                exportError: 'Errore nell\'esportazione dei dati',
                deleteError: 'Errore nell\'eliminazione dell\'account'
            }
        },

        person: {
            filmography: 'Filmografia',
            filmographyCount: 'Filmografia ({{count}} contenuti)',
            contentCount: '{{count}} contenuti',
            moreMovies: 'E altri {{count}} contenuti...',
            showMore: 'Mostra di più',
            showMoreCount: 'Mostra altri {{count}}',
            showLess: 'Mostra meno',
            readMore: 'Leggi di più',
            readLess: 'Leggi meno',
            backToFilmography: 'Torna alla filmografia',
            directedMovies: 'Film diretti',
            directedTV: 'Serie TV dirette',
            actedContent: 'Come attore/attrice',
            bornOn: 'Nascita',
            diedOn: 'Morte',
            bornIn: 'Luogo',
            ratingLabel: 'Valutazione {{rating}} su 10',
            unknownTitle: 'Titolo non disponibile'
        }
    },
    
    en: {
        redesign: {
            detail: {
                synopsis: 'Synopsis', facts: 'Film facts',
                actions: 'Film actions',
                back: 'Back',
                inWatchlist: 'In your Watchlist',
                stateWatchlist: 'Watchlist',
                stateWatched: 'Watched',
                stateNone: 'Not in your lists',
                notRated: 'Not rated yet',
                similar: 'Similar films',
                tmdbRating: 'TMDb rating',
                watchTrailer: 'Watch trailer',
                yourRating: 'Your rating',
            },
            collection: {
                subtitle: "Personal collection",
                sortLabel: "Sort by",
                sortAdded: "Added order",
                sortTitle: "Title (A-Z)",
                sortYear: "Year (newest first)",
                sortRating: "TMDb rating (highest first)",
                viewGrid: "Grid",
                viewList: "List",
                noResults: "No films match your search",
                clearSearch: "Clear search",
                inspectorLabel: "Selected film details",
                markWatched: "Mark as watched",
                rate: "Rating",
                tmdbRating: "TMDb rating",
                propose: "Propose to CineClub",
                addWatchDate: "Add watch date",
                remove: "Remove",
                details: "Full details",
                columnActions: 'Actions',
                columnFilm: 'Film',
                columnRuntime: 'Runtime',
                columnYear: 'Year',
                directedBy: 'Directed by {{director}}',
                listCount: '{{count}} films in your list',
                markWatchedRow: 'Mark watched',
                shownCount: '{{visible}} of {{total}} films',
            },
            home: {
                watchlistTitle: "Watchlist",
                details: "Film details",
                openWatchlist: "Open watchlist",
                carouselControls: "Watchlist films",
                previousMovie: "Previous film",
                nextMovie: "Next film",
            }
        },
        randomMovie: {
            watchlistSource: "From your watchlist",
            drawAgain: "Pick another",
            drawnFilm: "Selected film",
            noPoster: "Poster unavailable",
            posterAlt: "Poster for {{title}}",
            emptyTitle: "No films to draw",
            emptyHint: "Add a film to your watchlist, then try again.",
            errorTitle: "Could not draw a film",
            errorHint: "The film could not be loaded. Please try again.",
        },
        friendsHub: {
            eyebrow: 'Your circle', title: 'Friends', invite: 'Invite a friend',
            authTitle: 'Sign in to manage your friends', authText: 'Requests and shared lists will appear here.',
            navigation: 'Friend sections', friendsTab: 'Friends', requestsTab: 'Requests',
            loadError: 'Could not load friends and requests. Try again.', actionError: 'The action failed. Try again.',
            inviteTitle: 'Send a request', inviteDescription: 'Enter the nickname or email your friend uses for Black Room.',
            identifierLabel: 'Friend’s nickname or email', identifierPlaceholder: 'Nickname or email', invalidIdentifier: 'Enter a nickname or email address.',
            ambiguousNickname: 'Several users have this nickname. Use their email.', userNotFound: 'No user found. Check the nickname or email.',
            existingRequest: 'You are already friends or have a pending request.',
            sending: 'Sending…', send: 'Send', closeInvite: 'Close', requestSent: 'Request sent.', loading: 'Loading…',
            search: 'Search friends', searchPlaceholder: 'Search friends', friendActions: 'Actions for {{name}}', friendStats: '{{watchlist}} to watch · {{watched}} watched',
            privateLists: 'Private lists', privateDescription: 'This friend chose not to share their lists.',
            removeConfirm: 'Confirm removal', removeQuestion: 'Remove {{name}}?', remove: 'Remove', cancel: 'Cancel',
            removeFriendNamed: 'Remove {{name}}', friendRemoved: 'Friend removed.', viewLists: 'View lists',
            noSearchResults: 'No friends found', tryAnotherSearch: 'Try another name or email address.',
            noFriends: 'Your list is still empty', noFriendsText: 'Invite someone to see what they’re watching and share lists.',
            inviteFirst: 'Invite your first friend', received: 'Received', requestedAt: 'Request received',
            requestAccepted: 'Request accepted.', accept: 'Accept', working: 'Please wait…', decline: 'Decline',
            noReceived: 'You have no incoming requests.', sent: 'Sent', awaitingResponse: 'Awaiting a response',
            cancelRequest: 'Cancel request', requestCancelled: 'Request cancelled.', noSent: 'You have no pending sent requests.'
        },
        cineclub: {
            homeCarousel: {
                home: 'Home', title: 'Coming up at your CineClub', event: 'Scheduled event',
                next: 'Next slide', previous: 'Previous slide',
                position: '{current} / {total}', eventDetails: 'Event details', filmDetails: 'Film details',
                noEvents: 'No upcoming events. Schedule a film from the watchlist to plan the next screening.',
                ranking: 'Overall ranking', rankingDescription: 'Every film rated by the club, by average rating.', noRatings: 'Films rated by the club will appear here.'
            },
            calendar: {
                "schedule": "Schedule",
                "scheduled": "Scheduled",
                "scheduledOn": "Scheduled for {date}",
                "tab": "Calendar",
                "dayTitle": "CineClub screenings",
                upcoming: 'Upcoming events', openEvent: 'Event details', openEventFor: 'Open event: {title}',
                openFilm: 'Open film details for {title}', confirmedOne: '1 confirmed', confirmedCount: '{count} confirmed',
                "title": "CineClub calendar",
                "navigate": "Navigate the calendar",
                "today": "Today",
                "previous": "Previous month",
                "next": "Next month",
                "oneEvent": "1 screening",
                "eventCount": "{count} screenings",
                "scheduledLegend": "Scheduled screenings",
                "awaiting": "Awaiting response",
                "accepted": "Attending",
                "pending": "Undecided",
                "declined": "Not attending",
                "loadError": "Unable to load screenings. Try again.",
                "unavailable": "This screening is unavailable in this CineClub.",
                "openError": "Unable to open the screening. You may not be invited.",
                "saveError": "Your change was not saved. Try again.",
                "retry": "Try again",
                "loading": "Loading screenings…",
                "empty": "No screenings on this day. Choose a proposed film and plan your next movie night.",
                "cancelled": "Cancelled",
                "yourResponse": "Your response",
                "respond": "Respond to the invitation",
                "participants": "Invitees",
                "edit": "Edit",
                "cancelScreening": "Cancel screening",
                "cancelQuestion": "Cancel this screening?",
                "keep": "Keep screening",
                "confirmCancel": "Yes, cancel",
                "membersError": "Unable to load members. Try again.",
                "cannotEdit": "This screening cannot be edited.",
                "dateRequired": "Choose a date and time.",
                "invalidTime": "This date or time does not exist in the indicated time zone. Choose another time.",
                "futureRequired": "Choose a future date and time.",
                "locationLimit": "The location must be 300 characters or fewer.",
                "membersRequired": "Load the members before choosing invitees.",
                "selectRecipient": "Select at least one person to invite.",
                "editTitle": "Edit screening",
                "scheduleTitle": "Schedule a screening",
                "close": "Close",
                "date": "Date",
                "time": "Time",
                "timezone": "Time zone",
                "location": "Location (optional)",
                "locationPlaceholder": "E.g. at a friend’s home",
                "recipients": "Who is invited?",
                "allMembers": "All members",
                "choosePeople": "Choose people",
                "membersLoading": "Loading members…",
                "onlyYou": "You are currently the only member of this CineClub.",
                "creatorIncluded": "The organizer is always included.",
                "resetHint": "Changing the date, time or location resets other invitees’ confirmations.",
                "dismiss": "Back",
                "saving": "Saving…",
                "save": "Save screening"
            },
            watchedClubRemoveHint: "Saving will remove your entry only from the selected club.",
            watchedClubUncheckedHint: "Enable the switch to log this viewing in the selected club.",
            proposalChooseTitle: "Choose a CineClub",
            proposalChooseHint: "Choose the CineClub for “{{title}}”.",
            proposalAlreadyLiked: "Liked",
            selectClub: "CineClub",
            chooseClubPlaceholder: "Choose a club",
            proposalConfirm: "Suggest to club",
            noClubsForAction: "Create a club or join with an invite in the CineClub section to suggest a film.",
            cancel: "Cancel",
            watchedWithClub: "Watched with CineClub",
            checkingClubFilm: "Checking this film in the club…",
            alreadyWatchedClub: "You have already logged this film with the selected club.",
            watchedClubHint: "The film and your rating will be saved in the club you choose.",
            clubFilmError: "Unable to check this film in the club. Try again.",
            clubSelectionRequired: "Choose a CineClub to continue.",
            proposalSaved: "“{{title}}” suggested to {{club}}",
            removeProposalConfirm: "Remove your like for “{{title}}” in {{club}}?",
            proposalRemoved: "Like removed from “{{title}}” in {{club}}",
            proposalChangeError: "Unable to update this suggestion. Try again.",
            watchedClubSaveError: "The film is saved to your personal list, but saving it to the club failed. Try again.",
            proposedChooseAnother: "This film was already suggested in a CineClub. You can manage your like.",
            proposalTargetHint: "You can suggest this film to any of your CineClubs.",
            lobbyIntro: "Create a club or join with an invite.",
            addClub: "Add club",
            myClubs: "Your clubs",
            loadingClubs: "Loading your clubs…",
            clubsError: "Unable to load your clubs.",
            noClubs: "No clubs",
            noClubsHint: "You have not joined a club yet. Create one for your friends or use an invite code.",
            createClub: "Create a club",
            createClubHint: "Choose a name. The code to invite friends will be available inside the club.",
            clubName: "Club name",
            clubNamePlaceholder: "E.g. Friday film club",
            creatingClub: "Creating…",
            joinClub: "Join with a code",
            joinClubHint: "Already have an invite? Enter the code shared by a club member.",
            joiningClub: "Joining…",
            clubNameInvalid: "Enter a name between 2 and 80 characters.",
            createClubError: "Unable to create the club. Try again.",
            joinClubError: "Unable to join. Check the code and try again.",
            yourClub: "Your CineClub",
            admin: "Admin",
            copyCode: "Copy code",
            inviteFriend: "Invite a friend",
            inviteAction: 'Invite',
            inviteShareHint: "Share this code to join {club}.",
            codeCopied: "Code copied",
            copyCodeError: "Select the code to copy it manually.",
            staticCodeHint: "Share it to invite friends. This code always stays the same.",
            clubProgram: "On the programme",
            you: "You",
            clubChangedPersonalOnly: "CineClub changed: the film was saved only to your personal list",
            unknownError: "Unknown error",
            error: "Error",
            usersTitle: "Members ({count})",
            usersError: "Unable to load club members.",
            memberNoFilms: "No films watched with the club yet.",
            filmNotFound: "CineClub film not found",
            loadingRatings: "Loading ratings...",
            ratingsError: "Unable to load ratings.",
            ratingsFor: "Ratings for {title}",
            noRating: "No rating",
            ratingsTitle: "Ratings ({count})",
            screeningParticipants: "Participants",
            screeningParticipantsFor: "Participants · {title}",
            otherSharedWatches: "Watches without a linked screening",
            screeningAttendance: "Attendance and ratings",
            attendanceLoadError: "Could not load attendance.",
            noScreeningHistory: "No attendance recorded for this film.",
            attendanceCount: "{count} confirmed",
            attendanceOne: "1 confirmed",
            attendanceMember: "Member",
            attendanceUnrated: "Unrated",
            attendanceEmpty: "No attendance confirmed.",
            noMemberRatings: "No member has rated this film yet.",
            watchedTitle: "Watched",
            voteError: "Vote not saved",
            randomFilm: "Random film",
            searchFilmsPlaceholder: "Search films...",
            searchFilms: "Search films",
            clearSearch: "Clear search",
            filmCount: "{count} films",
            sortBy: "Sort by:",
            mostVoted: "Most voted",
        mostPreferences: "Most likes",
        fewestPreferences: "Fewest likes",
        likeFor: "Like {{title}}",
            leastVoted: "Least voted",
            noSearchResults: "No films found for “{query}”.",
            like: "Like",
            neutral: "Neutral",
            dislike: "Dislike",
            noVoters: "No one",
            newestWatchDate: "Watch date (newest first)",
            oldestWatchDate: "Watch date (oldest first)",
            watchedError: "Unable to load watched films.",
            noWatchedFilms: "No films watched together yet. Your first club watch will appear here!",
            proposeGuide: "Search for a film in the top bar, open its details and choose “Propose to CineClub”.",
            dismissGuide: "Dismiss tip",
            inviteTitle: "Join CineClub",
            inviteSubtitle: "Enter your invitation code to join CineClub.",
            inviteCodeLabel: "Invitation code",
            inviteCodePlaceholder: "Paste the invite code",
            inviteRequired: "Enter a code",
            joinError: "Network error, try again",
            close: "Close",
            confirm: "Confirm",
            viewToggle: "View",
            gridView: "Grid",
            listView: "List",
            navigation: "CineClub navigation",
            backLibrary: "Library",
            backClub: "CineClub",
            search: "Search CineClub films",
            propose: "Suggest a film",
            summary: "Members: {{members}} · To watch: {{proposals}} · Watched together: {{watched}}",
            toWatch: "To watch",
            watchedTogether: "Watched together",
            seeAll: "View all",
            previous: "Previous films",
            next: "Next films",
            loading: "Loading films…",
            collectionError: "Unable to load this collection.",
            retry: "Try again",
            noResults: "No films found.",
            noProposals: "No suggestions yet: search for a film to suggest to the club.",
            noWatched: "Films watched together will appear here.",
            proposedBy: "Suggested by {{name}}",
            member: "Member",
            notRated: "Not rated yet",
            averageRating: 'Club average rating',
            statistics: 'Statistics', openStatistics: 'Open statistics',
        ratingCount: "{{count}} ratings",
            dashboardError: "Unable to load members and rankings.",
            members: "Members",
            sessionsDescending: "Sessions · highest first",
            noMembers: "No members found.",
            membersError: "Unable to load club members. Try again.",
            sessions: "{{count}} sessions",
            topFilms: "Club top 10",
            ratingSummary: "Average score · number of ratings",
            noRatings: "No films rated yet.",
            clubMembers: 'Club members',
            memberCountOne: '1 person',
            memberCount: '{count} people',
            details: 'Details',
            loadingError: 'Unable to load club films.',
            moreProposals: 'More suggestions',
            preferences: '{{count}} preferences',
            removePreference: 'Remove preference',
            reviews: 'Reviews',
            tagline: 'Cinema, together.',
            vote: 'Vote',
            voteFilm: 'Vote for this film',
            voteFor: 'Vote for {{title}}',
        },
        navigation: {
            label: 'Movie navigation',
            home: 'Movies',
            watchlist: 'Watchlist',
            watched: 'Watched',
            stats: 'Statistics',
            friendlist: 'Friends',
            randomMovie: 'Random Movie',
            cineClub: 'CineClub'
        },

        view: {
            grid: 'Grid view',
            list: 'List view'
        },
        
        home: {
            tabs: {
                recent: 'Latest Releases',
                trending: 'Trending',
                upcoming: 'Upcoming',
                topDirectors: 'Top Directors'
            },

            sections: {
                recent: {
                    title: 'Latest Releases (3 months)',
                },
                trending: { title: 'Trending movies this week' },
                upcoming: { title: 'Upcoming movies' },
                topDirectors: {
                    title: 'Top Directors',
                    filters: {
                        sortBy: 'Sort by:',
                        alphabetical: 'Alphabetical Order',
                        recent: 'Most Recent',
                        classic: 'Classics',
                        popularity: 'Popularity',
                        era: 'Era:',
                        allEras: 'All Eras',
                        silent: 'Silent Era (1890-1930)',
                        golden: 'Golden Age (1930-1960)',
                        newWave: 'New Wave (1960-1980)',
                        modern: 'Modern Era (1980-2000)',
                        contemporary: 'Contemporary (2000-present)',
                        reset: 'Reset',
                        resetSuccess: 'Filters reset'
                    }
                }
            },
            
            sortBy: 'Sort by:',
            
            sort: {
                popularity: 'Popularity (highest)',
                releaseDateDesc: 'Release date (newest)',
                releaseDateAsc: 'Release date (oldest)',
                ratingDesc: 'Rating (highest)',
                ratingAsc: 'Rating (lowest)'
            },

            pagination: {
                previous: 'Previous',
                next: 'Next',
                status: 'Page {{page}} of {{total}}'
            }
        },
        
        pages: {
            watchlist: {
                title: 'Watchlist'
            },
            watched: {
                title: 'Watched Movies',
                missingDatesFilter: 'Movies without a watch date',
                noMissingDates: 'All movies have a watch date',
                showAll: 'Show all'
            },
            stats: {
                title: 'Statistics'
            },
            friendlist: {
                title: 'Friends',
                backToFriends: 'Back to friends',
                friendshipManagement: 'Friendship Management',
                addFriend: 'Add Friend',
                pendingRequests: 'Pending Requests',
                yourFriends: 'Your Friends',
                friendLists: 'Friend Lists',
                selectFriend: 'Select Friend:',
                chooseFriend: 'Choose a friend...',
                watchlist: 'Watchlist',
                watched: 'Watched',
                inCommon: 'In Common',
                viewingDetails: 'Viewing details',
                ratingLabel: 'Rating',
                watchDateLabel: 'Watch date',
                watchLocationLabel: 'Watch location',
                reviewLabel: 'Comment',
                notRated: 'Not rated',
                sendRequest: 'Send Request',
                accept: 'Accept',
                reject: 'Reject',
                remove: 'Remove',
                block: 'Block',
                noPendingRequests: 'No pending requests',
                noFriends: 'No friends added',
                friendRequestSent: 'Friendship request sent!',
                enterUsername: 'Enter a username or email',
                requestError: 'Error sending request'
            }
        },
        
        search: {
            placeholder: 'Search movies, actors, directors...',
            watchlistPlaceholder: 'Search in your list...',
            watchedPlaceholder: 'Search in watched movies...',
            searching: 'Searching...',
            minQuery: 'Enter at least 2 characters to search',
            noResults: 'No movies found',
            error: 'Search error. Try again.'
        },
        
        buttons: {
            watched: 'Watched',
            watchlist: 'Watchlist',
            cancel: 'Cancel',
            confirm: 'Confirm',
            back: 'Go back',
            close: 'Close',
            clearSearch: 'Clear search',
            propose: 'Propose',
            reportIssue: 'Report a bug or feedback',
            notNow: 'Not now',
            remove: 'Remove',
            moveToWatched: 'Move to Watched',
            moveToWatchlist: 'Move to Watchlist',
            randomMovie: 'Random Movie',
            viewDetails: 'Details',
            markWatched: 'Mark as Watched'
        },
        
        stats: {
            moviesWatched: 'Movies Watched',
            totalTime: 'Total Time',
            averageRating: 'Average Rating',
            yourStatistics: 'Your Statistics',
            directors: 'Directors',
            topMoviesYear: 'Top 5 Movies {{year}}',
            topMoviesAllTime: 'Top 5 All-Time Movies',
            authRequiredTitle: 'Sign in to view your statistics',
            authRequiredText: 'Create an account or sign in to view your personal statistics',
            noRatedThisYear: 'No movies rated this year',
            noRatedMovies: 'No rated movies',
            subtitle: 'Your relationship with cinema at a glance',
            period: 'Displayed period',
            allPeriod: 'All',
            allTime: 'All time',
            thisYear: 'In {{year}}',
            last12Months: 'Activity over the last 12 months',
            activityByMonths: 'Activity by month',
            activityPeriod: 'Monthly activity period',
            averagePerMonth: 'Average · {{value}} movies/month',
            moviesWatchedPeriod: 'Movies watched period',
            totalTimePeriod: 'Total time period',
            decadesPeriod: 'Movies by decade period',
            undatedMovies: '{{count}} movies without a watch date',
            undatedExcluded: 'Excluded from yearly and monthly statistics',
            completeViewingDates: 'Complete details',
            datedMovies: '{{count}} with a date',
            noDatedActivity: 'No movies with a watch date in this period',
            movies: 'movies',
            monthlyActivity: 'Movies watched per month',
            bestMovies: 'Your highest-rated movies',
            rankingPeriod: 'Ranking period',
            filmographyCompletion: 'Filmography completion',
            directorsWithWatchedMovies: 'Directors whose movies you have watched',
            allDirectorFilmographies: 'Director filmographies',
            allDirectorFilmographiesSubtitle: 'All directors sorted from the most completed filmography to the least completed',
            sortedByCompletion: 'Sorted by completion percentage',
            viewAllFilmographies: 'View all',
            additionalDirectors: '{{count}} more directors',
            backToStatistics: 'Back to statistics',
            unavailable: 'Unavailable',
            moviesByDecade: 'Movies by decade',
            byReleaseYear: 'Based on release year',
            today: 'today',
            before1980: 'Before 1980',
            empty: 'No statistics available'
        },
        
        common: {
            noMoviesFound: 'No movies found',
            startAdding: 'Start adding movies to your lists!',
            retry: 'Try again',
            dateNotAvailable: 'Date not available',
            invalidDate: 'Invalid date',
            notAvailable: 'N/A',
            loading: 'Loading...',
            error: 'Loading error',
            extracting: 'Extracting...',
            actor: 'Actor/Actress',
            director: 'Director',
            writer: 'Writer',
            producer: 'Producer',
            works: 'works'
        },
        
        modal: {
            confirmTitle: 'Confirm Move',
            close: 'Close',
            director: 'Director',
            cast: 'Cast',
            countries: 'Countries',
            budget: 'Budget',
            revenue: 'Revenue',
            trailer: 'Trailer',
            noTrailer: "No trailer is available for this film.",
            noDescription: 'No description available.',
            cineClubTitle: 'CineClub',
            cineClubPromptTitle: 'Propose to CineClub',
            cineClubProposalStatus: 'You can propose this movie for an upcoming club watch.',
            cineClubProposedStatus: 'This movie has already been proposed to CineClub.',
            cineClubMemberOnly: 'Proposals are available to CineClub members.',
            proposeToCineClub: 'Propose to CineClub',
            cineClubProposed: 'Proposed to CineClub',
            yourViewing: 'Your viewing',
            reviewDescription: 'View the rating, date and review you saved.',
            viewReview: 'View review',
            yourRating: 'Your rating',
            addReview: 'Add a personal review...',
            saveRating: 'Save Rating'
        },

        watchedForm: {
            addRating: "Add a rating (optional)",
            update: "Update",
            title: 'Add to Watched Movies',
            rating: 'Your rating',
            ratingHelper: 'From 0 to 10',
            comment: 'Personal comment',
            commentPlaceholder: 'Write your thoughts about the movie...',
            watchDate: 'Watch date',
            watchLocation: 'Watch location',
            locationPlaceholder: 'E.g. Cinema Odeon, Home, Netflix...',
            save: 'Add to Watched',
            cancel: 'Cancel'
        },

        viewRating: {
            title: 'Your Rating',
            watchDate: 'Watch date:',
            watchLocation: 'Location:',
            comment: '💭 Your comment',
            close: 'Close',
            edit: 'Edit rating',
            noComment: 'No comment added'
        },
        
        notifications: {
            title: "Notifications",
            unreadCount: "{{count}} unread",
            open: "Open notifications",
            unread: "unread",
            close: "Close notifications",
            filter: "Filter notifications",
            all: "All",
            unreadOnly: "Unread",
            refresh: "Refresh",
            markAllRead: "Mark all as read",
            loading: "Loading notifications…",
            loadError: "Could not load notifications.",
            retry: "Retry",
            empty: "There are no notifications to show.",
            markRead: "Mark as read",
            retryMarkRead: "Retry marking as read",
            markReadError: "Could not mark as read.",
            loadMore: "Load more",
            friendRequest: "{{actor}} sent you a friend request",
            friendAccepted: "{{actor}} accepted your request",
            clubMemberJoined: "{{actor}} joined {{club}}",
            clubProposal: "{{actor}} proposed {{movie}} in {{club}}",
            clubWatched: "{{actor}} marked {{movie}} as watched in {{club}}",
            clubReview: "{{actor}} left a review for {{movie}} in {{club}}",
            clubScreeningInvite: "{{actor}} invited you to watch {{movie}} with {{club}}",
            clubScreeningUpdated: "{{actor}} updated the screening of {{movie}} in {{club}}",
            clubScreeningCancelled: "{{actor}} cancelled the screening of {{movie}} in {{club}}",
            clubScreeningRatingRequest: "You watched {{movie}} with {{club}}. Want to leave a rating?",
            clubScreeningResponse: "{{actor}} for {{movie}} in {{club}}: {{response}}",
            screeningAccepted: "Attending",
            screeningNeutral: "Undecided",
            screeningDeclined: "Not attending",
            someone: "Someone",
            club: "the club",
            movie: "a movie",
            friendsCategory: "Friends",
            clubCategory: "Clubs",
            openError: "This content is no longer available. Please try again.",
            movieAdded: 'Movie {{action}}',
            movieRemoved: 'Movie removed from list',
            movieMoved: 'Movie moved to {{list}}',
            ratingSaved: 'Rating saved!',
            errorRating: 'Error saving rating',
            errorRemoving: 'Error removing movie',
            errorMoving: 'Error moving movie',
            noMoviesInWatchlist: 'No movies in watchlist!',
            watchedDataUnavailable: 'Viewing details are unavailable',
            watchedDataLoadError: 'Error loading viewing details'
        },
        
        actions: {
            addedToWatched: 'added to watched',
            addedToWatchlist: 'added to watchlist',
            watched: 'Watched!',
            watchlist: 'In List!',
            done: 'Done!'
        },
        
        confirmations: {
            removeWatched: 'Do you really want to remove "{{title}}" from the watched movies list? This action cannot be undone.',
            removeFromWatchlist: 'Do you really want to remove "{{title}}" from the list? This action cannot be undone.',
            moveToWatchlist: 'Do you want to move "{{title}}" back to "Watchlist"? The movie is currently marked as watched.',
            moveFromWatchedToWatchlist: '"{{title}}" has already been watched. Do you want to move it to "Watchlist"?',
            moveToWatched: 'Do you want to move "{{title}}" from "Watchlist" to "Watched"?',
            proposeToCineClub: '"{{title}}" was added to your Watchlist. Would you also like to propose it to CineClub?',
            moveToList: 'Do you want to move "{{title}}" to "{{action}}"?'
        },
        
        movieCard: {
            quickActionsTitle: 'Movie actions',
            removeTitle: 'Remove from list',
            moveToWatchedTitle: 'Move to Watched',
            moveToWatchlistTitle: 'Move to Watchlist',
            addToWatchedTitle: 'Add to Watched',
            addToWatchlistTitle: 'Add to Watchlist',
            viewRatingTitle: 'View rating',
            completeWatchDateTitle: 'Add watch date',
            noImage: 'No Image'
        },
        
        genres: {
            28: 'Action',
            12: 'Adventure',
            16: 'Animation',
            35: 'Comedy',
            80: 'Crime',
            99: 'Documentary',
            18: 'Drama',
            10751: 'Family',
            14: 'Fantasy',
            36: 'History',
            27: 'Horror',
            10402: 'Music',
            9648: 'Mystery',
            10749: 'Romance',
            878: 'Science Fiction',
            10770: 'TV Movie',
            53: 'Thriller',
            10752: 'War',
            37: 'Western',
            unknown: 'Unknown'
        },
        
        counts: {
            films: '{{count}} movies',
            filmsFiltered: '{{visible}} of {{total}} movies'
        },

        warnings: {
            alreadyInList: 'Movie already in list',
            alreadyWatched: 'Movie already in list',
            alreadyFavorite: 'Movie already in favorites'
        },

        auth: {
            emailConfirmationBody: "We sent a verification link to:",
            emailConfirmationNextStep: "Open it to confirm your address, then return here to sign in.",
            emailConfirmationClose: "Got it",
            login: 'Sign In',
            register: 'Sign Up',
            email: 'Email',
            password: 'Password',
            confirmPassword: 'Confirm Password',
            displayName: 'Display Name',
            forgotPassword: 'Forgot password?',
            resetPassword: 'Reset Password',
            sendResetEmail: 'Send Reset Email',
            backToLogin: 'Back to Login',
            signOut: 'Sign Out',
            profile: 'Profile',
            createAccount: 'Create Account',
            alreadyHaveAccount: 'Already have an account?',
            dontHaveAccount: "Don't have an account?",
            signInInstead: 'Sign in instead',
            registerInstead: 'Register instead',
            welcomeBack: 'Welcome back!',
            welcome: 'Welcome to Black Room',
            signInToContinue: 'Sign in to continue',
            createAccountToStart: 'Create an account to get started',
            authenticationRequired: 'Sign in to save movies to your lists',
            profileUpdated: 'Profile updated!',
            passwordResetSent: 'Reset email sent!',
            checkYourEmail: 'Check your email',
            emailConfirmationSent: 'Confirmation email sent',
            emailConfirmationInstructions: 'Click the link in the email to confirm your account',
            errors: {
                invalidEmail: 'Invalid email',
                passwordTooShort: 'Password must be at least 6 characters',
                passwordsNotMatch: 'Passwords do not match',
                emailRequired: 'Email is required',
                passwordRequired: 'Password is required',
                displayNameRequired: 'Display name is required',
                userNotFound: 'User not found',
                wrongPassword: 'Incorrect password',
                emailAlreadyInUse: 'Email already in use',
                displayNameTaken: 'This nickname is already taken',
                networkError: 'Network error',
                unknownError: 'Unknown error'
            }
        },

        privacy: {
            title: 'Privacy Settings',
            profileVisibility: 'Profile Visibility',
            profileVisibilityDesc: 'Make your profile visible to other users',
            publicLists: 'Public Lists',
            publicListsDesc: 'Make your lists visible to other users',
            movieDetails: 'Movie Details',
            movieDetailsDesc: 'Show rating and notes for movies',
            on: 'On',
            off: 'Off',
            settingsSaved: 'Privacy settings saved!',
            settingsError: 'Error saving privacy settings'
        },

        profile: {
            covers: {
                'poster-01': 'Paris, Texas · Travis',
                'poster-02': 'The Thing',
                'poster-03': 'Paris, Texas · Jane',
                'poster-04': 'Possession',
                'poster-05': 'The Shining',
                'poster-06': 'Back to the Future',
                'poster-07': 'Fight Club',
                'poster-08': 'Stalker',
                'poster-09': '2001: A Space Odyssey',
                'poster-10': 'Drive',
                'poster-11': 'The Brutalist',
                'poster-12': 'The Lighthouse',
                'poster-13': 'Her',
                'poster-14': 'The Matrix',
                'poster-15': 'The Fall',
                'poster-16': 'Blade Runner',
                'poster-17': 'Cure',
                'poster-18': 'Mishima: A Life in Four Chapters',
                'poster-19': 'No Country for Old Men',
                'poster-20': 'Jaws',
                'poster-21': 'Pulp Fiction',
                'poster-22': 'Star Wars',
                'poster-23': 'Magnetic Rose',
                'poster-24': 'Parasite',
                'poster-25': 'Perfect Blue',
                'poster-26': 'In the Mood for Love',
            },
            title: 'Profile',
            accountSettings: 'Account Settings',
            changeEmail: 'Change Email',
            changePassword: 'Change Password',
            exportLists: 'Export Lists',
            deleteAccount: 'Delete Account',
            edit: 'Edit',
            save: 'Save',
            cancel: 'Cancel',
            currentEmail: 'Current Email',
            newEmail: 'New Email',
            currentPassword: 'Current Password',
            newPassword: 'New Password',
            confirmNewPassword: 'Confirm New Password',
            confirmPassword: 'Confirm Password',
            updateEmail: 'Update Email',
            updatePassword: 'Update Password',
            exportFormat: 'Export Format',
            exportCSV: 'Export CSV',
            exportJSON: 'Export JSON',
            deleteAccountTitle: 'Delete Account',
            deleteAccountWarning: 'Warning: This action is irreversible!',
            deleteAccountConfirm: 'Are you sure you want to delete your account?',
            deleteAccountInfo: 'All your data will be permanently deleted.',
            confirmDelete: 'Confirm Deletion',
            memberSince: 'Member since:',
            emailChangeInfo: 'A password is required to confirm your identity. You will receive a confirmation email at the new email to complete the change',
            passwordChangeInfo: 'Enter the new password and confirm it',
            exportInfo: 'Export all your data in CSV or JSON format',
            deleteInfo: 'Permanently delete your account and all associated data',
            emailConfirmationSent: 'Confirmation email sent! Check your email and click the link to confirm the change.',
            passwordUpdated: 'Password updated successfully!',
            exportCompleted: 'Export completed!',
            accountDeleted: 'Account deleted successfully!',
            errors: {
                passwordMismatch: 'Passwords do not match',
                passwordTooShort: 'Password must be at least 6 characters',
                invalidEmail: 'Invalid email format',
                emailRequired: 'All fields are required',
                passwordRequired: 'Password required to confirm email change',
                sameEmail: 'The new email must be different from the current one',
                exportError: 'Error exporting data',
                deleteError: 'Error deleting account'
            }
        },

        person: {
            filmography: 'Filmography',
            filmographyCount: 'Filmography ({{count}} contents)',
            contentCount: '{{count}} works',
            moreMovies: 'And {{count}} more works...',
            showMore: 'Show more',
            showMoreCount: 'Show {{count}} more',
            showLess: 'Show less',
            readMore: 'Read more',
            readLess: 'Read less',
            backToFilmography: 'Back to filmography',
            directedMovies: 'Directed movies',
            directedTV: 'Directed TV shows',
            actedContent: 'As actor/actress',
            bornOn: 'Born',
            diedOn: 'Died',
            bornIn: 'Place',
            ratingLabel: 'Rating {{rating}} out of 10',
            unknownTitle: 'Title unavailable'
        }
    }
};

// I18n class
class I18n {
    constructor() {
        this.currentLanguage = this.getStoredLanguage() || 'it';
        this.translations = translations;
        this.listeners = [];
        
        this.init();
    }

    init() {
        this.setupLanguageDetection();
        setTimeout(() => {
            this.updatePageContent();
        }, 100);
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

    setLanguage(language) {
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

    updatePageContent() {
        this.updateNavigation();
        this.updateHomeTabs();
        this.updateSearchPlaceholder();
        this.updatePageHeaders();
        this.updateButtons();
        this.updateStats();
        this.updateEmptyStates();
        this.updateModalContent();
        this.updateProfileSection(); // Aggiungiamo l'aggiornamento della sezione profilo
        this.updateFriendlistTranslations(); // Aggiorna la gestione delle amicizie
    }

    updateNavigation() {
        const navItems = [
            { selector: '[data-page="home"] span', key: 'navigation.home' },
            { selector: '[data-page="watchlist"] span', key: 'navigation.watchlist' },
            { selector: '[data-page="watched"] span', key: 'navigation.watched' },
            { selector: '[data-page="stats"] span', key: 'navigation.stats' },
            { selector: '[data-page="friendlist"] span', key: 'navigation.friendlist' }
        ];

        navItems.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
                element.textContent = this.t(key);
            }
        });

        const randomBtn = document.querySelector('.random-movie-btn span');
        if (randomBtn) {
            randomBtn.textContent = this.t('navigation.randomMovie');
        }
    }

    updateHomeTabs() {
        const tabs = [
            { selector: '[data-tab="recent"]', key: 'home.tabs.recent' },
            { selector: '[data-tab="top-directors"]', key: 'home.tabs.topDirectors' }
        ];

        tabs.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
                const icon = element.querySelector('i');
                element.innerHTML = '';
                if (icon) element.appendChild(icon.cloneNode(true));
                element.appendChild(document.createTextNode(this.t(key)));
            }
        });

        const sectionHeaders = [
            { selector: '#recent-tab .section-header h2', key: 'home.sections.recent.title' },
    
                    { selector: '#top-directors-tab .section-header h2', key: 'home.sections.topDirectors.title' },

        { selector: '#directors-reset-filters span', key: 'home.sections.topDirectors.filters.reset' },
        { selector: '#directors-reset-filters', key: 'home.sections.topDirectors.filters.reset', attribute: 'title' }
        ];

        sectionHeaders.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
                element.textContent = this.t(key);
            }
        });
    }

    updateSearchPlaceholder() {
        const searchInput = document.querySelector('.search-input');
        if (searchInput) {
            searchInput.placeholder = this.t('search.placeholder');
        }

        const listSearchInputs = [
            { selector: '#watchlist-search', key: 'search.watchlistPlaceholder' },
            { selector: '#watched-search', key: 'search.watchedPlaceholder' }
        ];

        listSearchInputs.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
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
            if (element) {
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
            const element = document.querySelector(selector);
            if (element) {
                const icon = element.querySelector('i');
                const text = this.t(key);
                
                if (icon) {
                    element.innerHTML = '';
                    element.appendChild(icon.cloneNode(true));
                    element.appendChild(document.createTextNode(text));
                } else {
                    element.textContent = text;
                }
            }
        });

        // Aggiorna elementi con data-i18n.
        // IMPORTANTE: aggiorna SOLO se la traduzione esiste nel bundle.
        // Se t(key) ritorna la chiave grezza (traduzione non trovata), lascia
        // il testo HTML originale intatto — evita di sovrascrivere il fallback.
        const i18nElements = document.querySelectorAll('[data-i18n]');
        i18nElements.forEach(element => {
            const key = element.getAttribute('data-i18n');
            const translation = this.t(key);
            if (translation !== key) {
                const icon = element.querySelector('i');
                if (icon) {
                    // Preserva le icone, aggiorna solo il testo
                    Array.from(element.childNodes).forEach(node => {
                        if (node.nodeType === Node.TEXT_NODE) node.nodeValue = translation;
                    });
                } else {
                    element.textContent = translation;
                }
            }
        });
    }

    updateStats() {
        // La schermata Statistiche migrata a Vue gestisce autonomamente il proprio DOM.
        if (document.querySelector('#statistics-vue-root[data-v-app]')) return;

        const statLabels = [
            { selector: '.stat-item:nth-child(1) .stat-label', key: 'stats.moviesWatched' },
            { selector: '.stat-item:nth-child(2) .stat-label', key: 'stats.totalTime' },
            { selector: '.stat-item:nth-child(3) .stat-label', key: 'stats.averageRating' }
        ];

        statLabels.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
                element.textContent = this.t(key);
            }
        });

        // Aggiorna titoli sezioni statistiche
        this.updateStatsHeaders();
    }

    updateStatsTranslations() {
        // Aggiorna le statistiche principali
        this.updateStats();
        
        // Aggiorna i titoli delle sezioni
        this.updateStatsHeaders();
        
        // Aggiorna gli stati vuoti
        this.updateEmptyStates();
    }

    updateStatsHeaders() {
        // Evita modifiche imperative dentro il sottoalbero controllato da Vue.
        if (document.querySelector('#statistics-vue-root[data-v-app]')) return;

        // "Le Tue Statistiche" 
        const statsHeader = document.querySelector('#stats-page .stats-card:first-child h3');
        if (statsHeader) {
            statsHeader.textContent = this.t('stats.yourStatistics');
        }

        // "Registi"
        const directorsHeader = document.querySelector('#stats-page .stats-card h3 i.fa-video');
        if (directorsHeader && directorsHeader.parentElement) {
            directorsHeader.parentElement.innerHTML = `<i class="fas fa-video"></i> ${this.t('stats.directors')}`;
        }

        // "Top 5 Film dell'anno"
        const currentYear = new Date().getFullYear();
        const topYearHeader = document.querySelector('#stats-page h3 i.fa-trophy');
        if (topYearHeader && topYearHeader.parentElement) {
            topYearHeader.parentElement.innerHTML = `<i class="fas fa-trophy"></i> ${this.t('stats.topMoviesYear', { year: currentYear })}`;
        }

        // "Top 10 Film Assoluti"
        const topAllHeader = document.querySelector('#stats-page h3 i.fa-star');
        if (topAllHeader && topAllHeader.parentElement) {
            topAllHeader.parentElement.innerHTML = `<i class="fas fa-star"></i> ${this.t('stats.topMoviesAllTime')}`;
        }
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
            { selector: '.trailer-title', key: 'modal.trailer' }
        ];

        modalElements.forEach(({ selector, key }) => {
            const element = document.querySelector(selector);
            if (element) {
                element.textContent = this.t(key);
            }
        });

        // Update watched form modal specifically
        const watchedFormModal = document.getElementById('watched-form-modal');
        if (watchedFormModal) {
            const elements = watchedFormModal.querySelectorAll('[data-i18n]');
            elements.forEach(element => {
                const key = element.getAttribute('data-i18n');
                if (key) {
                    element.textContent = this.t(key);
                }
            });
            
            // Update placeholders
            const inputs = watchedFormModal.querySelectorAll('input[data-i18n], textarea[data-i18n]');
            inputs.forEach(input => {
                const key = input.getAttribute('data-i18n');
                if (key) {
                    input.placeholder = this.t(key);
                }
            });
        }
    }

    updateProfileSection() {
        // Aggiorna la sezione profilo se è visibile
        const profilePage = document.getElementById('profile-page');
        if (profilePage && profilePage.classList.contains('active')) {
            // Aggiorna il titolo della sezione account (ora fuori dal contenitore)
            const accountTitle = profilePage.querySelector('#account-settings-title');
            if (accountTitle) {
                accountTitle.textContent = this.t('profile.accountSettings');
            }

            // Aggiorna il titolo della sezione privacy
            const privacyTitle = profilePage.querySelector('.profile-privacy h3');
            if (privacyTitle) {
                privacyTitle.textContent = this.t('privacy.title');
            }

            // Aggiorna gli elementi della sezione privacy
            const privacyItems = profilePage.querySelectorAll('.privacy-item');
            privacyItems.forEach(item => {
                const label = item.querySelector('.privacy-label span:first-child');
                const desc = item.querySelector('.privacy-desc');

                if (label && desc) {
                    // Visibilità Profilo
                    if (item.querySelector('#profile-visibility')) {
                        label.textContent = this.t('privacy.profileVisibility');
                        desc.textContent = this.t('privacy.profileVisibilityDesc');
                    }
                    // Liste Pubbliche
                    else if (item.querySelector('#lists-visibility')) {
                        label.textContent = this.t('privacy.publicLists');
                        desc.textContent = this.t('privacy.publicListsDesc');
                    }
                    // Dettagli Film
                    else if (item.querySelector('#movie-details-visibility')) {
                        label.textContent = this.t('privacy.movieDetails');
                        desc.textContent = this.t('privacy.movieDetailsDesc');
                    }
                }
            });

            // Aggiorna gli elementi della sezione account
            const accountItems = profilePage.querySelectorAll('.account-item');
            accountItems.forEach(item => {
                const title = item.querySelector('.account-title');
                const desc = item.querySelector('.account-desc');
                const editBtn = item.querySelector('.account-btn');

                if (title && desc && editBtn) {
                    // Cambio Email
                    if (item.querySelector('.fa-envelope')) {
                        title.textContent = this.t('profile.changeEmail');
                        desc.textContent = this.t('profile.updateEmail');
                        editBtn.innerHTML = `<i class="fas fa-edit"></i> ${this.t('profile.edit')}`;
                    }
                    // Cambio Password
                    else if (item.querySelector('.fa-lock')) {
                        title.textContent = this.t('profile.changePassword');
                        desc.textContent = this.t('profile.passwordChangeInfo');
                        editBtn.innerHTML = `<i class="fas fa-key"></i> ${this.t('profile.edit')}`;
                    }
                    // Esporta Liste
                    else if (item.querySelector('.fa-download')) {
                        title.textContent = this.t('profile.exportLists');
                        desc.textContent = this.t('profile.exportInfo');
                    }
                    // Elimina Account
                    else if (item.querySelector('.fa-trash-alt')) {
                        title.textContent = this.t('profile.deleteAccount');
                        desc.textContent = this.t('profile.deleteInfo');
                        editBtn.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${this.t('profile.confirmDelete')}`;
                    }
                }
            });

            // Aggiorna i pulsanti di esportazione
            const exportCSVBtn = profilePage.querySelector('#export-csv-btn');
            if (exportCSVBtn) {
                exportCSVBtn.innerHTML = `<i class="fas fa-file-csv"></i> ${this.t('profile.exportCSV')}`;
            }

            const exportJSONBtn = profilePage.querySelector('#export-json-btn');
            if (exportJSONBtn) {
                exportJSONBtn.innerHTML = `<i class="fas fa-file-code"></i> ${this.t('profile.exportJSON')}`;
            }
        }
    }

    updateFriendlistTranslations() {
        const friendlistElements = {
            '#friendlist-page h2': 'pages.friendlist.title',
            '#open-friendship-management span[data-i18n]': 'pages.friendlist.addFriend',
            '#friendship-management-title': 'pages.friendlist.friendshipManagement',
            '.friend-input-label': 'pages.friendlist.addFriend',
            '#send-friend-request span': 'pages.friendlist.sendRequest',
            '.friendship-section-heading h4': 'pages.friendlist.pendingRequests',
            '#friends-list-title': 'pages.friendlist.yourFriends',
            '#friend-lists-back span[data-i18n]': 'pages.friendlist.backToFriends',
            '.friend-tab[data-tab="watchlist"] span[data-i18n]': 'pages.friendlist.watchlist',
            '.friend-tab[data-tab="watched"] span[data-i18n]': 'pages.friendlist.watched'
        };

        Object.entries(friendlistElements).forEach(([selector, key]) => {
            const element = document.querySelector(selector);
            if (element) element.textContent = this.t(key);
        });

        const actionButtons = document.querySelectorAll('.friend-action-btn');
        actionButtons.forEach(btn => {
            const label = btn.querySelector('span');
            if (!label) return;
            if (btn.classList.contains('accept')) {
                label.textContent = this.t('pages.friendlist.accept');
            } else if (btn.classList.contains('reject')) {
                label.textContent = this.t('pages.friendlist.reject');
            }
        });

        const removeLabel = document.querySelector('.friend-remove-action span');
        if (removeLabel) removeLabel.textContent = this.t('pages.friendlist.remove');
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
        
        return `${hours}h ${mins}m`;
    }

    updateMovieCardButtons() {
        // Aggiorna i pulsanti di azione nelle movie card (solo icone, no testo)
        const watchedBtns = document.querySelectorAll('.action-btn.watched-btn');
        const watchlistBtns = document.querySelectorAll('.action-btn.watchlist-btn');
        
        watchedBtns.forEach(btn => {
            // Aggiorna solo il tooltip, il pulsante ha solo icona
            btn.setAttribute('title', this.t('movieCard.addToWatchedTitle'));
        });

        watchlistBtns.forEach(btn => {
            // Aggiorna solo il tooltip, il pulsante ha solo icona
            btn.setAttribute('title', this.t('movieCard.addToWatchlistTitle'));
        });

        // Aggiorna i pulsanti rapidi
        const quickMoveBtns = document.querySelectorAll('.quick-move-btn');
        quickMoveBtns.forEach(btn => {
            if (btn.classList.contains('move-to-watched')) {
                btn.setAttribute('title', this.t('movieCard.moveToWatchedTitle'));
            } else if (btn.classList.contains('move-to-watchlist')) {
                btn.setAttribute('title', this.t('movieCard.moveToWatchlistTitle'));
            }
        });

        // Aggiorna i pulsanti di rimozione
        const removeBtns = document.querySelectorAll('.remove-btn');
        removeBtns.forEach(btn => {
            btn.setAttribute('title', this.t('movieCard.removeTitle'));
        });

        // Aggiorna i pulsanti nel modal dei dettagli film (questi hanno testo + icona)
        const modalWatchedBtnText = document.querySelector('#movie-modal .watched-btn .btn-text');
        const modalWatchlistBtnText = document.querySelector('#movie-modal .watchlist-btn .btn-text');
        
        if (modalWatchedBtnText) {
            modalWatchedBtnText.textContent = this.t('buttons.watched');
        }

        if (modalWatchlistBtnText) {
            modalWatchlistBtnText.textContent = this.t('buttons.watchlist');
        }
    }

    static getInstance() {
        if (!I18n.instance) {
            I18n.instance = new I18n();
        }
        return I18n.instance;
    }
}

// Create global instance
window.i18n = I18n.getInstance();
