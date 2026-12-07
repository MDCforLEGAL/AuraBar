// Shared 60 FPS Smoked Optical Glass & Caustics SDF Engine
// True 2D Signed-Distance-Field (C2 cubic smooth-min) + sub-pixel Marching Squares vector contour tracer.
// Renders multi-layered physical smoked glass: ambient shadow, dense smoked interior, top skylight crown,
// lower exit caustic bounce, crisp specular outer bevel, and subtle prismatic dispersion hairline.

export const STAGE_W = 420;
export const STAGE_H = 260;
export const CX = 210;
export const CY = 140;

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (v, a, b) => clamp((v - a) / (b - a));
export const smoothstep = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};

export const ease = {
  outCubic: (x) => 1 - Math.pow(1 - clamp(x), 3),
  inCubic: (x) => Math.pow(clamp(x), 3),
  inOutCubic: (x) => {
    x = clamp(x);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  outQuart: (x) => 1 - Math.pow(1 - clamp(x), 4),
  outQuint: (x) => 1 - Math.pow(1 - clamp(x), 5),
  inOutQuart: (x) => {
    x = clamp(x);
    return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
  },
  outBack: (x, s = 1.55) => {
    x = clamp(x);
    return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
  },
};

// ---------------------------------------------------------------------------
// 2D Signed Distance Primitives + C2 Cubic Smooth Minimum
// ---------------------------------------------------------------------------
export function sdCapsuleH(px, py, cx, cy, w, h) {
  const r = Math.max(1, h * 0.5);
  const halfSpan = Math.max(0, w * 0.5 - r);
  const dx = Math.max(0, Math.abs(px - cx) - halfSpan);
  const dy = py - cy;
  return Math.hypot(dx, dy) - r;
}

export function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

export function sdRoundBox(px, py, cx, cy, hw, hh, r, cosA = 1, sinA = 0) {
  const rx = px - cx;
  const ry = py - cy;
  const lx = rx * cosA + ry * sinA;
  const ly = -rx * sinA + ry * cosA;
  const qx = Math.abs(lx) - Math.max(0, hw - r);
  const qy = Math.abs(ly) - Math.max(0, hh - r);
  return (
    Math.hypot(qx > 0 ? qx : 0, qy > 0 ? qy : 0) +
    Math.min(qx > qy ? qx : qy, 0) -
    r
  );
}

export function smin(a, b, k) {
  if (k <= 0.001) return a < b ? a : b;
  const diff = Math.abs(a - b);
  if (diff >= k) return a < b ? a : b;
  const h = (k - diff) / k;
  return (a < b ? a : b) - h * h * h * k * (1 / 6);
}

// ---------------------------------------------------------------------------
// Fast Zero-GC Sub-Pixel Marching Squares -> Smooth Closed SVG Path
// ---------------------------------------------------------------------------
const GRID_STEP = 4;
const GRID_X0 = 12;
const GRID_Y0 = 8;
const GRID_COLS = 99;
const GRID_ROWS = 61;
const STRIDE = GRID_COLS + 1;
const MAX_EDGES = (GRID_COLS + 1) * (GRID_ROWS + 1) * 2;

const _field = new Float32Array((GRID_COLS + 1) * (GRID_ROWS + 1));
const _nextA = new Int32Array(MAX_EDGES).fill(-1);
const _nextB = new Int32Array(MAX_EDGES).fill(-1);
const _edgeX = new Float32Array(MAX_EDGES);
const _edgeY = new Float32Array(MAX_EDGES);
const _visited = new Uint8Array(MAX_EDGES);
const _activeEdges = new Int32Array(6144);

const MS_TABLE = [
  [], [[3, 0]], [[0, 1]], [[3, 1]],
  [[1, 2]], [[3, 2], [1, 0]], [[0, 2]], [[3, 2]],
  [[2, 3]], [[2, 0]], [[0, 3], [2, 1]], [[2, 1]],
  [[1, 3]], [[1, 0]], [[0, 3]], [],
];

export function evaluateField(sdfFn, bounds = null) {
  const ix0 = bounds ? Math.max(0, Math.floor((bounds.x0 - GRID_X0) / GRID_STEP)) : 0;
  const iy0 = bounds ? Math.max(0, Math.floor((bounds.y0 - GRID_Y0) / GRID_STEP)) : 0;
  const ix1 = bounds ? Math.min(GRID_COLS, Math.ceil((bounds.x1 - GRID_X0) / GRID_STEP)) : GRID_COLS;
  const iy1 = bounds ? Math.min(GRID_ROWS, Math.ceil((bounds.y1 - GRID_Y0) / GRID_STEP)) : GRID_ROWS;

  for (let iy = iy0; iy <= iy1; iy++) {
    const py = GRID_Y0 + iy * GRID_STEP;
    const rowOff = iy * STRIDE;
    for (let ix = ix0; ix <= ix1; ix++) {
      const px = GRID_X0 + ix * GRID_STEP;
      _field[rowOff + ix] = sdfFn(px, py);
    }
  }
  return { ix0, iy0, ix1, iy1 };
}

export function traceContourPath(iso, box) {
  const { ix0, iy0, ix1, iy1 } = box;
  let activeCount = 0;

  function addSeg(k1, x1, y1, k2, x2, y2) {
    if (_nextA[k1] === -1) {
      _activeEdges[activeCount++] = k1;
      _edgeX[k1] = x1;
      _edgeY[k1] = y1;
      _nextA[k1] = k2;
    } else {
      _nextB[k1] = k2;
    }
    if (_nextA[k2] === -1) {
      _activeEdges[activeCount++] = k2;
      _edgeX[k2] = x2;
      _edgeY[k2] = y2;
      _nextA[k2] = k1;
    } else {
      _nextB[k2] = k1;
    }
  }

  for (let iy = iy0; iy < iy1; iy++) {
    const row0 = iy * STRIDE;
    const row1 = (iy + 1) * STRIDE;
    const py = GRID_Y0 + iy * GRID_STEP;
    for (let ix = ix0; ix < ix1; ix++) {
      const v0 = _field[row0 + ix];
      const v1 = _field[row0 + ix + 1];
      const v2 = _field[row1 + ix + 1];
      const v3 = _field[row1 + ix];

      let code = 0;
      if (v0 < iso) code |= 1;
      if (v1 < iso) code |= 2;
      if (v2 < iso) code |= 4;
      if (v3 < iso) code |= 8;
      if (code === 0 || code === 15) continue;

      let segs = MS_TABLE[code];
      if (code === 5 || code === 10) {
        const centerInside = (v0 + v1 + v2 + v3) * 0.25 < iso;
        if (code === 5) segs = centerInside ? [[3, 2], [1, 0]] : [[3, 0], [1, 2]];
        else segs = centerInside ? [[0, 3], [2, 1]] : [[0, 1], [2, 3]];
      }

      const px = GRID_X0 + ix * GRID_STEP;
      for (let s = 0; s < segs.length; s++) {
        const eA = segs[s][0];
        const eB = segs[s][1];
        let kA, xA, yA, kB, xB, yB;

        if (eA === 0) {
          kA = (row0 + ix) * 2;
          xA = px + clamp((iso - v0) / (v1 - v0 || 1e-6)) * GRID_STEP;
          yA = py;
        } else if (eA === 1) {
          kA = (row0 + ix + 1) * 2 + 1;
          xA = px + GRID_STEP;
          yA = py + clamp((iso - v1) / (v2 - v1 || 1e-6)) * GRID_STEP;
        } else if (eA === 2) {
          kA = (row1 + ix) * 2;
          xA = px + clamp((iso - v3) / (v2 - v3 || 1e-6)) * GRID_STEP;
          yA = py + GRID_STEP;
        } else {
          kA = (row0 + ix) * 2 + 1;
          xA = px;
          yA = py + clamp((iso - v0) / (v3 - v0 || 1e-6)) * GRID_STEP;
        }

        if (eB === 0) {
          kB = (row0 + ix) * 2;
          xB = px + clamp((iso - v0) / (v1 - v0 || 1e-6)) * GRID_STEP;
          yB = py;
        } else if (eB === 1) {
          kB = (row0 + ix + 1) * 2 + 1;
          xB = px + GRID_STEP;
          yB = py + clamp((iso - v1) / (v2 - v1 || 1e-6)) * GRID_STEP;
        } else if (eB === 2) {
          kB = (row1 + ix) * 2;
          xB = px + clamp((iso - v3) / (v2 - v3 || 1e-6)) * GRID_STEP;
          yB = py + GRID_STEP;
        } else {
          kB = (row0 + ix) * 2 + 1;
          xB = px;
          yB = py + clamp((iso - v0) / (v3 - v0 || 1e-6)) * GRID_STEP;
        }

        if (kA !== kB) addSeg(kA, xA, yA, kB, xB, yB);
      }
    }
  }

  let d = '';
  for (let i = 0; i < activeCount; i++) {
    const start = _activeEdges[i];
    if (_visited[start]) continue;

    const pts = [];
    let prev = -1;
    let curr = start;
    let guard = 0;
    while (curr !== -1 && !_visited[curr] && guard++ < 4096) {
      _visited[curr] = 1;
      pts.push(_edgeX[curr], _edgeY[curr]);
      const n1 = _nextA[curr];
      const n2 = _nextB[curr];
      const next = n1 !== prev && n1 !== -1 ? n1 : n2 !== prev ? n2 : -1;
      prev = curr;
      curr = next;
    }

    const n = pts.length >> 1;
    if (n < 4) continue;

    const sx = new Float32Array(n);
    const sy = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const jp = (j - 1 + n) % n;
      const jn = (j + 1) % n;
      sx[j] = pts[j * 2] * 0.66 + (pts[jp * 2] + pts[jn * 2]) * 0.17;
      sy[j] = pts[j * 2 + 1] * 0.66 + (pts[jp * 2 + 1] + pts[jn * 2 + 1]) * 0.17;
    }

    const stridePt = n > 28 ? 2 : 1;
    const rx = [];
    const ry = [];
    for (let j = 0; j < n; j += stridePt) {
      rx.push(sx[j]);
      ry.push(sy[j]);
    }
    const m = rx.length;
    if (m < 3) continue;

    const mx0 = (rx[m - 1] + rx[0]) * 0.5;
    const my0 = (ry[m - 1] + ry[0]) * 0.5;
    d += `M${mx0.toFixed(2)},${my0.toFixed(2)}`;
    for (let j = 0; j < m; j++) {
      const jn = (j + 1) % m;
      const mx = (rx[j] + rx[jn]) * 0.5;
      const my = (ry[j] + ry[jn]) * 0.5;
      d += `Q${rx[j].toFixed(2)},${ry[j].toFixed(2)} ${mx.toFixed(2)},${my.toFixed(2)}`;
    }
    d += 'Z';
  }

  for (let i = 0; i < activeCount; i++) {
    const k = _activeEdges[i];
    _nextA[k] = -1;
    _nextB[k] = -1;
    _visited[k] = 0;
  }

  return d;
}

