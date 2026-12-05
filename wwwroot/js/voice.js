// 4. Voice Note — Circular Optical Glass Mic Lens -> Audio-Reactive Breathing Waveform Chamber
// Starts as a circular smoked-glass mic orb (58x58px) -> click to expand into a refractive
// acoustic chamber with 13 glowing coral-rose filaments & moving internal voice caustics
// rippling the outer glass contour live -> compacts cleanly to Sent · 0:02.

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

const ORB_SIZE = 58;
const REC_W = 252;
const DONE_W = 148;
const BAR_COUNT = 13;

export class PillVoice extends GooStageBase {
  constructor() {
    super('Click lens orb to record');
    this.mode = 'idle';
    this.autoStop = false;
    this.recT = 0;
    this.doneT = 0;
    this.wSpr = new Spring(ORB_SIZE, 240, 20);
    this.hSpr = new Spring(ORB_SIZE, 240, 20);
    this.scaleSpr = new Spring(1, 340, 24);
  }

  defs(u) {
    return `
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${CY - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-coral-wipe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#F43F5E" stop-opacity="0"/>
        <stop offset="12%" stop-color="#E11D48" stop-opacity="0.82"/>
        <stop offset="100%" stop-color="#9F1239" stop-opacity="0.92"/>
      </linearGradient>
      <radialGradient id="${u}-voice-caustic" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FB7185" stop-opacity="0.44"/>
        <stop offset="55%" stop-color="#E11D48" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#E11D48" stop-opacity="0"/>
      </radialGradient>
    `;
  }

  markup(u) {
    let bars = '';
    for (let i = 0; i < BAR_COUNT; i++) {
      const bx = CX - 42 + i * 7.5;
      bars += `<rect class="eq-bar" data-i="${i}" x="${(bx - 1.6).toFixed(1)}" y="${CY - 4}" width="3.2" height="8" rx="1.6" fill="#FB7185"/>`;
    }

    const inner = `
      <!-- Live audio-driven caustic glow moving behind the voice bars inside the glass -->
      <ellipse class="voice-caustic" cx="${CX}" cy="${CY}" rx="56" ry="26" fill="url(#${u}-voice-caustic)" opacity="0" pointer-events="none"/>

      <!-- Idle circular lens mic emblem -->
      <g class="mic-idle" transform="translate(${CX}, ${CY})" fill="none" stroke="#E2E8F0" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <rect x="-3.8" y="-9" width="7.6" height="12.5" rx="3.8"/>
        <path d="M-7.5 -0.8 a7.5 7.5 0 0 0 15 0"/>
        <line x1="0" y1="6.8" x2="0" y2="10"/>
        <line x1="-3.5" y1="10" x2="3.5" y2="10"/>
      </g>

      <!-- Live optical acoustic layer -->
      <g class="rec-layer" opacity="0">
        <g transform="translate(${CX - 94}, ${CY})">
          <circle class="rec-halo" cx="0" cy="0" r="10" fill="#FB7185" opacity="0.28"/>
          <circle cx="0" cy="0" r="4.8" fill="#FB7185"/>
          <circle cx="-1.3" cy="-1.3" r="1.4" fill="#FFFFFF" fill-opacity="0.7"/>
        </g>
        <g class="bars-g" filter="url(#${u}-bloom)">${bars}</g>
        <text class="t-meta rec-timer" x="${CX + 86}" y="${CY + 4.5}" style="font-size:12px; fill:#CBD5E1">0:00</text>
      </g>

      <!-- Completion rose-crystal wipe -->
      <rect class="wipe-rect" x="50" y="${CY - 45}" width="320" height="90" fill="url(#${u}-coral-wipe)" opacity="0" pointer-events="none"/>

      <g class="done-icon" transform="translate(${CX - 42}, ${CY})" opacity="0">
        <path class="chk" d="M-6.5 0.4 L-2 4.9 L7 -4.6" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX - 22}" y="${CY + 5}" text-anchor="start" opacity="0">Sent · 0:02</text>
      </g>
    `;

    return `
      <g class="scale-wrap" transform="translate(${CX},${CY})">
        <g transform="translate(${-CX},${-CY})">
          ${glassShellMarkup(u, inner)}
        </g>
      </g>
      <text class="t-meta tel" x="${CX}" y="${CY - 48}" opacity="0" style="fill:#FB7185">Listening</text>
      <g class="sparkles">${sparklesMarkup('#FB7185', '#FDA4AF', 3)}</g>
    `;
  }

