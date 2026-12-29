import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubMembersPopover from '../src/app/features/cineclub/CineClubMembersPopover.vue';
import CineClubInvitePopover from '../src/app/features/cineclub/CineClubInvitePopover.vue';
import { h } from 'vue';
import type { CineClubDataSource } from '../src/app/features/cineclub/cineclub.contract';
import type { CineClubDashboard, CineClubDashboardMember } from '../src/app/data/repositories/cineclub-repository';

function dashboard(members: CineClubDashboardMember[] = []): CineClubDashboard {
    return { members, topFilms: [], daVedereCount: 0, vistiCount: 0 };
}
function source(data = dashboard()): CineClubDataSource {
    return {
        getDashboard: vi.fn().mockResolvedValue(data), getUsers: vi.fn(), getProposals: vi.fn(),
        vote: vi.fn(), removeVote: vi.fn(), getWatchedFilms: vi.fn(), getWatchedFilmRatings: vi.fn(),
        createProposal: vi.fn(), deleteProposal: vi.fn(), getMyProposals: vi.fn(), markWatched: vi.fn(),
        updateWatchedDate: vi.fn(), removeWatchedFilm: vi.fn(), getMyFilmRating: vi.fn(), rateFilm: vi.fn(), removeUserFilm: vi.fn()
    };
}
function member(displayName: string, sessionCount: number, role: 'admin' | 'member' = 'member'): CineClubDashboardMember {
    return { userId: displayName, displayName, sessionCount, role };
}
function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(accept => { resolve = accept; });
    return { promise, resolve };
}
let wrapper: VueWrapper | undefined;
let anchor: HTMLButtonElement;
let anchorRect: DOMRect;
beforeEach(() => {
    anchor = document.createElement('button'); anchor.id = 'cineclub-members-button';
    document.body.append(anchor); anchor.focus();
    anchorRect = { top: 100, bottom: 144, left: 700, right: 744, width: 44, height: 44, x: 700, y: 100, toJSON: () => ({}) };
    vi.spyOn(anchor, 'getBoundingClientRect').mockImplementation(() => anchorRect);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(380);
    vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('innerHeight', 800);
});
afterEach(() => {
    wrapper?.unmount(); wrapper = undefined;
    vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.innerHTML = ''; document.body.style.overflow = '';
});
async function create(dataSource = source(), invite = false) {
    wrapper = mount(CineClubMembersPopover, {
        attachTo: document.body, props: { source: dataSource }, global: { stubs: { transition: false } },
        slots: invite ? { default: () => h(CineClubInvitePopover, { club: { id: 'club-1', name: 'Cinema', inviteCode: 'JOIN' } }) } : undefined
    });
    await flushPromises();
}
const panel = () => document.querySelector<HTMLElement>('#cineclub-members-panel')!;
const closeButton = () => panel().querySelector<HTMLButtonElement>('.members-popover-close')!;
const names = () => [...panel().querySelectorAll('.member-name')].map(name => name.textContent);

