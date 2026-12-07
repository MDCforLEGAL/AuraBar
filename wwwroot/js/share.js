// 6. Share Bloom — Smoked Optical Glass Satellite Lenses (downward pass)
// AuraBar hangs from the top edge, so the 4 floating smoked-crystal lenses fan out in a DOWNWARD
// arc via snapping refractive liquid bridges -> hover ignites a lens's internal chromatic caustic
// -> click any lens to re-absorb with an azure optical splash -> Air sent.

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

const PILL_Y = CY - 10;
const BASE_W = 148;
const BASE_H = 52;
const DONE_W = 142;

// AuraBar hangs from the top edge, so the four lenses fan out in a downward arc where the
// whole bloom (orbs + smin bridges) stays on screen.
const ORBS = [
  { id: 'link', label: 'Link copied',  ax: CX - 96, ay: PILL_Y + 54, color: '#A5B4FC' },
  { id: 'mail', label: 'Mail drafted', ax: CX - 34, ay: PILL_Y + 72, color: '#7DD3FC' },
  { id: 'air',  label: 'Air sent',     ax: CX + 34, ay: PILL_Y + 72, color: '#5EEAD4' },
  { id: 'chat', label: 'Sent to chat', ax: CX + 96, ay: PILL_Y + 54, color: '#6EE7B7' },
];

export class PillShare extends GooStageBase {
  constructor() {
    super('Click Share to bloom lenses');
    this.mode = 'idle';
    this.autoDemo = false;
    this.openT = 0;
    this.absT = 0;
    this.doneT = 0;
    this.chosen = 2;
    this.hovered = -1;
    this.wSpr = new Spring(BASE_W, 250, 22);
    this.scaleSpr = new Spring(1, 340, 24);
    this.orbSprs = ORBS.map(() => new Spring(0, 210, 19));
    this.flags = {};
  }

  defs(u) {
    return `
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${PILL_Y - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-sky-wipe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#38BDF8" stop-opacity="0"/>
        <stop offset="12%" stop-color="#0284C7" stop-opacity="0.84"/>
        <stop offset="100%" stop-color="#0369A1" stop-opacity="0.92"/>
      </linearGradient>
      <radialGradient id="${u}-orb-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#7DD3FC" stop-opacity="0.52"/>
        <stop offset="65%" stop-color="#38BDF8" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
      </radialGradient>
    `;
  }

  _orbIcon(id) {
    if (id === 'link') {
      return `<path d="M-4.5 1.5 L-1.5 4.5 a3.2 3.2 0 0 0 4.5 0 L5.5 2 a3.2 3.2 0 0 0 0 -4.5 M4.5 -1.5 L1.5 -4.5 a3.2 3.2 0 0 0 -4.5 0 L-5.5 -2 a3.2 3.2 0 0 0 0 4.5"/>`;
    }
    if (id === 'mail') {
      return `<rect x="-6.8" y="-4.8" width="13.6" height="9.6" rx="1.8"/><path d="M-6.2 -3.8 L0 1.2 L6.2 -3.8"/>`;
    }
    if (id === 'air') {
      return `<path d="M-6.2 -0.6 L6.2 -5.4 L1.8 6.6 L-0.8 1.4 Z"/><line x1="-0.8" y1="1.4" x2="6.2" y2="-5.4"/>`;
    }
    return `<path d="M-6.2 -4.8 H6.2 a1.6 1.6 0 0 1 1.6 1.6 V2.4 a1.6 1.6 0 0 1 -1.6 1.6 H-1.4 L-5.2 6.8 V4 H-6.2 a1.6 1.6 0 0 1 -1.6 -1.6 V-3.2 a1.6 1.6 0 0 1 1.6 -1.6 Z"/>`;
  }

