const modalStates = new WeakMap();
const modalStack = [];
const focusableSelector = [
    'button:not([disabled])',
    'a[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'summary',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

function focusableElements(modal) {
    return [...modal.querySelectorAll(focusableSelector)].filter(element => (
        isVisible(element) && element.getAttribute('tabindex') !== '-1'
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

export function activateModalAccessibility(modal, initialFocus = null, { keepInteractive = null } = {}) {
    if (!modal) return;
    const existing = modalStates.get(modal);
    if (existing) deactivateModalAccessibility(modal, { restoreFocus: false });

    const previousFocus = existing?.previousFocus || document.activeElement;
    const inertTargets = [];
    const activeBranch = [];
    const roots = keepInteractive ? [keepInteractive, modal] : [modal];
    const dialog = keepInteractive ? modal.querySelector('[aria-modal="true"]') : null;
    dialog?.setAttribute('aria-modal', 'false');
    function restrictOutside(parent) {
        for (const element of parent.children) {
            if (!(element instanceof HTMLElement)) continue;
            if (roots.some(root => element.contains(root))) {
                activeBranch.push({ element, inert: element.inert });
                element.inert = false;
                if (!roots.includes(element)) restrictOutside(element);
            } else {
                inertTargets.push({ element, inert: element.inert });
                element.inert = true;
            }
        }
    }
    restrictOutside(document.body);
    const onKeydown = (event) => {
        if (event.key !== 'Tab' || modalStack.at(-1) !== modal) return;
        const focusable = roots.flatMap(focusableElements);
        if (focusable.length === 0) {
            event.preventDefault();
            focusModalFallback(modal);
            return;
        }
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!roots.some(root => root.contains(document.activeElement))) {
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

    const focusTarget = (force = false) => {
        if (modalStack.at(-1) !== modal || (!force && keepInteractive?.contains(document.activeElement))) return;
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
    focusTarget(true);
    const focusFrame = typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(() => focusTarget())
        : undefined;
    const focusTimer = window.setTimeout(focusTarget, 80);
    modalStates.set(modal, { previousFocus, onKeydown, focusFrame, focusTimer, inertTargets, activeBranch, dialog });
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
    state?.dialog?.setAttribute('aria-modal', 'true');
    for (const { element, inert } of state?.inertTargets ?? []) element.inert = inert;
    for (const { element, inert } of state?.activeBranch ?? []) element.inert = inert;
    if (restoreFocus && state?.previousFocus?.isConnected) state.previousFocus.focus();
}

export function isTopModalAccessibility(modal) {
    return !!modal && modalStack.at(-1) === modal;
}
