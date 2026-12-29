/**
 * celebrations.js — WatchTracker Redesign
 * Layer giocoso ADDITIVO (zero modifiche alla logica esistente):
 *  - Confetti su canvas quando salvi un film visto e al reveal del film casuale
 *  - Conversione giocosa del tempo totale nelle statistiche ("≈ 4 giorni di fila")
 * Rispetta prefers-reduced-motion.
 */

'use strict';

(function () {
    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ==========================================================================
       CONFETTI — canvas fullscreen temporaneo, particelle con gravità
       ========================================================================== */

    function burstConfetti(originX, originY, count = 90) {
        if (REDUCED) return;

        const theme = getComputedStyle(document.documentElement);
        const palette = ['--sand', '--sand-soft', '--sand-dark', '--sand-ivory']
            .map(token => theme.getPropertyValue(token).trim() || '#C5AE89');

        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;';
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        document.body.appendChild(canvas);
        const ctx = canvas.getContext('2d');

        const particles = Array.from({ length: count }, () => {
            const angle = Math.random() * Math.PI * 2;
            const speed = 5 + Math.random() * 9;
            return {
                x: originX,
                y: originY,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 5,
                size: 4 + Math.random() * 6,
                color: palette[Math.floor(Math.random() * palette.length)],
                rotation: Math.random() * Math.PI * 2,
                vrot: (Math.random() - 0.5) * 0.25,
                shape: Math.random() > 0.5 ? 'rect' : 'circle',
                life: 1,
                decay: 0.008 + Math.random() * 0.008
            };
        });

        let raf;
        const tick = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            let alive = false;

            for (const p of particles) {
                if (p.life <= 0) continue;
                alive = true;
                p.vy += 0.28;                    // gravità
                p.vx *= 0.985;                   // attrito
                p.x += p.vx;
                p.y += p.vy;
                p.rotation += p.vrot;
                p.life -= p.decay;

                ctx.save();
                ctx.globalAlpha = Math.max(p.life, 0);
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rotation);
                ctx.fillStyle = p.color;
                if (p.shape === 'rect') {
                    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                } else {
                    ctx.beginPath();
                    ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            if (alive) {
                raf = requestAnimationFrame(tick);
            } else {
                cancelAnimationFrame(raf);
                canvas.remove();
            }
        };
        tick();
    }

    // Espone per riuso futuro
    window.burstConfetti = burstConfetti;

    function burstAtElement(el) {
        const rect = el.getBoundingClientRect();
        burstConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    /* ==========================================================================
       TRIGGER 1 — salvataggio "film visto" (form → chiusura modale = successo)
       ========================================================================== */

    function watchWatchedForm() {
        const modal = document.getElementById('watched-form-modal');
        if (!modal) return;

        let saveClicked = false;

        document.addEventListener('click', (e) => {
            if (e.target.closest('#watched-form-save')) saveClicked = true;
        }, true);

        new MutationObserver(() => {
            if (saveClicked && !modal.classList.contains('show') && !modal.classList.contains('active')) {
                saveClicked = false;
                burstConfetti(window.innerWidth / 2, window.innerHeight * 0.35, 110);
            }
        }).observe(modal, { attributes: true, attributeFilter: ['class'] });
    }

    /* ==========================================================================
       STATISTICHE GIOCose — "96h 30m" → "≈ 4 giorni di fila al cinema!"
       ========================================================================== */

    function playfulRuntime(text) {
        const match = text.match(/(\d+)\s*h(?:\s*(\d+)\s*m)?/i);
        if (!match) return null;
        const hours = parseInt(match[1], 10) + (parseInt(match[2] || '0', 10) / 60);
        if (hours < 24) {
            if (hours >= 3) return `≈ ${Math.round(hours / 2)} film da 2 ore!`;
            return null;
        }
        const days = hours / 24;
        if (days < 7) return `≈ ${days.toFixed(1).replace('.0', '')} giorni di fila al cinema!`;
        if (days < 30) return `≈ ${(days / 7).toFixed(1).replace('.0', '')} settimane no-stop!`;
        return `≈ ${(days / 30.4).toFixed(1).replace('.0', '')} mesi di visione continua!`;
    }

    function enhanceRuntimeStat() {
        const runtimeEl = document.getElementById('total-runtime');
        if (!runtimeEl) return;

        const apply = () => {
            const info = runtimeEl.closest('.stat-info');
            if (!info) return;
            let fun = info.querySelector('.stat-fun');
            const text = playfulRuntime(runtimeEl.textContent.trim());
            if (!text) { fun?.remove(); return; }
            if (!fun) {
                fun = document.createElement('span');
                fun.className = 'stat-fun';
                info.appendChild(fun);
            }
            fun.textContent = text;
        };

        new MutationObserver(apply).observe(runtimeEl, { childList: true, characterData: true, subtree: true });
        apply();
    }

    /* ==========================================================================
       SLIDER VOTO — fill gradiente che segue il valore
       ========================================================================== */

    function watchRatingSlider() {
        document.addEventListener('input', (e) => {
            if (e.target.id !== 'movie-rating') return;
            const range = e.target;
            const pct = (range.value / range.max) * 100;
            range.style.setProperty('--fill', pct + '%');
        }, true);
    }

    /* ==========================================================================
       INIT
       ========================================================================== */

    function init() {
        watchWatchedForm();
        enhanceRuntimeStat();
        watchRatingSlider();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

export {};
