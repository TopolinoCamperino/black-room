/**
 * FuzzyText Component - Crea un effetto di testo sfocato animato
 */
export class FuzzyText {
    constructor(element, options = {}) {
        this.element = element;
        this.options = {
            baseIntensity: options.baseIntensity || 0.2,
            hoverIntensity: options.hoverIntensity || 0.8,
            enableHover: options.enableHover !== false,
            animationDuration: options.animationDuration || 2000,
            ...options
        };
        
        this.isHovered = false;
        this.animationId = null;
        this.startTime = null;
        
        this.init();
    }
    
    init() {
        if (!this.element) return;
        
        // Salva il testo originale
        this.originalText = this.element.textContent;
        
        // Applica stili base
        this.applyBaseStyles();
        
        // Setup event listeners se hover è abilitato
        if (this.options.enableHover) {
            this.setupHoverEvents();
        }
        
        // Avvia l'animazione continua
        this.startAnimation();
    }
    
    applyBaseStyles() {
        this.element.style.transition = 'all 0.3s ease';
        this.element.style.position = 'relative';
        this.element.style.display = 'inline-block';
    }
    
    setupHoverEvents() {
        this.element.addEventListener('mouseenter', () => {
            this.isHovered = true;
        });
        
        this.element.addEventListener('mouseleave', () => {
            this.isHovered = false;
        });
    }
    
    startAnimation() {
        const animate = (currentTime) => {
            if (!this.startTime) this.startTime = currentTime;
            
            const elapsed = currentTime - this.startTime;
            const progress = (elapsed % this.options.animationDuration) / this.options.animationDuration;
            
            // Calcola l'intensità corrente
            const baseIntensity = this.options.baseIntensity;
            const targetIntensity = this.isHovered ? this.options.hoverIntensity : baseIntensity;
            
            // Crea oscillazione sinusoidale più leggera
            const wave = Math.sin(progress * Math.PI * 2) * 0.1;
            const currentIntensity = targetIntensity + wave;
            
            this.applyFuzzyEffect(currentIntensity);
            
            this.animationId = requestAnimationFrame(animate);
        };
        
        this.animationId = requestAnimationFrame(animate);
    }
    
    applyFuzzyEffect(intensity) {
        const clampedIntensity = Math.max(0, Math.min(1, intensity));
        
        // Applica effetto blur più leggero
        const blurAmount = clampedIntensity * 1.5;
        this.element.style.filter = `blur(${blurAmount}px)`;
        
        // Applica effetto text-shadow per simulare fuzziness più leggero
        const shadowIntensity = clampedIntensity * 8;
        const shadows = [];
        
        // Crea multiple ombre per effetto fuzzy
        for (let i = 0; i < 5; i++) {
            const offset = (i + 1) * shadowIntensity * 0.1;
            const opacity = (1 - clampedIntensity) * 0.8;
            shadows.push(`${offset}px ${offset}px ${offset * 2}px rgba(var(--sand-rgb), ${opacity})`);
            shadows.push(`-${offset}px -${offset}px ${offset * 2}px rgba(var(--sand-ivory-rgb), ${opacity})`);
        }
        
        this.element.style.textShadow = shadows.join(', ');
        
        // Applica scaling molto leggero
        const scale = 1 + (clampedIntensity * 0.02);
        this.element.style.transform = `scale(${scale})`;
        
        // Applica effetto opacity più leggero
        const opacity = 1 - (clampedIntensity * 0.15);
        this.element.style.opacity = opacity;
    }
    
    setIntensity(intensity) {
        this.options.baseIntensity = intensity;
    }
    
    setHoverIntensity(intensity) {
        this.options.hoverIntensity = intensity;
    }
    
    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        
        // Ripristina stili originali
        this.element.style.filter = '';
        this.element.style.textShadow = '';
        this.element.style.transform = '';
        this.element.style.opacity = '';
        this.element.style.transition = '';
        
        // Rimuovi event listeners
        this.element.removeEventListener('mouseenter', this.handleMouseEnter);
        this.element.removeEventListener('mouseleave', this.handleMouseLeave);
    }
    
    // Metodi statici per facilità d'uso
    static create(selector, options = {}) {
        const element = typeof selector === 'string' ? document.querySelector(selector) : selector;
        if (!element) {
            console.warn('FuzzyText: Element not found');
            return null;
        }
        return new FuzzyText(element, options);
    }
    
    static createAll(selector, options = {}) {
        const elements = typeof selector === 'string' ? document.querySelectorAll(selector) : selector;
        return Array.from(elements).map(el => new FuzzyText(el, options));
    }
}

// Export default per compatibilità
export default FuzzyText;
