// The one place that makes the sound of the site. Browsers only allow sound after a click or tap, and iPhones want it
// started inside that click: so the button that turns the music on calls arm() itself.
let ctx: AudioContext | null = null;
export function deskOf() {
  if (!ctx) {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback"; // iPhone: also with the silent switch on
    ctx = new AudioContext({ latencyHint: "playback" });
  }
  return ctx;
}
export function arm() {
  const ctx = deskOf();
  ctx.resume().catch(() => {});
  return ctx;
}
