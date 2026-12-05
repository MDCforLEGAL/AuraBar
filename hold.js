// 1. Hold to Delete — Smoked Optical Glass + Molten Ruby Caustic Fill + Vacuum Collapse
// Press & hold (~1.18s) -> ruby caustic light floods left-to-right INSIDE the smoked glass with a
// razor-bright leading refraction filament & rising micro-tremor -> collapses to Smoked Ruby Deleted lens.

import {
  GooStageBase,
  glassShellMarkup,
  CX,
  CY,
  clamp,
  lerp,
  seg,
  ease,
  smoothstep,
  sdCapsuleH,
  sdCircle,
  smin,
  Spring,
  foley,
  sparklesMarkup,
  animateSparkles,
} from './goo-engine.js';

const BASE_W = 240;
const BASE_H = 54;
const DONE_W = 138;
const HOLD_DUR = 1.18;

export class PillHold extends GooStageBase {
  constructor() {
    super('Press & hold to delete');
    this.mode = 'idle';
    this.progress = 0;
    this.autoT = 0;
    this.doneT = 0;
    this.wSpr = new Spring(BASE_W, 280, 22);
    this.hSpr = new Spring(BASE_H, 280, 22);
    this.scaleSpr = new Spring(1, 360, 24);
    this.progSpr = new Spring(0, 220, 24);
    this.flags = {};
  }

  defs(u) {
    return `
      <clipPath id="${u}-fill-clip"><rect class="fill-clip-rect" x="0" y="${CY - 48}" width="0" height="96"/></clipPath>
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${CY - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-ruby-fluid" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#7F1D1D" stop-opacity="0.72"/>
        <stop offset="76%" stop-color="#B91C1C" stop-opacity="0.82"/>
        <stop offset="96%" stop-color="#EF4444" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#FCA5A5" stop-opacity="1"/>
      </linearGradient>
      <radialGradient id="${u}-ruby-caustic" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FB7185" stop-opacity="0.58"/>
        <stop offset="55%" stop-color="#E11D48" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#E11D48" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}-ruby-done" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#DC2626" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#7F1D1D" stop-opacity="0.92"/>
      </linearGradient>
    `;
  }

  markup(u) {
    const inner = `
      <!-- Subtle etched glass mullion separating icon chamber -->
      <line class="seam" x1="146" y1="${CY - 16}" x2="146" y2="${CY + 16}" stroke="#FFFFFF" stroke-opacity="0.11" stroke-width="1"/>

      <!-- Idle smoked silver layer -->
      <g class="layer-base">
        <g transform="translate(120, ${CY})" fill="none" stroke="#9BA3B5" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="0" cy="0" r="13.5" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="1.2"/>
          <path d="M-5.6 -3.8 H5.6 M-2.4 -3.8 V-5.6 a0.9 0.9 0 0 1 0.9 -0.9 H1.5 a0.9 0.9 0 0 1 0.9 0.9 V-3.8"/>
          <path d="M-4.4 -3.8 L-3.7 5.2 a1.3 1.3 0 0 0 1.3 1.2 H2.4 a1.3 1.3 0 0 0 1.3 -1.2 L4.4 -3.8"/>
        </g>
        <text class="t-muted" x="230" y="${CY + 5}" text-anchor="middle" style="fill:#C4CBD9">Hold to delete</text>
      </g>

      <!-- Internal ruby optical fluid + crisp white illuminated text via clip-path -->
      <g clip-path="url(#${u}-fill-clip)" pointer-events="none">
        <rect x="60" y="${CY - 48}" width="300" height="96" fill="url(#${u}-ruby-fluid)"/>
        <g transform="translate(120, ${CY})" fill="none" stroke="#FFFFFF" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="0" cy="0" r="13.5" stroke="#FCA5A5" stroke-opacity="0.55" stroke-width="1.3"/>
          <path d="M-5.6 -3.8 H5.6 M-2.4 -3.8 V-5.6 a0.9 0.9 0 0 1 0.9 -0.9 H1.5 a0.9 0.9 0 0 1 0.9 0.9 V-3.8"/>
          <path d="M-4.4 -3.8 L-3.7 5.2 a1.3 1.3 0 0 0 1.3 1.2 H2.4 a1.3 1.3 0 0 0 1.3 -1.2 L4.4 -3.8"/>
        </g>
        <text class="t-done" x="230" y="${CY + 5}" text-anchor="middle">Hold to delete</text>
      </g>

      <!-- Razor-thin luminous refractive meniscus line right at the liquid front -->
      <g class="meniscus" opacity="0" pointer-events="none">
        <ellipse cx="0" cy="${CY}" rx="28" ry="34" fill="url(#${u}-ruby-caustic)"/>
        <line x1="0" y1="${CY - 32}" x2="0" y2="${CY + 32}" stroke="#FECACA" stroke-width="1.4" stroke-opacity="0.85"/>
      </g>

      <!-- Settled smoked-ruby optical lens -->
      <rect class="done-bg" x="60" y="${CY - 48}" width="300" height="96" fill="url(#${u}-ruby-done)" opacity="0" pointer-events="none"/>
      <g class="done-icon" transform="translate(${CX - 34}, ${CY})" opacity="0">
        <path class="chk" d="M-6.5 0.4 L-2 4.9 L7 -4.6" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX - 18}" y="${CY + 5}" text-anchor="start" opacity="0">Deleted</text>
      </g>
    `;

    return `
      <g class="shake-wrap">
        <g class="scale-wrap" transform="translate(${CX},${CY})">
          <g transform="translate(${-CX},${-CY})">
            ${glassShellMarkup(u, inner)}
          </g>
        </g>
      </g>
      <text class="t-meta tel" x="${CX}" y="${CY - 44}" opacity="0">0%</text>
      <g class="sparkles">${sparklesMarkup('#FB7185', '#FDA4AF', 4)}</g>
    `;
  }