  markup(u) {
    const inner = `
      <!-- Subtle internal hover caustic hotspot inside hovered satellite lens -->
      <circle class="hover-caustic" cx="${CX}" cy="${PILL_Y}" r="24" fill="url(#${u}-orb-glow)" opacity="0" pointer-events="none"/>

      <!-- Idle [↑ Share] <-> [× Close] -->
      <g class="idle-content">
        <g class="share-ic" transform="translate(${CX - 28}, ${PILL_Y})" fill="none" stroke="#DCE2EE" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M-5.8 1.5 v3.8 a1.8 1.8 0 0 0 1.8 1.8 h8 a1.8 1.8 0 0 0 1.8 -1.8 v-3.8"/>
          <path d="M0 2.5 v-9.5 M-3.5 -3.6 L0 -7.2 L3.5 -3.6"/>
        </g>
        <g class="close-ic" transform="translate(${CX - 26}, ${PILL_Y})" fill="none" stroke="#9BA3B5" stroke-width="1.8" stroke-linecap="round" opacity="0">
          <line x1="-4.4" y1="-4.4" x2="4.4" y2="4.4"/>
          <line x1="4.4" y1="-4.4" x2="-4.4" y2="4.4"/>
        </g>
        <text class="t-main lbl-share" x="${CX + 12}" y="${PILL_Y + 5}" text-anchor="middle">Share</text>
      </g>

      <rect class="wipe-rect" x="50" y="${PILL_Y - 36}" width="320" height="72" fill="url(#${u}-sky-wipe)" opacity="0" pointer-events="none"/>

      <g class="done-icon" transform="translate(${CX - 38}, ${PILL_Y})" opacity="0">
        <path class="chk" d="M-6.5 0.4 L-2 4.9 L7 -4.6" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX - 20}" y="${PILL_Y + 5}" text-anchor="start" opacity="0">Air sent</text>
      </g>
    `;

    const orbIcons = ORBS.map(
      (o, i) => `
      <g class="orb-hit clickable" data-idx="${i}" transform="translate(${CX}, ${PILL_Y})" opacity="0">
        <circle cx="0" cy="0" r="21" fill="transparent"/>
        <g class="orb-ic" fill="none" stroke="#D7DFEE" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          ${this._orbIcon(o.id)}
        </g>
      </g>`
    ).join('');

    return `
      <g class="scale-wrap" transform="translate(${CX},${PILL_Y})">
        <g transform="translate(${-CX},${-PILL_Y})">
          ${glassShellMarkup(u, inner)}
        </g>
      </g>
      <g class="orbs-layer">${orbIcons}</g>
      <g class="sparkles">${sparklesMarkup('#38BDF8', '#BAE6FD', 3)}</g>
    `;
  }

