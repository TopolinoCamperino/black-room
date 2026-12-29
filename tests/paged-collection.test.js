import { describe, expect, it } from 'vitest';
import { PagedCollection } from '../src/js/utils/pagedCollection.js';

describe('PagedCollection', () => {
    it('mantiene al massimo 48 elementi per pagina', () => {
        const pager = new PagedCollection(48);
        pager.setItems(Array.from({ length: 250 }, (_, index) => index + 1));

        expect(pager.state.totalPages).toBe(6);
        expect(pager.pageItems).toHaveLength(48);

        pager.goTo(6);
        expect(pager.pageItems).toHaveLength(10);
        expect(pager.state).toMatchObject({
            page: 6,
            start: 241,
            end: 250,
            hasPrevious: true,
            hasNext: false
        });
    });

    it('limita le richieste fuori intervallo', () => {
        const pager = new PagedCollection(10);
        pager.setItems(Array.from({ length: 21 }, (_, index) => index));

        expect(pager.goTo(99).page).toBe(3);
        expect(pager.goTo(-4).page).toBe(1);
    });

    it('torna alla prima pagina quando cambia ordinamento o dataset', () => {
        const pager = new PagedCollection(10);
        pager.setItems(Array.from({ length: 25 }, (_, index) => index));
        pager.goTo(3);
        pager.setItems(['nuovo']);

        expect(pager.state.page).toBe(1);
        expect(pager.pageItems).toEqual(['nuovo']);
    });

    it('rifiuta dimensioni pagina non valide', () => {
        expect(() => new PagedCollection(0)).toThrow(TypeError);
        expect(() => new PagedCollection(2.5)).toThrow(TypeError);
    });
});
