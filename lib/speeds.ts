import { t } from "./i18n";

// PLACEHOLDER speeds in metres per second. Not verified against the game. Change here.
export const speeds = { foot: 5.5, vehicle: 20 };

export function fmtTime(seconds: number) {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return t.units.s.replace("{s}", String(s));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (r ? t.units.both : t.units.min).replace("{m}", String(m)).replace("{s}", String(r));
}
