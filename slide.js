// 3. Slide to Pay — Smoked Glass Track + Frosted Crystal Lens Puck + Emerald Caustic Wake
// Grab & drag the sculpted frosted optical lens puck right along the smoked glass channel ->
// outer glass shell swells organically around the puck while emerald caustic light fills behind it ->
// locks into right prism notch -> compacts to Smoked Emerald Paid lens!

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

const BASE_W = 266;
const BASE_H = 56;
const DONE_W = 148;
const TRACK_MIN = CX - 103;
const TRACK_MAX = CX + 103;

export class PillSlide extends GooStageBase {
  constructor() {
    super('Drag crystal puck to pay or click');
    this.mode = 'idle';
    this.autoT = 0;
    this.doneT = 0;
    this.puckX = new Spring(TRACK_MIN, 300, 25);
    this.wSpr = new Spring(BASE_W, 250, 22);
    this.puckScale = new Spring(1, 340, 24);
    this._pid = null;
    this._grabOff = 0;
    this._moved = false;
  }

  defs(u) {
    return `
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${CY - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-em-fluid" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#065F46" stop-opacity="0.72"/>
        <stop offset="82%" stop-color="#059669" stop-opacity="0.82"/>
        <stop offset="100%" stop-color="#34D399" stop-opacity="0.92"/>
      </linearGradient>
      <radialGradient id="${u}-em-caustic" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#6EE7B7" stop-opacity="0.58"/>
        <stop offset="55%" stop-color="#10B981" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#10B981" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}-puck-glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3C4558" stop-opacity="0.94"/>
        <stop offset="48%" stop-color="#222836" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#171B26" stop-opacity="0.98"/>
      </linearGradient>
      <linearGradient id="${u}-puck-rim" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.62"/>
        <stop offset="45%" stop-color="#CBD5E1" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#93C5FD" stop-opacity="0.34"/>
      </linearGradient>
    `;
  }

  markup(u) {
    const inner = `
      <text class="t-muted lbl-slide" x="${CX + 18}" y="${CY + 5}" text-anchor="middle" style="fill:#98A2B5">Slide to pay · $48</text>

      <!-- Right optical target notch -->
      <circle class="target-notch" cx="${TRACK_MAX}" cy="${CY}" r="18" fill="none" stroke="#34D399" stroke-opacity="0.28" stroke-width="1.2" stroke-dasharray="3.5 3.5"/>

      <!-- Internal emerald caustic liquid wake behind puck -->
      <rect class="trail-rect" x="${CX - 150}" y="${CY - 45}" width="0" height="90" rx="28" fill="url(#${u}-em-fluid)" opacity="0"/>

      <!-- Moving emerald refractive caustic hotspot tracking the gliding puck -->
      <ellipse class="puck-caustic" cx="${TRACK_MIN}" cy="${CY}" rx="34" ry="28" fill="url(#${u}-em-caustic)" opacity="0" pointer-events="none"/>

      <text class="t-done lbl-trail" x="${CX - 22}" y="${CY + 5}" text-anchor="middle" opacity="0" style="font-size:13px; fill:#D1FAE5">Release to confirm</text>

      <!-- Settled Done badge -->
      <g class="done-icon" transform="translate(${CX - 40}, ${CY})" opacity="0">
        <path class="chk" d="M-6.5 0.4 L-2 4.9 L7 -4.6" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX - 22}" y="${CY + 5}" text-anchor="start" opacity="0">Paid · $48</text>
      </g>
    `;

    return `
      ${glassShellMarkup(u, inner)}

      <!-- Sculpted Smoked Crystal Lens Thumb Puck -->
      <g class="puck grabbable" transform="translate(${TRACK_MIN}, ${CY})" filter="url(#${u}-lens-shadow)">
        <circle cx="0" cy="0" r="21.5" fill="url(#${u}-puck-glass)" stroke="url(#${u}-puck-rim)" stroke-width="1.2"/>
        <!-- Subtle curved top specular arc on lens puck -->
        <path d="M-13 -11 A16.5 16.5 0 0 1 13 -11" fill="none" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="1.4" stroke-linecap="round"/>
        <g class="puck-arrow" fill="none" stroke="#F8FAFC" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <line x1="-5.5" y1="0" x2="5.5" y2="0"/>
          <polyline points="1.2,-4.4 5.8,0 1.2,4.4"/>
        </g>
      </g>

      <g class="sparkles">${sparklesMarkup('#34D399', '#A7F3D0', 3)}</g>
    `;
  }

