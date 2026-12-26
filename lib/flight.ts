// The picture behind Motivation: a low flight over a map from the deepest night (a loss) to the sunrise (a win), and the land moves with the music.
// The hills are art, not the real heights of the map: water stays flat, the land rises with the tones, and every bass drum sends a wave through it.
// Everything is one small canvas on the graphics chip: sky, land, then points (parachutes, sparks, a flare where you tap).
export const BARS = 24;
const W = 150, D = 72, CHUTES = 11, SPARKS = 46, FLARE = 12, FAR = 7;
const NOISE = `float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float smoke(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }`;
const UNI = "uniform vec2 res, pos, turn, tap; uniform float t, kick, ring, all, rise, tapAge, line, day; uniform vec3 c, b;";
// how a place in the land lands on the screen. x = left to right, y = up, z = away from you
const CAM = `vec4 cam(vec3 p) { float asp = res.x / res.y; p.x += sin(t * .21) * .12; p.y -= .62 + sin(t * .33) * .04; float roll = sin(t * .17) * .025; p.xy = vec2(p.x - p.y * roll, p.y + p.x * roll); return vec4(p.x * 1.15 / asp, p.y * 1.15 + line * p.z, p.z - .2, p.z); }`;
const SKY_V = "attribute vec2 a; varying vec2 u; void main() { u = a; gl_Position = vec4(a, 0., 1.); }";
const SKY = `precision highp float; ${UNI} varying vec2 u; uniform float bar[${BARS}]; ${NOISE}
void main() {
  float asp = res.x / res.y, y = (u.y - line) / (1. - line), x = u.x * asp;
  vec3 low = mix(b, c, .3 + .3 * day), o = mix(low * (.5 + .5 * day), b * .16, smoothstep(-.05, .75, y));
  // the sun waits under the horizon after a loss and stands above it after a win
  float sun = length(vec2(x + .35 * asp, (y - (day - .75) * .5) * 1.6)); o += mix(c, vec3(1., .93, .8), .4) * (exp(-sun * sun * 2.2) * .4 * day + smoothstep(.13, .12, sun) * smoothstep(.55, .8, day) * .6);
  // stars
  vec2 g = u * res / 7., gi = floor(g); float s = hash(gi); o += step(.9925, s) * smoothstep(.5, .1, length(fract(g) - .5)) * (.4 + .6 * sin(t * (1. + s * 3.) + s * 90.)) * (1. - day) * smoothstep(.1, .5, y);
  // the zone: a wall of light behind the hills. Each tone of the song lifts its own piece of it
  float at = abs(u.x) * ${BARS - 1}., k = floor(at), h0 = 0., h1 = 0.; for (int i = 0; i < ${BARS}; i++) { if (float(i) == k) h0 = bar[i]; if (float(i) == k + 1.) h1 = bar[i]; }
  float high = .1 + .62 * mix(h0, h1, smoothstep(0., 1., at - k)), folds = smoke(vec2(x * 9. + sin(y * 3. + t * .6), y * .8 - t * .25)) * .65 + smoke(vec2(x * 34., y * 2. - t * .9)) * .35;
  float veil = smoothstep(high, high * .15, y) * smoothstep(-.12, .02, y); o += mix(c, vec3(1.), .12) * veil * folds * folds * (1.1 + kick * .5) * (1. - day * .55);
  // clouds drift over it, the bass lights them from inside
  float cl = smoke(vec2(x * 1.1 + t * .03, y * 3.4)) * .6 + smoke(vec2(x * 2.7 + t * .05, y * 7. + 3.)) * .4; cl = smoothstep(.45, .95, cl) * smoothstep(1.2, .3, y);
  o = mix(o, low * (.35 + .5 * day) + c * kick * .22, cl * .65);
  gl_FragColor = vec4(o + (hash(gl_FragCoord.xy) - .5) / 200., 1.);
}`;
const LAND_V = `attribute vec2 a; ${UNI} uniform float bar[${BARS}]; uniform sampler2D pic; varying vec2 v; varying vec4 q; ${CAM}
void main() {
  float z = .45 + pow(a.y, 1.7) * ${FAR}., x = a.x * z * res.x / res.y * 1.05; vec2 w = vec2(x, z) * .05; v = pos + vec2(w.x * turn.y + w.y * turn.x, -(w.y * turn.y - w.x * turn.x));
  vec3 e = texture2DLod(pic, v, 3.6).rgb; float wet = smoothstep(.0, .1, e.b - e.r), lum = dot(e, vec3(.4, .45, .15));
  float at = min(abs(x) / 5.5, .999) * ${BARS - 1}., k = floor(at), m = 0.; for (int i = 0; i < ${BARS}; i++) { if (float(i) == k) m += bar[i] * (1. - at + k); if (float(i) == k + 1.) m += bar[i] * (at - k); }
  float side = smoothstep(.15, 2.2, abs(x)), h = lum * (.35 + side * (.8 + 1.5 * m)) * (1. - wet) * smoothstep(.5, 2., z);
  float d = length(vec2(x, z)), wave = exp(-pow((d - ring * 8.) * 1.6, 2.)) * (1. - ring), tw = exp(-pow((length(vec2(x, z) - tap) - tapAge * 3.) * 2.4, 2.)) * max(0., 1. - tapAge * .6);
  h = (h + (wave * .22 + tw * .3) * (.35 + .65 * (1. - wet))) * rise; q = vec4(h, wet, z, wave + tw * 1.6); gl_Position = cam(vec3(x, h, z));
}`;
const LAND = `#extension GL_OES_standard_derivatives : enable
precision highp float; ${UNI} uniform sampler2D pic; varying vec2 v; varying vec4 q; ${NOISE}
void main() {
  vec3 e = texture2D(pic, v).rgb; float far = smoothstep(1.2, ${FAR}., q.z), lum = dot(e, vec3(.33));
  vec3 night = mix(vec3(lum), e, .55) * (b * .9 + .1), o = mix(night, e * (.55 + c * .75), .25 + .6 * day);
  o += c * smoothstep(.42, .8, lum) * (.3 + kick * .5) * (1. - day * .6); // roads and towns are lit
  vec3 water = mix(b * .22, c, .12 + .3 * far) * (.7 + .5 * smoke(vec2(v.x * 420., v.y * 420. + t))); o = mix(o, water, q.y * .85);
  #ifdef GL_OES_standard_derivatives
  float l = q.x * 13., f = abs(fract(l - .5) - .5) / max(fwidth(l), .001); o += c * (1. - min(f / 1.3, 1.)) * (.16 + .5 * all) * (1. - q.y) * step(.04, q.x) * (1. - far * .5); // height lines
  #endif
  o += mix(c, vec3(1.), .25) * min(1., q.w) * .5; vec3 low = mix(b, c, .3 + .3 * day) * (.5 + .5 * day);
  gl_FragColor = vec4(mix(o, low, far * far * .92), 1.);
}`;
// p = place, n = size, number, kind (0 parachute, 1 spark, 2 flare)
const DOT_V = `attribute vec3 a; ${UNI} varying float kind, lit; ${NOISE} ${CAM}
void main() {
  float r = hash(vec2(a.y, 3.7)), r2 = hash(vec2(a.y, 9.1)), size; vec4 p; kind = a.z; lit = 1.;
  if (a.z < .5) { float z = 1.6 + r * 4., f = fract(r2 + t * (.012 + .008 * r)); p = cam(vec3((r2 * 2. - 1.) * z * res.x / res.y * .85 + sin(t * .4 + r * 9.) * .15, 3.1 * (1. - f) * z * .4 + .2, z)); size = .15; lit = smoothstep(0., .1, f) * smoothstep(1., .9, f); }
  else if (a.z < 1.5) { float z = .8 + r * 3.5, f = fract(r2 + t * (.05 + .05 * r)); p = cam(vec3((hash(vec2(a.y, 5.)) * 2. - 1.) * z * res.x / res.y * .9 + sin(t + r * 20.) * .1, f * 1.5, z)); size = .022; lit = (1. - f) * smoothstep(0., .15, f) * (.25 + all + kick); }
  else { float f = max(0., tapAge - a.y * .03); p = cam(vec3(tap.x + f * .1, max(0., 1.9 * f - .55 * f * f), tap.y)); size = .09 * (1. - a.y / ${FLARE}.) + .02; lit = step(.001, f) * max(0., 1. - tapAge / 3.); }
  gl_Position = p; gl_PointSize = max(2., size * res.y / p.w * 1.6);
}`;
const DOT = `precision mediump float; ${UNI} varying float kind, lit; uniform sampler2D art;
void main() {
  vec2 p = gl_PointCoord; if (kind < .5) { vec4 s = texture2D(art, p); vec3 k = mix(b * .2, c, s.r * (.55 + .45 * day)); gl_FragColor = vec4(k * s.a * lit, s.a * lit); return; }
  float g = exp(-dot(p - .5, p - .5) * 26.) * lit; gl_FragColor = vec4(mix(c, vec3(1.), kind > 1.5 ? .5 : .3) * g, 0.);
}`;
export type Light = { c: number[]; b: number[]; day: number; bars: Float32Array; kick: number; ring: number; all: number; time: number; tap: number[]; tapAge: number };

