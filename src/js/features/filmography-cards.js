import { renderMovieCards } from '../../app/features/movies/render-movie-cards.ts';

export function renderFilmographyCards(grid, credits, tracker, onOpen) {
    const movies = credits.map(credit => ({
        ...credit,
        title: credit.title || credit.name || window.i18n?.t('person.unknownTitle') || 'Titolo sconosciuto',
        releaseDate: credit.releaseDate || credit.release_date || credit.first_air_date || null,
        mediaType: (credit.type === 'tv' || credit.media_type === 'tv') ? 'tv' : 'movie',
        credit: credit.role || credit.character
    }));
    renderMovieCards(grid, movies, { showCineClubProposalButton: true });
    tracker?.setupMovieCardListeners(grid, onOpen);
    void tracker?.updateHomeMovieButtonStates(grid, movies.filter(movie => movie.mediaType !== 'tv'));
}