  setup() {
    this.sparks = this.qa('.glass-spark');
    const hit = this.glassEls.body;

    hit.addEventListener('pointerdown', (e) => {
      if (this.mode === 'done') { this.reset(); return; }
      e.preventDefault();
      this.mode = 'holding';
      this.scaleSpr.target = 0.96;
      this.hSpr.target = BASE_H - 3;
      this.wSpr.target = BASE_W + 4;
      this.flags = {};
      foley.click(880, 0.03);
      this.kick();
    });

    const endHold = () => {
      if (this.mode !== 'holding') return;
      if (this.progress < 0.99) {
        this.mode = 'idle';
        this.scaleSpr.target = 1;
        this.scaleSpr.bump(0.8);
        this.hSpr.target = BASE_H;
        this.wSpr.target = BASE_W;
        this.progSpr.target = 0;
        foley.pop(360, 0.07, 0.035);
        this.kick();
      }
    };
    hit.addEventListener('pointerup', endHold);
    hit.addEventListener('pointerleave', endHold);
    hit.addEventListener('pointercancel', endHold);
  }

  play() {
    if (this.mode === 'auto' || this.mode === 'holding') return;
    if (this.mode === 'done') { this.reset(); setTimeout(() => this.play(), 240); return; }
    this.mode = 'auto';
    this.autoT = 0;
    this.progress = 0;
    this.progSpr.set(0);
    this.scaleSpr.target = 0.96;
    this.hSpr.target = BASE_H - 3;
    this.wSpr.target = BASE_W + 4;
    this.flags = {};
    foley.click(880, 0.03);
    this.kick();
  }

