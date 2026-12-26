// The wall of lights behind Motivation, drawn by the graphics chip in one small picture that the browser stretches: a photo made of lamps, sound bars,
// beams in the smoke, and a wave that runs over the wall with every bass drum. One layer costs far less than many see-through ones on top of each other.
export const BARS = 24, BEAMS = 8;
const VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
const FRAG = `precision mediump float;
uniform vec2 res, fit, fitOld, look; uniform float t, kick, ring, mixing, zoom; uniform vec3 c, b; uniform sampler2D pic, old; uniform float bar[${BARS}]; uniform vec2 beam[${BEAMS}]; uniform float shine[${BEAMS}];
float grey(sampler2D s, vec2 u, vec2 f) { return texture2D(s, clamp((u - .5) * f / zoom + .5 + look, 0., 1.)).r; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float smoke(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  vec2 px = gl_FragCoord.xy, cell = floor(px / 4.) * 4. + 2., u = cell / res, s = gl_FragCoord.xy / res; float asp = res.x / res.y;
  // the bass lifts the wall towards you, and its wave bends the picture
  vec2 mid = vec2((u.x - .5) * asp, u.y - .12); float d = length(mid), wave = exp(-pow((d - ring * 1.9) * 5.5, 2.)) * max(0., 1. - ring);
  vec2 v = (u - vec2(.5, .3)) * (1. - kick * .05) + vec2(.5, .3) - normalize(mid + .001) * wave * .02; v.y = 1. - v.y;
  float g = mix(grey(old, v, fitOld), grey(pic, v, fit), mixing); g = pow(g, 1.35);
  vec3 o = b * (.34 + .16 * u.y) + mix(b, c, .55) * g * (.75 + kick * .5) + c * wave * .55;
  // sound bars, mirrored from the middle
  float x = abs(u.x - .5) * 2. * ${BARS}., n = floor(x), in1 = step(.12, fract(x)) , high = 0.;
  for (int i = 0; i < ${BARS}; i++) if (float(i) == n) high = bar[i];
  float y = u.y - .06, on = step(y, high * .8) * in1; o = mix(o, mix(b * 1.3, mix(c, vec3(1.), .12), smoothstep(-.1, .75, y / .8 + .25)), on * .62); o += c * exp(-abs(y - high * .8) * 38.) * in1 * .5 * step(.03, high);
  // every lamp is round
  vec2 q = (px - cell) / 2.; o *= 1.12 - .5 * dot(q, q) * .55;
  // beams from the roof, seen in the smoke
  float fog = .55 + .75 * smoke(vec2(s.x * asp * 2.6 + t * .12, s.y * 2.6 - t * .07)); vec3 l = mix(c, vec3(1.), .55);
  for (int i = 0; i < ${BEAMS}; i++) {
    vec2 r = vec2((s.x - (float(i) + .5) / ${BEAMS}.) * asp, 1.08 - s.y); float far = dot(r, beam[i]), off = abs(r.x * beam[i].y - r.y * beam[i].x);
    float e = off / (far * .085 + .006); o += l * shine[i] * exp(-e * e * 1.6) * fog * max(0., 1.05 - far * .8) * .62;
  }
  o += c * kick * .2 * (1. - s.y);
  float z = exp(-pow((s.y - .56) * 2., 2.)) * exp(-pow((s.x - .5) * 1.6, 2.)); // calmer where the words stand, and never white behind them
  o *= 1. - .42 * z; o = min(o, mix(vec3(1.), c * .62 + .06, z));
  gl_FragColor = vec4(o, 1.);
}`;
export type Light = { c: number[]; b: number[]; bars: Float32Array; angles: number[]; shine: number[]; kick: number; ring: number; time: number };
export function wall(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) return null; // the plain colour of the hall stays
  const part = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram()!; gl.attachShader(pr, part(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, part(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("wall:", gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "p"), 2, gl.FLOAT, false, 0, 0);
  const at: Record<string, WebGLUniformLocation | null> = {}; for (const n of ["res", "fit", "fitOld", "look", "t", "kick", "ring", "mixing", "zoom", "c", "b", "pic", "old", "bar", "beam", "shine"]) at[n] = gl.getUniformLocation(pr, n);
  const blank = () => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array([20])); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
  let now = { tex: blank(), r: 1.5 }, old = { tex: blank(), r: 1.5 }, fade = 1, less = 1, w = 0, h = 0;
  gl.uniform1i(at.pic, 0); gl.uniform1i(at.old, 1);
  const size = () => { const k = Math.min(devicePixelRatio, Math.sqrt(2e5 / (cv.clientWidth * cv.clientHeight || 1))) * less; w = cv.width = Math.max(1, Math.round(cv.clientWidth * k)); h = cv.height = Math.max(1, Math.round(cv.clientHeight * k)); gl.viewport(0, 0, w, h); };
  const fit = (r: number) => { const a = w / h; return a > r ? [0.84, (0.84 * r) / a] : [(0.84 * a) / r, 0.84]; }; // fill the wall, with room to move
  return {
    size, softer() { if (less > 0.5) { less *= 0.75; size(); } },
    show(img: ImageBitmap) { const x = old; old = now; now = x; now.r = img.width / img.height; gl.bindTexture(gl.TEXTURE_2D, now.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img); img.close(); fade = 0; },
    draw(l: Light, dt: number) {
      fade = Math.min(1, fade + dt * 1.3);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, old.tex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, now.tex);
      const s = l.time;
      gl.uniform2f(at.res, w, h); gl.uniform2fv(at.fit, fit(now.r)); gl.uniform2fv(at.fitOld, fit(old.r)); gl.uniform2f(at.look, Math.sin(s / 9) * 0.05, Math.cos(s / 11) * 0.05); gl.uniform1f(at.zoom, 1.12 + 0.12 * Math.sin(s / 7));
      gl.uniform1f(at.t, s); gl.uniform1f(at.kick, l.kick); gl.uniform1f(at.ring, l.ring); gl.uniform1f(at.mixing, fade); gl.uniform3fv(at.c, l.c); gl.uniform3fv(at.b, l.b);
      gl.uniform1fv(at.bar, l.bars); gl.uniform2fv(at.beam, l.angles.flatMap((a) => [Math.sin(a), Math.cos(a)])); gl.uniform1fv(at.shine, l.shine);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
