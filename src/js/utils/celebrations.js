/**
 * celebrations.js
 *  - Coriandoli su canvas per i traguardi dei film visti
 *  - Riempimento dello slider del voto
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

    // Usata da movie-actions.js quando un film visto raggiunge un traguardo.
    window.burstConfetti = burstConfetti;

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
        watchRatingSlider();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

export {};
