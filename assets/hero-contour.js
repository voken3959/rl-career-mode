/* Road To Pro — animated topographic contour shader for the home hero.
   Original WebGL2 shader. It pauses off-screen and when the tab is hidden.
   If WebGL2 is not available, the canvas stays hidden and the normal hero
   background shows. */
(function () {
  'use strict';

  var canvas = document.getElementById('heroContour');
  if (!canvas) return;
  var hero = canvas.closest ? canvas.closest('.hub-hero') : canvas.parentNode;
  if (!hero) return;

  var gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power'
    });
  } catch (e) { gl = null; }
  if (!gl) { canvas.hidden = true; return; }

  var VERT = [
    '#version 300 es',
    'void main() {',
    '  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);',
    '  gl_Position = vec4(p, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec2 u_res;',
    'uniform float u_time;',
    'uniform vec3 u_accent;',
    'out vec4 outColor;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
    '}',
    'float noise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),',
    '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float v = 0.0;',
    '  float a = 0.5;',
    '  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);',
    '  for (int i = 0; i < 3; i++) {',
    '    v += a * noise(p);',
    '    p = rot * p * 2.02 + vec2(7.3, 3.1);',
    '    a *= 0.5;',
    '  }',
    '  return v;',
    '}',
    'mat2 turn(float a) {',
    '  float c = cos(a);',
    '  float s = sin(a);',
    '  return mat2(c, -s, s, c);',
    '}',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / u_res.xy;',
    '  vec2 p = (gl_FragCoord.xy - 0.5 * u_res.xy) / max(u_res.y, 1.0);',
    '  float t = u_time * 0.16;',
    '  vec2 q = turn(sin(t * 0.35) * 0.18) * p * 2.1;',
    '  q += vec2(t * 0.55, -t * 0.32);',
    '  float warp = fbm(q * 0.72 + vec2(1.7 + t * 0.15, -t * 0.22));',
    '  float h = fbm(q + vec2(warp * 0.62, warp * 0.42));',
    '  float bands = h * 13.0;',
    '  float idx = floor(bands);',
    '  float f = fract(bands);',
    '  float dist = min(f, 1.0 - f);',
    '  float aa = max(fwidth(bands) * 1.2, 0.0015);',
    '  float major = 1.0 - step(0.5, mod(idx, 5.0));',
    '  float width = mix(0.012, 0.024, major);',
    '  float line = 1.0 - smoothstep(0.0, aa + width, dist);',
    '  float pulse = 0.5 + 0.5 * sin(h * 22.0 - u_time * 1.6);',
    '  float sweep = exp(-pow((uv.x - fract(u_time * 0.055) * 1.4 + 0.2) * 2.4, 2.0));',
    '  vec3 minorCol = vec3(0.68, 0.63, 0.58);',
    '  vec3 col = mix(minorCol, u_accent, major);',
    '  float alpha = line * mix(0.16, 0.46, major);',
    '  alpha *= 0.72 + 0.28 * pulse;',
    '  alpha += line * major * sweep * 0.18;',
    '  float edge = smoothstep(0.0, 0.10, uv.y) * (1.0 - smoothstep(0.90, 1.0, uv.y));',
    '  alpha *= edge;',
    '  outColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  function compile(type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { canvas.hidden = true; return; }
  var program = gl.createProgram();
  if (!program) { canvas.hidden = true; return; }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    canvas.hidden = true;
    return;
  }
  gl.useProgram(program);
  var vao = gl.createVertexArray();
  if (vao) gl.bindVertexArray(vao);
  var uRes = gl.getUniformLocation(program, 'u_res');
  var uTime = gl.getUniformLocation(program, 'u_time');
  var uAccent = gl.getUniformLocation(program, 'u_accent');

  function parseHex(value, fallback) {
    var m = /^#([0-9a-f]{6})$/i.exec(String(value || '').trim());
    if (!m) return fallback;
    var n = parseInt(m[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  var accent = [0.953, 0.698, 0.443];
  try {
    var cssAccent = getComputedStyle(hero).getPropertyValue('--u-accent');
    accent = parseHex(cssAccent, accent);
  } catch (e) { /* keep fallback */ }
  if (uAccent) gl.uniform3f(uAccent, accent[0], accent[1], accent[2]);

  var visible = true;
  var raf = 0;
  var last = 0;
  var width = 0;
  var height = 0;

  function draw(now) {
    if (!gl || gl.isContextLost()) return;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (uRes) gl.uniform2f(uRes, width, height);
    if (uTime) gl.uniform1f(uTime, now / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize() {
    var rect = hero.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    draw(performance.now());
  }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (now - last < 40) {
      raf = requestAnimationFrame(frame);
      return;
    }
    last = now;
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf || !visible || document.hidden) return;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      visible = !!(entries[0] && entries[0].isIntersecting);
      if (visible) start(); else stop();
    }, { threshold: 0.01 });
    io.observe(hero);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else start();
  });
  window.addEventListener('resize', resize, { passive: true });
  if ('ResizeObserver' in window) {
    try { new ResizeObserver(resize).observe(hero); } catch (e) { /* ignore */ }
  }
  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    stop();
    canvas.hidden = true;
  });

  resize();
  start();
})();
