const modalStates = new WeakMap();
const modalStack = [];
const focusableSelector = [
    'button:not([disabled])',
    'a[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

function focusableElements(modal) {
    return [...modal.querySelectorAll(focusableSelector)].filter(element => (
        isVisible(element) && element.getAttribute('aria-hidden') !== 'true'
    ));
}

function isVisible(element) {
    if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false;
    for (let current = element; current; current = current.parentElement) {
        const styles = window.getComputedStyle(current);
        if (styles.display === 'none' || styles.visibility === 'hidden' || styles.visibility === 'collapse') {
            return false;
        }
    }
    return true;
}

function focusModalFallback(modal) {
    if (!modal.hasAttribute('tabindex')) modal.setAttribute('tabindex', '-1');
    modal.focus();
}

export function activateModalAccessibility(modal, initialFocus = null) {
    if (!modal) return;
    const existing = modalStates.get(modal);
    if (existing) deactivateModalAccessibility(modal, { restoreFocus: false });

    const previousFocus = existing?.previousFocus || document.activeElement;
    const inertTargets = [];
    const activeBranch = [];
    for (let element = modal; element && element !== document.body; element = element.parentElement) {
        activeBranch.push({ element, inert: element.inert });
        element.inert = false;
    }
    const onKeydown = (event) => {
        if (event.key !== 'Tab' || modalStack.at(-1) !== modal) return;
        const focusable = focusableElements(modal);
        if (focusable.length === 0) {
            event.preventDefault();
            focusModalFallback(modal);
            return;
        }
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!modal.contains(document.activeElement)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };

    for (let branch = modal; branch?.parentElement && branch.parentElement !== document.body; branch = branch.parentElement) {
        for (const sibling of branch.parentElement.children) {
            if (sibling === branch || !(sibling instanceof HTMLElement)) continue;
            inertTargets.push({ element: sibling, inert: sibling.inert });
            sibling.inert = true;
        }
    }
    for (const sibling of document.body.children) {
        if (sibling === modal || sibling.contains(modal) || !(sibling instanceof HTMLElement)) continue;
        inertTargets.push({ element: sibling, inert: sibling.inert });
        sibling.inert = true;
    }

    const focusTarget = () => {
        if (modalStack.at(-1) !== modal) return;
        const target = typeof initialFocus === 'string'
            ? modal.querySelector(initialFocus)
            : initialFocus;
        const visibleTarget = target && modal.contains(target) && isVisible(target)
            ? target
            : focusableElements(modal)[0];
        if (visibleTarget) visibleTarget.focus();
        else focusModalFallback(modal);
    };
    modalStack.push(modal);
    modal.setAttribute('aria-hidden', 'false');
    document.addEventListener('keydown', onKeydown);
    focusTarget();
    const focusFrame = typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(focusTarget)
        : undefined;
    const focusTimer = window.setTimeout(focusTarget, 80);
    modalStates.set(modal, { previousFocus, onKeydown, focusFrame, focusTimer, inertTargets, activeBranch });
}

export function deactivateModalAccessibility(modal, { restoreFocus = true } = {}) {
    if (!modal) return;
    const state = modalStates.get(modal);
    if (state) document.removeEventListener('keydown', state.onKeydown);
    if (state?.focusFrame !== undefined && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(state.focusFrame);
    }
    if (state?.focusTimer !== undefined) window.clearTimeout(state.focusTimer);
    modalStates.delete(modal);
    const index = modalStack.lastIndexOf(modal);
    if (index >= 0) modalStack.splice(index, 1);
    modal.setAttribute('aria-hidden', 'true');
    for (const { element, inert } of state?.inertTargets ?? []) element.inert = inert;
    for (const { element, inert } of state?.activeBranch ?? []) element.inert = inert;
    if (restoreFocus && state?.previousFocus?.isConnected) state.previousFocus.focus();
}

export function isTopModalAccessibility(modal) {
    return !!modal && modalStack.at(-1) === modal;
}