// ---------------------------------------------------------------------------
// 1D Frame-Rate Independent Spring Solver
// ---------------------------------------------------------------------------
export class Spring {
  constructor(value = 0, stiffness = 260, damping = 23) {
    this.v = value;
    this.target = value;
    this.vel = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  set(val) {
    this.v = val;
    this.target = val;
    this.vel = 0;
  }
  bump(impulse) {
    this.vel += impulse;
  }
  step(dt) {
    const steps = dt > 0.02 ? 2 : 1;
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = (this.target - this.v) * this.stiffness;
      const damp = this.vel * this.damping;
      this.vel += (force - damp) * h;
      this.v += this.vel * h;
    }
    return this.v;
  }
  settled(eps = 0.04) {
    return Math.abs(this.v - this.target) < eps && Math.abs(this.vel) < eps * 3.5;
  }
}

export function lerpColor(hexA, hexB, t) {
  t = clamp(t);
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return `rgb(${Math.round(ar + (br - ar) * t)},${Math.round(ag + (bg - ag) * t)},${Math.round(ab + (bb - ab) * t)})`;
}

// ---------------------------------------------------------------------------
// Opt-in Procedural Tactile Foley (Web Audio API — crystal/glass timbre!)
// ---------------------------------------------------------------------------
let _audioCtx = null;
function getAudio() {
  if (!window.__GOO_SOUND__) return null;
  if (!_audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    _audioCtx = new AC();
  }
  if (_audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
  return _audioCtx;
}

export const foley = {
  pop(freq = 540, dur = 0.09, vol = 0.05) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.42, now + dur);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  },
  click(freq = 1650, vol = 0.036) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.028);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  },
  chime(base = 659.25) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    [base, base * 1.25, base * 1.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.052;
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.038, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  },
};

