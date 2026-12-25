// Data saver on, or a slow line (browsers that can't tell say no): load smaller pictures
export function slowNet() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? ""));
}
