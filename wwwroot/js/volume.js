// 5. Elastic Volume — Smoked Optical Glass + Sapphire Liquid Light + Rubber-Band Overstretch
// Drag horizontally past 0% or 100% -> the ENTIRE smoked glass bar physically elongates and thins
// (volume-conserving elastic stretch!) with a razor-bright sapphire liquid meniscus & boost caustics.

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
  Spring,
  foley,
  sparklesMarkup,
  animateSparkles,
} from './goo-engine.js';

const BASE_W = 256;
const BASE_H = 54;

export class PillVolume extends GooStageBase {
  constructor() {
    super('Drag past edges to stretch');
    this.value = 0.56;
    this.valSpr = new Spring(0.56, 260, 24);
    this.overSpr = new Spring(0, 220, 17);
    this.autoPlaying = false;
    this.autoT = 0;
    this.burstT = -1;
    this._pid = null;
    this._startX = 0;
    this._startVal = 0.56;
    this._moved = false;
    this.flags = {};
  }

  defs(u) {
    return `
      <clipPath id="${u}-fill-clip"><rect class="fill-clip-rect" x="0" y="${CY - 50}" width="0" height="100"/></clipPath>
      <linearGradient id="${u}-sapphire-fluid" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#1D4ED8" stop-opacity="0.72"/>
        <stop offset="82%" stop-color="#2563EB" stop-opacity="0.82"/>
        <stop offset="100%" stop-color="#60A5FA" stop-opacity="0.95"/>
      </linearGradient>
      <radialGradient id="${u}-blue-caustic" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#93C5FD" stop-opacity="0.62"/>
        <stop offset="55%" stop-color="#3B82F6" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#3B82F6" stop-opacity="0"/>
      </radialGradient>
    `;
  }

  _speakerMarkup(color) {
    return `
      <g fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M-8 -3.2 H-4.2 L0.5 -7.2 V7.2 L-4.2 3.2 H-8 Z" fill="${color}" fill-opacity="0.16"/>
        <path class="arc-1" d="M3.8 -3.1 a4.6 4.6 0 0 1 0 6.2"/>
        <path class="arc-2" d="M6.6 -5.6 a8.2 8.2 0 0 1 0 11.2"/>
        <path class="arc-3" d="M9.4 -8 a11.8 11.8 0 0 1 0 16"/>
        <line class="mute-x" x1="3.8" y1="-3.5" x2="9.8" y2="3.5" opacity="0"/>
        <line class="mute-x2" x1="9.8" y1="-3.5" x2="3.8" y2="3.5" opacity="0"/>
      </g>
    `;
  }

  markup(u) {
    const inner = `
      <!-- Dim smoked-glass base readout -->
      <g class="spk-base" transform="translate(${CX - 94}, ${CY})">${this._speakerMarkup('#94A3B8')}</g>
      <text class="t-muted lbl-base" x="${CX - 54}" y="${CY + 5}" text-anchor="start" style="fill:#94A3B8">Volume</text>
      <text class="t-main pct-base" x="${CX + 104}" y="${CY + 5}" text-anchor="end" style="font-variant-numeric:tabular-nums; fill:#CBD5E1">56%</text>

      <!-- Internal sapphire optical fluid + illuminated crisp white readout via clip-path -->
      <g clip-path="url(#${u}-fill-clip)" pointer-events="none">
        <rect x="30" y="${CY - 50}" width="360" height="100" fill="url(#${u}-sapphire-fluid)"/>
        <g class="spk-inv" transform="translate(${CX - 94}, ${CY})">${this._speakerMarkup('#FFFFFF')}</g>
        <text class="t-done lbl-inv" x="${CX - 54}" y="${CY + 5}" text-anchor="start">Volume</text>
        <text class="t-done pct-inv" x="${CX + 104}" y="${CY + 5}" text-anchor="end" style="font-variant-numeric:tabular-nums">56%</text>
      </g>

      <!-- Luminous vertical refractive meniscus right at the liquid edge -->
      <g class="meniscus" pointer-events="none">
        <ellipse cx="0" cy="${CY}" rx="22" ry="30" fill="url(#${u}-blue-caustic)"/>
        <line x1="0" y1="${CY - 30}" x2="0" y2="${CY + 30}" stroke="#DBEAFE" stroke-width="1.35" stroke-opacity="0.88"/>
      </g>
    `;

    return `
      <g class="vol-hit grabbable">
        ${glassShellMarkup(u, inner, 'grabbable')}
      </g>
      <text class="t-meta tel" x="${CX}" y="${CY - 44}" opacity="0" style="fill:#60A5FA">Max boost</text>
      <g class="sparkles">${sparklesMarkup('#60A5FA', '#BFDBFE', 3)}</g>
    `;
  }