  setup() {
    this.bars = this.qa('.eq-bar');
    this.sparks = this.qa('.glass-spark');
    const hit = this.glassEls.body;

    hit.addEventListener('pointerdown', () => { this.scaleSpr.target = 0.955; this.kick(); });
    hit.addEventListener('pointerup', () => {
      this.scaleSpr.target = 1;
      if (this.mode === 'idle') this._startRec(false);
      else if (this.mode === 'recording') this._finishRec();
      else if (this.mode === 'done') this.reset();
      this.kick();
    });
  }

  _startRec(auto = false) {
    this.mode = 'recording';
    this.autoStop = auto;
    this.recT = 0;
    this.wSpr.target = REC_W;
    this.hSpr.target = 54;
    foley.pop(540, 0.08, 0.045);
    this.setHint('Click glass to stop & send', true);
    this.kick();
  }

  _finishRec() {
    const secs = Math.max(1, Math.min(9, Math.round(this.recT) || 2));
    this.q('.lbl-done').textContent = `Sent · 0:0${secs}`;
    this.mode = 'done';
    this.doneT = 0;
    this.hSpr.target = 54;
    foley.pop(660, 0.09, 0.05);
    foley.chime(698.46);
    this.setHint('Click to record again', true);
    this.kick();
  }

  play() {
    if (this.mode === 'recording') { this._finishRec(); return; }
    if (this.mode === 'done') { this.reset(); setTimeout(() => this._startRec(true), 240); return; }
    this._startRec(true);
  }

