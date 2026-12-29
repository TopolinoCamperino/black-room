/**
 * effects.js — WatchTracker Enhancement Layer v2
 * Regola d'oro: solo transform e opacity nelle animazioni.
 * Lerping per moto organico. Nessun JS che anima background/filter/box-shadow.
 */

'use strict';

const isMobile = () => window.innerWidth < 768;
const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefersReducedEffects = () =>
  prefersReducedMotion() || document.documentElement.classList.contains('low-performance-mode');

/* ═══════════════════════════════════════════════════════════
   1. AURORA — Orbe fisici iniettati nel body
      Mossi SOLO via transform (GPU). Blur statico.
   ═══════════════════════════════════════════════════════════ */

function injectAuroraOrbs() {
  if (prefersReducedEffects()) return;

  // Evita duplicati
  if (document.querySelector('.aurora-orb')) return;

  const orbs = [
    { cls: 'aurora-orb aurora-orb-1' },
    { cls: 'aurora-orb aurora-orb-2' },
    { cls: 'aurora-orb aurora-orb-3' },
  ];

  orbs.forEach(({ cls }) => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  });
}

/* ═══════════════════════════════════════════════════════════
   1b. COLOR BREATH — Layer di gradiente sovrapposti che respirano
       Zero JS per frame: opacity animata solo via CSS @keyframes.
       Ogni layer è un orbe colorato fisso; l'interazione crea
       l'illusione di un background che cambia colore lentamente.
   ═══════════════════════════════════════════════════════════ */

function injectBreathLayers() {
  if (prefersReducedEffects()) return;
  if (document.querySelector('.breath-layer')) return;

  for (let i = 1; i <= 5; i++) {
    const el = document.createElement('div');
    el.className = `breath-layer breath-layer-${i}`;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
}

/* ═══════════════════════════════════════════════════════════
   2. CARD TILT — Lerp per moto organico e fluido
      Nessuna transition CSS sul transform mentre il JS è attivo.
      Il lerp crea la fluidità in modo nativo.
   ═══════════════════════════════════════════════════════════ */

class TiltManager {
  constructor(root = document) {
    this.root = root;
    this.card = null;
    this.transformEl = null;
    this.raf = null;
    this.scrollTimer = null;
    this.scrolling = false;
    this.active = false;
    this.currentX = 0;
    this.currentY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.lerp = 0.14;
    this.selector = '.movie-card, .director-card';

    this._tick = this._tick.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerOut = this._onPointerOut.bind(this);
    this._onScroll = this._onScroll.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);

    if (!prefersReducedEffects() && !isMobile()) this._init();
  }

  _init() {
    // Un solo set di listener e un solo RAF per tutte le card, anche quelle
    // aggiunte successivamente. Evita centinaia di handler e layer persistenti.
    this.root.addEventListener('pointermove', this._onPointerMove, { passive: true });
    this.root.addEventListener('pointerout', this._onPointerOut, { passive: true });
    window.addEventListener('scroll', this._onScroll, { passive: true, capture: true });
    window.addEventListener('blur', this._onVisibilityChange);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _findCard(target) {
    return target instanceof Element ? target.closest(this.selector) : null;
  }

  _activate(card) {
    if (!card || card === this.card) return;
    this._resetImmediately();

    const transformEl = card.matches('.movie-card')
      ? card.querySelector('.movie-poster-visual')
      : card;
    if (!transformEl) return;

    this.card = card;
    this.transformEl = transformEl;
    this.active = true;
    card.classList.add('card-tilting');
    transformEl.style.transition = 'none';
  }

  _onPointerMove(event) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    if (this.scrolling) return;

    const card = this._findCard(event.target);
    if (!card) {
      this._beginReset();
      return;
    }

    this._activate(card);
    if (!this.card) return;

    const rect = this.card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    const maxRotation = 5;
    this.targetX = -ny * maxRotation;
    this.targetY = nx * maxRotation;
    this._requestTick();
  }

  _onPointerOut(event) {
    if (!this.card) return;
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && this.card.contains(nextTarget)) return;
    if (this._findCard(nextTarget) === this.card) return;
    this._beginReset();
  }

  _onScroll() {
    this.scrolling = true;
    this._resetImmediately();
    clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      this.scrolling = false;
    }, 140);
  }

  _onVisibilityChange() {
    if (document.hidden || !document.hasFocus()) this._resetImmediately();
  }

  _beginReset() {
    if (!this.card) return;
    this.active = false;
    this.targetX = 0;
    this.targetY = 0;
    this._requestTick();
  }

  _requestTick() {
    if (!this.raf) this.raf = requestAnimationFrame(this._tick);
  }

  _tick() {
    this.raf = null;
    if (!this.card || !this.transformEl) return;

    const targetX = this.active ? this.targetX : 0;
    const targetY = this.active ? this.targetY : 0;
    this.currentX += (targetX - this.currentX) * this.lerp;
    this.currentY += (targetY - this.currentY) * this.lerp;

    const settled = Math.abs(targetX - this.currentX) < 0.01 &&
      Math.abs(targetY - this.currentY) < 0.01;

    if (!this.active && settled) {
      this._resetImmediately();
      return;
    }

    this.transformEl.style.transform =
      `perspective(900px) rotateX(${this.currentX.toFixed(3)}deg) rotateY(${this.currentY.toFixed(3)}deg)`;

    if (!settled) this._requestTick();
  }

  _resetImmediately() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    if (this.transformEl) {
      this.transformEl.style.transform = '';
      this.transformEl.style.transition = '';
    }
    if (this.card) this.card.classList.remove('card-tilting');
    this.card = null;
    this.transformEl = null;
    this.active = false;
    this.currentX = 0;
    this.currentY = 0;
    this.targetX = 0;
    this.targetY = 0;
  }

  destroy() {
    this._resetImmediately();
    clearTimeout(this.scrollTimer);
    this.root.removeEventListener('pointermove', this._onPointerMove);
    this.root.removeEventListener('pointerout', this._onPointerOut);
    window.removeEventListener('scroll', this._onScroll, true);
    window.removeEventListener('blur', this._onVisibilityChange);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }
}

