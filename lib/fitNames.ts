type Box = { x: number; y: number; w: number; h: number; on?: boolean }; // x, y = the middle, in screen pixels. on = showing now

// Which names have room, so none lies on another. Earlier in the list wins. A name that is not showing needs a bit
// more room than one that is, so nothing flickers while the map moves.
export function fitNames(boxes: (Box | null)[]): boolean[] {
  const placed: Box[] = [];
  return boxes.map((b) => {
    if (!b) return false;
    const gap = b.on ? 1 : 5;
    if (placed.some((p) => Math.abs(p.x - b.x) < (p.w + b.w) / 2 + gap && Math.abs(p.y - b.y) < (p.h + b.h) / 2 + gap / 2)) return false;
    placed.push(b);
    return true;
  });
}
