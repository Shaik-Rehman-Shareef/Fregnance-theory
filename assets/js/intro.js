/* Opening curtain
   Gold silk drawn live on the GPU (one WebGL fragment shader): two halves of cloth
   that part from the middle and sweep off to the sides. The top leads and the hem
   trails, a ripple runs down the edge while it moves, and the folds bunch up as the
   cloth gathers. Runs synchronously right after the markup, so the curtain is closed
   from the first paint (a CSS gradient stands in until the first frame is drawn).   */
(function () {
  const intro = document.querySelector('[data-intro]');
  const html = document.documentElement;
  if (!intro) { html.classList.remove('is-intro'); return; }

  let raf = 0, gl = null;
  const open = () => html.classList.remove('is-intro');
  const done = () => {
    open(); cancelAnimationFrame(raf); window.removeEventListener('resize', size);
    const lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    if (intro.isConnected) intro.remove();
  };
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { done(); return; }

  // timeline (ms): hold on the closed cloth, then part. Page animations start during
  // the hold so their first, heaviest frame never lands while the cloth is moving.
  const HOLD = 1200, OPEN = 2300, UNPAUSE = 850, END = HOLD + OPEN + 60;

  const skip = () => {
    if (intro.classList.contains('is-skip')) return;
    intro.classList.add('is-skip'); open(); setTimeout(done, 550);
  };
  intro.addEventListener('click', skip);
  setTimeout(open, UNPAUSE);
  setTimeout(done, END + 2000); // background tabs get no frames

  const cv = intro.querySelector('.intro__gl');
  gl = cv && (cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }) ||
              cv.getContext('experimental-webgl'));
  if (!gl) { setTimeout(skip, HOLD + 300); return; } // no WebGL: a simple fade

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 uRes; uniform float uT, uP;
const float PI = 3.14159265;
float H(float u, float y, float mv, float g) {
  return sin(u * PI * 6.0 + 0.7 * sin(y * 2.4 + uT * 0.55)) * (0.55 + 0.45 * g)
       + 0.22 * sin(u * PI * 14.0 + y * 3.0 - uT * 1.4) * mv
       + 0.10 * sin(y * 4.5 + u * 9.0 + uT * 0.7);
}
void main() {
  vec2 fc = gl_FragCoord.xy;
  float px = 1.0 / uRes.x;
  float x = fc.x * px, y = 1.0 - fc.y / uRes.y;           // y runs top to bottom
  float s = x < 0.5 ? x : 1.0 - x;                         // distance from the outer edge

  // each row has its own progress: the top leads, the hem trails
  float lag = 0.22;
  float py = clamp((uP - lag * y) / (1.0 - lag), 0.0, 1.0);
  float e = py * py * py * (py * (py * 6.0 - 15.0) + 10.0);
  float mv = sin(PI * py);
  float edge = mix(0.5035, -0.1, e) + mv * (0.016 * sin(y * 7.0 - uT * 4.2) + 0.035 * y);

  float a = 1.0 - smoothstep(edge - px, edge + px, s);
  float sh = (1.0 - smoothstep(edge, edge + 0.04, s)) * (1.0 - a) * 0.42;
  if (a + sh < 0.002) { gl_FragColor = vec4(0.0); return; }

  // the cloth's full half-width bunched into [0, edge]: folds tighten as it gathers
  float w = max(edge, 0.015);
  float u = s / w * 0.5;
  float g = clamp((0.5 / w - 1.0) / 2.5, 0.0, 1.0);
  float h0 = H(u, y, mv, g);
  float hx = (H(u + 0.0015, y, mv, g) - h0) / 0.0015 * (0.5 / w);
  float hy = (H(u, y + 0.002, mv, g) - h0) / 0.002;
  // the halves are mirror images; flatten the slope where they meet so the closed
  // curtain has no crease down the middle
  hx *= mix(1.0, smoothstep(0.0, 0.11, 0.5 - s), 1.0 - smoothstep(0.0, 0.05, e));
  vec3 n = normalize(vec3(-hx * 0.04, hy * 0.03, 1.0));

  vec3 L = normalize(vec3(0.35, 0.5, 0.8));
  float dif = dot(n, L) * 0.5 + 0.5;
  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 46.0);
  vec3 col = mix(vec3(0.11, 0.06, 0.022), vec3(0.42, 0.27, 0.105), smoothstep(0.18, 0.7, dif));
  col = mix(col, vec3(0.82, 0.62, 0.32), smoothstep(0.66, 0.97, dif));
  col += spec * vec3(1.0, 0.88, 0.64) * 0.42;
  col *= 0.7 + 0.3 * sin(PI * clamp(y * 1.04, 0.0, 1.0));             // darker at top and hem
  col *= 1.0 + 0.16 * exp(-pow((s - 0.5) * 4.5, 2.0) - pow((y - 0.42) * 2.8, 2.0)) * (1.0 - e);
  // gold trim on the leading edge: only once the two halves have started to part,
  // so the closed curtain reads as one unbroken cloth (no line down the middle)
  float tw = 2.6 * px;
  float tr = smoothstep(edge - tw - px, edge - tw, s);
  float tf = smoothstep(0.004, 0.03, e);
  vec3 gold = mix(vec3(0.55, 0.38, 0.15), vec3(0.94, 0.81, 0.54), 0.5 + 0.5 * sin(y * 18.0 + s * 40.0));
  col = mix(col, gold, tr * tf);

  col += (fract(sin(dot(fc, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // no banding
  gl_FragColor = vec4(col * a, a + sh * (1.0 - a));
}`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setTimeout(skip, HOLD + 300); return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(prog, 'uRes'), uT = gl.getUniformLocation(prog, 'uT'), uP = gl.getUniformLocation(prog, 'uP');

  function size() {
    const k = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(window.innerWidth * k); cv.height = Math.round(window.innerHeight * k);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(uRes, cv.width, cv.height);
  }
  size();
  window.addEventListener('resize', size);

  const t0 = performance.now();
  let first = true;
  function frame(now) {
    const t = now - t0;
    if (t >= END) { done(); return; }
    gl.uniform1f(uT, t / 1000);
    gl.uniform1f(uP, Math.min(1, Math.max(0, (t - HOLD) / OPEN)) ** 0.92);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (first) { first = false; intro.classList.add('is-gl'); }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
})();
