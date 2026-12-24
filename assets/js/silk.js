/* Fragrance Theory — flowing champagne silk (hero + lifestyle backgrounds)
   A WebGL fragment shader lights a slowly moving silk surface: soft broad folds,
   a crisp travelling sheen. It renders at reduced resolution (silk has no hard
   edges, so nothing is lost) and only while its section is on screen.
   Without WebGL the section keeps its CSS gradient.                             */
(function () {
  window.FT = window.FT || {};

  const PALETTES = {
    // dark, mid, light, lift colour, lift strength (keeps the copy side calm)
    hero: [[0.66, 0.46, 0.22], [0.88, 0.72, 0.45], [1.0, 0.955, 0.85], [0.985, 0.955, 0.9], 0.4, 0.0],
    band: [[0.64, 0.44, 0.2], [0.87, 0.71, 0.44], [1.0, 0.95, 0.84], [0.975, 0.935, 0.86], 0.3, 2.7],
  };

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision mediump float;
uniform vec2 uRes; uniform float uT, uSeed, uLift;
uniform vec3 uA, uB, uC, uL;
float field(vec2 p, float t) {
  // long folds running diagonally, bent by slow cross-waves: flowing silk
  vec2 d = normalize(vec2(1.0, 0.55));
  float a = dot(p, d), b = dot(p, vec2(-d.y, d.x));
  a += 0.55 * sin(b * 1.1 + t * 0.35 + uSeed) + 0.22 * sin(b * 2.3 - t * 0.5 + uSeed);
  float v = sin(a * 2.4 + t * 0.6);
  v += 0.45 * sin(a * 3.9 - b * 0.8 + t * 0.45 + 1.0);
  v += 0.18 * sin(a * 7.2 + b * 0.5 - t * 0.5 + 2.4);   // finer ribbons
  v += 0.2 * sin(b * 1.7 + a * 0.6 + t * 0.3);
  return v;
}void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.1;
  float t = uT;
  float c = field(p, t);
  vec2 g = vec2(field(p + vec2(0.004, 0.0), t) - c, field(p + vec2(0.0, 0.004), t) - c) / 0.004;
  vec3 n = normalize(vec3(-g * 0.46, 1.0));
  vec3 L = normalize(vec3(-0.45, 0.55, 0.72));
  float dif = dot(n, L) * 0.5 + 0.5;
  vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));
  float nh = max(dot(n, hv), 0.0);
  vec3 col = mix(uA, uB, smoothstep(0.12, 0.7, dif));
  col = mix(col, uC, smoothstep(0.7, 0.98, dif));
  col += (pow(nh, 150.0) * 0.55 + pow(nh, 18.0) * 0.1) * vec3(1.0, 0.97, 0.9);
  col = mix(col, uL, uLift * smoothstep(0.58, 0.0, uv.x));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

  const live = new Set();
  let raf = 0;
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.target._silk) { e.target._silk.on = e.isIntersecting; } kick(); }), { rootMargin: '80px 0px' })
    : null;

  function make(cv) {
    const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(prog, n);
    const [a, b, c, l, lift, seed] = PALETTES[cv.dataset.silk] || PALETTES.hero;
    gl.uniform3fv(u('uA'), a); gl.uniform3fv(u('uB'), b); gl.uniform3fv(u('uC'), c); gl.uniform3fv(u('uL'), l);
    gl.uniform1f(u('uLift'), lift); gl.uniform1f(u('uSeed'), seed);
    return { gl, cv, uRes: u('uRes'), uT: u('uT'), on: true, w: 0, h: 0 };
  }

  function render(s, t) {
    const k = Math.min(window.devicePixelRatio || 1, 2) * 0.8;
    const w = Math.max(2, Math.round(s.cv.clientWidth * k)), h = Math.max(2, Math.round(s.cv.clientHeight * k));
    if (w !== s.w || h !== s.h) {
      s.w = s.cv.width = w; s.h = s.cv.height = h;
      s.gl.viewport(0, 0, w, h); s.gl.uniform2f(s.uRes, w, h);
    }
    s.gl.uniform1f(s.uT, t);
    s.gl.drawArrays(s.gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    raf = 0;
    let any = false;
    live.forEach((s) => {
      if (!s.cv.isConnected) { // the view was replaced: free the GPU context
        live.delete(s); if (io) io.unobserve(s.cv);
        const x = s.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
        return;
      }
      if (!s.on) return;
      render(s, now / 1000);
      any = true;
    });
    if (any && !document.hidden && !reduced()) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

  FT.satin = (variant = 'hero') =>
    `<div class="satin satin--${variant}" aria-hidden="true"><canvas class="satin__gl" data-silk="${variant}"></canvas></div>`;

  FT.paintSatin = (root = document) => {
    root.querySelectorAll('canvas[data-silk]').forEach((cv) => {
      if (cv._silk) return;
      const s = make(cv);
      if (!s) { cv.remove(); return; }
      cv._silk = s; live.add(s);
      if (io) io.observe(cv);
      cv.classList.add('is-on');
    });
    kick();
  };
})();