// Reusable refractive crystal dewdrop micro-orbs (bright specular highlight + chromatic rim)
export function sparklesMarkup(accent, glintColor, count = 3) {
  const radii = [3.6, 2.3, 1.9, 2.8];
  let s = '';
  for (let i = 0; i < count; i++) {
    const r = radii[i % radii.length];
    s += `<g class="glass-spark" data-b="${i}" opacity="0">
      <circle cx="0" cy="0" r="${r}" fill="${glintColor}" fill-opacity="0.18" stroke="${accent}" stroke-opacity="0.78" stroke-width="0.85"/>
      <circle cx="${(-r * 0.34).toFixed(2)}" cy="${(-r * 0.34).toFixed(2)}" r="${(r * 0.38).toFixed(2)}" fill="#FFFFFF" fill-opacity="0.96"/>
    </g>`;
  }
  return s;
}

export function animateSparkles(nodes, tSincePop, originX, originY) {
  // AuraBar hangs from the top of the screen, so glints settle downward into open space.
  const seeds = [
    { dx: 14, dy: 22, delay: 0.0, drift: 6 },
    { dx: 5, dy: 11, delay: 0.11, drift: -4 },
    { dx: 23, dy: 14, delay: 0.20, drift: 7 },
    { dx: -15, dy: 16, delay: 0.08, drift: -6 },
  ];
  nodes.forEach((el, i) => {
    const b = seeds[i % seeds.length];
    const bt = seg(tSincePop, b.delay, b.delay + 1.08);
    if (bt <= 0 || bt >= 1) {
      el.setAttribute('opacity', '0');
      return;
    }
    const fall = ease.outCubic(bt);
    const bx = originX + b.dx * 0.6 + Math.sin(bt * Math.PI * 1.6) * b.drift * 0.4;
    const by = originY + b.dy * fall + fall * 14;
    const sc = lerp(0.35, 1.06, ease.outBack(clamp(bt / 0.34), 1.6)) * (1 - seg(bt, 0.7, 1) * 0.35);
    const op = clamp(bt / 0.16) * (1 - seg(bt, 0.62, 1));
    el.setAttribute('transform', `translate(${bx.toFixed(2)}, ${by.toFixed(2)}) scale(${sc.toFixed(3)})`);
    el.setAttribute('opacity', op.toFixed(3));
  });
}

