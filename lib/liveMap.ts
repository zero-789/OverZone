// The moving map behind Home, login and signup: Erangel on a table, five example squads and the closing zone.
// An example, not match data. Plain WebGL2, no library. Everything is a function of the time `t`, so
// pausing and jumping to a circle are free. Map space here is 0..1 on both sides; y is height.
import names from "@/data/names.json";
import { maps } from "./maps";
import { slowNet } from "./net";
import { zones } from "./zones";

const metres = maps[0].metres;
const centres = [[0.5, 0.43], [0.57, 0.44], [0.61, 0.445], [0.632, 0.455], [0.636, 0.462]];
export const circles = centres.map(([x, y], i) => ({ x, y, r: zones.erangel[i].d / 2 / metres }));

const DROP = 5; // seconds before circle 1
const STEP = 5; // seconds per circle
const END = DROP + STEP * circles.length + 4;
export const phaseStart = (i: number) => DROP + STEP * i;
export const phaseAt = (t: number) => Math.min(circles.length - 1, Math.floor((t - DROP) / STEP)); // -1 = the drop
const REST = phaseStart(2) + 1.6; // the still picture for reduced motion

// Routes traced along the real roads of the map art, in thousandths
const squads = [
  { color: [1, 0.69, 0.13], from: 6, to: 19, road: "205 268 207 266 216 266 220 262 225 262 238 268 251 281 258 285 304 286 309 300 315 306 328 311 341 313 356 319 412 354 423 362 440 373 463 366 475 364 502 363 522 378 557 381 572 377 579 384 592 408 607 426 605 454 614 460 628 462" },
  { color: [0.37, 0.88, 0.48], from: 6, to: 22, road: "195 735 181 731 167 718 170 712 210 709 233 695 259 678 285 674 339 673 369 658 383 644 402 648 421 628 421 622 426 605 433 596 434 587 432 570 444 558 460 533 464 520 452 506 460 499 457 486 460 480 458 469 464 457 468 444 478 432 500 422 522 411 545 405" },
  { color: [1, 0.36, 0.33], from: 6, to: 21, road: "735 735 731 742 727 719 720 716 696 729 676 729 673 682 674 626 699 599 712 580 712 566 703 551 688 511 680 498 677 475 668 467 662 478" },
  { color: [0.95, 0.97, 1], from: 9, to: 17, road: "660 300 675 295 684 300 683 311 690 318 679 317 675 331 684 346 690 379 666 403 648 420" },
  { color: [0.8, 0.55, 1], from: 6.5, to: 17, road: "862 545 859 543 832 513 829 440 813 427 793 418 773 430 758 433 730 450 717 448 690 452" },
].map((s) => {
  const n = s.road.split(" ").map((v) => Number(v) / 1000);
  const pts = Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]]);
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = at[at.length - 1];
  return { ...s, pts, at: at.map((v) => v / len) };
});

// the same places as on Maps, big ones first: they win when two names want the same spot
export const towns = [...(names.erangel as unknown as [string, number, number, number][])].sort((a, b) => b[3] - a[3]);

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => { const c = clamp(k); return c * c * (3 - 2 * c); };

function along(s: (typeof squads)[number], k: number) {
  let i = 1;
  while (i < s.at.length - 1 && s.at[i] < k) i++;
  const f = clamp((k - s.at[i - 1]) / (s.at[i] - s.at[i - 1] || 1));
  return [mix(s.pts[i - 1][0], s.pts[i][0], f), mix(s.pts[i - 1][1], s.pts[i][1], f)];
}

