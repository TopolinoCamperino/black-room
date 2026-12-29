import { h, render } from 'vue';
import MovieCardCollection from './MovieCardCollection.vue';
import type { MovieCardRenderOptions, MovieSummary } from './movie.contract';

const renderedChildren = new WeakMap<HTMLElement, ChildNode[]>();

export function clearMovieCards(container: HTMLElement): void {
    const previousChildren = renderedChildren.get(container);

    // Il controller legacy puo avere sostituito i figli del container. Prima
    // dello smontaggio ripristiniamo i nodi attesi da Vue, altrimenti gli
    // anchor del Fragment non esistono piu e l'unmount si interrompe.
    if (previousChildren?.some(child => child.parentNode !== container)) {
        container.replaceChildren(...previousChildren);
    }

    render(null, container);
    container.replaceChildren();
    renderedChildren.delete(container);
}

export function renderMovieCards(
    container: HTMLElement,
    movies: MovieSummary[],
    options: MovieCardRenderOptions = {}
): void {
    // Alcuni container sono ancora condivisi con il controller legacy.
    clearMovieCards(container);
    render(h(MovieCardCollection, { movies, options }), container);
    renderedChildren.set(container, Array.from(container.childNodes));
}
