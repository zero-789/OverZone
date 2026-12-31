// The picture behind Motivation: a drop at night, from the deepest dark (a loss) to the sunrise (a win). A wall of light stands on the horizon, and below it lies the sea that mirrors it.
// Each tone lifts its own piece of the wall, every bass drum sends a wave over the water. Nothing stands straight or repeats: warm and cool light drift through each other (c and k), a plane passes, now and then a star falls, and the view leans after your hand (eye).
// Everything is one small canvas on the graphics chip: sky and sea in one go, then points (parachutes, sparks, a flare where you tap).
export const BARS = 24;
const CHUTES = 11, SPARKS = 46, FLARE = 12, LINE = -0.3; // LINE = the horizon, from -1 (bottom) to 1 (top)
const NOISE = `float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float smoke(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }`;
const UNI = "uniform vec2 res, tap, eye; uniform float t, kick, ring, all, tapAge, line, day, fx, age; uniform vec3 c, b, k;";
// how a place in the scene lands on the screen. x = left to right, y = up, z = away from you
const CAM = `vec4 cam(vec3 p) { float asp = res.x / res.y; p.x += sin(t * .21) * .12 + eye.x * .22; p.y -= .62 + sin(t * .33) * .04; float roll = sin(t * .17) * .025; p.xy = vec2(p.x - p.y * roll, p.y + p.x * roll); return vec4(p.x * 1.15 / asp, p.y * 1.15 + line * p.z, p.z - .2, p.z); }`;
const SKY_V = "attribute vec2 a; varying vec2 u; void main() { u = a; gl_Position = vec4(a, 0., 1.); }";
const SKY = `precision highp float; ${UNI} varying vec2 u; uniform sampler2D bar; ${NOISE}
float tones(float x) { float at = min(abs(x), .999) * ${BARS - 1}., k = floor(at); return texture2D(bar, vec2((k + smoothstep(0., 1., at - k) + .5) / ${BARS}., .5)).r; } // the tones lie in a picture of 24 points: far cheaper for a phone than a list it has to walk through at every point
// EVERY SECTION HAS ITS OWN MOMENT (fx, see EFFECTS), age = seconds since it began. Nothing of it is worked out after 5 s
vec2 seen(vec2 g) { return vec2(g.x * 1.15 / g.y, line - .713 / g.y); } // a place on the water, on the screen
float ripple(vec2 g, vec2 at, float a) { if (a < 0.) return 0.; float q = length(g - at) - a * 1.7; return sin(q * 10.) * exp(-q * q * (q > 0. ? 14. : 1.1)) * exp(-a * .55) * smoothstep(0., .12, a); }
float falling(vec2 p, vec2 at, float a, float dur) { if (a < 0. || a > dur) return 0.; vec2 e = seen(at); float k = a / dur, dy = p.y - mix(1.25, e.y, k * k), dx = p.x - e.x; return exp(-dx * dx * 9000.) * step(0., dy) * exp(-dy * 9.) + exp(-(dx * dx + dy * dy) * 2600.); }
vec2 step5(float i) { return fx < 2.5 ? vec2((i - 2.) * .95, 2.3) : fx < 7.5 ? vec2(cos(i * 1.2566 + .3) * 1.9, 2.9 + sin(i * 1.2566 + .3) * 1.35) : vec2((mod(i, 2.) - .5) * .7, 5.6 - i * 1.05); } // a straight row, a circle, steps towards you
float when(float i) { return fx < 2.5 ? i * .32 : fx < 7.5 ? 0. : i * .42; }
// how the moment moves the water at g
float stir(vec2 g) {
  if (fx < 1.5) return ripple(g, vec2(0., 2.1), age - .6) * 1.7 + ripple(g, vec2(0., 2.1), age - 1.15) * .8;
  if (fx < 2.5 || (fx > 6.5 && fx < 7.5) || (fx > 9.5 && fx < 10.5)) { float s = 0.; for (int i = 0; i < 5; i++) s += ripple(g, step5(float(i)), age - when(float(i)) - .45); return s * 1.2; }
  if (fx < 3.5) return ripple(g, vec2(0., 6.), age - .2) * 1.3;
  if (fx < 4.5) return ripple(g, vec2(.7, 4.2), age - .08) * 1.9;
  if (fx < 5.5) return 0.;
  if (fx < 6.5) { float d = length(g - vec2(0., 2.6)), q = d - max(0., 5. - age * 3.2); return sin(q * 8.) * exp(-q * q * 1.6) * step(age, 1.6) * 1.3 + ripple(g, vec2(0., 2.6), age - 1.6) * 2.2; }
  if (fx < 8.5) { float q = g.y - (8.5 - age * 2.5) + sin(g.x * .7 + 1.) * .35; return exp(-q * q * 1.5) * 1.8 * smoothstep(0., .5, age) + sin(q * 6.) * exp(-q * q * .5) * .4; }
  if (fx < 9.5) { vec2 k = g * vec2(1.7, 1.7), i = floor(k); float r = hash(i + 7.), a = fract(age * .8 + r) * 1.25, w = length(fract(k) - .5 - (vec2(hash(i), hash(i + 3.)) - .5) * .3) - a * .32; return sin(w * 38.) * exp(-w * w * 160.) * (1.25 - a) * 1.5 * smoothstep(0., .4, age) * smoothstep(4.8, 3., age); }
  return 0.;
}
// light that belongs to it, in the air and over the water. p.x = left to right as wide as the screen, p.y = -1 to 1
float shine(vec2 p, float y) {
  if (fx < 1.5) return falling(p, vec2(0., 2.1), age, .6);
  if (fx < 2.5 || (fx > 6.5 && fx < 7.5)) { float s = 0.; for (int i = 0; i < 5; i++) s += falling(p, step5(float(i)), age - when(float(i)), .45); return s; }
  if (fx < 3.5) { float a = atan(p.x, max(y, .001) + .05), w = age * 1.5, up = smoothstep(w, w - .5, length(vec2(p.x, y))); return step(0., y) * up * (.5 + .5 * sin(a * 11. + t * .5)) * exp(-abs(a) * 1.1) * smoothstep(4.6, 1.2, age) * .75; }
  if (fx < 4.5) { float e = seen(vec2(.7, 4.2)).x, k = p.y - line, z = e + (smoke(vec2(k * 7., 3.)) - .5) * .42 * k + (smoke(vec2(k * 24., 9.)) - .5) * .09 * k, d = abs(p.x - z); return (exp(-d * 150.) * 1.6 + exp(-d * 9.) * .35) * step(seen(vec2(.7, 4.2)).y, p.y) * exp(-age * 2.2); }
  if (fx > 8.5 && fx < 9.5) { vec2 k = vec2(p.x * 26. + p.y * 1.5, p.y * 1.6 + age * 5.); float r = hash(floor(k)); return step(.8, r) * smoothstep(.12, 0., abs(fract(k.x) - .5)) * smoothstep(0., .7, fract(k.y)) * .4 * smoothstep(0., .5, age) * smoothstep(4.4, 2.8, age); }
  return 0.;
}
// x = left to right, y = 0 on the horizon, 1 at the top
vec3 sky(float x, float y, float asp) {
  vec3 low = mix(b, c, .3 + .3 * day), o = mix(low * (.5 + .5 * day), b * .16, smoothstep(-.05, .75, y));
  // the sun waits under the horizon after a loss and stands above it after a win
  float sun = length(vec2(x + .35 * asp, (y - (day - .75) * .5) * 1.6)); o += mix(c, vec3(1., .93, .8), .4) * (exp(-sun * sun * 2.2) * .4 * day + smoothstep(.13, .12, sun) * smoothstep(.55, .8, day) * .6);
  float bow = fx > 10.5 && age < 5. ? 1. - .85 * smoothstep(0., .9, age) * smoothstep(4.4, 2., age) * smoothstep(1.6, .1, abs(x) - (age * 1.6 - 1.)) : 1.; // the wall of light bows
  float w = smoke(vec2(x * 1.5 + t * .06, y * 1.4 - t * .07)); // a slow wind that bends everything
  float high = (.1 + .62 * tones((x + (w - .5) * .7) / asp + sin(t * .06) * .3) * bow) * (.7 + .6 * w), folds = smoke(vec2(x * 8. + w * 4. + sin(y * 3. + t * .5) * .7, y * .8 - t * .22)) * .65 + smoke(vec2(x * 27. + w * 9., y * 2. - t * .8)) * .35;
  vec3 hue = mix(c, k, smoothstep(.3, .75, w));
  o += mix(hue, vec3(1.), .12) * smoothstep(high, high * .1, y) * folds * folds * (1.15 + kick * .5) * (1. - day * .55);
  float veil = y - .58 - (w - .5) * .5 - .09 * sin(x * 1.2 + t * .13); veil *= veil > 0. ? 3.2 : 7.; o += mix(k, c, w) * exp(-veil * veil) * folds * (.16 + .5 * all) * (1. - day * .8); // a veil of light high above, it breathes with the song
  return o;
}
void main() {
  float asp = res.x / res.y, x = u.x * asp + eye.x * .06; vec3 low = mix(b, c, .3 + .3 * day), o;
  if (u.y > line) {
    float y = (u.y - line) / (1. - line); o = sky(x, y, asp);
    vec2 g = u * res / 7., gi = floor(g); float s = hash(gi); o += step(.9925, s) * smoothstep(.5, .1, length(fract(g) - .5)) * (.55 + .45 * sin(t * (1. + s * 3.) + s * 90.)) * (1. - day) * smoothstep(.1, .5, y); // stars
    float shot = floor(t / 11.), sa = t - shot * 11.; // a star falls now and then
    if (sa < .8) { vec2 from = vec2((hash(vec2(shot, 1.)) * 1.5 - .5) * asp, .75 + .3 * hash(vec2(shot, 2.))), way = normalize(vec2(-1., -.42)), v = vec2(x, y) - from - way * sa * 1.7; float along = dot(v, way), off = dot(v, vec2(-way.y, way.x)); o += vec3(1.) * exp(-off * off * 60000.) * smoothstep(-.42, 0., along) * step(along, 0.) * (1. - sa / .8) * (1. - day); }
    // clouds drift over it, the bass lights them from inside
    float cl = smoke(vec2(x * 1.1 + t * .03, y * 3.4)) * .6 + smoke(vec2(x * 2.7 + t * .05, y * 7. + 3.)) * .4; cl = smoothstep(.45, .95, cl) * smoothstep(1.2, .3, y);
    o = mix(o, low * (.35 + .5 * day) + c * kick * .22, cl * .65);
  } else {
    float z = .713 / (line - u.y), wx = x * z / 1.15, d = length(vec2(wx, z)), r = d - ring * 9., tr = length(vec2(wx, z) - tap) - tapAge * 2.6;
    float wave = exp(-r * r * 2.2) * (1. - ring), tw = exp(-tr * tr * 7.) * max(0., 1. - tapAge * .5);
    vec2 p = vec2(wx, z + t * .22); float n = smoke(p * vec2(1.6, 4.) + t * .1) - .5 + (smoke(p * vec2(5., 13.) - t * .35) - .5) * .5;
    float own = age < 5. ? stir(vec2(wx, z)) : 0., calm = fx > 4.5 && fx < 5.5 && age < 5. ? 1. - .97 * smoothstep(d - 1.2, d + .4, age * 3.2) * smoothstep(5., 3.4, age) : 1.; // calm = a mirror spreads from you to the horizon
    float s = ((n * (.35 + .5 * all) + sin(r * 9.) * wave * .8 + sin(tr * 14.) * tw * .8) * calm + own) / (1. + z * .12), y = (line - u.y) / (1. - line);
    o = sky(x + s * .5, abs(y * .8 + s * .16), asp) * (.42 + .4 * smoothstep(1., 9., z)) + c * smoothstep(.34, .75, n * calm + wave * .35) * .16 + mix(c, vec3(1.), .35) * max(0., own) * .5;
    o += mix(k, vec3(1.), .4) * smoothstep(.74, .9, smoke(p * vec2(7., 19.) + vec2(t * .3, -t * .7))) * smoothstep(9., 2., z) * (.1 + .35 * all) * calm; // glints
  }
  o += mix(c, vec3(1.), .2) * exp(-abs(u.y - line) * 26.) * (.12 + .35 * kick) * (1. - day * .5);
  if (age < 5.) {
    float y = (u.y - line) / (1. - line); o += mix(c, vec3(1.), .55) * shine(vec2(x, u.y), y);
    if (fx > 3.5 && fx < 4.5) o += c * .16 * exp(-age * 3.);
    if (fx > 5.5 && fx < 6.5) o *= 1. - .6 * smoothstep(.2, 1.5, age) * smoothstep(2.1, 1.6, age) * smoothstep(.2, 1.3, length(vec2(u.x, u.y - line)));
  }
  gl_FragColor = vec4(o + (hash(gl_FragCoord.xy) - .5) / 200., 1.);
}`;
// p = place, n = size, number, kind (0 parachute, 1 firefly over the water, 2 flare, 3 the two lights of the plane)
const DOT_V = `attribute vec3 a; ${UNI} varying float kind, lit; ${NOISE} ${CAM}
void main() {
  float r = fract(a.y * .618), r2 = fract(a.y * .381 + .2), size; vec4 p; kind = a.z; lit = 1.;
  if (a.z < .5) { float z = 1.6 + r * 4., f = fract(a.y * .27 + t * (.012 + .008 * r)); p = cam(vec3((r2 * 2. - 1.) * z * res.x / res.y * .85 + sin(t * .4 + r * 9.) * .15, 3.1 * (1. - f) * z * .4 + .2, z)); size = .15; lit = smoothstep(0., .1, f) * smoothstep(1., .9, f); }
  else if (a.z < 1.5) { float z = .8 + r * 3.5, f = fract(r2 + t * (.05 + .05 * r)); p = cam(vec3((hash(vec2(a.y, 5.)) * 2. - 1.) * z * res.x / res.y * .9 + sin(t * .6 + r * 20.) * .32 + sin(t * 1.7 + r2 * 30.) * .09, f * 1.4 + sin(t * 1.1 + r * 40.) * .07, z)); size = .02 + .012 * r2; lit = (1. - f) * smoothstep(0., .15, f) * (.3 + all + kick * .6) * (.35 + .65 * sin(t * (1.1 + r) + r2 * 50.) * sin(t * .7 + r * 9.)); lit = max(0., lit); }
  else if (a.z > 2.5) { float f = fract(t / 52. + .35), e = a.y; p = vec4(1.25 - f * 2.5 + e * .02 * res.y / res.x, .74 - f * .14 + eye.y * .01, 0., 1.); size = .016 + .02 * e * step(.93, fract(t * .9)); lit = e > .5 ? .25 + step(.93, fract(t * .9)) : .6 * step(.5, fract(t * .45)); lit *= 1. - day * .6; }
  else { float f = max(0., tapAge - a.y * .03); p = cam(vec3(tap.x + f * .1, max(0., 1.9 * f - .55 * f * f), tap.y)); size = .09 * (1. - a.y / ${FLARE}.) + .02; lit = step(.001, f) * max(0., 1. - tapAge / 3.); }
  gl_Position = p; gl_PointSize = max(2., size * res.y / p.w * 1.6);
}`;
const DOT = `precision highp float; ${UNI} varying float kind, lit; uniform sampler2D art;
void main() {
  vec2 p = gl_PointCoord; if (kind < .5) { vec4 s = texture2D(art, p); vec3 k = mix(b * .2, c, s.r * (.55 + .45 * day)); gl_FragColor = vec4(k * s.a * lit, s.a * lit); return; }
  float g = exp(-dot(p - .5, p - .5) * 26.) * lit; gl_FragColor = vec4((kind > 2.5 ? mix(vec3(1., .25, .2), vec3(1.), step(.3, lit)) : mix(kind > 1.5 ? c : k, vec3(1.), kind > 1.5 ? .5 : .3)) * g, 0.);
}`;
export type Light = { c: number[]; b: number[]; k: number[]; eye: number[]; day: number; bars: Float32Array; kick: number; ring: number; all: number; time: number; tap: number[]; tapAge: number; fx: number; age: number };
// the moment of each section, in the numbers the shader knows
export const EFFECTS = { dedication: 1, discipline: 2, confidence: 3, trash: 4, mind: 5, pressure: 6, team: 7, back: 8, loss: 9, own: 10, humble: 11 }; // one drop, five drops in time, rays, lightning, a mirror, a ring that closes and bursts, drops that meet, a great wave, rain, steps towards you, the lights bow