// the closing wall: waits, then shrinks to the circle of this phase
const START = { x: 0.5, y: 0.45, r: 0.95 };
function wallAt(t: number) {
  const i = phaseAt(t);
  if (i < 0) return START;
  const from = i ? circles[i - 1] : START;
  const to = circles[i];
  const k = ease((t - phaseStart(i) - 1.6) / 2.9);
  return { x: mix(from.x, to.x, k), y: mix(from.y, to.y, k), r: mix(from.r, to.r, k) };
}
// a squad is out once its route is done and the wall is past it (running through the blue is allowed)
const outAt = squads.map((s) => {
  for (let t = s.to + 0.6; t < END; t += 0.05) {
    const [x, y] = along(s, clamp((t - s.from) / (s.to - s.from)));
    const w = wallAt(t);
    if (Math.hypot(x - w.x, y - w.y) > w.r) return t;
  }
  return END + 9;
});
const DUEL = phaseStart(4) + 5; // the last two squads shoot it out
outAt[2] = DUEL + 2.2;

const plane = { a: [-0.1, 0.12], b: [1.15, 0.86], t0: -0.6, t1: 7.5 };
const planeAt = (t: number) => { const k = (t - plane.t0) / (plane.t1 - plane.t0); return [mix(plane.a[0], plane.b[0], k), mix(plane.a[1], plane.b[1], k)]; };
const crate = { x: 0.606, y: 0.492, t0: phaseStart(1) + 3, t1: phaseStart(2) + 1 };

const cams = [ // dist, pitch (degrees above the ground), one per circle; first = the drop
  [1.5, 50], [1.16, 50], [0.86, 47], [0.6, 42], [0.42, 38], [0.33, 35],
];

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

