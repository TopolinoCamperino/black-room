import '../js/app.js';
import { appDataLayer } from './data/app-data-layer';
import { mountAuthFeature } from './features/auth/mount-auth';
import { appFeatureLoader } from './features/lazy-features';
import { mountShellFeature, mountShellNavigation } from './features/shell/mount-shell';

window.appDataLayer = appDataLayer;
window.appFeatureLoader = appFeatureLoader;

function scheduleDecorativeFeatures(): void {
    const load = () => void Promise.allSettled([
        import('../js/utils/effects.js'),
        import('../js/utils/celebrations.js')
    ]);
    const requestIdle = window.requestIdleCallback?.bind(window);
    if (requestIdle) {
        requestIdle(load, { timeout: 1_000 });
    } else {
        globalThis.setTimeout(load, 200);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    mountShellFeature();
    mountAuthFeature();
    mountShellNavigation();
});

if (document.readyState === 'complete') {
    scheduleDecorativeFeatures();
} else {
    window.addEventListener('load', scheduleDecorativeFeatures, { once: true });
}