// Shared SVG helper for the physical Smoked Optical Glass shell layers!
// Renders: 1) Cast shadow + smoked optical glass body  2) Clipped contents + top skylight reflection
//          3) Subtle chromatic caustic inner rim      4) Razor-crisp specular outer bevel
export function glassShellMarkup(u, innerContentMarkup, extraClass = 'clickable') {
  return `
    <!-- 1. Smoked optical glass body with deep cast ambient shadow -->
    <path class="glass-body ${extraClass}" d="" fill="url(#${u}-glass-body)" filter="url(#${u}-glass-shadow)"/>

    <!-- 2. Clipped optical interior -->
    <g clip-path="url(#${u}-glass-clip)">
      ${innerContentMarkup}
      <!-- Top curved skylight crown reflection (sits OVER internal fluid so fluid lives INSIDE the glass!) -->
      <path class="glass-crown" d="" fill="url(#${u}-glass-crown)" pointer-events="none"/>
      <!-- Subtle bottom exit caustic bounce -->
      <path class="glass-bounce" d="" fill="url(#${u}-glass-bounce)" pointer-events="none"/>
    </g>

    <!-- 3. Subtle chromatic dispersion caustic inner hairline (iso = -1.6px) -->
    <path class="glass-caustic" d="" fill="none" stroke="url(#${u}-caustic-rim)" stroke-width="1.25" stroke-opacity="0.52" pointer-events="none"/>

    <!-- 4. Razor-sharp top-lit specular outer glass bevel (iso = 0px) -->
    <path class="glass-bevel" d="" fill="none" stroke="url(#${u}-specular-rim)" stroke-width="1.15" pointer-events="none"/>
  `;
}