/* ═══════════════════════════════════════════════════════════
   3. SCROLL REVEAL — IntersectionObserver ottimizzato
      Usa stagger con delay progressivo invece di setTimeout multipli
   ═══════════════════════════════════════════════════════════ */

class ScrollReveal {
  constructor() {
    if (prefersReducedEffects()) return;

    this.observer = new IntersectionObserver(
      this._onIntersect.bind(this),
      { threshold: 0.06, rootMargin: '0px 0px -20px 0px' }
    );
  }

  observe(el) {
    if (!this.observer) {
      // Riduzione movimento: mostra subito
      el.classList.add('card-visible');
      return;
    }
    if (el.classList.contains('card-visible')) return;
    el.classList.add('card-hidden');
    this.observer.observe(el);
  }

  _onIntersect(entries) {
    // Raggruppa per batch e assegna delay progressivo
    const visible = entries.filter(e => e.isIntersecting);

    visible.forEach((entry, i) => {
      const el = entry.target;
      // Max 6 elementi con stagger, il resto senza delay
      const delay = Math.min(i, 6) * 50;

      setTimeout(() => {
        el.classList.remove('card-hidden');
        el.classList.add('card-visible');
      }, delay);

      this.observer.unobserve(el);
    });
  }

  destroy() {
    this.observer?.disconnect();
    document.querySelectorAll('.card-hidden').forEach(card => {
      card.classList.remove('card-hidden');
      card.classList.add('card-visible');
    });
  }
}

/* ═══════════════════════════════════════════════════════════
   4. STAT COUNTER — Count-up fluido con easing
   ═══════════════════════════════════════════════════════════ */

