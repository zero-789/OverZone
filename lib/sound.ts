// The one place that makes the sound of the site. Browsers only allow sound after a click or tap, and iPhones want it
// started inside that click: so the links to Motivation (components/Link.tsx) call arm(), long before the mixer itself is loaded.
let ctx: AudioContext | null = null;
export function arm() {
  if (!ctx) {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback"; // iPhone: also with the silent switch on
    ctx = new AudioContext({ latencyHint: "playback" });
  }
  ctx.resume().catch(() => {});
  return ctx;
}
