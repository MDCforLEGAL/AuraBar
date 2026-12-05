// 8. Cart Stepper — Smoked Optical 3-Chamber Stepper + Directional Amber Caustic Cap Nudges
// Click "Add to bag" -> opens into 3 glass chambers separated by razor-thin frosted mullions
// [ − | 1 · $24 | + ]. Each tap fires a directional liquid-glass cap bulge + warm amber internal
// caustic flash + blur-masked odometer roll + floating +1 glint -> settles to Smoked Amber 3 in bag.

import {
  GooStageBase,
  glassShellMarkup,
  CX,
  CY,
  clamp,
  lerp,
  seg,
  ease,
  sdCapsuleH,
  sdCircle,
  smin,
  Spring,
  foley,
  sparklesMarkup,
  animateSparkles,
} from './goo-engine.js';

const IDLE_W = 212;
const STEP_W = 230;
const DONE_W = 144;
const BASE_H = 54;
const UNIT_PRICE = 24;

export class PillCart extends GooStageBase {
  constructor() {
    super('Click Add, then tap − / +');
    this.mode = 'idle';
    this.count = 0;
    this.prevCount = 0;
    this.rollDir = 1;
    this.rollT = 1;
    this.popT = 1;
    this.popSide = 1;
    this.autoPlaying = false;
    this.autoT = 0;
    this.doneT = 0;
    this.wSpr = new Spring(IDLE_W, 250, 22);
    this.scaleSpr = new Spring(1, 340, 24);
    this.nudgeSpr = new Spring(0, 290, 17);
    this.flags = {};
  }

  defs(u) {
    return `
      <clipPath id="${u}-num-clip"><rect x="${CX - 54}" y="${CY - 16}" width="108" height="32"/></clipPath>
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${CY - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-amber-wipe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#F59E0B" stop-opacity="0"/>
        <stop offset="12%" stop-color="#D97706" stop-opacity="0.82"/>
        <stop offset="100%" stop-color="#92400E" stop-opacity="0.92"/>
      </linearGradient>
      <radialGradient id="${u}-cap-caustic" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FCD34D" stop-opacity="0.62"/>
        <stop offset="55%" stop-color="#F59E0B" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
      </radialGradient>
    `;
  }

  markup(u) {
    const inner = `
      <!-- Directional warm-amber internal caustic flare flashing inside the tapped cap! -->
      <ellipse class="cap-caustic" cx="${CX + 86}" cy="${CY}" rx="34" ry="28" fill="url(#${u}-cap-caustic)" opacity="0" pointer-events="none"/>

      <!-- Idle -->
      <g class="idle-g">
        <g transform="translate(${CX - 70}, ${CY})" fill="none" stroke="#D5DCE9" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <path d="M-6 -2.5 H6 L7 7.5 H-7 Z"/>
          <path d="M-3.4 -2.5 V-4.8 a3.4 3.4 0 0 1 6.8 0 V-2.5"/>
        </g>
        <text class="t-main" x="${CX + 12}" y="${CY + 5}" text-anchor="middle">Add to bag · $24</text>
      </g>

      <!-- Active 3-chamber Optical Stepper -->
      <g class="step-g" opacity="0">
        <line x1="${CX - 57}" y1="${CY - 16}" x2="${CX - 57}" y2="${CY + 16}" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="1"/>
        <line x1="${CX + 57}" y1="${CY - 16}" x2="${CX + 57}" y2="${CY + 16}" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="1"/>

        <g class="btn-minus clickable" transform="translate(${CX - 86}, ${CY})">
          <circle cx="0" cy="0" r="24" fill="transparent"/>
          <line x1="-5.5" y1="0" x2="5.5" y2="0" stroke="#CBD5E1" stroke-width="1.9" stroke-linecap="round"/>
        </g>

        <g class="btn-center clickable">
          <rect x="${CX - 54}" y="${CY - 27}" width="108" height="54" fill="transparent"/>
          <g clip-path="url(#${u}-num-clip)">
            <text class="t-main num-prev" x="${CX}" y="${CY + 5}" text-anchor="middle" opacity="0" style="font-variant-numeric:tabular-nums">1</text>
            <text class="t-done num-curr" x="${CX}" y="${CY + 5}" text-anchor="middle" style="font-variant-numeric:tabular-nums">1 · $24</text>
          </g>
        </g>

        <g class="btn-plus clickable" transform="translate(${CX + 86}, ${CY})">
          <circle cx="0" cy="0" r="24" fill="transparent"/>
          <path d="M-5.5 0 H5.5 M0 -5.5 V5.5" stroke="#FBBF24" stroke-width="1.9" stroke-linecap="round"/>
        </g>
      </g>

      <rect class="wipe-rect" x="50" y="${CY - 40}" width="320" height="80" fill="url(#${u}-amber-wipe)" opacity="0" pointer-events="none"/>

      <g class="done-icon" transform="translate(${CX - 38}, ${CY})" opacity="0">
        <path class="chk" d="M-6.5 0.4 L-2 4.9 L7 -4.6" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX - 20}" y="${CY + 5}" text-anchor="start" opacity="0">3 in bag</text>
      </g>
    `;

    return `
      <g class="scale-wrap" transform="translate(${CX},${CY})">
        <g transform="translate(${-CX},${-CY})">
          ${glassShellMarkup(u, inner)}
        </g>
      </g>
      <text class="t-meta pop-badge" x="${CX + 86}" y="${CY - 40}" opacity="0" style="fill:#FBBF24">+1</text>
      <g class="sparkles">${sparklesMarkup('#FBBF24', '#FDE68A', 3)}</g>
    `;
  }