function animateCounter(el) {
  if (prefersReducedEffects()) return;

  const original = el.textContent.trim();
  // Estrae numero (gestisce: "142h", "1.240", "8.5", "0")
  const match = original.match(/([\d.,]+)/);
  if (!match) return;

  const numStr = match[1].replace(/\./g, '').replace(',', '.');
  const target = parseFloat(numStr);
  if (isNaN(target) || target === 0) return;

  // Determina formato
  const prefix = original.substring(0, original.indexOf(match[1]));
  const suffix = original.substring(original.indexOf(match[1]) + match[1].length);
  const isFloat = match[1].includes(',') || (match[1].includes('.') && !match[1].replace('.','').includes(','));
  const isThousands = target > 999;

  const DURATION = 1100;
  const startTime = performance.now();

  el.classList.add('counting');

  // Easing quadratico out
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

  function frame(now) {
    const t = Math.min((now - startTime) / DURATION, 1);
    const value = target * easeOutQuad(t);

    if (isFloat) {
      el.textContent = prefix + value.toFixed(1) + suffix;
    } else if (isThousands) {
      el.textContent = prefix + Math.round(value).toLocaleString('it-IT') + suffix;
    } else {
      el.textContent = prefix + Math.round(value) + suffix;
    }

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      el.textContent = original;
      el.classList.remove('counting');
      el.classList.add('count-done');
      setTimeout(() => el.classList.remove('count-done'), 400);
    }
  }

  requestAnimationFrame(frame);
}

/* ═══════════════════════════════════════════════════════════
   5. BUTTON RIPPLE — Posizione dal click
   ═══════════════════════════════════════════════════════════ */

function attachRipple(btn) {
  if (btn._rippleAttached) return;
  btn._rippleAttached = true;

  btn.addEventListener('click', function(e) {
    // Rimuove la classe per resettare l'animazione
    this.classList.remove('ripple-active');
    void this.offsetWidth; // force reflow

    this.classList.add('ripple-active');

    this.addEventListener('animationend', () => {
      this.classList.remove('ripple-active');
    }, { once: true });
  });
}

function initRipples() {
  const sel = [
    '.btn-primary', '.btn-save', '.auth-submit-btn',
    '#bug-report-send', '#send-friend-request',
    '#confirmation-confirm', '#watched-form-save',
  ].join(',');

  document.querySelectorAll(sel).forEach(attachRipple);
}

/* ═══════════════════════════════════════════════════════════
   5b. Pulviscolo della barra superiore
   ═══════════════════════════════════════════════════════════ */

const dustPointerRadius = 108;
const dustEdge = 12;