// a parachute from far away: red = how much light it catches
function chute() {
  const cv = document.createElement("canvas"), g = cv.getContext("2d")!; cv.width = cv.height = 64;
  const light = g.createLinearGradient(0, 4, 0, 26); light.addColorStop(0, "#f00"); light.addColorStop(1, "#300"); g.fillStyle = light;
  g.beginPath(); g.moveTo(8, 26); g.quadraticCurveTo(10, 4, 32, 4); g.quadraticCurveTo(54, 4, 56, 26); g.quadraticCurveTo(50, 21, 44, 26); g.quadraticCurveTo(38, 21, 32, 26); g.quadraticCurveTo(26, 21, 20, 26); g.quadraticCurveTo(14, 21, 8, 26); g.fill();
  g.strokeStyle = "rgb(60 0 0 / 0.8)"; g.lineWidth = 1; for (const x of [9, 20, 44, 55]) { g.beginPath(); g.moveTo(x, 26); g.lineTo(32, 47); g.stroke(); }
  g.fillStyle = "#200"; g.beginPath(); g.arc(32, 47, 2.6, 0, 7); g.fill(); g.fillRect(29.5, 49, 5, 8); g.fillRect(29.5, 56, 1.8, 6); g.fillRect(32.8, 56, 1.8, 6);
  return cv;
}

