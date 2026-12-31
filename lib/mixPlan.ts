// The arithmetic of the DJ mixer (lib/mix.ts), apart from the sound itself so it can be checked: scripts/check-motivation.mjs

// A deck's speed: r0 until a, then in a straight line to r1 at b, then r1. t0 = when the deck started, at position off.
export type Run = { t0: number; off: number; r0: number; r1: number; a: number; b: number };

export function rateAt(d: Run, t: number) {
  if (t <= d.a) return d.r0;
  if (t >= d.b) return d.r1;
  return d.r0 + ((d.r1 - d.r0) * (t - d.a)) / (d.b - d.a);
}
// how far into the song (seconds of the song, it keeps counting when the song loops) at the clock time t
export function posAt(d: Run, t: number) {
  if (t <= d.t0) return d.off;
  let p = d.off + (Math.min(t, d.a) - d.t0) * d.r0;
  if (t > d.a && d.b > d.a) { const x = Math.min(t, d.b) - d.a; p += d.r0 * x + ((d.r1 - d.r0) * x * x) / (2 * (d.b - d.a)); }
  if (t > d.b) p += (t - d.b) * d.r1;
  return p;
}
export function timeAt(d: Run, pos: number) {
  let lo = d.t0, hi = d.t0 + 1;
  while (posAt(d, hi) < pos) hi += hi - d.t0;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (posAt(d, mid) < pos) lo = mid; else hi = mid; }
  return hi;
}

// Speed for the next song so both beat together. Half and double tempo fit too (75 under 150).
// null = more than 7% off: that would sound wrong, so the mixer makes a break instead
export function matchRate(playing: number, next: number) {
  const r = [1, 2, 0.5].map((k) => playing / (next * k)).sort((x, y) => Math.abs(x - 1) - Math.abs(y - 1))[0];
  return Math.abs(r - 1) <= 0.07 ? r : null;
}