class HeaderParticles {
  constructor(header) {
    this.header = header;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.parts = [];
    this.width = 0;
    this.height = 0;
    this.pixelRatio = 1;
    this.pointer = null;
    this.airflow = null;
    this.raf = null;
    this.lastFrame = null;
    this.time = 0;
    if (!this.ctx) return;

    const theme = getComputedStyle(document.documentElement);
    this.grainColor = `rgb(${theme.getPropertyValue('--sand-ivory-rgb').trim() || '244, 238, 228'})`;
    this.canvas.id = 'sidebar-particle-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    header.prepend(this.canvas);

    this.tick = this.tick.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.clearPointer = this.clearPointer.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
    header.addEventListener('pointermove', this.onPointerMove, { passive: true });
    header.addEventListener('pointerleave', this.clearPointer);
    header.addEventListener('pointercancel', this.clearPointer);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(header);
    this.resize();
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.header;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    if (width === this.width && height === this.height && pixelRatio === this.pixelRatio) return;
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
    if (!width || !height) {
      this.pause();
      return;
    }
    this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    this.ctx.fillStyle = this.grainColor;
    const count = Math.min(1900, Math.max(700, Math.round(width * height / 50)));
    this.parts = Array.from({ length: count }, () => {
      const depth = Math.random() ** 1.7;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.15 + depth * 0.58,
        speed: 1.9 + depth * 4.8,
        drift: (4.4 + depth * 8.9) * (Math.random() > 0.42 ? 1 : -1),
        opacity: 0.11 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        turnRate: 0.38 + Math.random() * 0.68,
        velocityX: 0,
        velocityY: 0
      };
    });
    this.schedule();
  }

  onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    const bounds = this.header.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    // Anche i menu aperti sotto l'header possono propagare eventi fino al contenitore.
    if (x < 0 || x > this.width || y < 0 || y > this.height) {
      this.clearPointer();
      return;
    }
    this.pointer = { x, y };
    this.airflow ??= { x, y };
  }

  clearPointer() {
    this.pointer = null;
    this.airflow = null;
  }

  tick(now) {
    this.raf = null;
    const interval = this.pointer ? 1000 / 60 : 1000 / 30;
    const elapsed = this.lastFrame === null ? interval : now - this.lastFrame;
    if (elapsed >= interval - 1) {
      this.lastFrame = now;
      this.draw(Math.min(elapsed / 1000, 0.05));
    }
    this.schedule();
  }

  draw(delta) {
    const { ctx, width, height, parts, pointer } = this;
    let cursorVX = 0;
    let cursorVY = 0;
    if (pointer) {
      const response = (1 - Math.exp(-delta * 16)) / delta;
      cursorVX = Math.max(-400, Math.min(400, (pointer.x - this.airflow.x) * response));
      cursorVY = Math.max(-220, Math.min(220, (pointer.y - this.airflow.y) * response));
      this.airflow.x += cursorVX * delta;
      this.airflow.y += cursorVY * delta;
    }
    const gust = Math.min(1, Math.hypot(cursorVX, cursorVY) / 120);
    const damping = Math.exp(-delta * 1.65);
    this.time += delta;
    ctx.clearRect(0, 0, width, height);

    for (const particle of parts) {
      particle.phase += particle.turnRate * delta;
      const sway = Math.sin(particle.phase);
      if (gust > 0.01) {
        const dx = particle.x - this.airflow.x;
        const dy = particle.y - this.airflow.y;
        const distance = Math.hypot(dx, dy * 1.25);
        const influence = gust * Math.max(0, 1 - distance / dustPointerRadius) ** 2;
        const direction = Math.max(16, distance);
        particle.velocityX += influence * (cursorVX * 2.2 + 185 * dx / direction) * delta;
        particle.velocityY += influence * (cursorVY * 1.4 + 165 * dy / direction) * delta;
      }
      particle.velocityX *= damping;
      particle.velocityY *= damping;
      particle.x += (particle.drift + sway * 2.2 + particle.velocityX) * delta;
      particle.y += (-particle.speed + particle.velocityY) * delta;
      if (particle.x < -dustEdge) particle.x = width + dustEdge;
      if (particle.x > width + dustEdge) particle.x = -dustEdge;
      if (particle.y < -dustEdge) particle.y = height + dustEdge;
      if (particle.y > height + dustEdge) particle.y = -dustEdge;

      const { x, y } = particle;
      const edgeFade = Math.max(0, Math.min(1, x / 18, (width - x) / 18, y / 8, (height - y) / 8));
      const density = 0.62
        + 0.07 * Math.sin(x / width * 15 + y / height * 3 + this.time * 0.22)
        + 0.04 * Math.sin(x / width * 29 - y / height * 5 - this.time * 0.32);
      const opacity = edgeFade * particle.opacity * density * (0.8 + sway * 0.2);
      if (opacity < 0.025) continue;

      ctx.globalAlpha = opacity;
      const radius = particle.radius;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.globalAlpha = 1;
  }

  schedule() {
    if (this.raf === null && this.width && this.height && !document.hidden) {
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  pause() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.lastFrame = null;
    this.clearPointer();
  }

  onVisibilityChange() {
    if (document.hidden) this.pause();
    else this.schedule();
  }

  destroy() {
    if (!this.ctx) return;
    this.pause();
    this.resizeObserver?.disconnect();
    this.header.removeEventListener('pointermove', this.onPointerMove);
    this.header.removeEventListener('pointerleave', this.clearPointer);
    this.header.removeEventListener('pointercancel', this.clearPointer);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.remove();
  }
}

/* ═══════════════════════════════════════════════════════════
   6. MUTATION OBSERVER — Nuove card aggiunte al DOM
   ═══════════════════════════════════════════════════════════ */

let scrollReveal = null;
let tiltManager = null;
let headerParticles = null;
let mutationObserver = null;
let statsObserver = null;

function processCards(root) {
  const selector = '.movie-card, .director-card';
  const cards = root.matches && root.matches(selector)
    ? [root]
    : [...(root.querySelectorAll ? root.querySelectorAll(selector) : [])];

  cards.forEach(card => {
    // Reveal
    scrollReveal?.observe(card);
  });

  initRipples();
}

function initMutationObserver() {
  if (mutationObserver || prefersReducedEffects()) return;
  mutationObserver = new MutationObserver(mutations => {
    mutations.forEach(mut => {
      mut.addedNodes.forEach(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        processCards(node);
      });
    });
  });

  // Container statici
  const containers = [
    '#recent-movies', '#trending-movies', '#upcoming-movies', '#top-directors',
    '#watchlist-movies', '#watched-movies',
    '#friend-watchlist-movies', '#friend-watched-movies',
  ];

  containers.forEach(sel => {
    const el = document.querySelector(sel);
    if (el) mutationObserver.observe(el, { childList: true });
  });

  // Page content per nuovi grid
  const pc = document.querySelector('.page-content');
  if (pc) mutationObserver.observe(pc, { childList: true, subtree: true });

  for (const id of ['movie-modal', 'director-modal']) {
    const modal = document.getElementById(id);
    if (modal) mutationObserver.observe(modal, { childList: true, subtree: true });
  }
}