describe('CineClub members popover', () => {
    it('shows initials and total count while keeping admins first and limiting the preview to six', async () => {
        const dataSource = source(dashboard([member('B', 9), member('anna', 1), member('Zoë Ruiz', 0, 'admin'), member('C', 8), member('D', 7), member('E', 6), member('F', 5)]));
        await create(dataSource);
        expect(dataSource.getDashboard).toHaveBeenCalledOnce();
        expect(names()).toEqual(['Zoë Ruiz', 'anna', 'B', 'C', 'D', 'E']);
        expect(panel().querySelector('.cineclub-admin-badge')?.textContent).toBe('Admin');
        expect([...panel().querySelectorAll('.members-popover-initials')].map(initials => initials.textContent)).toEqual(['ZR', 'A', 'B', 'C', 'D', 'E']);
        expect(panel().querySelector('.members-popover-count')?.textContent).toBe('7 persone');
        expect(panel().querySelector('.member-sessions')?.textContent).toBe('0 sessioni');
    });
    it('shows loading and then an empty state', async () => {
        const pending = deferred<CineClubDashboard>();
        const dataSource = source(); vi.mocked(dataSource.getDashboard).mockReturnValue(pending.promise);
        await create(dataSource);
        expect(panel().querySelector('[role="status"]')?.textContent).toBe('Caricamento...');
        expect(panel().querySelector('.members-popover-body')?.getAttribute('aria-busy')).toBe('true');
        pending.resolve(dashboard()); await flushPromises();
        expect(panel().textContent).toContain('Nessun membro trovato.');
        expect(panel().querySelector('[role="status"]')).toBeNull();
    });
    it('offers a retry after a failed request', async () => {
        const dataSource = source(dashboard([member('Anna', 2)]));
        vi.mocked(dataSource.getDashboard).mockRejectedValueOnce(new Error('offline'));
        await create(dataSource);
        expect(panel().querySelector('[role="alert"]')?.textContent).toContain('Impossibile caricare i membri del club. Riprova.');
        panel().querySelector<HTMLButtonElement>('[role="alert"] button')!.click(); await flushPromises();
        expect(names()).toEqual(['Anna']);
        expect(dataSource.getDashboard).toHaveBeenCalledTimes(2);
    });
    it('ignores a stale source response and a response after disposal', async () => {
        const pending = deferred<CineClubDashboard>();
        const previous = source(); vi.mocked(previous.getDashboard).mockReturnValue(pending.promise);
        await create(previous);
        const current = source(dashboard([member('Current', 1)]));
        await wrapper!.setProps({ source: current }); await flushPromises();
        pending.resolve(dashboard([member('Stale', 100)])); await flushPromises();
        expect(names()).toEqual(['Current']);
        const late = deferred<CineClubDashboard>();
        vi.mocked(previous.getDashboard).mockReturnValue(late.promise);
        await wrapper!.setProps({ source: previous });
        const instance = wrapper!; instance.unmount(); wrapper = undefined;
        late.resolve(dashboard([member('Late', 1)])); await flushPromises();
        expect(document.querySelector('#cineclub-members-panel')).toBeNull();
        expect(instance.emitted('close')).toBeUndefined();
    });
    it('anchors a labelled non-modal dialog without locking or disabling the page', async () => {
        document.body.style.overflow = 'scroll';
        await create();
        expect(panel().parentElement).toBe(document.body);
        expect(panel().getAttribute('role')).toBe('dialog');
        expect(panel().hasAttribute('aria-modal')).toBe(false);
        expect(document.getElementById(panel().getAttribute('aria-labelledby')!)?.textContent).toBe('Membri del club');
        expect(document.activeElement).toBe(closeButton());
        expect(closeButton().getAttribute('aria-label')).toBe('Chiudi');
        expect(document.body.style.overflow).toBe('scroll');
        expect(anchor.inert).not.toBe(true);
        expect(panel().style.left).toBe('384px');
        expect(panel().style.top).toBe('152px');
    });
    it.each(['Escape', 'close button'])('closes once with %s and restores trigger focus', async method => {
        await create();
        if (method === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        else closeButton().click();
        closeButton().click();
        expect(wrapper!.emitted('close')).toHaveLength(1);
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(anchor);
    });
    it('keeps the invitation dialog inside and lets it consume Escape first', async () => {
        await create(source(), true);
        const invitation = panel().querySelector<HTMLButtonElement>('#cineclub-invite-button')!;
        invitation.click(); await flushPromises();
        expect(panel().querySelector('#cineclub-invite-panel')).not.toBeNull();
        expect(wrapper!.emitted('close')).toBeUndefined();
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await flushPromises();
        expect(panel().querySelector('#cineclub-invite-panel')).toBeNull();
        expect(document.activeElement).toBe(invitation);
        expect(wrapper!.emitted('close')).toBeUndefined();
        invitation.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(wrapper!.emitted('close')).toHaveLength(1);
    });
    it('opens the full directory without restoring trigger focus', async () => {
        await create(source(), true);
        panel().querySelector<HTMLButtonElement>('#cineclub-members-card')!.click();
        expect(wrapper!.emitted('viewAll')).toEqual([[]]);
        expect(wrapper!.emitted('close')).toBeUndefined();
        const directoryHeading = document.createElement('button'); document.body.append(directoryHeading); directoryHeading.focus();
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(directoryHeading);
    });
    it.each(['pointer', 'focus'])('ignores the trigger and closes on outside %s without stealing focus', async method => {
        await create();
        anchor.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(wrapper!.emitted('close')).toBeUndefined();
        const outside = document.createElement('button'); document.body.append(outside);
        if (method === 'pointer') outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        outside.focus();
        expect(wrapper!.emitted('close')).toHaveLength(1);
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(outside);
    });
    it('flips above and clamps in a narrow viewport; closes when its anchor disappears', async () => {
        vi.stubGlobal('innerWidth', 320);
        anchorRect = { ...anchorRect, left: 260, right: 304, top: 700, bottom: 744 };
        await create();
        expect(panel().style.left).toBe('12px');
        expect(panel().style.top).toBe('312px');
        expect(panel().style.maxHeight).toBe('680px');
        anchorRect = { ...anchorRect, top: -60, bottom: -16 };
        window.dispatchEvent(new Event('scroll'));
        expect(wrapper!.emitted('close')).toHaveLength(1);
    });
    it('disconnects observers and event listeners on unmount', async () => {
        const disconnect = vi.fn(); const observe = vi.fn();
        vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect = disconnect; });
        const removeDocument = vi.spyOn(document, 'removeEventListener');
        const removeWindow = vi.spyOn(window, 'removeEventListener');
        await create();
        expect(observe).toHaveBeenCalledTimes(2);
        const instance = wrapper!; instance.unmount(); wrapper = undefined;
        expect(disconnect).toHaveBeenCalledOnce();
        for (const event of ['keydown', 'pointerdown', 'focusin']) expect(removeDocument).toHaveBeenCalledWith(event, expect.any(Function));
        expect(removeWindow).toHaveBeenCalledWith('resize', expect.any(Function));
        expect(removeWindow).toHaveBeenCalledWith('scroll', expect.any(Function), true);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(instance.emitted('close')).toBeUndefined();
    });
});
