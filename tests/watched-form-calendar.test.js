import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

function createCalendarMarkup() {
    return `
        <div id="watched-form-modal" class="modal show">
            <div class="modal-backdrop"></div>
            <button id="watch-date-trigger" type="button" aria-expanded="false">
                <span id="watch-date-display"></span>
            </button>
            <input type="hidden" id="watch-date">
            <div class="date-input-wrapper">
                <div id="watch-date-calendar" hidden>
                    <button type="button" data-calendar-nav="previous"></button>
                    <strong class="calendar-month-label"></strong>
                    <button type="button" data-calendar-nav="next"></button>
                    <div class="calendar-weekdays"></div>
                    <div class="calendar-days"></div>
                    <button type="button" data-calendar-today></button>
                </div>
            </div>
        </div>
    `;
}

beforeEach(() => {
    document.body.innerHTML = createCalendarMarkup();
    window.i18n = {
        getCurrentLanguage: () => 'it',
        t: key => key
    };
    vi.stubGlobal('requestAnimationFrame', callback => callback());
});

describe('calendario della data di visione', () => {
    it('mostra la data localizzata e salva il valore ISO scelto', () => {
        const feature = { ...movieActionFeatureMethods };
        feature.setupWatchedFormListeners();
        feature.setWatchedDate('2026-08-11');

        document.getElementById('watch-date-trigger').click();

        const calendar = document.getElementById('watch-date-calendar');
        expect(calendar.hidden).toBe(false);
        expect(document.getElementById('watch-date-display').textContent).toBe('11/08/2026');
        expect(calendar.querySelectorAll('.calendar-day')).toHaveLength(42);
        expect(calendar.querySelector('.calendar-day.is-selected')?.dataset.calendarDate).toBe('2026-08-11');

        calendar.querySelector('[data-calendar-date="2026-08-17"]').click();

        expect(document.getElementById('watch-date').value).toBe('2026-08-17');
        expect(document.getElementById('watch-date-display').textContent).toBe('17/08/2026');
        expect(calendar.hidden).toBe(true);
        expect(document.getElementById('watch-date-trigger').getAttribute('aria-expanded')).toBe('false');
    });
});