/* ═══════════════════════════════════════════════════════════
   7. STATS COUNTER OBSERVER
   ═══════════════════════════════════════════════════════════ */

function initStatsObserver() {
  if (statsObserver || prefersReducedEffects()) return;

  const statsPage = document.getElementById('stats-page');
  if (!statsPage) return;

  let triggered = false;

  statsObserver = new MutationObserver(() => {
    const isVisible =
      statsPage.classList.contains('active') ||
      (statsPage.style.display !== 'none' && statsPage.style.display !== '');

    if (isVisible && !triggered) {
      triggered = true;
      setTimeout(() => {
        statsPage.querySelectorAll('.stat-number').forEach(el => {
          const val = el.textContent.trim();
          if (val && val !== '0' && val !== '0h') {
            animateCounter(el);
          }
        });
      }, 250);
    } else if (!isVisible) {
      triggered = false; // permette ri-animazione se si torna alla pagina
    }
  });

  statsObserver.observe(statsPage, { attributes: true, attributeFilter: ['class', 'style'] });
}

/* ═══════════════════════════════════════════════════════════
   8. INIT
   ═══════════════════════════════════════════════════════════ */

let initialized = false;

function removeAmbientLayers() {
  document.querySelectorAll('.aurora-orb, .breath-layer').forEach(element => element.remove());
}

const desktopHeader = window.matchMedia('(min-width: 768px)');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

function synchronizeHeaderParticles() {
  if (!initialized) return;
  if (prefersReducedEffects() || !desktopHeader.matches) {
    headerParticles?.destroy();
    headerParticles = null;
    return;
  }
  const header = document.getElementById('shell-header-vue-root');
  if (header && !headerParticles) headerParticles = new HeaderParticles(header);
}

function synchronizePerformanceMode() {
  if (!initialized) return;
  synchronizeHeaderParticles();

  tiltManager?.destroy();
  tiltManager = null;
  scrollReveal?.destroy();
  scrollReveal = null;

  if (prefersReducedEffects()) {
    removeAmbientLayers();
    mutationObserver?.disconnect();
    mutationObserver = null;
    statsObserver?.disconnect();
    statsObserver = null;
  } else {
    scrollReveal = new ScrollReveal();
    injectAuroraOrbs();
    injectBreathLayers();
    tiltManager = new TiltManager(document);
    initMutationObserver();
    initStatsObserver();
    initRipples();
  }

  processCards(document);
}

function init() {
  if (initialized) return;
  initialized = true;

  if (prefersReducedEffects()) {
    removeAmbientLayers();
    processCards(document);
    return;
  }

  scrollReveal = new ScrollReveal();
  injectAuroraOrbs();
  injectBreathLayers();
  tiltManager = new TiltManager(document);
  processCards(document);
  initMutationObserver();
  initStatsObserver();
  initRipples();

  synchronizeHeaderParticles();
}

// DOM pronto
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(init, 200));
} else {
  setTimeout(init, 200);
}

// Reinit dopo auth + load completo
window.addEventListener('load', () => setTimeout(init, 400));
window.addEventListener('black-room-performance-mode-changed', synchronizePerformanceMode);
motionPreference.addEventListener?.('change', synchronizePerformanceMode);
desktopHeader.addEventListener?.('change', synchronizeHeaderParticles);

// Debug
window._wfx = { init, TiltManager, HeaderParticles };

export {};