export function flight(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: true, powerPreference: "high-performance" });
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return null; // the plain colour of the page stays
  gl.getExtension("OES_standard_derivatives");
  const make = (vs: string, fs: string, size: number, data: Float32Array) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src.startsWith("#") || src.startsWith("precision") ? src : `precision highp float;\n${src}`); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn("flight:", gl.getShaderInfoLog(s)); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const at: Record<string, WebGLUniformLocation | null> = {}; for (const n of ["res", "pos", "turn", "tap", "t", "kick", "ring", "all", "rise", "tapAge", "line", "day", "c", "b", "bar", "pic", "art"]) at[n] = gl.getUniformLocation(p, n);
    return { p, buf, size, at, ok: gl.getProgramParameter(p, gl.LINK_STATUS) as boolean };
  };
  const grid: number[] = [], order: number[] = [], dots: number[] = [];
  for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) { grid.push((x / (W - 1)) * 2 - 1, y / (D - 1)); if (x < W - 1 && y < D - 1) { const i = y * W + x; order.push(i, i + 1, i + W, i + 1, i + W + 1, i + W); } }
  for (let i = 0; i < CHUTES; i++) dots.push(0, i + 1, 0); for (let i = 0; i < SPARKS; i++) dots.push(0, i + 40, 1); for (let i = 0; i < FLARE; i++) dots.push(0, i, 2);
  const sky = make(SKY_V, SKY, 2, new Float32Array([-1, -1, 3, -1, -1, 3])), land = make(LAND_V, LAND, 2, new Float32Array(grid)), points = make(DOT_V, DOT, 3, new Float32Array(dots));
  if (!sky.ok || !land.ok || !points.ok) return null;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.depthFunc(gl.LEQUAL);
  const texture = (unit: number, src: TexImageSource | null, mips: boolean) => {
    const x = gl.createTexture(); gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, x);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 24, 34, 255]));
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, mips ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, mips ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return x;
  };
  texture(gl.TEXTURE1, chute(), false);
  let pic = texture(gl.TEXTURE0, null, true), next: ImageBitmap | null = null, up = 0, less = 1, w = 0, h = 0, way = Math.random() * 6;
  const LINE = -0.36; // the horizon, from -1 (bottom) to 1 (top)
  return {
    size() { const k = Math.min(devicePixelRatio, Math.sqrt(6e5 / (cv.clientWidth * cv.clientHeight || 1))) * less; w = cv.width = Math.max(1, Math.round(cv.clientWidth * k)); h = cv.height = Math.max(1, Math.round(cv.clientHeight * k)); },
    softer() { if (less > 0.45) { less *= 0.75; this.size(); } },
    show(img: ImageBitmap) { next?.close(); next = img; }, // the land sinks, and another map rises
    // a point on the screen (-1 to 1) to a place in the land
    ground(x: number, y: number) { const z = Math.min(5, y < LINE - 0.05 ? 0.71 / (LINE - y) : 3); return [(x * z * (w / h)) / 1.15, Math.max(0.6, z)]; },
    draw(l: Light, dt: number) {
      if (next && (up -= dt * 2.4) <= 0) { gl.deleteTexture(pic); pic = texture(gl.TEXTURE0, next, true); next.close(); next = null; up = 0; way += 1.7; }
      if (!next) up = Math.min(1, up + dt * 0.8);
      way += dt * (0.011 + l.all * 0.012);
      const px = 0.5 + 0.2 * Math.sin(way), py = 0.45 + 0.17 * Math.sin(way * 1.7 + 1), a = Math.atan2(0.2 * Math.cos(way), -0.289 * Math.cos(way * 1.7 + 1)); // rounds over the middle of the map, looking ahead
      gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT);
      for (const g of [sky, land, points]) {
        const u = g.at; gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.vertexAttribPointer(0, g.size, gl.FLOAT, false, 0, 0);
        gl.uniform2f(u.res, w, h); gl.uniform2f(u.pos, px, py); gl.uniform2f(u.turn, Math.sin(a), Math.cos(a)); gl.uniform2fv(u.tap, l.tap); gl.uniform1f(u.tapAge, l.tapAge); gl.uniform1f(u.line, LINE);
        gl.uniform1f(u.t, l.time % 3600); gl.uniform1f(u.kick, l.kick); gl.uniform1f(u.ring, l.ring); gl.uniform1f(u.all, l.all); gl.uniform1f(u.rise, up * up * (3 - 2 * up)); gl.uniform1f(u.day, l.day);
        gl.uniform3fv(u.c, l.c); gl.uniform3fv(u.b, l.b); gl.uniform1fv(u.bar, l.bars); gl.uniform1i(u.pic, 0); gl.uniform1i(u.art, 1);
        if (g === sky) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        else if (g === land) { gl.enable(gl.DEPTH_TEST); gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_SHORT, 0); }
        else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawArrays(gl.POINTS, 0, dots.length / 3); gl.depthMask(true); }
      }
    },
    end() { next?.close(); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