// a parachute from far away: red = how much light it catches
function chute() {
  const cv = document.createElement("canvas"), g = cv.getContext("2d")!; cv.width = cv.height = 64;
  const light = g.createLinearGradient(0, 4, 0, 26); light.addColorStop(0, "#f00"); light.addColorStop(1, "#300"); g.fillStyle = light;
  g.beginPath(); g.moveTo(8, 26); g.quadraticCurveTo(10, 4, 32, 4); g.quadraticCurveTo(54, 4, 56, 26); g.quadraticCurveTo(50, 21, 44, 26); g.quadraticCurveTo(38, 21, 32, 26); g.quadraticCurveTo(26, 21, 20, 26); g.quadraticCurveTo(14, 21, 8, 26); g.fill();
  g.strokeStyle = "rgb(60 0 0 / 0.8)"; g.lineWidth = 1; for (const x of [9, 20, 44, 55]) { g.beginPath(); g.moveTo(x, 26); g.lineTo(32, 47); g.stroke(); }
  g.fillStyle = "#200"; g.beginPath(); g.arc(32, 47, 2.6, 0, 7); g.fill(); g.fillRect(29.5, 49, 5, 8); g.fillRect(29.5, 56, 1.8, 6); g.fillRect(32.8, 56, 1.8, 6);
  return cv;
}