  setup() {
    this.orbEls = this.qa('.orb-hit');
    this.sparks = this.qa('.glass-spark');
    const hit = this.glassEls.body;

    hit.addEventListener('pointerdown', () => {
      if (this.mode === 'idle') { this.scaleSpr.target = 0.96; this.kick(); }
    });
    hit.addEventListener('pointerup', () => {
      this.scaleSpr.target = 1;
      if (this.mode === 'idle') this._open(false);
      else this.reset();
      this.kick();
    });

    this.orbEls.forEach((orbEl, idx) => {
      orbEl.addEventListener('pointerenter', () => { this.hovered = idx; this.kick(); });
      orbEl.addEventListener('pointerleave', () => { if (this.hovered === idx) this.hovered = -1; this.kick(); });
      orbEl.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        if (this.mode === 'open') this._pickOrb(idx);
      });
    });
  }

  _open(auto = false) {
    this.mode = 'open';
    this.autoDemo = auto;
    this.openT = 0;
    this.flags = {};
    this.wSpr.target = 122;
    this.orbSprs.forEach((s) => { s.target = 1; });
    foley.pop(520, 0.09, 0.05);
    this.setHint('Pick a lens to share', true);
    this.kick();
  }

  _pickOrb(idx) {
    this.chosen = idx;
    this.mode = 'absorbing';
    this.absT = 0;
    this.q('.lbl-done').textContent = ORBS[idx].label;
    this.orbSprs.forEach((s) => { s.target = 0; });
    foley.pop(640, 0.09, 0.05);
    this.setHint(null, false);
    this.kick();
  }

  play() {
    if (this.mode === 'open') { this._pickOrb(2); return; }
    if (this.mode === 'absorbing') return;
    if (this.mode === 'done') { this.reset(); setTimeout(() => this._open(true), 240); return; }
    this._open(true);
  }

  reset() {
    this.mode = 'idle';
    this.autoDemo = false;
    this.openT = 0;
    this.absT = 0;
    this.doneT = 0;
    this.hovered = -1;
    this.wSpr.target = BASE_W;
    this.scaleSpr.target = 1;
    this.orbSprs.forEach((s) => { s.target = 0; });
    this.q('.idle-content').setAttribute('opacity', '1');
    this.q('.lbl-share').textContent = 'Share';
    this.q('.share-ic').setAttribute('opacity', '1');
    this.q('.close-ic').setAttribute('opacity', '0');
    this.q('.hover-caustic').setAttribute('opacity', '0');
    this.q('.wipe-rect').setAttribute('opacity', '0');
    this.q('.done-icon').setAttribute('opacity', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Click Share to bloom lenses', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.mode === 'open') {
      this.openT += dt;
      if (this.autoDemo && this.openT >= 1.15) this._pickOrb(2);
    } else if (this.mode === 'absorbing') {
      this.absT += dt;
      if (this.absT >= 0.42 && !this.flags.doneTrig) {
        this.flags.doneTrig = true;
        this.mode = 'done';
        this.doneT = 0;
        foley.chime(659.25);
        this.setHint('Click to replay', true);
      }
    } else if (this.mode === 'done') {
      this.doneT += dt;
    }

    const w = this.wSpr.step(dt);
    const sc = this.scaleSpr.step(dt);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${PILL_Y}) scale(${sc.toFixed(4)})`);

    const orbStates = ORBS.map((o, i) => {
      const delay = i * 0.045;
      const spr = this.orbSprs[i];
      if (this.mode === 'open') spr.target = this.openT > delay ? 1 : 0;
      else if (this.mode === 'absorbing') spr.target = 0;
      const p = clamp(spr.step(dt), 0, 1.15);
      const hoverLift = this.mode === 'open' && this.hovered === i ? -4.5 : 0;
      const ox = lerp(CX, o.ax, p);
      const oy = lerp(PILL_Y, o.ay + hoverLift, p);
      const r = lerp(12, this.hovered === i ? 20.5 : 18.5, clamp(p));
      const k = lerp(34, 10, smoothstep(seg(p, 0.45, 0.85)));
      return { p, ox, oy, r, k };
    });

    const hc = this.q('.hover-caustic');
    if (this.mode === 'open' && this.hovered >= 0) {
      const os = orbStates[this.hovered];
      hc.setAttribute('opacity', '0.95');
      hc.setAttribute('cx', os.ox.toFixed(1));
      hc.setAttribute('cy', os.oy.toFixed(1));
    } else {
      hc.setAttribute('opacity', '0');
    }

    const splash = this.mode === 'absorbing' ? Math.sin(seg(this.absT, 0.14, 0.42) * Math.PI) * 6 : 0;
    const sdf = (px, py) => {
      let d = sdCapsuleH(px, py, CX, PILL_Y, w, BASE_H + splash * 0.4);
      for (let i = 0; i < orbStates.length; i++) {
        const os = orbStates[i];
        if (os.p > 0.03) d = smin(d, sdCircle(px, py, os.ox, os.oy, os.r), os.k);
      }
      return d;
    };
    this.applyGlass(sdf, { x0: 70, x1: 350, y0: Math.max(12, PILL_Y - BASE_H * 0.5 - 18), y1: PILL_Y + 104 });

    this.orbEls.forEach((el, i) => {
      const os = orbStates[i];
      const op = ease.outCubic(seg(os.p, 0.35, 0.78));
      el.setAttribute('opacity', op.toFixed(3));
      el.style.pointerEvents = this.mode === 'open' && os.p > 0.7 ? 'auto' : 'none';
      const icScale = lerp(0.65, this.hovered === i ? 1.12 : 1, clamp(os.p));
      el.setAttribute('transform', `translate(${os.ox.toFixed(2)}, ${os.oy.toFixed(2)}) scale(${icScale.toFixed(3)})`);
      el.querySelector('.orb-ic').setAttribute('stroke', this.hovered === i ? ORBS[i].color : '#D7DFEE');
    });

    if (this.mode === 'open') {
      this.q('.lbl-share').textContent = 'Close';
      this.q('.share-ic').setAttribute('opacity', '0');
      this.q('.close-ic').setAttribute('opacity', '1');
    } else if (this.mode === 'idle') {
      this.q('.lbl-share').textContent = 'Share';
      this.q('.share-ic').setAttribute('opacity', '1');
      this.q('.close-ic').setAttribute('opacity', '0');
    }

    if (this.mode === 'done') {
      const dtDone = this.doneT;
      this.q('.idle-content').setAttribute('opacity', (1 - ease.outCubic(seg(dtDone, 0, 0.22))).toFixed(3));

      const wipeP = ease.inOutCubic(seg(dtDone, 0, 0.42));
      const wr = this.q('.wipe-rect');
      wr.setAttribute('opacity', '1');
      wr.setAttribute('x', lerp(CX + 120, CX - 160, wipeP).toFixed(2));

      const lbl = this.q('.lbl-done');
      let tw = 58;
      try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
      const total = 15 + 7 + tw;
      const startX = CX - total * 0.5;
      const iconX = startX + 7.5;
      const textX = startX + 22;

      this.wSpr.target = Math.max(DONE_W, Math.round(total + 46));

      const dIcon = this.q('.done-icon');
      dIcon.setAttribute('opacity', ease.outCubic(seg(dtDone, 0.16, 0.36)).toFixed(3));
      dIcon.setAttribute('transform', `translate(${iconX.toFixed(2)}, ${PILL_Y}) scale(${lerp(0.75, 1, ease.outBack(seg(dtDone, 0.16, 0.46), 1.5)).toFixed(3)})`);
      const chk = this.q('.chk');
      chk.setAttribute('stroke-dasharray', '25');
      chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(dtDone, 0.16, 0.46)))).toFixed(2));

      const tp = ease.outQuart(seg(dtDone, 0.24, 0.62));
      this.q('.done-clip-rect').setAttribute('x', (textX - 2).toFixed(2));
      this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
      lbl.setAttribute('x', textX.toFixed(2));
      lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
      const blur = (1 - tp) * 2;
      lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      animateSparkles(this.sparks, dtDone - 0.32, CX + DONE_W * 0.5 - 8, PILL_Y + BASE_H * 0.5 - 2);
    }

    const orbsBusy = this.orbSprs.some((s) => !s.settled(0.004));
    return (
      this.mode === 'open' ||
      this.mode === 'absorbing' ||
      (this.mode === 'done' && this.doneT < 1.9) ||
      orbsBusy ||
      !this.wSpr.settled() ||
      !this.scaleSpr.settled(0.002)
    );
  }
}

customElements.define('pill-share', PillShare);
