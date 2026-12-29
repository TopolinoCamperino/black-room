// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('inizializzazione effetti in modalità Lite', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.useFakeTimers();
        document.documentElement.classList.add('low-performance-mode');
        document.body.innerHTML = '<header id="shell-header-vue-root"></header><main class="page-content"></main>';
        window.matchMedia = vi.fn(query => ({ matches: query === '(min-width: 768px)' }));
    });

    afterEach(() => {
        vi.useRealTimers();
        document.documentElement.classList.remove('low-performance-mode');
        delete window._wfx;
    });

    it('non costruisce observer, tilt o particelle durante il bootstrap', async () => {
        const observe = vi.fn();
        const disconnect = vi.fn();
        const mutationObserver = vi.fn(function () {
            this.observe = observe;
            this.disconnect = disconnect;
        });
        const intersectionObserver = vi.fn(function () {
            this.observe = observe;
            this.unobserve = vi.fn();
            this.disconnect = disconnect;
        });
        vi.stubGlobal('MutationObserver', mutationObserver);
        vi.stubGlobal('IntersectionObserver', intersectionObserver);

        await import('../src/js/utils/effects.js');
        await vi.runAllTimersAsync();

        expect(mutationObserver).not.toHaveBeenCalled();
        expect(intersectionObserver).not.toHaveBeenCalled();
        expect(document.querySelector('.aurora-orb')).toBeNull();
        expect(document.getElementById('sidebar-particle-canvas')).toBeNull();
    });
});
