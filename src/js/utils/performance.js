/**
 * Lightweight hardware profiling and persistent performance mode.
 * Detection must never benchmark the renderer or start background loops.
 */

const MODE_STORAGE_KEY = 'black-room-performance-mode';
const VALID_MODES = new Set(['auto', 'full', 'lite']);

const fullSettings = () => ({
    animationLevel: 'full',
    imageQuality: 'high',
    concurrency: 6,
    cacheSize: 100,
    virtualScrolling: false,
    reducedMotion: false
});

const liteSettings = () => ({
    animationLevel: 'none',
    imageQuality: 'medium',
    concurrency: 2,
    cacheSize: 25,
    virtualScrolling: true,
    reducedMotion: true
});

export class PerformanceManager {
    constructor() {
        this.profile = null;
        this.mode = 'auto';
        this.effectiveMode = 'full';
        this.settings = fullSettings();
        this.initPromise = null;
    }

    init() {
        if (!this.initPromise) {
            this.initPromise = this.initialize().catch(error => {
                this.initPromise = null;
                throw error;
            });
        }
        return this.initPromise;
    }

    async initialize() {
        this.profile = await this.detectHardwareCapabilities();
        this.setMode(this.readPreferredMode(), { persist: false, notify: false });
        return this.profile;
    }

    async detectHardwareCapabilities() {
        return {
            memory: Number(navigator.deviceMemory) || null,
            cores: Number(navigator.hardwareConcurrency) || 2,
            connection: navigator.connection?.effectiveType || 'unknown',
            saveData: navigator.connection?.saveData === true,
            gpu: await this.detectGPUCapabilities()
        };
    }

    async detectGPUCapabilities() {
        try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
            if (!gl) return 'none';

            const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
            if (!debugInfo) return 'unknown';
            const renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)).toLowerCase();
            return renderer.includes('intel') ? 'integrated' : 'dedicated';
        } catch {
            return 'none';
        }
    }

    readPreferredMode() {
        try {
            const stored = localStorage.getItem(MODE_STORAGE_KEY);
            return VALID_MODES.has(stored) ? stored : 'auto';
        } catch {
            return 'auto';
        }
    }

    shouldEnableLowPerformanceMode() {
        const { memory, cores, gpu, connection, saveData } = this.profile || {};
        const integratedAndLimited = (
            gpu === 'integrated' &&
            cores <= 4 &&
            (memory === null || memory <= 8)
        );
        return (
            (memory !== null && memory <= 4) ||
            cores <= 2 ||
            gpu === 'none' ||
            integratedAndLimited ||
            saveData === true ||
            connection === 'slow-2g' ||
            connection === '2g'
        );
    }

    setMode(mode, { persist = true, notify = true } = {}) {
        const nextMode = VALID_MODES.has(mode) ? mode : 'auto';
        const lite = nextMode === 'lite' || (
            nextMode === 'auto' && this.shouldEnableLowPerformanceMode()
        );

        this.mode = nextMode;
        this.effectiveMode = lite ? 'lite' : 'full';
        this.settings = lite ? liteSettings() : fullSettings();

        const root = document.documentElement;
        root.classList.toggle('low-performance-mode', lite);
        root.dataset.performanceMode = this.effectiveMode;

        if (persist) {
            try {
                localStorage.setItem(MODE_STORAGE_KEY, nextMode);
            } catch {
                // La modalità corrente resta valida anche senza storage persistente.
            }
        }

        if (notify) {
            window.dispatchEvent(new CustomEvent('black-room-performance-mode-changed', {
                detail: { mode: nextMode, effectiveMode: this.effectiveMode }
            }));
        }
    }

    getMode() {
        return this.mode;
    }

    getSettings() {
        return this.settings;
    }

    isLowPerformance() {
        return this.effectiveMode === 'lite';
    }
}

export const performanceManager = new PerformanceManager();
