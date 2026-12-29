// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationRuntimeMethods } from '../src/js/features/application-runtime.js';

beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="loading" class="loading" aria-hidden="true"></div>';
});

afterEach(() => vi.useRealTimers());

describe('feedback globale accessibile', () => {
    it('sincronizza visibilità e stato ARIA del caricamento', () => {
        applicationRuntimeMethods.showLoading(true);
        expect(document.getElementById('loading').classList).toContain('show');
        expect(document.getElementById('loading').getAttribute('aria-hidden')).toBe('false');

        applicationRuntimeMethods.showLoading(false);
        expect(document.getElementById('loading').classList).not.toContain('show');
        expect(document.getElementById('loading').getAttribute('aria-hidden')).toBe('true');
    });

    it('usa il design system e annuncia errori e avvisi', () => {
        const feature = { ...applicationRuntimeMethods };
        feature.showNotification('Operazione non riuscita', 'error');

        const toast = document.querySelector('.notification.error');
        expect(toast).not.toBeNull();
        expect(toast.getAttribute('role')).toBe('alert');
        expect(toast.getAttribute('style')).toBeNull();
        expect(toast.textContent).toContain('Operazione non riuscita');
    });
});
