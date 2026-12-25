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
    const paint = (ratio: number) => s.getLayers().forEach((l) => { l.getCanvas().setPixelRatio(ratio); l.drawScene(); });
    if (!sharp.current) {
      sharp.current = first.getPixelRatio();
      paint(tv ? sharp.current * 0.6 : 1);
    }
    const id = setTimeout(() => { paint(sharp.current); sharp.current = 0; }, 180);
    return () => clearTimeout(id);
  }, [stage, x, y, scale]);
}