  reset() {
    this.mode = 'idle';
    this.progress = 0;
    this.autoT = 0;
    this.doneT = 0;
    this.wSpr.target = BASE_W;
    this.hSpr.target = BASE_H;
    this.scaleSpr.target = 1;
    this.progSpr.target = 0;
    this.flags = {};
    this.q('.done-bg').setAttribute('opacity', '0');
    this.q('.done-icon').setAttribute('opacity', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.q('.layer-base').setAttribute('opacity', '1');
    this.q('.seam').setAttribute('opacity', '1');
    this.q('.meniscus').setAttribute('opacity', '0');
    this.q('.tel').setAttribute('opacity', '0');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Press & hold to delete', true);
    this.kick();
  }

  _triggerComplete() {
    this.mode = 'done';
    this.doneT = 0;
    this.progress = 1;
    this.progSpr.set(1);
    this.scaleSpr.target = 1;
    this.scaleSpr.bump(1.65);
    this.wSpr.target = DONE_W;
    this.hSpr.target = BASE_H;
    foley.pop(580, 0.1, 0.055);
    foley.chime(587.33);
    this.setHint('Click to undo', true);
  }

  stepFrame(dt) {
    if (this.mode === 'holding') {
      this.progress = clamp(this.progress + dt / HOLD_DUR);
      this.progSpr.target = this.progress;
      if (this.progress >= 1) this._triggerComplete();
    } else if (this.mode === 'auto') {
      this.autoT += dt;
      this.progress = clamp(this.autoT / HOLD_DUR);
      this.progSpr.target = this.progress;
      if (this.progress >= 1) this._triggerComplete();
    } else if (this.mode === 'done') {
      this.doneT += dt;
    } else {
      this.progress = Math.max(0, this.progress - dt * 3.2);
      this.progSpr.target = 0;
    }

    const w = this.wSpr.step(dt);
    const h = this.hSpr.step(dt);
    const sc = this.scaleSpr.step(dt);
    const p = clamp(this.progSpr.step(dt));

    let shakeX = 0, shakeY = 0;
    if ((this.mode === 'holding' || this.mode === 'auto') && p > 0.52) {
      const amp = ease.inCubic((p - 0.52) / 0.48) * 2.1;
      const now = performance.now() * 0.068;
      shakeX = Math.sin(now) * amp;
      shakeY = Math.cos(now * 1.37) * amp * 0.55;
      if (p > 0.72 && !this.flags.t1) { this.flags.t1 = true; foley.click(1400, 0.024); }
      if (p > 0.88 && !this.flags.t2) { this.flags.t2 = true; foley.click(1750, 0.028); }
    }
    this.q('.shake-wrap').setAttribute('transform', `translate(${shakeX.toFixed(2)}, ${shakeY.toFixed(2)})`);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${CY}) scale(${sc.toFixed(4)})`);

    const leftEdge = CX - w * 0.5;
    const frontX = leftEdge + w * p;
    const waveBump = (this.mode === 'holding' || this.mode === 'auto') ? Math.sin(p * Math.PI) * 5.8 : 0;

    const sdf = (px, py) => {
      let d = sdCapsuleH(px, py, CX, CY, w, h);
      if (waveBump > 0.2) d = smin(d, sdCircle(px, py, frontX, CY, h * 0.46 + waveBump), 22);
      return d;
    };
    this.applyGlass(sdf, { x0: CX - w * 0.5 - 26, x1: CX + w * 0.5 + 26, y0: CY - 52, y1: CY + 52 });

    this.q('.fill-clip-rect').setAttribute('x', (leftEdge - 6).toFixed(2));
    this.q('.fill-clip-rect').setAttribute('width', (this.mode === 'done' ? 0 : (w + 12) * p).toFixed(2));
    this.q('.seam').setAttribute('opacity', (1 - smoothstep(p * 3.5)).toFixed(3));

    const men = this.q('.meniscus');
    if ((this.mode === 'holding' || this.mode === 'auto') && p > 0.02 && p < 0.99) {
      men.setAttribute('opacity', clamp(Math.sin(p * Math.PI) * 1.5).toFixed(3));
      men.setAttribute('transform', `translate(${frontX.toFixed(2)}, 0)`);
    } else {
      men.setAttribute('opacity', '0');
    }

    const tel = this.q('.tel');
    if (this.mode === 'holding' || this.mode === 'auto') {
      tel.setAttribute('opacity', clamp(p * 4).toFixed(3));
      tel.setAttribute('x', clamp(frontX, CX - 80, CX + 80).toFixed(2));
      tel.textContent = `${Math.round(p * 100)}%`;
      tel.setAttribute('fill', p > 0.65 ? '#FB7185' : '#8B94A6');
      this.setHint(null, false);
    } else {
      tel.setAttribute('opacity', '0');
    }

    if (this.mode === 'done') {
      const dtDone = this.doneT;
      this.q('.layer-base').setAttribute('opacity', '0');
      this.q('.done-bg').setAttribute('opacity', '1');

      const lbl = this.q('.lbl-done');
      let tw = 54;
      try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
      const total = 15 + 7 + tw;
      const startX = CX - total * 0.5;
      const iconX = startX + 7.5;
      const textX = startX + 22;

      const dIcon = this.q('.done-icon');
      dIcon.setAttribute('opacity', ease.outCubic(seg(dtDone, 0.02, 0.18)).toFixed(3));
      dIcon.setAttribute('transform', `translate(${iconX.toFixed(2)}, ${CY}) scale(${lerp(0.75, 1, ease.outBack(seg(dtDone, 0.04, 0.34), 1.5)).toFixed(3)})`);
      const chk = this.q('.chk');
      chk.setAttribute('stroke-dasharray', '25');
      chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(dtDone, 0.06, 0.34)))).toFixed(2));

      const tp = ease.outQuart(seg(dtDone, 0.12, 0.48));
      this.q('.done-clip-rect').setAttribute('x', (textX - 2).toFixed(2));
      this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
      lbl.setAttribute('x', textX.toFixed(2));
      lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
      const blur = (1 - tp) * 2;
      lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      animateSparkles(this.sparks, dtDone - 0.14, CX + DONE_W * 0.5 - 8, CY - BASE_H * 0.5 + 2);
    }

    return (
      this.mode === 'holding' ||
      this.mode === 'auto' ||
      (this.mode === 'done' && this.doneT < 1.8) ||
      !this.wSpr.settled() ||
      !this.hSpr.settled() ||
      !this.scaleSpr.settled(0.002) ||
      !this.progSpr.settled(0.004)
    );
  }
}

customElements.define('pill-hold', PillHold);
