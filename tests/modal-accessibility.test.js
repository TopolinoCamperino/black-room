// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import {
    activateModalAccessibility,
    deactivateModalAccessibility,
    isTopModalAccessibility
} from '../src/js/utils/modal-accessibility.js';

describe('infrastruttura accessibile delle modali', () => {
    it('rende interattivo un dialogo già inert e ripristina lo stack alla chiusura', () => {
        document.body.innerHTML = '<main id="page"></main><section id="detail"><button id="open-next">Apri modulo</button></section><section id="watched"><input id="club"></section>';
        const detail = document.getElementById('detail');
        const watched = document.getElementById('watched');
        detail.inert = false;
        watched.inert = false;
        activateModalAccessibility(detail, '#open-next');
        expect(watched.inert).toBe(true);
        activateModalAccessibility(watched, '#club');
        expect(watched.inert).toBe(false);
        expect(detail.inert).toBe(true);
        expect(isTopModalAccessibility(watched)).toBe(true);
        expect(document.activeElement.id).toBe('club');
        deactivateModalAccessibility(watched);
        expect(watched.inert).toBe(true);
        expect(detail.inert).toBe(false);
        expect(isTopModalAccessibility(detail)).toBe(true);
        expect(document.activeElement.id).toBe('open-next');
        deactivateModalAccessibility(detail);
        expect(watched.inert).toBe(false);
    });

    it('lascia attiva la barra con il dettaglio e la disattiva durante un dialogo sovrapposto', () => {
        document.body.innerHTML = `
            <div id="app"><header><button id="search">Cerca</button></header><main><button>Home</button></main></div>
            <section id="detail"><div role="dialog" aria-modal="true"><button id="back">Indietro</button></div></section>
            <section id="confirm"><button>Conferma</button></section>
        `;
        const header = document.querySelector('header');
        const page = document.querySelector('main');
        const detail = document.querySelector('#detail');
        const confirm = document.querySelector('#confirm');
        const search = document.querySelector('#search');

        activateModalAccessibility(detail, '#back', { keepInteractive: header });
        expect(header.inert).toBe(false);
        expect(page.inert).toBe(true);
        expect(detail.querySelector('[role="dialog"]').getAttribute('aria-modal')).toBe('false');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        expect(document.activeElement).toBe(search);

        activateModalAccessibility(confirm);
        expect(document.querySelector('#app').inert).toBe(true);
        deactivateModalAccessibility(confirm);
        expect(header.inert).toBe(false);
        expect(page.inert).toBe(true);
        expect(document.activeElement).toBe(search);

        deactivateModalAccessibility(detail);
        expect(page.inert).toBeFalsy();
        expect(detail.querySelector('[role="dialog"]').getAttribute('aria-modal')).toBe('true');
    });

    it('sposta, intrappola e ripristina il focus', async () => {
        document.body.innerHTML = `
            <button id="opener">Apri</button>
            <div id="dialog" aria-hidden="true">
                <button id="first">Primo</button>
                <button id="last">Ultimo</button>
            </div>
        `;
        const opener = document.getElementById('opener');
        const modal = document.getElementById('dialog');
        const first = document.getElementById('first');
        const last = document.getElementById('last');
        opener.focus();

        activateModalAccessibility(modal, first);
        opener.focus();
        await new Promise(resolve => window.setTimeout(resolve, 100));
        expect(modal.getAttribute('aria-hidden')).toBe('false');
        expect(document.activeElement).toBe(first);

        opener.focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        expect(document.activeElement).toBe(first);

        last.focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        expect(document.activeElement).toBe(first);

        first.focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
        expect(document.activeElement).toBe(last);

        deactivateModalAccessibility(modal);
        expect(modal.getAttribute('aria-hidden')).toBe('true');
        expect(document.activeElement).toBe(opener);
    });

    it('ignora un pulsante di chiusura nascosto nel focus iniziale e nel trap', () => {
        document.body.innerHTML = `
            <button id="opener">Apri</button>
            <div id="dialog" aria-hidden="true">
                <button id="close" class="modal-close" style="display: none">Chiudi</button>
                <button id="visible">Continua</button>
            </div>
        `;
        const opener = document.getElementById('opener');
        const modal = document.getElementById('dialog');
        const close = document.getElementById('close');
        const visible = document.getElementById('visible');
        opener.focus();

        activateModalAccessibility(modal, close);
        expect(document.activeElement).toBe(visible);

        visible.focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        expect(document.activeElement).toBe(visible);
        deactivateModalAccessibility(modal);
    });
});
