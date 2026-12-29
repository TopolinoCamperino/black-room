// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { PerformanceManager } from '../src/js/utils/performance.js';

afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('low-performance-mode');
    delete document.documentElement.dataset.performanceMode;
});

describe('modalità prestazioni', () => {
    it('inizializza il rilevamento hardware una sola volta', async () => {
        const manager = new PerformanceManager();
        manager.detectHardwareCapabilities = vi.fn().mockResolvedValue({
            memory: 8,
            cores: 8,
            connection: '4g',
            gpu: 'dedicated'
        });

        await Promise.all([manager.init(), manager.init(), manager.init()]);

        expect(manager.detectHardwareCapabilities).toHaveBeenCalledTimes(1);
        expect(manager.isLowPerformance()).toBe(false);
    });

    it('rende persistente la modalità Lite senza eseguire benchmark', () => {
        const manager = new PerformanceManager();
        manager.profile = { memory: 8, cores: 8, connection: '4g', gpu: 'dedicated' };

        manager.setMode('lite');

        expect(manager.getMode()).toBe('lite');
        expect(manager.isLowPerformance()).toBe(true);
        expect(manager.getSettings().animationLevel).toBe('none');
        expect(document.documentElement.classList.contains('low-performance-mode')).toBe(true);
        expect(localStorage.getItem('black-room-performance-mode')).toBe('lite');
        expect(manager.runPerformanceBenchmark).toBeUndefined();
    });

    it('riconosce automaticamente hardware datato senza benchmark sintetici', () => {
        const manager = new PerformanceManager();
        manager.profile = {
            memory: 4,
            cores: 4,
            connection: '4g',
            saveData: false,
            gpu: 'integrated'
        };

        manager.setMode('auto', { persist: false });

        expect(manager.isLowPerformance()).toBe(true);
        expect(document.documentElement.dataset.performanceMode).toBe('lite');
    });
});
