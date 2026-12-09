// Clean Liquid Glass — real refraction for the AuraBar notch.
// Ported from the Themes branch optical study: rounded-rect SDF lensing, chromatic rim
// dispersion, frost micro-diffusion and a specular crown. The render loop stops completely
// when nothing moves, so an idle notch uses no GPU beyond the last static frame.

(function () {
  'use strict';

  const PRESETS = {
    hydro: {
      ior: 1.34,
      thickness: 16,
      bevel: 1.0,
      dispersion: 0.16,
      frost: 0.015,
      caustic: 1.15,
      rim: 0.22,
      wash: 0.085,
      tint: [0.68, 0.86, 1.0]
    },
    prism: {
      ior: 2.4,
      thickness: 40,
      bevel: 0.85,
      dispersion: 1.0,
      frost: 0.06,
      caustic: 1.5,
      rim: 0.34,
      wash: 0.1,
      tint: [0.8, 0.9, 1.0]
    },
    velvet: {
      ior: 1.52,
      thickness: 24,
      bevel: 1.1,
      dispersion: 0.22,
      frost: 0.78,
      caustic: 0.85,
      rim: 0.2,
      wash: 0.13,
      tint: [0.86, 0.9, 1.0]
    }
  };

  const VERTEX = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p.x*2.0-1.0,1.0-p.y*2.0,0.0,1.0);}';

  const FRAGMENT = `
    precision highp float;
    varying vec2 v;
    uniform vec2 u_res;
    uniform vec4 u_box;
    uniform float u_phase;
    uniform float u_ior;
    uniform float u_thick;
    uniform float u_bevel;
    uniform float u_disp;
    uniform float u_frost;
    uniform float u_caustic;
    uniform float u_rim;
    uniform float u_wash;
    uniform vec3 u_tint;

    float sdRound(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + r;
      return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
    }

    vec3 optics(vec2 p, float t) {
      float bands = 0.5 + 0.5 * sin(p.x * 0.045 + p.y * 0.032 + t * 0.8);
      vec3 cold = vec3(0.04, 0.08, 0.15);
      vec3 warm = vec3(0.24, 0.47, 0.82);
      vec3 col = mix(cold, warm, bands);
      col += 0.05 * vec3(sin(p.y * 0.07 + t), sin(p.x * 0.06 - t), sin((p.x + p.y) * 0.045));
      col += u_tint * 0.05;
      return col;
    }

    void main() {
      vec2 px = vec2(v.x * u_res.x, v.y * u_res.y);
      vec2 center = u_box.xy + u_box.zw * 0.5;
      vec2 p = px - center;
      vec2 halfSize = max(u_box.zw * 0.5, vec2(1.0));
      float radius = min(halfSize.y, 22.0);
      float d = sdRound(p, halfSize - 1.0, radius);
      float inside = 1.0 - smoothstep(-0.75, 0.75, d);

      if (inside <= 0.001) {
        discard;
      }

      vec2 grad = vec2(
        sdRound(p + vec2(1.0, 0.0), halfSize - 1.0, radius) - d,
        sdRound(p + vec2(0.0, 1.0), halfSize - 1.0, radius) - d
      );
      float gl = length(grad);
      vec2 n = gl > 0.0001 ? grad / gl : vec2(0.0);

      float edge = clamp(1.0 - (-d / max(u_bevel * 9.0 + 1.5, 1.0)), 0.0, 1.0);
      float thickness = clamp(-d / max(halfSize.y, 1.0), 0.0, 1.0);
      float lens = (1.0 - edge) * (1.0 - thickness);

      vec2 offset = n * (u_ior - 1.0) * (u_thick / 40.0) * (0.8 + lens * 2.6);
      vec2 refracted = px + offset;

      float spread = u_disp * 2.4;
      vec3 refr;
      refr.r = optics(refracted + n * spread, u_phase).r;
      refr.g = optics(refracted, u_phase).g;
      refr.b = optics(refracted - n * spread, u_phase).b;

      float frostMix = clamp(u_frost, 0.0, 1.0) * 0.6;
      vec2 frostOffset = vec2(0.9, 0.6) * (1.0 + sin(u_phase * 0.4) * 0.2);
      vec3 frostColor = (optics(refracted + frostOffset, u_phase) +
                         optics(refracted - frostOffset, u_phase)) * 0.5;
      refr = mix(refr, frostColor, frostMix);

      float rimBand = smoothstep(0.72, 1.0, edge) * (1.0 - smoothstep(0.97, 1.0, edge));
      float crown = pow(max(0.0, 1.0 - abs(edge - 0.93) * 5.0), 2.0);
      float topLight = smoothstep(0.2, -0.6, p.y / max(halfSize.y, 1.0)) * (1.0 - edge);

      vec3 color = refr * (0.15 + lens * 0.55);
      color += u_tint * crown * u_rim * 0.9;
      color += vec3(1.0, 0.93, 0.97) * rimBand * u_disp * 0.22;
      color += vec3(0.6, 0.85, 1.0) * topLight * 0.16 * u_caustic;
      color += vec3(0.9, 0.96, 1.0) * pow(1.0 - abs(edge - 0.5), 8.0) * u_caustic * 0.04;

      float alpha = inside * clamp(u_wash + rimBand * u_rim + crown * 0.12, 0.0, 0.42);
      alpha *= 1.0 - frostMix * 0.18;

      gl_FragColor = vec4(color * alpha, alpha);
    }
  `;

  let canvas = null;
  let gl = null;
  let program = null;
  let uniforms = {};
  let buffer = null;
  let active = false;
  let presetKey = 'hydro';
  let raf = 0;
  let lastFrame = 0;
  let lastActivity = 0;
  let phase = 0;

  function ensureCanvas() {
    if (canvas) {
      return canvas;
    }

    const app = document.getElementById('app');
    if (!app) {
      return null;
    }

    canvas = document.createElement('canvas');
    canvas.id = 'clg-canvas';
    canvas.className = 'clg-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    app.insertBefore(canvas, app.children[1] || null);

    const options = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power'
    };

    gl = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);

    if (gl) {
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return shader;
      };

      program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(program);
      gl.useProgram(program);

      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);

      const position = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      ['u_res', 'u_box', 'u_phase', 'u_ior', 'u_thick', 'u_bevel', 'u_disp', 'u_frost',
        'u_caustic', 'u_rim', 'u_wash', 'u_tint'].forEach((name) => {
        uniforms[name] = gl.getUniformLocation(program, name);
      });

      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        stop();
        canvas.style.display = 'none';
        document.body.classList.add('clg-fallback');
      });
    } else {
      document.body.classList.add('clg-fallback');
    }

    return canvas;
  }

  function resize() {
    if (!canvas || !gl) {
      return;
    }

    const app = document.getElementById('app');
    const width = app ? app.clientWidth : 420;
    const height = app ? app.clientHeight : 260;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    const pixelWidth = Math.max(1, Math.floor(width * dpr));
    const pixelHeight = Math.max(1, Math.floor(height * dpr));

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      gl.viewport(0, 0, pixelWidth, pixelHeight);
    }
  }

  function surface() {
    const app = document.getElementById('app');
    if (!app) {
      return { x: 78, y: 27, w: 264, h: 54 };
    }

    const style = getComputedStyle(app);
    const number = (name, fallback) => {
      const value = parseFloat(style.getPropertyValue(name));
      return Number.isFinite(value) ? value : fallback;
    };

    return {
      x: number('--pill-x', 78),
      y: number('--pill-y', 27),
      w: Math.max(140, number('--pill-w', 264)),
      h: Math.max(38, number('--pill-h', 54))
    };
  }

  function draw() {
    if (!active || !gl || !program) {
      return;
    }

    const box = surface();
    const app = document.getElementById('app');
    const width = app ? app.clientWidth : 420;
    const height = app ? app.clientHeight : 260;
    const preset = PRESETS[presetKey] || PRESETS.hydro;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

    gl.uniform2f(uniforms.u_res, width, height);
    gl.uniform4f(uniforms.u_box, box.x, box.y, box.w, box.h);
    gl.uniform1f(uniforms.u_phase, phase);
    gl.uniform1f(uniforms.u_ior, preset.ior);
    gl.uniform1f(uniforms.u_thick, preset.thickness);
    gl.uniform1f(uniforms.u_bevel, preset.bevel);
    gl.uniform1f(uniforms.u_disp, preset.dispersion);
    gl.uniform1f(uniforms.u_frost, preset.frost);
    gl.uniform1f(uniforms.u_caustic, preset.caustic);
    gl.uniform1f(uniforms.u_rim, preset.rim);
    gl.uniform1f(uniforms.u_wash, preset.wash);
    gl.uniform3f(uniforms.u_tint, preset.tint[0], preset.tint[1], preset.tint[2]);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function tick(now) {
    raf = 0;

    if (!active) {
      return;
    }

    const delta = Math.min((now - lastFrame) * 0.001, 0.05);
    lastFrame = now;
    phase += delta * 1.4;
    draw();

    // Spring physics keep animating for a short tail after the pointer stops; then sleep.
    if (now - lastActivity < 1500) {
      raf = requestAnimationFrame(tick);
    }
  }

  function wake() {
    lastActivity = performance.now();

    if (!active || !gl) {
      return;
    }

    if (!raf) {
      lastFrame = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function stop() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function apply(options) {
    ensureCanvas();
    const liquid = options && options.glass === 'cleanliquid';
    const preset = (options && options.preset) || 'hydro';
    presetKey = PRESETS[preset] ? preset : 'hydro';
    active = liquid && !!gl;
    document.body.dataset.liquid = presetKey;

    if (canvas) {
      canvas.style.display = active ? 'block' : 'none';
    }

    if (!active) {
      stop();
      return;
    }

    resize();
    draw();
    wake();
  }

  function markInteraction() {
    if (!active) {
      return;
    }

    wake();
  }

  window.AuraBarCleanGlass = { apply, wake: markInteraction, preset: () => presetKey };

  ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown'].forEach((type) => {
    document.addEventListener(type, markInteraction, { passive: true, capture: true });
  });

  window.addEventListener('resize', () => {
    resize();
    draw();
  }, { passive: true });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      resize();
      draw();
    });
  }
})();
