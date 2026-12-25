// PLACEHOLDER speeds in metres per second. Not verified against the game. Change here.
export const speeds = { foot: 5.5, vehicle: 20 };

export function fmtTime(seconds: number) {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}