  reset() {
    this.mode = 'idle';
    this.autoStop = false;
    this.recT = 0;
    this.doneT = 0;
    this.wSpr.target = ORB_SIZE;
    this.hSpr.target = ORB_SIZE;
    this.scaleSpr.target = 1;
    this.q('.mic-idle').setAttribute('opacity', '1');
    this.q('.rec-layer').setAttribute('opacity', '0');
    this.q('.voice-caustic').setAttribute('opacity', '0');
    this.q('.wipe-rect').setAttribute('opacity', '0');
    this.q('.done-icon').setAttribute('opacity', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.q('.tel').setAttribute('opacity', '0');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Click lens orb to record', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.mode === 'recording') {
      this.recT += dt;
      if (this.autoStop && this.recT >= 2.35) this._finishRec();
    } else if (this.mode === 'done') {
      this.doneT += dt;
    }

    const w = this.wSpr.step(dt);
    const h = this.hSpr.step(dt);
    const sc = this.scaleSpr.step(dt);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${CY}) scale(${sc.toFixed(4)})`);

    let peakEnergy = 0, peakX = CX;
    if (this.mode === 'recording') {
      const t = this.recT;
      const appear = ease.outCubic(seg(t, 0.14, 0.42));
      this.q('.mic-idle').setAttribute('opacity', (1 - ease.outCubic(seg(t, 0, 0.18))).toFixed(3));
      this.q('.rec-layer').setAttribute('opacity', appear.toFixed(3));
      this.q('.tel').setAttribute('opacity', (appear * 0.92).toFixed(3));

      const pulse = 0.5 + 0.5 * Math.sin(t * 6.2);
      this.q('.rec-halo').setAttribute('r', lerp(6.5, 11.5, pulse).toFixed(2));
      this.q('.rec-halo').setAttribute('opacity', lerp(0.36, 0.1, pulse).toFixed(3));
      this.q('.rec-timer').textContent = `0:0${Math.floor(t)}`;

      const envelope = 0.55 + 0.45 * Math.sin(t * 2.8) * Math.cos(t * 1.4);
      this.bars.forEach((bar, i) => {
        const norm = (i - (BAR_COUNT - 1) * 0.5) / (BAR_COUNT * 0.5);
        const bell = Math.exp(-norm * norm * 2.2);
        const wave = 0.5 + 0.32 * Math.sin(t * 9.5 + i * 0.85) + 0.18 * Math.cos(t * 14.2 - i * 1.3);
        const bh = clamp(6 + wave * bell * 26 * envelope * appear, 5, 32);
        bar.setAttribute('y', (CY - bh * 0.5).toFixed(2));
        bar.setAttribute('height', bh.toFixed(2));
        bar.setAttribute('fill-opacity', lerp(0.5, 1.0, bell).toFixed(2));
        if (bh > peakEnergy) { peakEnergy = bh; peakX = CX - 42 + i * 7.5; }
      });

      const vc = this.q('.voice-caustic');
      vc.setAttribute('opacity', (appear * clamp(peakEnergy / 28)).toFixed(3));
      vc.setAttribute('cx', peakX.toFixed(1));
    } else if (this.mode === 'done') {
      const dtDone = this.doneT;
      this.q('.mic-idle').setAttribute('opacity', '0');
      this.q('.tel').setAttribute('opacity', '0');
      this.q('.voice-caustic').setAttribute('opacity', '0');

      const collapse = 1 - ease.outCubic(seg(dtDone, 0, 0.28));
      this.q('.rec-layer').setAttribute('opacity', collapse.toFixed(3));
      this.bars.forEach((bar) => {
        const bh = lerp(4, 14, collapse);
        bar.setAttribute('y', (CY - bh * 0.5).toFixed(2));
        bar.setAttribute('height', bh.toFixed(2));
      });

      const wipeP = ease.inOutCubic(seg(dtDone, 0, 0.44));
      const wr = this.q('.wipe-rect');
      wr.setAttribute('opacity', '1');
      wr.setAttribute('x', lerp(CX + 135, CX - 165, wipeP).toFixed(2));

      const lbl = this.q('.lbl-done');
      let tw = 68;
      try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
      const total = 15 + 7 + tw;
      const startX = CX - total * 0.5;
      const iconX = startX + 7.5;
      const textX = startX + 22;

      if (dtDone >= 0.24) this.wSpr.target = Math.max(DONE_W, Math.round(total + 46));

      const dIcon = this.q('.done-icon');
      dIcon.setAttribute('opacity', ease.outCubic(seg(dtDone, 0.26, 0.46)).toFixed(3));
      dIcon.setAttribute('transform', `translate(${iconX.toFixed(2)}, ${CY}) scale(${lerp(0.75, 1, ease.outBack(seg(dtDone, 0.26, 0.56), 1.5)).toFixed(3)})`);
      const chk = this.q('.chk');
      chk.setAttribute('stroke-dasharray', '25');
      chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(dtDone, 0.26, 0.56)))).toFixed(2));

      const tp = ease.outQuart(seg(dtDone, 0.34, 0.72));
      this.q('.done-clip-rect').setAttribute('x', (textX - 2).toFixed(2));
      this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
      lbl.setAttribute('x', textX.toFixed(2));
      lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
      const blur = (1 - tp) * 2;
      lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      animateSparkles(this.sparks, dtDone - 0.42, CX + DONE_W * 0.5 - 8, CY - 27 + 2);
    }

    const breatheR = this.mode === 'recording' ? clamp((peakEnergy - 10) * 0.38, 0, 8.5) : 0;
    const sdf = (px, py) => {
      let d = sdCapsuleH(px, py, CX, CY, w, h);
      if (breatheR > 0.4) d = smin(d, sdCircle(px, py, peakX, CY, 25 + breatheR), 28);
      return d;
    };
    this.applyGlass(sdf, { x0: CX - w * 0.5 - 26, x1: CX + w * 0.5 + 26, y0: CY - 54, y1: CY + 54 });

    return (
      this.mode === 'recording' ||
      (this.mode === 'done' && this.doneT < 1.9) ||
      !this.wSpr.settled() ||
      !this.hSpr.settled() ||
      !this.scaleSpr.settled(0.002)
    );
  }
}

customElements.define('pill-voice', PillVoice);
