import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubHomeCarousel from '../src/app/features/cineclub/CineClubHomeCarousel.vue';
import type { CineClubProposal } from '../src/app/data/repositories/cineclub-repository';
import { screening } from './cineclub-calendar-fixtures';

function film(id: string, tmdbId = Number(id.replace(/\D/g, '')) || 42): CineClubProposal {
    return { id, tmdbId, title: `Film ${id}`, posterPath: `/poster-${id}.jpg`, proposedBy: 'ada', proposedAt: null,
        votes: { like: 3, neutral: 0, dislike: 0 }, voters: { like: [], neutral: [], dislike: [] }, myVote: null };
}
let wrapper: VueWrapper | undefined;
let media: { matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> };
const activeKey = () => wrapper!.get('[data-slide-key]').attributes('data-slide-key');
const next = () => wrapper!.get('button[aria-label="Successivo"]').trigger('click');
const previous = () => wrapper!.get('button[aria-label="Precedente"]').trigger('click');
const tick = async (ms = 6000) => { await vi.advanceTimersByTimeAsync(ms); await nextTick(); };
beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('matchMedia', vi.fn(() => media));
    vi.stubGlobal('IntersectionObserver', undefined);
});
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('CineClub mixed home carousel', () => {
    it('never advances manual events automatically and keeps arrows and thumbnails available', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: { autoplayEnabled: false,
            events: [screening(), screening({ id: 'second' })], films: [] } });
        await tick(18_000); expect(activeKey()).toBe('event:screening-1');
        expect(wrapper.find('.club-home-playback').exists()).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
        await next(); expect(activeKey()).toBe('event:second');
        await wrapper.get('[data-slide-target="event:screening-1"]').trigger('click');
        expect(activeKey()).toBe('event:screening-1');
    });

    it('supports manual horizontal touch swipes without moving on vertical scrolling', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: { autoplayEnabled: false,
            events: [screening(), screening({ id: 'second' })], films: [] } });
        const stage = wrapper.get('.club-home-stage');
        const touch = async (type: string, clientX: number, clientY: number) => {
            const event = new MouseEvent(type, { bubbles: true, clientX, clientY });
            Object.defineProperty(event, 'pointerType', { value: 'touch' });
            stage.element.dispatchEvent(event); await nextTick();
        };
        await touch('pointerdown', 220, 100);
        await touch('pointerup', 210, 200);
        expect(activeKey()).toBe('event:screening-1');
        await touch('pointerdown', 220, 100);
        await touch('pointerup', 100, 110);
        expect(activeKey()).toBe('event:second');
    });

    it('restores interactive controls when a rapid reversal reuses a leaving slide', async () => {
        wrapper = mount(CineClubHomeCarousel, {
            props: { events: [], films: [film('f1'), film('f2')] },
            global: { stubs: { Transition: false } }
        });
        const firstSlide = wrapper.get('[data-slide-key="film:f1"]');
        await next();
        expect(firstSlide.attributes('inert')).toBeDefined();
        await previous();
        const activeSlide = wrapper.get('[data-slide-key="film:f1"]');
        expect(activeSlide.attributes('inert')).toBeUndefined();
        expect(activeSlide.attributes('aria-hidden')).toBeUndefined();
        expect(activeSlide.get('button').attributes('tabindex')).toBeUndefined();
    });

    it('interleaves all films and events, removing film duplicates while keeping distinct events for the same movie', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: {
            events: [screening({ id: 'first', tmdbId: 101 }), screening({ id: 'second', tmdbId: 101 })],
            films: [film('scheduled', 101), ...Array.from({ length: 7 }, (_, i) => film(`f${i}`, i + 10))]
        } });
        const keys = wrapper.findAll('[data-slide-target]').map(button => button.attributes('data-slide-target'));
        expect(keys).toEqual(['event:first', 'film:f0', 'event:second', ...Array.from({ length: 6 }, (_, i) => `film:f${i + 1}`)]);
        expect(activeKey()).toBe('event:first');
        expect(wrapper.get('time').text()).toMatch(/20:30.*(?:CEST|GMT\+2)/);
        expect(wrapper.text()).toContain('In attesa');
        await next(); expect(activeKey()).toBe('film:f0');
        await next(); expect(activeKey()).toBe('event:second');
        await previous(); expect(activeKey()).toBe('film:f0');
    });

    it('opens the exact event and exposes independent film details, preference and schedule actions', async () => {
        const proposal = film('f1');
        wrapper = mount(CineClubHomeCarousel, { props: { events: [screening()], films: [proposal],
            members: [{ userId: 'ada', displayName: 'Ada', role: 'member', sessionCount: 1 }] } });
        expect(wrapper.find('.club-home-vote').exists()).toBe(false);
        await wrapper.get('.club-home-event-action').trigger('click');
        expect(wrapper.emitted('openScreening')).toEqual([['screening-1']]);
        expect(wrapper.emitted('openMovie')).toBeUndefined();
        await next();
        expect(wrapper.text()).toContain('Proposto da Ada');
        expect(wrapper.text()).toContain('3 preferenze');
        await wrapper.get('.club-home-vote').trigger('click');
        await wrapper.get('.club-home-schedule').trigger('click');
        await wrapper.get('.club-home-details').trigger('click');
        expect(wrapper.emitted('vote')).toEqual([[proposal]]);
        expect(wrapper.emitted('scheduleMovie')).toEqual([[proposal]]);
        expect(wrapper.emitted('openMovie')).toEqual([[1]]);
        await wrapper.setProps({ pendingVote: proposal.id, canSchedule: false });
        expect(wrapper.get('.club-home-vote').attributes('disabled')).toBeDefined();
        expect(wrapper.find('.club-home-schedule').exists()).toBe(false);
    });

    it('preserves the active identity through polling and reordering, then clamps after removal', async () => {
        const a = film('a', 1); const b = film('b', 2); const c = film('c', 3);
        wrapper = mount(CineClubHomeCarousel, { props: { events: [screening()], films: [a, b, c] } });
        await wrapper.get('[data-slide-target="film:b"]').trigger('click');
        await wrapper.setProps({ films: [{ ...c }, { ...b, votes: { like: 9, neutral: 0, dislike: 0 } }, { ...a }] });
        expect(activeKey()).toBe('film:b'); expect(wrapper.text()).toContain('9 preferenze');
        await wrapper.setProps({ events: [], films: [b, a, c] });
        expect(activeKey()).toBe('film:b');
        await wrapper.setProps({ films: [a, c] }); expect(activeKey()).toBe('film:a');
        await wrapper.get('[data-slide-target="film:c"]').trigger('click');
        await wrapper.setProps({ films: [a] }); expect(activeKey()).toBe('film:a');
    });

    it('emits current and next unique artwork IDs and updates localized titles without replacing the slide', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: { events: [screening()], films: [film('f1'), film('f2')] } });
        expect(wrapper.emitted('visibleMovies')?.at(-1)).toEqual([[101, 1]]);
        await next(); expect(wrapper.emitted('visibleMovies')?.at(-1)).toEqual([[1, 2]]);
        const slide = wrapper.get('[data-slide-key]').element;
        await wrapper.setProps({ artwork: { 1: { id: 1, title: 'Titolo tradotto', backdropPath: '/wide.jpg' } } });
        expect(wrapper.get('h3').text()).toBe('Titolo tradotto');
        expect(wrapper.get('[data-slide-key]').element).toBe(slide);
        expect(wrapper.get('.club-home-backdrop').attributes('src')).toContain('/w1280/wide.jpg');
        await wrapper.get('.club-home-backdrop').trigger('error');
        expect(wrapper.get('.club-home-backdrop').attributes('src')).toContain('/poster-f1.jpg');
        await wrapper.get('.club-home-backdrop').trigger('error');
        expect(wrapper.find('.club-home-backdrop').exists()).toBe(false);
    });

    it('handles empty and single-slide collections without autoplay or enabled navigation', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: { events: [], films: [] } });
        expect(wrapper.find('[data-testid="cineclub-home-carousel"]').exists()).toBe(false);
        await wrapper.setProps({ films: [film('f1')] });
        expect(wrapper.findAll('.club-home-controls button').every(button => button.attributes('disabled') !== undefined)).toBe(true);
        await tick(18_000); expect(activeKey()).toBe('film:f1');
        expect(vi.getTimerCount()).toBe(0);
    });

    it('advances every six seconds, supports user pause, and pauses for hover and focus', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: { events: [], films: [film('f1'), film('f2')] } });
        await tick(5999); expect(activeKey()).toBe('film:f1');
        await tick(1); expect(activeKey()).toBe('film:f2');
        await wrapper.trigger('mouseenter'); await tick(); expect(activeKey()).toBe('film:f2');
        await wrapper.trigger('mouseleave'); await tick(); expect(activeKey()).toBe('film:f1');
        await wrapper.trigger('focusin'); await tick(); expect(activeKey()).toBe('film:f1');
        await wrapper.trigger('focusout', { relatedTarget: null }); await tick(); expect(activeKey()).toBe('film:f2');
        await wrapper.get('[aria-label="Pausa"]').trigger('click'); await tick(12_000); expect(activeKey()).toBe('film:f2');
        await wrapper.get('[aria-label="Riprendi"]').trigger('click'); await tick(); expect(activeKey()).toBe('film:f1');
    });

    it('pauses when inactive or the document is hidden, and restarts with a full interval', async () => {
        wrapper = mount(CineClubHomeCarousel, { props: { events: [], films: [film('f1'), film('f2')] } });
        await wrapper.setProps({ active: false }); await tick(12_000); expect(activeKey()).toBe('film:f1');
        await wrapper.setProps({ active: true }); await tick(5999); expect(activeKey()).toBe('film:f1');
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); document.dispatchEvent(new Event('visibilitychange'));
        await tick(12_000); expect(activeKey()).toBe('film:f1');
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); document.dispatchEvent(new Event('visibilitychange'));
        await nextTick(); await tick(); expect(activeKey()).toBe('film:f2');
    });

    it('observes viewport visibility and disconnects observers, timers and media listeners on unmount', async () => {
        let notify!: IntersectionObserverCallback;
        const observe = vi.fn(); const disconnect = vi.fn();
        vi.stubGlobal('IntersectionObserver', class { constructor(callback: IntersectionObserverCallback) { notify = callback; } observe = observe; disconnect = disconnect; });
        const remove = vi.spyOn(document, 'removeEventListener');
        wrapper = mount(CineClubHomeCarousel, { props: { events: [], films: [film('f1'), film('f2')] } });
        expect(observe).toHaveBeenCalledOnce();
        await tick(); expect(activeKey()).toBe('film:f1');
        notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
        await nextTick(); await tick(); expect(activeKey()).toBe('film:f2');
        notify([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
        await nextTick(); await tick(); expect(activeKey()).toBe('film:f2');
        wrapper.unmount(); wrapper = undefined;
        expect(disconnect).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
        expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
        expect(media.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
    });

    it('defaults to paused for reduced motion, permits explicit play and leaves control arrow keys alone', async () => {
        media.matches = true;
        wrapper = mount(CineClubHomeCarousel, { props: { events: [], films: [film('f1'), film('f2')] } });
        await tick(); expect(activeKey()).toBe('film:f1');
        await wrapper.get('[aria-label="Riprendi"]').trigger('click'); await tick(); expect(activeKey()).toBe('film:f2');
        await wrapper.get('.club-home-vote').trigger('keydown', { key: 'ArrowLeft' }); expect(activeKey()).toBe('film:f2');
        await wrapper.trigger('keydown', { key: 'ArrowLeft' }); expect(activeKey()).toBe('film:f1');
        await wrapper.trigger('keydown', { key: 'ArrowRight' }); expect(activeKey()).toBe('film:f2');
    });
});