  setup() {
    this.puckEl = this.q('.puck');
    this.sparks = this.qa('.glass-spark');

    this.puckEl.addEventListener('pointerdown', (e) => {
      if (this.mode === 'done' || this.mode === 'auto') return;
      e.stopPropagation();
      const pt = this.svgPoint(e);
      this._pid = e.pointerId;
      this._grabOff = this.puckX.v - pt.x;
      this._moved = false;
      this.puckEl.setPointerCapture(e.pointerId);
      this.puckEl.classList.add('grabbing');
      this.mode = 'scrubbing';
      this.puckScale.target = 1.07;
      this.setHint(null, false);
      this.kick();
    });

    this.puckEl.addEventListener('pointermove', (e) => {
      if (this.mode !== 'scrubbing' || e.pointerId !== this._pid) return;
      const pt = this.svgPoint(e);
      const nx = clamp(pt.x + this._grabOff, TRACK_MIN, TRACK_MAX);
      if (Math.abs(nx - TRACK_MIN) > 6) this._moved = true;
      this.puckX.target = nx;
      this.kick();
    });

    const endScrub = (e) => {
      if (this.mode !== 'scrubbing' || e.pointerId !== this._pid) return;
      this.puckEl.classList.remove('grabbing');
      try { this.puckEl.releasePointerCapture(e.pointerId); } catch {}
      this._pid = null;
      this.puckScale.target = 1;
      if (!this._moved) { this.play(); return; }
      const frac = (this.puckX.v - TRACK_MIN) / (TRACK_MAX - TRACK_MIN);
      if (frac >= 0.84) this._complete();
      else {
        this.mode = 'idle';
        this.puckX.target = TRACK_MIN;
        this.setHint('Drag crystal puck to pay or click', true);
        foley.pop(360, 0.07, 0.035);
      }
      this.kick();
    };
    this.puckEl.addEventListener('pointerup', endScrub);
    this.puckEl.addEventListener('pointercancel', endScrub);

    this.glassEls.body.addEventListener('pointerup', () => {
      if (this.mode === 'idle') this.play();
      else if (this.mode === 'done') this.reset();
    });
  }

  play() {
    if (this.mode === 'auto') return;
    if (this.mode === 'done') { this.reset(); setTimeout(() => this.play(), 240); return; }
    this.mode = 'auto';
    this.autoT = 0;
    this.puckScale.target = 1.06;
    this.setHint(null, false);
    this.kick();
  }