// ---------------------------------------------------------------------------
// Smoked Optical Glass Base Class (GooStageBase)
// ---------------------------------------------------------------------------
let _uidSeq = 0;

export class GooStageBase extends HTMLElement {
  constructor(hint = 'Click to trigger') {
    super();
    this.uid = `og${++_uidSeq}`;
    this.hintText = hint;
    this.attachShadow({ mode: 'open' });
    this._raf = 0;
    this._lastNow = 0;
  }

  connectedCallback() {
    const u = this.uid;
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          height: 100%;
          position: relative;
          background: var(--stage-bg, #08090C);
          user-select: none;
          -webkit-user-select: none;
          touch-action: none;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", system-ui, sans-serif;
        }
        svg.stage {
          width: 100%;
          height: 100%;
          display: block;
          overflow: visible;
        }
        text {
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", system-ui, sans-serif;
          pointer-events: none;
        }
        .t-main {
          font-size: 14px;
          font-weight: 500;
          letter-spacing: -0.014em;
          fill: #ECEFF5;
        }
        .t-muted {
          font-size: 13.5px;
          font-weight: 480;
          letter-spacing: -0.012em;
          fill: #8E97A8;
        }
        .t-done {
          font-size: 14px;
          font-weight: 560;
          letter-spacing: -0.014em;
          fill: #FFFFFF;
        }
        .t-meta {
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0.01em;
          fill: #8B94A6;
          text-anchor: middle;
        }
        .t-hint {
          font-size: 10.5px;
          font-weight: 480;
          fill: #555D6E;
          text-anchor: middle;
          opacity: 0;
          transition: opacity 220ms ease;
        }
        :host(:hover) .t-hint.visible {
          opacity: 0.92;
        }
        .clickable { cursor: pointer; }
        .grabbable { cursor: grab; }
        .grabbable.grabbing { cursor: grabbing; }
        ${this.extraCss()}
      </style>
      <svg class="stage" viewBox="0 0 ${STAGE_W} ${STAGE_H}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <!-- Deep physical cast shadow anchoring glass onto obsidian studio floor -->
          <filter id="${u}-glass-shadow" x="-35%" y="-45%" width="170%" height="210%">
            <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000000" flood-opacity="0.72"/>
            <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000000" flood-opacity="0.48"/>
          </filter>
          <!-- Crisp floating lens/puck shadow -->
          <filter id="${u}-lens-shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000000" flood-opacity="0.58"/>
            <feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-color="#000000" flood-opacity="0.4"/>
          </filter>
          <!-- Subtle optical bloom for luminous filaments -->
          <filter id="${u}-bloom" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="3.2" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>

          <!-- Smoked optical glass body density gradient -->
          <linearGradient id="${u}-glass-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1D222E" stop-opacity="0.92"/>
            <stop offset="46%" stop-color="#13161F" stop-opacity="0.94"/>
            <stop offset="100%" stop-color="#0D0F16" stop-opacity="0.97"/>
          </linearGradient>

          <!-- Curved top skylight specular reflection band -->
          <linearGradient id="${u}-glass-crown" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.16"/>
            <stop offset="22%" stop-color="#E2ECFF" stop-opacity="0.055"/>
            <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </linearGradient>

          <!-- Subtle lower glass exit caustic bounce -->
          <linearGradient id="${u}-glass-bounce" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#93C5FD" stop-opacity="0"/>
            <stop offset="76%" stop-color="#93C5FD" stop-opacity="0"/>
            <stop offset="96%" stop-color="#CBD5F5" stop-opacity="0.08"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.13"/>
          </linearGradient>

          <!-- Top-lit razor-sharp outer specular glass rim -->
          <linearGradient id="${u}-specular-rim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.38"/>
            <stop offset="28%" stop-color="#D8E2F4" stop-opacity="0.15"/>
            <stop offset="72%" stop-color="#94A3B8" stop-opacity="0.08"/>
            <stop offset="100%" stop-color="#E2ECFF" stop-opacity="0.22"/>
          </linearGradient>

          <!-- Whisper prismatic chromatic dispersion caustic hairline -->
          <linearGradient id="${u}-caustic-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#7DD3FC" stop-opacity="0.65"/>
            <stop offset="32%" stop-color="#E0E7FF" stop-opacity="0.28"/>
            <stop offset="68%" stop-color="#C4B5FD" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#FDBA74" stop-opacity="0.52"/>
          </linearGradient>

          <!-- Clip path updated every frame from live SDF contour -->
          <clipPath id="${u}-glass-clip"><path class="glass-clip" d=""/></clipPath>

          ${this.defs(u)}
        </defs>

        <!-- Ultra-subtle dark architectural studio surface reflection line (never a loud neon blob) -->
        ${this.markup(u)}
        <text class="t-hint visible" x="${CX}" y="238">${this.hintText}</text>
      </svg>
    `;
    this.svg = this.shadowRoot.querySelector('svg.stage');
    this.hintEl = this.shadowRoot.querySelector('.t-hint');
    this.glassEls = {
      body: this.q('.glass-body'),
      crown: this.q('.glass-crown'),
      bounce: this.q('.glass-bounce'),
      caustic: this.q('.glass-caustic'),
      bevel: this.q('.glass-bevel'),
      clip: this.q('.glass-clip'),
    };
    this.setup();
    this.stepFrame(0.016);
  }

  disconnectedCallback() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  extraCss() { return ''; }
  defs(u) { return ''; }
  markup(u) { return ''; }
  setup() {}
  stepFrame(dt) { return false; }
  play() {}
  reset() {}
  toggle() { this.play(); }

  q(sel) { return this.shadowRoot.querySelector(sel); }
  qa(sel) { return Array.from(this.shadowRoot.querySelectorAll(sel)); }

  svgPoint(e) {
    const rect = this.svg.getBoundingClientRect();
    const scale = Math.min(rect.width / STAGE_W, rect.height / STAGE_H);
    const ox = rect.left + (rect.width - STAGE_W * scale) * 0.5;
    const oy = rect.top + (rect.height - STAGE_H * scale) * 0.5;
    return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
  }

  setHint(text, show = true) {
    if (!this.hintEl) return;
    if (text != null) this.hintEl.textContent = text;
    this.hintEl.classList.toggle('visible', show);
  }

  kick() {
    if (!this._raf) {
      this._lastNow = performance.now();
      this._raf = requestAnimationFrame((now) => this._loop(now));
    }
  }

  _loop(now) {
    this._raf = 0;
    const dt = Math.min(0.033, Math.max(0.001, (now - this._lastNow) / 1000));
    this._lastNow = now;
    if (this.stepFrame(dt)) {
      this._raf = requestAnimationFrame((n) => this._loop(n));
    }
  }

  // Evaluate SDF and update all concentric smoked optical glass layers (0px body/bevel + -1.8px caustic inner rim)
  applyGlass(sdfFn, bounds) {
    const box = evaluateField(sdfFn, bounds);
    const bodyD = traceContourPath(0, box);
    const innerCausticD = traceContourPath(-1.8, box);
    const g = this.glassEls;
    if (g.body) g.body.setAttribute('d', bodyD);
    if (g.crown) g.crown.setAttribute('d', bodyD);
    if (g.bounce) g.bounce.setAttribute('d', bodyD);
    if (g.bevel) g.bevel.setAttribute('d', bodyD);
    if (g.clip) g.clip.setAttribute('d', bodyD);
    if (g.caustic) g.caustic.setAttribute('d', innerCausticD);
    return box;
  }
}