function camera(t: number, aspect: number, shift: [number, number], mouse: number[]) {
  const p = clamp((t - DROP) / STEP + 1, 0, circles.length);
  const i = Math.min(cams.length - 2, Math.floor(p));
  const k = ease(p - i);
  const spot = (n: number) => (n <= 0 ? { x: 0.5, y: 0.47 } : circles[n - 1]);
  const [a, b] = [spot(i), spot(i + 1)];
  const narrow = aspect < 1 ? 1.7 : aspect < 1.5 ? 1.25 : 1;
  const dist = mix(cams[i][0], cams[i + 1][0], k) * narrow;
  const pitch = ((mix(cams[i][1], cams[i + 1][1], k) - mouse[1] * 2.5) * Math.PI) / 180;
  const yaw = ((-20 + (t / END) * 46 + mouse[0] * 4) * Math.PI) / 180;
  const at: V3 = [mix(a.x, b.x, k), 0, mix(a.y, b.y, k)];
  const eye: V3 = [at[0] + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, at[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
  const f = unit(sub(at, eye));
  const r = unit(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const h = 1 / Math.tan((40 * Math.PI) / 360);
  const w = h / aspect;
  const near = 0.02, far = 12;
  const A = (far + near) / (near - far), B = (2 * far * near) / (near - far);
  const tr = [-dot(r, eye), -dot(u, eye), dot(f, eye)];
  // projection * view, written out; shift moves the subject off centre so the headline has room
  const row = (n: 0 | 1 | 2) => [
    w * r[n] + shift[0] * f[n], h * u[n] + shift[1] * f[n], A * -f[n], f[n],
  ];
  const m = new Float32Array([...row(0), ...row(1), ...row(2),
    w * tr[0] - shift[0] * tr[2], h * tr[1] - shift[1] * tr[2], A * tr[2] + B, -tr[2]]);
  return { m, eye, dist };
}

const head = `#version 300 es
precision highp float;
uniform mat4 M; uniform vec3 eye; uniform float T; uniform float dist;`;
const noise = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.25+ns(p*4.1+3.)*.125+ns(p*8.2)*.0625;}`;
const HAZE = "vec3(.04,.105,.16)";

const groundV = `${head}
in vec2 p; out vec2 g; void main(){ g=p*5.-2.; gl_Position=M*vec4(g.x,0.,g.y,1.); }`;
const groundF = `${head}${noise}
in vec2 g; out vec4 o; uniform sampler2D base, close; uniform float hasClose; uniform vec3 wall, next; uniform float nextOn;
void main(){
  vec2 uv=clamp(g,0.001,.999);
  vec3 c=texture(base,uv).rgb;
  vec2 q=(uv-vec2(.48,.30))/.32; vec2 e=min(q,1.-q); float inC=smoothstep(0.,.05,min(e.x,e.y))*hasClose;
  if(inC>0.) c=mix(c,texture(close,q).rgb,inC);
  vec2 b=min(g,1.-g); float edge=smoothstep(.0,.07,min(b.x,b.y));
  c=mix(vec3(.0,.085,.16),c,edge);
  float water=mix(1.,smoothstep(.03,.14,c.b-c.r),edge);
  float d=length(eye-vec3(g.x,0.,g.y));
  // sunlight: warm land, bright shallows, moving glints on the sea
  c=mix(c*vec3(1.16,1.1,.92),c*vec3(.95,1.22,1.18),water);
  vec2 wv=vec2(g.x+g.y*.35,g.y*2.4-g.x*.3);
  float w1=ns(wv*230.+vec2(T*.9,T*.5)), w2=ns(wv*310.-vec2(T*.6,-T*.8));
  float glint=smoothstep(.5,.95,w1*w2*1.7)*water*smoothstep(1.7,.2,d);
  c+=vec3(.4,.8,.85)*glint*.38;
  c*=1.+water*.18*(ns(g*18.+T*.12)-.5);
  // cloud shadows drift over everything
  float cl=smoothstep(.42,.68,fbm(g*3.2+vec2(T*.018,-T*.012)));
  c*=1.-.42*cl;
  // outside the wall
  float r=length(g-wall.xy), px=fwidth(r)+1e-5;
  float outside=smoothstep(-px,px,r-wall.z);
  float lum=dot(c,vec3(.3,.6,.1));
  c=mix(c,vec3(.05,.22,.62)*(lum*1.5+.12)+c*.3,outside*.78);
  c+=vec3(.2,.45,1.)*exp(-abs(r-wall.z)*26./max(wall.z*3.,.2))*.45;
  c=mix(c,vec3(.72,.88,1.),smoothstep(2.4*px,1.2*px,abs(r-wall.z)));
  // next circle
  float n=length(g-next.xy), nx=fwidth(n)+1e-5;
  c=mix(c,vec3(1.),smoothstep(2.*nx,1.*nx,abs(n-next.z))*nextOn);
  c+=vec3(.06)*nextOn*step(n,next.z);
  c=mix(c,${HAZE},smoothstep(dist*.95,dist*2.6+.5,d));
  o=vec4(c,1.);
}`;
const wallV = `${head}
in vec2 p; uniform vec3 wall; uniform float H; out vec2 q; out float d; void main(){ float a=p.x*6.2831853; vec3 w=vec3(wall.x+cos(a)*wall.z,p.y*H,wall.y+sin(a)*wall.z);
 q=vec2(p.x,p.y); d=length(eye-w); gl_Position=M*vec4(w,1.); }`;
const wallF = `${head}${noise}
in vec2 q; in float d; out vec4 o; uniform vec3 wall; void main(){
 float n=max(24.,wall.z*420.); float s=ns(vec2(q.x*n,q.y*2.-T*.9)); float t=ns(vec2(q.x*n*.35+T*.2,q.y*5.-T*1.6));
 float a=pow(1.-q.y,1.7)*(.26+.5*s*t+.35*smoothstep(.8,1.,s)); a+=.7*smoothstep(.05,.0,q.y);
 a*=smoothstep(dist*2.6+.6,dist*.8,d);
 o=vec4(vec3(.3,.6,1.)*a,a*.35); }`;
const roadV = `${head}
in vec4 p; in float k; uniform float W; out float v; void main(){ v=k; vec2 g=p.xy+p.zw*W; gl_Position=M*vec4(g.x,.0005,g.y,1.); }`;
const roadF = `${head}
in float v; out vec4 o; uniform vec4 col; uniform float K, flow; void main(){ if(v>K) discard; float f=flow*pow(fract(v*6.-T*.5),6.); o=vec4(mix(col.rgb,vec3(1.),f*.7),1.)*col.a; }`;
const dotV = `${head}
in vec4 p; in vec4 c; in vec2 s; uniform float px; out vec4 col; flat out float kind; void main(){ gl_Position=M*vec4(p.xyz,1.); gl_PointSize=(s.x<0.? -s.x*px/gl_Position.w : s.x*px*.001); col=c; kind=s.y; }`;
const dotF = `${head}
in vec4 col; flat in float kind; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q); float a=0.; vec3 c=col.rgb;
 if(kind<.5){ a=smoothstep(1.,.94,r); c=mix(vec3(.03,.04,.06),c,smoothstep(.74,.68,r)); }            // squad
 else if(kind<1.5){ a=pow(max(0.,1.-r),1.6); }                                                       // smoke
 else if(kind<2.5){ a=smoothstep(1.,.9,r)*smoothstep(.74,.86,r); }                                   // ring
 else if(kind<3.5){ float x=min(abs(q.x-q.y),abs(q.x+q.y)); a=smoothstep(.34,.24,x)*step(max(abs(q.x),abs(q.y)),.8); } // out
 else { a=step(r,.95)*step(q.y,.1); float l=max(smoothstep(.09,.03,abs(abs(q.x)*1.0-(.9-q.y)*.95)),0.)*step(.1,q.y)*step(q.y,.92); a=max(a,l); c*=.72+.28*cos(q.x*9.); } // parachute
 o=vec4(c,1.)*a*col.a; }`;
const flatV = `${head}
in vec2 p; uniform vec4 at; uniform float hgt; void main(){ vec2 g=at.xy+vec2(p.x*at.z-p.y*at.w,p.x*at.w+p.y*at.z); gl_Position=M*vec4(g.x,hgt,g.y,1.); }`;
const flatF = `${head}
out vec4 o; uniform vec4 col; void main(){ o=vec4(col.rgb,1.)*col.a; }`;

// a four-engine transport seen from above, nose along +x
const planeShape = (() => {
  const box = (x0: number, y0: number, x1: number, y1: number, x2 = x0, x3 = x1) => [x0, y0, x1, y0, x3, y1, x0, y0, x3, y1, x2, y1];
  const both = (b: number[]) => [...b, ...b.map((v, i) => (i % 2 ? -v : v))];
  return [...box(-0.95, -0.075, 0.82, 0.075), 0.82, -0.075, 1, 0, 0.82, 0.075, ...both(box(-0.02, 0.05, 0.3, 1, 0.08, 0.2)),
    ...both(box(-0.95, 0.05, -0.68, 0.4, -0.88, -0.74)), ...both(box(0.1, 0.3, 0.42, 0.37)), ...both(box(0.1, 0.62, 0.36, 0.69))];
})();

export type LiveMap = { seek: (t: number) => void; pause: (on: boolean) => void; stop: () => void };

// onFrame gets the time and a function that puts a map point on the screen (0..1), or null when WebGL2 is missing
export function startLiveMap(canvas: HTMLCanvasElement, opt: {
  still: boolean; /* start at rest on the still picture */ shift: (wide: boolean) => [number, number]; onReady: () => void;
  onFrame?: (t: number, project: (x: number, y: number) => [number, number, number] | null) => void;
}): LiveMap | null {
  const gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "low-power" });
  if (!gl) return null;

  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.warn("live map:", gl.getProgramInfoLog(p));
    const cache: Record<string, WebGLUniformLocation | null> = {};
    return { p, u: (n: string) => (cache[n] ??= gl.getUniformLocation(p, n)) };
  };
  type Prog = ReturnType<typeof program>;
  const buffer = (prog: Prog, data: Float32Array | null, parts: [string, number][]) => {
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = parts.reduce((n, [, s]) => n + s, 0);
    let off = 0;
    for (const [name, size] of parts) {
      const loc = gl.getAttribLocation(prog.p, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4);
      off += size;
    }
    return { vao, buf, n: data ? data.length / stride : 0 };
  };

  const ground = program(groundV, groundF);
  const quad = buffer(ground, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), [["p", 2]]);
  const wall = program(wallV, wallF);
  const tube: number[] = [];
  for (let i = 0; i <= 160; i++) tube.push(i / 160, 0, i / 160, 1);
  const tubeB = buffer(wall, new Float32Array(tube), [["p", 2]]);
  const road = program(roadV, roadF);
  const strip = (pts: number[][], at: number[]) => {
    const v: number[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      v.push(p[0], p[1], nx, ny, at[i], p[0], p[1], -nx, -ny, at[i]);
    });
    return buffer(road, new Float32Array(v), [["p", 4], ["k", 1]]);
  };
  const roads = squads.map((s) => strip(s.pts, s.at));
  const flight = strip([plane.a, plane.b], [0, 1]);
  const shot = strip([[0.6305, 0.4625], [0.6605, 0.4775]], [0, 1]);
  const dots = program(dotV, dotF);
  const dotB = buffer(dots, null, [["p", 4], ["c", 4], ["s", 2]]);
  const flat = program(flatV, flatF);
  const planeB = buffer(flat, new Float32Array(planeShape), [["p", 2]]);

  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  let gone = false;
  const load = (src: string, slot: number, done: () => void) => {
    const img = new Image();
    img.onload = () => {
      if (gone) return;
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      done();
    };
    img.onerror = () => setTimeout(() => { if (!gone) load(src, slot, done); }, 5000); // the network dropped: try again
    img.fetchPriority = "low"; // text, fonts and buttons first
    img.src = src;
  };

  let t = opt.still ? REST : 0;
  let paused = opt.still, ready = false, close = 0, visible = true, raf = 0, last = 0, clock = 0;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  let quality = Math.min(window.devicePixelRatio || 1, touch ? 1 : 1.5);
  let scrolled = -1e4; // a finger scrolls the page: the map waits, all power goes to the page
  const onScroll = () => { scrolled = performance.now(); };
  if (touch) document.addEventListener("scroll", onScroll, { passive: true, capture: true });
  let slow = 0, frames = 0, half = false, odd = false;
  const mouse = [0, 0], aim = [0, 0];
  gl.enable(gl.BLEND);

  // the sharp middle of the map is a big file: fetched only once the camera comes close, never on phones
  let asked = false;
  const sharpen = () => {
    if (asked || t < phaseStart(0) || canvas.clientWidth < 768 || slowNet()) return;
    asked = true;
    load("/live/erangel-close.webp", 1, () => { close = 1; if (!raf) draw(); });
  };

  const draw = () => {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    sharpen();
    const q = Math.min(quality, Math.sqrt(2.6e6 / (W * H))); // a TV never gets more pixels than its chip can fill
    const w = Math.round(W * q), h = Math.round(H * q);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const cam = camera(t, W / H, opt.shift(W >= 768), mouse);
    const bind = (p: Prog, b: { vao: WebGLVertexArrayObject | null }) => {
      gl.useProgram(p.p);
      gl.bindVertexArray(b.vao);
      gl.uniformMatrix4fv(p.u("M"), false, cam.m);
      gl.uniform3fv(p.u("eye"), cam.eye);
      gl.uniform1f(p.u("T"), clock);
      gl.uniform1f(p.u("dist"), cam.dist);
    };
    const ring = wallAt(t);
    const i = phaseAt(t);
    const next = circles[Math.max(0, i)];
    const since = t - phaseStart(Math.max(0, i));

    // premultiplied blending everywhere: colour is already times its alpha
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.04, 0.105, 0.16, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    bind(ground, quad);
    gl.uniform1i(ground.u("base"), 0);
    gl.uniform1i(ground.u("close"), close ? 1 : 0);
    gl.uniform1f(ground.u("hasClose"), close);
    gl.uniform3f(ground.u("wall"), ring.x, ring.y, ring.r);
    gl.uniform3f(ground.u("next"), next.x, next.y, next.r);
    gl.uniform1f(ground.u("nextOn"), i < 0 ? 0 : clamp(since / 0.4) * clamp((4.4 - since) / 0.3));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // routes
    const line = cam.dist * 0.0034;
    const stroke = (b: { vao: WebGLVertexArrayObject | null; n: number }, c: number[], a: number, wide: number, k: number, flow = 0) => {
      bind(road, b);
      gl.uniform1f(road.u("W"), wide);
      gl.uniform4f(road.u("col"), c[0], c[1], c[2], a);
      gl.uniform1f(road.u("K"), k);
      gl.uniform1f(road.u("flow"), flow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, b.n);
    };
    const [px, py] = planeAt(t);
    const flying = t < plane.t1;
    if (flying) stroke(flight, [1, 1, 1], 0.55, line * 0.5, clamp((t - plane.t0) / (plane.t1 - plane.t0)));
    const alive = squads.map((_, n) => t < outAt[n]);
    squads.forEach((s, n) => {
      const k = ease((t - s.from) / (s.to - s.from)) * 0.35 + clamp((t - s.from) / (s.to - s.from)) * 0.65;
      if (k <= 0) return;
      stroke(roads[n], [0.03, 0.04, 0.06], alive[n] ? 0.75 : 0.35, line * 1.9, k);
      stroke(roads[n], alive[n] ? s.color : [0.5, 0.55, 0.62], alive[n] ? 1 : 0.6, line, k, alive[n] ? 1 : 0);
    });

    // squads, parachutes, smoke
    const d: number[] = [];
    const add = (x: number, y: number, z: number, c: number[], a: number, size: number, kind: number) =>
      d.push(x, y, z, 1, c[0], c[1], c[2], a, size, kind);
    const wide = W >= 768 ? Math.max(1, W / 1920) : 0.8;
    squads.forEach((s, n) => {
      const land = s.from - 0.6;
      const jump = land - 3 - n * 0.25;
      if (t < jump) return;
      const [sx, sy] = s.pts[0];
      if (t < land) {
        const [jx, jy] = planeAt(jump);
        const k = ease((t - jump) / (land - jump));
        add(mix(jx, sx, k), 0.12 * (1 - k) ** 1.2, mix(jy, sy, k), s.color, 1, 34 * wide, 4);
        return;
      }
      const u = clamp((t - s.from) / (s.to - s.from));
      const [x, y] = along(s, ease(u) * 0.35 + u * 0.65);
      if (alive[n]) {
        const beat = (clock * 0.8 + n * 0.2) % 1;
        add(x, 0.001, y, s.color, 0.9 * (1 - beat), (20 + 46 * beat) * wide, 2);
        add(x, 0.001, y, s.color, 1, 24 * wide, 0);
      } else add(x, 0.001, y, [0.72, 0.77, 0.85], 0.9, 20 * wide, 3);
    });
    if (t > crate.t0) {
      const k = ease((t - crate.t0) / (crate.t1 - crate.t0));
      if (k < 1) add(crate.x, 0.09 * (1 - k) + 0.004, crate.y, [1, 0.3, 0.26], clamp((t - crate.t0) * 3), 40 * wide, 4);
      else {
        for (let n = 0; n < 26; n++) {
          const age = ((clock * 0.17 + n / 26) % 1);
          if (age * 5 > t - crate.t1) continue;
          add(crate.x + Math.sin(n * 7.3) * 0.0012 + age * age * 0.022, 0.001 + age * 0.05, crate.y + Math.cos(n * 5.1) * 0.0012 - age * age * 0.01,
            [0.95, 0.2, 0.16], 0.5 * (1 - age), -(0.006 + age * 0.022), 1);
        }
        add(crate.x, 0.001, crate.y, [1, 0.3, 0.26], 1, 15 * wide, 0);
      }
    }
    // the duel: quick tracers between the last two
    if (t > DUEL && t < DUEL + 2.2) {
      const f = (clock * 5) % 1;
      if (f < 0.35) stroke(shot, [1, 0.93, 0.6], 1, line * 0.45, 1);
      add(0.6305, 0.001, 0.4625, [1, 0.9, 0.5], f < 0.35 ? 0.9 : 0.2, 60 * wide, 1);
    }

    // the wall stands in front of what is inside it
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    bind(wall, tubeB);
    gl.uniform3f(wall.u("wall"), ring.x, ring.y, ring.r);
    gl.uniform1f(wall.u("H"), 0.03 + cam.dist * 0.1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, tubeB.n);

    bind(dots, dotB);
    gl.uniform1f(dots.u("px"), h * 1.37);
    gl.bindBuffer(gl.ARRAY_BUFFER, dotB.buf);
    // fixed sizes are in CSS pixels
    for (let n = 8; n < d.length; n += 10) if (d[n] > 0) d[n] = (d[n] * q * 1000) / (h * 1.37);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW);
    if (d.length) gl.drawArrays(gl.POINTS, 0, d.length / 10);

    if (flying) {
      const a = Math.atan2(plane.b[1] - plane.a[1], plane.b[0] - plane.a[0]);
      const size = cam.dist * 0.036;
      bind(flat, planeB);
      for (const [dx, hgt, c, al] of [[0.02, 0.001, 0, 0.45], [0, 0.13, 0.86, 1]]) {
        gl.uniform4f(flat.u("at"), px + dx, py + dx, Math.cos(a) * size, Math.sin(a) * size);
        gl.uniform1f(flat.u("hgt"), hgt);
        gl.uniform4f(flat.u("col"), c, c * 1.02, c * 1.05, al);
        gl.drawArrays(gl.TRIANGLES, 0, planeB.n);
      }
    }

    // fade between two runs
    canvas.style.opacity = String(clamp(Math.min((t + 0.4) / 0.8, (END - t) / 0.7)));
    opt.onFrame?.(t, (x, y) => {
      const m = cam.m;
      const c = m[3] * x + m[11] * y + m[15];
      if (c <= 0.05) return null;
      return [((m[0] * x + m[8] * y + m[12]) / c + 1) / 2, (1 - (m[1] * x + m[9] * y + m[13]) / c) / 2, c / cam.dist];
    });
  };

  const loop = (now: number) => {
    raf = 0;
    if (now - scrolled < 160) { last = 0; return wake(); }
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    // a slow device first gets fewer pixels, then every second frame, so scrolling stays free
    if (dt > 0.026 && dt < 0.5) slow++;
    if (++frames === 24) {
      if (slow > 12) { if (quality > 0.6) quality = Math.max(0.6, quality * 0.8); else half = true; }
      slow = frames = 0;
    }
    const step = Math.min(dt, 0.1);
    clock += step;
    t += step;
    if (t > END) t = 0;
    mouse[0] += (aim[0] - mouse[0]) * 0.05;
    mouse[1] += (aim[1] - mouse[1]) * 0.05;
    odd = !odd;
    if (!half || odd) draw();
    wake();
  };
  const wake = () => {
    if (gone || !ready) return;
    const run = !paused && visible && !document.hidden;
    if (run && !raf) raf = requestAnimationFrame(loop);
    if (!run) { cancelAnimationFrame(raf); raf = 0; last = 0; }
  };

  const seen = new IntersectionObserver(([e]) => { visible = e.intersectionRatio > 0.15; last = 0; wake(); }, { threshold: [0, 0.15, 0.2] });
  seen.observe(canvas);
  const sized = new ResizeObserver(() => { if (ready && !raf) draw(); });
  sized.observe(canvas);
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    aim[0] = (e.clientX / window.innerWidth) * 2 - 1;
    aim[1] = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("visibilitychange", wake);

  load(canvas.clientWidth < 768 || slowNet() ? "/live/erangel-small.webp" : "/live/erangel.webp", 0, () => {
    ready = true;
    draw();
    opt.onReady();
    wake();
  });

  return {
    seek: (v) => { t = v; last = 0; if (ready && !raf) draw(); },
    pause: (on) => { paused = on; wake(); },
    stop: () => {
      gone = true;
      cancelAnimationFrame(raf);
      seen.disconnect();
      sized.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", wake);
      document.removeEventListener("scroll", onScroll, true);
      // not loseContext: React can mount the same canvas again
    },
  };
}