  reset() {
    this.mode = 'idle';
    this.autoT = 0;
    this.doneT = 0;
    this.puckX.target = TRACK_MIN;
    this.wSpr.target = BASE_W;
    this.puckScale.target = 1;
    this.puckEl.style.pointerEvents = 'auto';
    this.puckEl.setAttribute('opacity', '1');
    this.q('.done-icon').setAttribute('opacity', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.q('.trail-rect').setAttribute('opacity', '0');
    this.q('.trail-rect').setAttribute('width', '0');
    this.q('.puck-caustic').setAttribute('opacity', '0');
    this.q('.lbl-trail').setAttribute('opacity', '0');
    this.q('.lbl-slide').setAttribute('opacity', '1');
    this.q('.target-notch').setAttribute('opacity', '1');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Drag crystal puck to pay or click', true);
    this.kick();
  }

  _complete() {
    this.mode = 'done';
    this.doneT = 0;
    this.puckX.target = TRACK_MAX;
    this.puckScale.target = 0.65;
    this.puckEl.style.pointerEvents = 'none';
    foley.pop(600, 0.09, 0.05);
    foley.chime(659.25);
    this.setHint('Click to replay', true);
  }

  stepFrame(dt) {
    if (this.mode === 'auto') {
      this.autoT += dt;
      const p = ease.inOutCubic(clamp(this.autoT / 1.05));
      this.puckX.target = lerp(TRACK_MIN, TRACK_MAX, p);
      if (this.autoT >= 1.12) this._complete();
    } else if (this.mode === 'done') {
      this.doneT += dt;
    }

    const px = this.puckX.step(dt);
    const w = this.wSpr.step(dt);
    const psc = this.puckScale.step(dt);
    const frac = clamp((px - TRACK_MIN) / (TRACK_MAX - TRACK_MIN));

    const bulgeBoost = this.mode === 'done'
      ? (1 - ease.outCubic(seg(this.doneT, 0, 0.25))) * 5
      : Math.sin(frac * Math.PI) * 5.8 + (this.mode === 'scrubbing' ? 2.2 : 0);

    const sdf = (x, y) => {
      let d = sdCapsuleH(x, y, CX, CY, w, BASE_H);
      if (bulgeBoost > 0.15) d = smin(d, sdCircle(x, y, px, CY, 25 + bulgeBoost), 24);
      return d;
    };
    this.applyGlass(sdf, { x0: CX - w * 0.5 - 28, x1: CX + w * 0.5 + 28, y0: CY - 50, y1: CY + 50 });

    const trail = this.q('.trail-rect');
    const pc = this.q('.puck-caustic');
    if (this.mode === 'done') {
      trail.setAttribute('opacity', '1');
      trail.setAttribute('x', (CX - 160).toFixed(1));
      trail.setAttribute('width', '320');
      pc.setAttribute('opacity', (1 - ease.outCubic(seg(this.doneT, 0, 0.4))).toFixed(3));
    } else if (frac > 0.01) {
      trail.setAttribute('opacity', clamp(frac * 6).toFixed(3));
      const left = CX - w * 0.5 - 4;
      trail.setAttribute('x', left.toFixed(1));
      trail.setAttribute('width', Math.max(0, px - left + 4).toFixed(1));
      pc.setAttribute('opacity', clamp(frac * 2.5).toFixed(3));
      pc.setAttribute('cx', px.toFixed(1));
    } else {
      trail.setAttribute('opacity', '0');
      pc.setAttribute('opacity', '0');
    }

    this.q('.lbl-slide').setAttribute('opacity', (this.mode === 'done' ? 0 : 1 - smoothstep(seg(frac, 0.08, 0.45))).toFixed(3));
    this.q('.lbl-trail').setAttribute('opacity', (this.mode === 'done' ? 0 : smoothstep(seg(frac, 0.6, 0.85)) * 0.92).toFixed(3));
    this.q('.target-notch').setAttribute('opacity', (this.mode === 'done' ? 0 : 1 - seg(frac, 0.82, 0.98)).toFixed(3));

    const puckOp = this.mode === 'done' ? 1 - ease.outCubic(seg(this.doneT, 0, 0.22)) : 1;
    this.puckEl.setAttribute('opacity', puckOp.toFixed(3));
    this.puckEl.setAttribute('transform', `translate(${px.toFixed(2)}, ${CY}) scale(${psc.toFixed(3)})`);
    this.q('.puck-arrow').setAttribute('transform', `translate(${(frac * 2.2).toFixed(2)}, 0)`);

    if (this.mode === 'done') {
      const dtDone = this.doneT;
      const lbl = this.q('.lbl-done');
      let tw = 64;
      try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
      const total = 15 + 7 + tw;
      const startX = CX - total * 0.5;
      const iconX = startX + 7.5;
      const textX = startX + 22;

      if (dtDone >= 0.16) this.wSpr.target = Math.max(DONE_W, Math.round(total + 46));

      const dIcon = this.q('.done-icon');
      dIcon.setAttribute('opacity', ease.outCubic(seg(dtDone, 0.14, 0.34)).toFixed(3));
      dIcon.setAttribute('transform', `translate(${iconX.toFixed(2)}, ${CY}) scale(${lerp(0.75, 1, ease.outBack(seg(dtDone, 0.14, 0.44), 1.5)).toFixed(3)})`);
      const chk = this.q('.chk');
      chk.setAttribute('stroke-dasharray', '25');
      chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(dtDone, 0.14, 0.44)))).toFixed(2));

      const tp = ease.outQuart(seg(dtDone, 0.24, 0.62));
      this.q('.done-clip-rect').setAttribute('x', (textX - 2).toFixed(2));
      this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
      lbl.setAttribute('x', textX.toFixed(2));
      lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
      const blur = (1 - tp) * 2;
      lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      animateSparkles(this.sparks, dtDone - 0.32, CX + DONE_W * 0.5 - 8, CY - BASE_H * 0.5 + 2);
    }

    return (
      this.mode === 'scrubbing' ||
      this.mode === 'auto' ||
      (this.mode === 'done' && this.doneT < 1.9) ||
      !this.puckX.settled() ||
      !this.wSpr.settled() ||
      !this.puckScale.settled(0.002)
    );
  }
}

customElements.define('pill-slide', PillSlide);
