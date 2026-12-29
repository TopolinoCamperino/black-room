/**
 * BlurTextAnimation — animazione blur-in per testo, carattere per carattere
 * Ispirata a: https://21st.dev/community/components/Kain0127/blur-text-animation/default
 * Implementazione Vanilla JS (no React, no Framer Motion)
 */
export class BlurTextAnimation {
    constructor(element, options = {}) {
        this.element = element;
        this.options = {
            stepDelay:    options.stepDelay    ?? 75,   // ms tra un char e il successivo
            duration:     options.duration     ?? 700,  // durata animazione per char
            pauseTime:    options.pauseTime    ?? 4000, // ms di pausa prima del loop
            initialDelay: options.initialDelay ?? 200,  // ms di attesa iniziale
            loop:         options.loop !== false,
        };
        this.originalText = element.textContent;
        this.spans = [];
        this.running = false;
        this.loopTimer = null;
    }

    init() {
        const text = this.originalText;
        this.element.textContent = '';
        this.element.style.display = 'inline-block';

        this.spans = [...text].map(char => {
            const span = document.createElement('span');
            span.textContent = char;
            span.style.cssText = [
                'display: inline-block',
                'opacity: 0',
                'filter: blur(14px)',
                'transform: translateY(18px)',
                'will-change: opacity, filter, transform',
            ].join('; ');
            this.element.appendChild(span);
            return span;
        });

        this.running = true;
        this._play();
    }

    _play() {
        const { stepDelay, duration, initialDelay } = this.options;

        // Reset istantaneo di tutti i char
        this.spans.forEach(span => {
            span.style.transition = 'none';
            span.style.opacity    = '0';
            span.style.filter     = 'blur(14px)';
            span.style.transform  = 'translateY(18px)';
        });

        // Forza reflow affinché il reset venga applicato prima delle transizioni
        void this.element.offsetWidth;

        // Anima ogni char con ritardo incrementale
        this.spans.forEach((span, i) => {
            const delay = initialDelay + i * stepDelay;
            setTimeout(() => {
                if (!this.running) return;
                const ease = `${duration}ms cubic-bezier(0.25, 0.46, 0.45, 0.94)`;
                span.style.transition = `opacity ${ease}, filter ${ease}, transform ${ease}`;
                span.style.opacity    = '1';
                span.style.filter     = 'blur(0px)';
                span.style.transform  = 'translateY(0px)';
            }, delay);
        });

        // Loop: aspetta che tutto finisca + pausa, poi ricomincia
        if (this.options.loop) {
            const totalTime = initialDelay
                + (this.spans.length - 1) * stepDelay
                + duration
                + this.options.pauseTime;
            this.loopTimer = setTimeout(() => {
                if (this.running) this._play();
            }, totalTime);
        }
    }

    destroy() {
        this.running = false;
        if (this.loopTimer) {
            clearTimeout(this.loopTimer);
            this.loopTimer = null;
        }
        // Ripristina testo originale e rimuove stili inline
        if (this.element) {
            this.element.textContent = this.originalText;
            this.element.style.display = '';
        }
    }
}