  setup() {
    this.sparks = this.qa('.glass-spark');
    const hit = this.glassEls.body;

    const enterStepper = () => {
      this.mode = 'stepper';
      this.count = 1;
      this.prevCount = 0;
      this.rollDir = 1;
      this.rollT = 0;
      this.wSpr.target = STEP_W;
      this.nudgeSpr.bump(5.5);
      this.popSide = 1;
      this.popT = 0;
      this.q('.pop-badge').textContent = '+1';
      foley.pop(540, 0.08, 0.045);
      this.setHint('Tap − / + or click center to confirm', true);
      this.kick();
    };

    hit.addEventListener('pointerdown', () => {
      if (this.mode === 'idle') { this.scaleSpr.target = 0.965; this.kick(); }
    });
    hit.addEventListener('pointerup', () => {
      this.scaleSpr.target = 1;
      if (this.mode === 'idle') enterStepper();
      else if (this.mode === 'done') this.reset();
      this.kick();
    });

    this.q('.btn-plus').addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (this.mode !== 'stepper') return;
      this.autoPlaying = false;
      this._bumpCount(1);
    });
    this.q('.btn-minus').addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (this.mode !== 'stepper') return;
      this.autoPlaying = false;
      this._bumpCount(-1);
    });
    this.q('.btn-center').addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (this.mode !== 'stepper') return;
      this.autoPlaying = false;
      this._confirmBag();
    });
  }

  _bumpCount(delta) {
    const next = clamp(this.count + delta, 0, 9);
    if (next === 0) { this.reset(); foley.pop(360, 0.07, 0.04); return; }
    this.prevCount = this.count;
    this.count = next;
    this.rollDir = delta > 0 ? 1 : -1;
    this.rollT = 0;
    this.popSide = delta > 0 ? 1 : -1;
    this.popT = 0;
    this.q('.pop-badge').textContent = delta > 0 ? '+1' : '−1';
    this.q('.pop-badge').setAttribute('fill', delta > 0 ? '#FBBF24' : '#94A3B8');
    this.nudgeSpr.bump(delta > 0 ? 12.5 : -12.5);
    foley.click(delta > 0 ? 1450 + this.count * 120 : 1020, 0.04);
    this.kick();
  }

  _confirmBag() {
    this.mode = 'done';
    this.doneT = 0;
    this.q('.lbl-done').textContent = `${this.count} in bag`;
    foley.chime(659.25);
    this.setHint('Click to replay', true);
    this.kick();
  }

  play() {
    if (this.autoPlaying) return;
    if (this.mode === 'done') { this.reset(); setTimeout(() => this.play(), 220); return; }
    this.autoPlaying = true;
    this.autoT = 0;
    this.flags = {};
    this.setHint(null, false);
    this.kick();
  }

  reset() {
    this.mode = 'idle';
    this.autoPlaying = false;
    this.autoT = 0;
    this.doneT = 0;
    this.count = 0;
    this.rollT = 1;
    this.popT = 1;
    this.wSpr.target = IDLE_W;
    this.scaleSpr.target = 1;
    this.nudgeSpr.target = 0;
    this.q('.idle-g').setAttribute('opacity', '1');
    this.q('.step-g').setAttribute('opacity', '0');
    this.q('.step-g').style.pointerEvents = 'none';
    this.q('.cap-caustic').setAttribute('opacity', '0');
    this.q('.wipe-rect').setAttribute('opacity', '0');
    this.q('.done-icon').setAttribute('opacity', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.q('.pop-badge').setAttribute('opacity', '0');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Click Add, then tap − / +', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.autoPlaying) {
      this.autoT += dt;
      const t = this.autoT;
      if (t >= 0.04 && !this.flags.s1) {
        this.flags.s1 = true;
        this.mode = 'stepper';
        this.count = 1;
        this.prevCount = 0;
        this.rollDir = 1;
        this.rollT = 0;
        this.wSpr.target = STEP_W;
        this.nudgeSpr.bump(9);
        this.popSide = 1;
        this.popT = 0;
        this.q('.pop-badge').textContent = '+1';
        foley.pop(520, 0.08, 0.045);
      }
      if (t >= 0.62 && !this.flags.s2) { this.flags.s2 = true; this._bumpCount(1); }
      if (t >= 1.18 && !this.flags.s3) { this.flags.s3 = true; this._bumpCount(1); }
      if (t >= 1.85 && !this.flags.s4) { this.flags.s4 = true; this.autoPlaying = false; this._confirmBag(); }
    }

    if (this.mode === 'done') this.doneT += dt;
    if (this.rollT < 1) this.rollT = clamp(this.rollT + dt * 3.8);
    if (this.popT < 1) this.popT = clamp(this.popT + dt * 1.9);

    const w = this.wSpr.step(dt);
    const sc = this.scaleSpr.step(dt);
    const nudge = this.nudgeSpr.step(dt);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${CY}) scale(${sc.toFixed(4)})`);

    const absN = Math.abs(nudge);
    const shiftX = nudge * 6.5;
    const capSide = nudge >= 0 ? 1 : -1;
    const capX = CX + shiftX + capSide * (w * 0.5 - 22 + absN * 14);

    const sdf = (px, py) => {
      let d = sdCapsuleH(px, py, CX + shiftX, CY, w, BASE_H);
      if (absN > 0.04) d = smin(d, sdCircle(px, py, capX, CY, 24 + absN * 5.5), 24);
      return d;
    };
    this.applyGlass(sdf, { x0: CX - w * 0.5 - 38, x1: CX + w * 0.5 + 38, y0: CY - 46, y1: CY + 46 });

    // Amber caustic flare inside the tapped cap!
    const cc = this.q('.cap-caustic');
    if (this.popT < 0.7 && this.mode === 'stepper') {
      cc.setAttribute('opacity', ((1 - this.popT / 0.7) * 0.95).toFixed(3));
      cc.setAttribute('cx', (CX + shiftX + this.popSide * 86).toFixed(1));
    } else {
      cc.setAttribute('opacity', '0');
    }

    const inStepper = this.mode === 'stepper';
    this.q('.idle-g').setAttribute('opacity', this.mode === 'idle' ? '1' : '0');
    const stepG = this.q('.step-g');
    stepG.setAttribute('opacity', inStepper ? '1' : '0');
    stepG.style.pointerEvents = inStepper ? 'auto' : 'none';
    stepG.setAttribute('transform', `translate(${shiftX.toFixed(2)}, 0)`);

    if (inStepper) {
      const rp = ease.outBack(this.rollT, 1.2);
      const currEl = this.q('.num-curr');
      const prevEl = this.q('.num-prev');
      currEl.textContent = `${this.count} · $${this.count * UNIT_PRICE}`;
      currEl.setAttribute('y', (CY + 5 + (1 - rp) * 18 * this.rollDir).toFixed(2));
      currEl.setAttribute('opacity', clamp(this.rollT * 2.4).toFixed(3));
      const blur = (1 - clamp(this.rollT * 1.5)) * 1.8;
      currEl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      if (this.prevCount > 0 && this.rollT < 0.85) {
        prevEl.textContent = `${this.prevCount} · $${this.prevCount * UNIT_PRICE}`;
        prevEl.setAttribute('y', (CY + 5 - ease.outCubic(this.rollT) * 18 * this.rollDir).toFixed(2));
        prevEl.setAttribute('opacity', (1 - ease.outCubic(this.rollT * 1.3)).toFixed(3));
      } else {
        prevEl.setAttribute('opacity', '0');
      }
    }

    const popEl = this.q('.pop-badge');
    if (this.popT < 1 && this.mode !== 'idle') {
      const p = this.popT;
      popEl.setAttribute('x', (CX + this.popSide * 86).toFixed(1));
      popEl.setAttribute('y', lerp(CY - 34, CY - 58, ease.outCubic(p)).toFixed(2));
      popEl.setAttribute('opacity', (clamp(p / 0.18) * (1 - seg(p, 0.55, 1))).toFixed(3));
    } else {
      popEl.setAttribute('opacity', '0');
    }

    if (this.mode === 'done') {
      const dtDone = this.doneT;
      const wipeP = ease.inOutCubic(seg(dtDone, 0, 0.42));
      const wr = this.q('.wipe-rect');
      wr.setAttribute('opacity', '1');
      wr.setAttribute('x', lerp(CX + 135, CX - 165, wipeP).toFixed(2));

      const lbl = this.q('.lbl-done');
      let tw = 56;
      try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
      const total = 15 + 7 + tw;
      const startX = CX - total * 0.5;
      const iconX = startX + 7.5;
      const textX = startX + 22;

      if (dtDone >= 0.14) this.wSpr.target = Math.max(DONE_W, Math.round(total + 46));

      const dIcon = this.q('.done-icon');
      dIcon.setAttribute('opacity', ease.outCubic(seg(dtDone, 0.2, 0.38)).toFixed(3));
      dIcon.setAttribute('transform', `translate(${iconX.toFixed(2)}, ${CY}) scale(${lerp(0.75, 1, ease.outBack(seg(dtDone, 0.2, 0.5), 1.5)).toFixed(3)})`);
      const chk = this.q('.chk');
      chk.setAttribute('stroke-dasharray', '25');
      chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(dtDone, 0.2, 0.5)))).toFixed(2));

      const tp = ease.outQuart(seg(dtDone, 0.28, 0.66));
      this.q('.done-clip-rect').setAttribute('x', (textX - 2).toFixed(2));
      this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
      lbl.setAttribute('x', textX.toFixed(2));
      lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
      const blur = (1 - tp) * 2;
      lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      animateSparkles(this.sparks, dtDone - 0.36, CX + DONE_W * 0.5 - 8, CY - BASE_H * 0.5 + 2);
    }

    return (
      this.autoPlaying ||
      this.rollT < 1 ||
      this.popT < 1 ||
      (this.mode === 'done' && this.doneT < 1.9) ||
      !this.wSpr.settled() ||
      !this.nudgeSpr.settled(0.01) ||
      !this.scaleSpr.settled(0.002)
    );
  }
}

customElements.define('pill-cart', PillCart);
