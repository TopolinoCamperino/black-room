function clubText(key, fallback, params = {}) {
    const value = window.i18n?.t?.(`cineclub.${key}`, params);
    return (value && value !== `cineclub.${key}` ? value : fallback)
        .replace(/\{\{(\w+)\}\}/g, (match, name) => String(params[name] ?? match));
}

function controls() {
    return {
        row: document.getElementById('cineclub-watched-toggle-row'),
        toggle: document.getElementById('visto-con-cineclub-toggle'),
        field: document.getElementById('cineclub-watched-selection'),
        select: document.getElementById('cineclub-watched-club'),
        status: document.getElementById('cineclub-watched-status'),
        error: document.getElementById('cineclub-watched-error'),
        retry: document.getElementById('cineclub-watched-retry')
    };
}

export const cineClubMovieSelectionMethods = {
    cineClubActionText: clubText,
    setupWatchedCineClubSelection(movie, { editing = false, ratingClubId } = {}) {
        this.clearWatchedCineClubSelection();
        const ui = controls();
        if (!ui.row || !ui.toggle || !ui.select || !ui.field) return;
        const membership = window.cineclubMembership;
        const clubs = membership?.clubs ?? [];
        const state = { movieId: Number(movie.id), editing, ratingClubId, context: null, originalRating: false, removeRequested: false, pending: false, error: false, request: 0, toggleRevision: 0 };
        this.watchedCineClubSelection = state;
        ui.row.style.display = clubs.length ? 'flex' : 'none';
        ui.toggle.checked = false;
        ui.toggle.disabled = false;
        ui.select.replaceChildren();
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = clubText('chooseClubPlaceholder', 'Scegli un club');
        ui.select.append(placeholder);
        for (const club of clubs) {
            const option = document.createElement('option');
            option.value = club.id;
            option.textContent = club.name;
            ui.select.append(option);
        }
        const preferred = ratingClubId ?? membership?.activeClub?.id;
        ui.select.value = clubs.some(club => club.id === preferred) ? preferred : clubs.length === 1 ? clubs[0].id : '';
        const render = () => {
            ui.field.hidden = !ui.toggle.checked && !editing;
            ui.select.required = ui.toggle.checked;
            ui.select.setAttribute('aria-invalid', state.error ? 'true' : 'false');
            if (ui.status) ui.status.textContent = state.pending
                ? clubText('checkingClubFilm', 'Controllo del film nel club…')
                : state.removeRequested ? clubText('watchedClubRemoveHint', 'Salvando rimuoverai la tua registrazione solo dal club selezionato.')
                : !ui.toggle.checked ? clubText('watchedClubUncheckedHint', 'Attiva la spunta per registrare questa visione nel club scelto.')
                : state.originalRating ? clubText('alreadyWatchedClub', 'Hai già registrato questo film con il club selezionato.')
                    : clubText('watchedClubHint', 'Il film e la tua valutazione saranno salvati nel club scelto.');
            if (ui.error) ui.error.hidden = !state.error;
            if (ui.retry) ui.retry.hidden = !state.error || !state.context;
        };
        const load = async (initial = false) => {
            const request = ++state.request;
            const revision = state.toggleRevision;
            const wasEnabled = ui.toggle.checked;
            state.context = membership?.contextForClub?.(ui.select.value) ?? null;
            state.originalRating = false;
            state.removeRequested = false;
            state.error = false;
            state.pending = !!state.context;
            ui.toggle.disabled = initial && editing && state.pending;
            render();
            if (!state.context) return;
            const context = state.context;
            try {
                const rating = await context.dataSource.getMyFilmRating(state.movieId);
                if (this.watchedCineClubSelection !== state || request !== state.request) return;
                if (!this.isValidCineClubAction(context)) return;
                state.originalRating = rating.found === true;
                if (editing && (initial || !wasEnabled) && revision === state.toggleRevision) ui.toggle.checked = state.originalRating;
            } catch {
                if (this.watchedCineClubSelection === state && request === state.request) {
                    state.error = true;
                    if (ui.error) ui.error.textContent = clubText('clubFilmError', 'Impossibile verificare il film nel club. Riprova.');
                }
            } finally {
                if (this.watchedCineClubSelection === state && request === state.request) {
                    state.pending = false;
                    ui.toggle.disabled = false;
                    render();
                }
            }
        };
        ui.toggle.onchange = () => {
            ++state.toggleRevision;
            state.removeRequested = !ui.toggle.checked && state.originalRating;
            render();
        };
        ui.select.onchange = () => { void load(); };
        if (ui.retry) ui.retry.onclick = () => { void load(); };
        render();
        void load(true);
    },

    getWatchedCineClubSelection() {
        const ui = controls();
        const state = this.watchedCineClubSelection;
        const enabled = ui.toggle?.checked === true;
        const context = state?.context ?? null;
        const valid = context && this.isValidCineClubAction(context);
        let message = '';
        if (state?.pending && (enabled || state.editing)) message = clubText('checkingClubFilm', 'Controllo del film nel club…');
        else if (enabled && (!valid || ui.select?.value !== context.clubId)) message = clubText('clubSelectionRequired', 'Scegli un CineClub per continuare.');
        else if (state?.error && (enabled || state.editing)) message = clubText('clubFilmError', 'Impossibile verificare il film nel club. Riprova.');
        if (message) {
            if (ui.error) { ui.error.textContent = message; ui.error.hidden = false; }
            ui.select?.setAttribute('aria-invalid', 'true');
            ui.select?.focus();
            return { valid: false };
        }
        return {
            valid: true,
            enabled,
            context: enabled ? context : null,
            removeContext: !enabled && valid && state?.editing && state.originalRating && state.removeRequested ? context : null
        };
    },

    clearWatchedCineClubSelection() {
        this.watchedCineClubSelection = null;
        const ui = controls();
        if (ui.toggle) { ui.toggle.onchange = null; ui.toggle.checked = false; ui.toggle.disabled = false; }
        if (ui.select) { ui.select.onchange = null; ui.select.required = false; }
        if (ui.retry) ui.retry.onclick = null;
        if (ui.field) ui.field.hidden = true;
        if (ui.error) ui.error.hidden = true;
    }
};
