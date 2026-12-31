import type Konva from "konva";
import { RefObject, useLayoutEffect, useRef } from "react";
import type { View } from "./useBoard";

// Painting is what makes a phone, tablet or TV lag. While the picture moves they draw it with fewer pixels;
// a moment after it stops it is sharp again. Drawing a line never does this.
export function useLightMove(stage: RefObject<Konva.Stage | null>, { x, y, scale }: View) {
  const sharp = useRef(0); // the normal pixel ratio, kept while the light one is on
  useLayoutEffect(() => {
    const s = stage.current;
    const first = s?.getLayers()[0]?.getCanvas();
    if (!s || !first) return;
    const tv = document.documentElement.dataset.tv !== undefined;
    if (!tv && !(window.matchMedia("(pointer: coarse)").matches && window.devicePixelRatio > 1)) return;
    const paint = (l: Konva.Layer, ratio: number) => { if (l.getCanvas().getPixelRatio() !== ratio) { l.getCanvas().setPixelRatio(ratio); l.drawScene(); } };
    if (!sharp.current) sharp.current = first.getPixelRatio();
    s.getLayers().forEach((l) => paint(l, tv ? sharp.current * 0.6 : 1)); // also when a new swipe starts while it was getting sharp
    // 350 ms: long enough for a row of quick swipes. One layer at a time: all at once stopped an iPad for a moment
    let id = window.setTimeout(function next() {
      const l = s.getLayers().find((x) => x.getCanvas().getPixelRatio() !== sharp.current);
      if (l) { paint(l, sharp.current); id = window.setTimeout(next, 30); } else sharp.current = 0;
    }, 350);
    return () => clearTimeout(id);
  }, [stage, x, y, scale]);
}
