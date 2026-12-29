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
   5b. SIDEBAR PARTICLES — Particelle canvas che salgono nella sidebar
       Disegno limitato a 12 FPS e sospeso quando la pagina non è visibile.
       Ogni particella: posizione X casuale, sale lentamente,
       opacità dipende da altezza (fade-in basso, fade-out alto).
   ═══════════════════════════════════════════════════════════ */

class SidebarParticles {
  constructor() {
    this.canvas  = null;
    this.ctx     = null;
    this.parts   = [];
    this.raf     = null;
    this.timer   = null;
    this.w       = 0;
    this.h       = 0;
    this.destroyed = false;
    this._tick = this._tick.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);

    const sidebar = document.querySelector('.sidebar');
    if (!sidebar || prefersReducedEffects() || isMobile()) return;

    this._init(sidebar);
  }

  _init(sidebar) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'sidebar-particle-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    sidebar.insertBefore(this.canvas, sidebar.firstChild);

    this.ctx = this.canvas.getContext('2d');
    this._resize(sidebar);

    // Mantiene il canvas allineato quando la sidebar cambia dimensione
    this._ro = new ResizeObserver(() => this._resize(sidebar));
    this._ro.observe(sidebar);
    document.addEventListener('visibilitychange', this._onVisibilityChange);

  }

  _resize(sidebar) {
    this.w = sidebar.offsetWidth;
    this.h = sidebar.offsetHeight;
    this.canvas.width  = this.w;
    this.canvas.height = this.h;
    if (this.w > 0 && this.h > 0 && this.parts.length === 0) this._spawn(18);
    if (this.w > 0 && this.h > 0) this._schedule();
    else this._pause();
  }

  _spawn(count) {
    // Le particelle seguono gli stessi token Sabbia dell'interfaccia.
    const theme = getComputedStyle(document.documentElement);
    const palette = ['--sand-rgb', '--sand-soft-rgb', '--sand-dark-rgb', '--sand-ivory-rgb']
      .map(token => (theme.getPropertyValue(token).trim() || '197, 174, 137')
        .split(',').map(Number));

    this.parts = Array.from({ length: count }, () => {
      const col = palette[Math.floor(Math.random() * palette.length)];
      return {
        x:     Math.random() * this.w,
        y:     Math.random() * this.h,   // posizione iniziale casuale su tutto l'asse Y
        size:  0.8 + Math.random() * 1.5,
        speed: 0.22 + Math.random() * 0.50,
        drift: (Math.random() - 0.5) * 0.15, // deriva laterale lentissima
        phase: Math.random() * Math.PI * 2,  // offset per variazione sinusoidale opacity
        col,
      };
    });
  }

  _tick() {
    this.raf = null;
    if (this.destroyed || document.hidden || this.w === 0 || this.h === 0) return;
    const { ctx, w, h, parts } = this;
    ctx.clearRect(0, 0, w, h);

    for (const p of parts) {
      // Movimento verticale (sale) + deriva laterale minima
      p.y -= p.speed;
      p.x += p.drift;
      p.phase += 0.006;

      // Wrap laterale morbido
      if (p.x < -4)  p.x = w + 4;
      if (p.x > w + 4) p.x = -4;

      // Reset in basso con nuovi valori casuali quando esce in alto
      if (p.y < -6) {
        p.y     = h + Math.random() * 30;
        p.x     = Math.random() * w;
        p.speed = 0.22 + Math.random() * 0.50;
        p.drift = (Math.random() - 0.5) * 0.15;
        p.phase = Math.random() * Math.PI * 2;
      }

      // Opacità per zona: fade-in in basso (12% altezza), piena al centro, fade-out in alto (25%)
      const prog = 1 - p.y / h;  // 0=fondo, 1=cima
      let alpha;
      if (prog < 0.12)       alpha = prog / 0.12;
      else if (prog < 0.72)  alpha = 1;
      else                   alpha = (1 - prog) / 0.28;

      // Respiro sinusoidale (±10% opacity) per organicità
      alpha *= 0.14 + Math.abs(Math.sin(p.phase)) * 0.08;
      alpha  = Math.max(0, Math.min(alpha, 0.22));

      const [r, g, b] = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.fill();
    }

    this._schedule();
  }

  _schedule() {
    if (this.destroyed || document.hidden || this.timer || this.raf || this.w === 0 || this.h === 0) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.raf = requestAnimationFrame(this._tick);
    }, 1000 / 12);
  }

  _pause() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  _onVisibilityChange() {
    if (document.hidden) this._pause();
    else this._schedule();
  }

  destroy() {
    this.destroyed = true;
    this._pause();
    if (this._ro)  this._ro.disconnect();
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    if (this.canvas) this.canvas.remove();
  }
}

/* ═══════════════════════════════════════════════════════════
   6. MUTATION OBSERVER — Nuove card aggiunte al DOM
   ═══════════════════════════════════════════════════════════ */

let scrollReveal = null;
let tiltManager = null;
let sidebarParticles = null;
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
    '#recent-movies', '#top-rated-movies', '#top-directors',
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

function synchronizePerformanceMode() {
  if (!initialized) return;

  tiltManager?.destroy();
  tiltManager = null;
  scrollReveal?.destroy();
  scrollReveal = null;

  if (prefersReducedEffects()) {
    removeAmbientLayers();
    sidebarParticles?.destroy();
    sidebarParticles = null;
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
    if (!sidebarParticles && !document.getElementById('sidebar-particle-canvas')) {
      sidebarParticles = new SidebarParticles();
    }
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

  // Particelle sidebar: avviate una volta sola (idempotente grazie all'id del canvas)
  if (!document.getElementById('sidebar-particle-canvas')) {
    sidebarParticles = new SidebarParticles();
  }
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

// Debug
window._wfx = { init, TiltManager, SidebarParticles };

export {};