let less = 1; // how much softer this device needs the picture. It stays known until the site is loaded again
export function flight(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) return null; // the plain colour of the page stays
  const make = (vs: string, fs: string, size: number, data: Float32Array) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src.startsWith("precision") ? src : `precision highp float;\n${src}`); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn("flight:", gl.getShaderInfoLog(s)); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) console.warn("flight:", gl.getProgramInfoLog(p));
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const at: Record<string, WebGLUniformLocation | null> = {}; for (const n of ["res", "tap", "t", "kick", "ring", "all", "tapAge", "line", "day", "fx", "age", "c", "b", "k", "eye", "bar", "art"]) at[n] = gl.getUniformLocation(p, n);
    return { p, buf, size, at, ok: gl.getProgramParameter(p, gl.LINK_STATUS) as boolean };
  };
  const dots: number[] = [];
  for (let i = 0; i < CHUTES; i++) dots.push(0, i + 1, 0); for (let i = 0; i < SPARKS; i++) dots.push(0, i + 40, 1); for (let i = 0; i < FLARE; i++) dots.push(0, i, 2);
  dots.push(0, 0, 3, 0, 1, 3);
  const sky = make(SKY_V, SKY, 2, new Float32Array([-1, -1, 3, -1, -1, 3])), points = make(DOT_V, DOT, 3, new Float32Array(dots));
  if (!sky.ok || !points.ok) return null;
  gl.enableVertexAttribArray(0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, chute());
  const plain = () => { for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); };
  plain(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); plain(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); // 0 = the parachute, 1 = the tones
  const tones = new Uint8Array(BARS);
  let w = 0, h = 0;
  return {
    size() { const k = Math.min(devicePixelRatio, Math.sqrt((matchMedia("(pointer: coarse)").matches ? 2.4e5 : 6e5) / (cv.clientWidth * cv.clientHeight || 1))) * less; w = cv.width = Math.max(1, Math.round(cv.clientWidth * k)); h = cv.height = Math.max(1, Math.round(cv.clientHeight * k)); },
    softer() { if (less > 0.45) { less *= 0.75; this.size(); } },
    // a point on the screen (-1 to 1) to a place on the water
    ground(x: number, y: number) { const z = Math.min(5, y < LINE - 0.05 ? 0.713 / (LINE - y) : 3); return [(x * z * (w / h)) / 1.15, Math.max(0.6, z)]; },
    draw(l: Light) {
      gl.viewport(0, 0, w, h); for (let i = 0; i < BARS; i++) tones[i] = l.bars[i] * 255;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, BARS, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, tones);
      for (const g of [sky, points]) {
        const u = g.at; gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.vertexAttribPointer(0, g.size, gl.FLOAT, false, 0, 0);
        gl.uniform2f(u.res, w, h); gl.uniform2fv(u.tap, l.tap); gl.uniform1f(u.tapAge, l.tapAge); gl.uniform1f(u.line, LINE);
        gl.uniform1f(u.t, l.time % 3600); gl.uniform1f(u.kick, l.kick); gl.uniform1f(u.ring, l.ring); gl.uniform1f(u.all, l.all); gl.uniform1f(u.day, l.day); gl.uniform1f(u.fx, l.fx); gl.uniform1f(u.age, l.age);
        gl.uniform3fv(u.c, l.c); gl.uniform3fv(u.b, l.b); gl.uniform3fv(u.k, l.k); gl.uniform2fv(u.eye, l.eye); gl.uniform1i(u.bar, 1); gl.uniform1i(u.art, 0);
        if (g === sky) { gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); } else { gl.enable(gl.BLEND); gl.drawArrays(gl.POINTS, 0, dots.length / 3); }
      }
    },
    end() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
