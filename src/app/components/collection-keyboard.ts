/**
 * Tastiera per le raccolte in elenco su PC: frecce su e giù cambiano il film
 * mostrato nel pannello, Invio sul film selezionato ne apre i dettagli completi.
 */
export function onCollectionKeydown(event: KeyboardEvent, openDetails: () => void): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (window.matchMedia?.('(max-width: 1180px)').matches) return;
    const target = event.target as HTMLElement;
    const onTitle = target.matches('.movie-list-title-button');
    // I comandi dentro una riga conservano i propri tasti.
    if (!onTitle && target !== event.currentTarget) return;

    const rows = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.collection-row')];
    const current = rows.findIndex(row => row.classList.contains('selected'));
    if (event.key === 'Enter') {
        if (current < 0 || (onTitle && !rows[current].contains(target))) return;
        event.preventDefault();
        openDetails();
        return;
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const title = step ? rows[current + step]?.querySelector<HTMLElement>('.movie-list-title-button') : null;
    if (!title) return;
    event.preventDefault();
    title.focus({ preventScroll: true });
    title.click();
    rows[current + step].scrollIntoView?.({ block: 'nearest' });
}