  setup() {
    this.hit = this.q('.vol-hit');
    this.sparks = this.qa('.glass-spark');

    this.hit.addEventListener('pointerdown', (e) => {
      this.autoPlaying = false;
      const pt = this.svgPoint(e);
      this._pid = e.pointerId;
      this._startX = pt.x;
      this._startVal = this.value;
      this._moved = false;
      this.hit.setPointerCapture(e.pointerId);
      this.hit.classList.add('grabbing');
      this.setHint(null, false);
      this.kick();
    });

    this.hit.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._pid) return;
      const pt = this.svgPoint(e);
      const dx = pt.x - this._startX;
      if (Math.abs(dx) > 4) this._moved = true;
      const raw = this._startVal + dx / BASE_W;

      if (raw > 1) { this.value = 1; this.overSpr.target = Math.tanh((raw - 1) * 2.2); }
      else if (raw < 0) { this.value = 0; this.overSpr.target = -Math.tanh(-raw * 2.2); }
      else { this.value = raw; this.overSpr.target = 0; }
      this.valSpr.target = this.value;
      this.kick();
    });

    const endDrag = (e) => {
      if (e.pointerId !== this._pid) return;
      this.hit.classList.remove('grabbing');
      try { this.hit.releasePointerCapture(e.pointerId); } catch {}
      this._pid = null;
      if (!this._moved) { this.play(); return; }
      if (this.overSpr.v > 0.35) { this.burstT = 0; foley.pop(640, 0.09, 0.05); }
      this.overSpr.target = 0;
      this.setHint('Drag past edges to stretch', true);
      this.kick();
    };
    this.hit.addEventListener('pointerup', endDrag);
    this.hit.addEventListener('pointercancel', endDrag);
  }

  play() {
    this.autoPlaying = true;
    this.autoT = 0;
    this.flags = {};
    this.burstT = -1;
    this.setHint(null, false);
    this.kick();
  }

  reset() {
    this.autoPlaying = false;
    this.value = 0.56;
    this.valSpr.target = 0.56;
    this.overSpr.target = 0;
    this.burstT = -1;
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Drag past edges to stretch', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.autoPlaying) {
      this.autoT += dt;
      const t = this.autoT;
      if (t < 0.72) {
        const p = ease.inOutCubic(t / 0.72);
        this.value = lerp(0.56, 0, p);
        this.valSpr.target = this.value;
        this.overSpr.target = p > 0.78 ? -ease.outCubic((p - 0.78) / 0.22) * 0.55 : 0;
      } else if (t < 1.05) {
        this.overSpr.target = 0;
      } else if (t < 2.15) {
        const p = ease.inOutCubic((t - 1.05) / 0.82);
        this.value = clamp(p);
        this.valSpr.target = this.value;
        this.overSpr.target = t > 1.75 ? ease.outCubic(clamp((t - 1.75) / 0.36)) * 0.92 : 0;
        if (t > 1.88 && !this.flags.max) { this.flags.max = true; foley.pop(620, 0.1, 0.05); }
      } else if (t < 2.65) {
        if (!this.flags.snap) { this.flags.snap = true; this.burstT = 0; foley.chime(659.25); }
        this.overSpr.target = 0;
      } else {
        this.autoPlaying = false;
        this.setHint('Drag past edges to stretch', true);
      }
    }

    if (this.burstT >= 0) {
      this.burstT += dt;
      if (this.burstT > 1.4) this.burstT = -1;
    }

    const v = clamp(this.valSpr.step(dt));
    const over = this.overSpr.step(dt);
    const absOver = Math.abs(over);

    const w = BASE_W + absOver * 30;
    const h = BASE_H - absOver * 9.5;
    const cx = CX + over * 18;

    const sdf = (px, py) => sdCapsuleH(px, py, cx, CY, w, h);
    this.applyGlass(sdf, { x0: cx - w * 0.5 - 24, x1: cx + w * 0.5 + 24, y0: CY - 46, y1: CY + 46 });

    const leftEdge = cx - w * 0.5;
    const fillX = leftEdge + w * v;
    const spkX = leftEdge + 34;
    const lblX = leftEdge + 62;
    const pctX = cx + w * 0.5 - 24;

    this.q('.spk-base').setAttribute('transform', `translate(${spkX.toFixed(2)}, ${CY})`);
    this.q('.spk-inv').setAttribute('transform', `translate(${spkX.toFixed(2)}, ${CY})`);
    this.q('.lbl-base').setAttribute('x', lblX.toFixed(2));
    this.q('.lbl-inv').setAttribute('x', lblX.toFixed(2));
    this.q('.pct-base').setAttribute('x', pctX.toFixed(2));
    this.q('.pct-inv').setAttribute('x', pctX.toFixed(2));

    const pctStr = `${Math.round(v * 100)}%`;
    this.q('.pct-base').textContent = pctStr;
    this.q('.pct-inv').textContent = pctStr;

    this.q('.fill-clip-rect').setAttribute('x', (leftEdge - 4).toFixed(2));
    this.q('.fill-clip-rect').setAttribute('width', ((w + 8) * v).toFixed(2));

    const men = this.q('.meniscus');
    const menOp = smoothstep(seg(v, 0.02, 0.08)) * (1 - smoothstep(seg(v, 0.96, 1.0)));
    men.setAttribute('opacity', menOp.toFixed(3));
    men.setAttribute('transform', `translate(${fillX.toFixed(2)}, 0)`);

    const a1 = smoothstep(seg(v, 0.02, 0.14));
    const a2 = smoothstep(seg(v, 0.32, 0.48));
    const a3 = smoothstep(seg(v, 0.66, 0.84));
    const mute = 1 - smoothstep(seg(v, 0.0, 0.05));
    this.qa('.arc-1').forEach((el) => el.setAttribute('opacity', a1.toFixed(3)));
    this.qa('.arc-2').forEach((el) => el.setAttribute('opacity', a2.toFixed(3)));
    this.qa('.arc-3').forEach((el) => el.setAttribute('opacity', a3.toFixed(3)));
    this.qa('.mute-x, .mute-x2').forEach((el) => el.setAttribute('opacity', mute.toFixed(3)));

    const tel = this.q('.tel');
    if (absOver > 0.22) {
      tel.setAttribute('opacity', clamp((absOver - 0.22) * 2.4).toFixed(3));
      tel.setAttribute('x', cx.toFixed(2));
      tel.textContent = over > 0 ? 'Max boost' : 'Muted';
      tel.setAttribute('fill', over > 0 ? '#60A5FA' : '#8B94A6');
    } else {
      tel.setAttribute('opacity', '0');
    }

    if (this.burstT >= 0) {
      animateSparkles(this.sparks, this.burstT, cx + w * 0.5 - 8, CY - h * 0.5 + 2);
    }

    return (
      this.autoPlaying ||
      this._pid !== null ||
      this.burstT >= 0 ||
      !this.valSpr.settled(0.002) ||
      !this.overSpr.settled(0.004)
    );
  }
}

customElements.define('pill-volume', PillVolume);
