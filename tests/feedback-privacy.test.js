// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedbackFeatureMethods } from '../src/js/features/feedback.js';

beforeEach(() => {
    document.body.innerHTML = `
        <button id="opener">Apri</button>
        <div id="bug-report-modal" class="modal" aria-hidden="true">
            <div class="modal-backdrop"></div>
            <div class="modal-content">
                <button class="modal-close"></button>
                <select id="report-type"><option value="bug">Bug</option></select>
                <textarea id="report-message"></textarea>
                <input id="report-include-identity" type="checkbox">
                <button id="bug-report-cancel"></button>
                <button id="bug-report-send"></button>
            </div>
        </div>
    `;
});

describe('privacy della segnalazione', () => {
    it('non legge dati dell’account senza consenso esplicito', () => {
        const isAuthenticated = vi.fn(() => true);
        window.authManager = {
            isUserAuthenticated: isAuthenticated,
            getDisplayName: vi.fn(() => 'Utente'),
            getUserEmail: vi.fn(() => 'utente@example.com')
        };

        expect(feedbackFeatureMethods.getUserInfo(false)).toEqual({ email: null, displayName: null });
        expect(isAuthenticated).not.toHaveBeenCalled();
        expect(feedbackFeatureMethods.getUserInfo(true)).toEqual({
            email: 'utente@example.com',
            displayName: 'Utente'
        });
    });

    it('ripristina focus e stato accessibile alla chiusura', async () => {
        const feature = { ...feedbackFeatureMethods };
        const opener = document.getElementById('opener');
        opener.focus();

        feature.showBugReportModal();
        await Promise.resolve();
        expect(document.getElementById('bug-report-modal').getAttribute('aria-hidden')).toBe('false');
        expect(document.activeElement).toBe(document.getElementById('report-type'));

        feature.hideBugReportModal();
        expect(document.getElementById('bug-report-modal').getAttribute('aria-hidden')).toBe('true');
        expect(document.activeElement).toBe(opener);
    });
});
