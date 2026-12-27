"use client";

import { useEffect, useRef, useState } from "react";
import { cloudFlush, cloudOn } from "@/lib/cloud";
import { open } from "@/lib/cutout";
import { NAME_MAX, meOf, saveMe } from "@/lib/me";
import { t } from "@/lib/i18n";
import Dialog from "./Dialog";
import { Face } from "./AccountPanel";
import Icon from "./Icons";
import { FileButton, PasteButton } from "./StatsAdd";

const SIDE = 256, ZOOM = 5;
const button = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-edge px-3 font-bold max-sm:px-2 transition-colors hover:border-accent";
type Spot = { x: number; y: number; z: number }; // the middle of the circle in the photo (0 to 1), and the zoom

// "Edit profile" in the account menu: your username and picture. The circle is a canvas, and what it shows is what gets saved
export default function EditProfile({ name: start, email, onClose }: { name: string; email: string; onClose: () => void }) {
  const [name, setName] = useState(start), [img, setImg] = useState(() => meOf().img);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null), [spot, setSpot] = useState<Spot>({ x: 0.5, y: 0.5, z: 1 });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const box = useRef<HTMLCanvasElement>(null), turn = useRef(0);

  // the photo always fills the circle
  const fit = (p: HTMLCanvasElement, { x, y, z }: Spot): Spot => {
    const zoom = Math.max(1, Math.min(ZOOM, z)), half = Math.min(p.width, p.height) / zoom / 2, hold = (v: number, all: number) => Math.max(half / all, Math.min(1 - half / all, v));
    return { x: hold(x, p.width), y: hold(y, p.height), z: zoom };
  };
  // dx, dy = moved by this part of the circle
  const move = (dx: number, dy: number, dz = 1) => photo && setSpot((s) => {
    const side = Math.min(photo.width, photo.height) / s.z;
    return fit(photo, { x: s.x - (dx * side) / photo.width, y: s.y - (dy * side) / photo.height, z: s.z * dz });
  });
  useEffect(() => {
    const g = box.current?.getContext("2d");
    if (!g || !photo) return;
    const side = Math.min(photo.width, photo.height) / spot.z;
    g.fillStyle = "#10141e"; g.fillRect(0, 0, SIDE, SIDE); // behind a see-through picture
    g.imageSmoothingQuality = "high";
    g.drawImage(photo, spot.x * photo.width - side / 2, spot.y * photo.height - side / 2, side, side, 0, 0, SIDE, SIDE);
  }, [photo, spot]);

  const take = async ([f]: File[]) => {
    const me = ++turn.current;
    setErr(""); setBusy(true);
    try {
      const p = await open(f, 1400);
      if (me === turn.current) { setPhoto(p); setSpot(fit(p, { x: 0.5, y: p.height > p.width ? 0.4 : 0.5, z: 1 })); } // a face is mostly in the upper part
    } catch { if (me === turn.current) setErr(t.stats.notImage.replace("{name}", () => f.name)); }
    if (me === turn.current) setBusy(false);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!cloudOn()) return setErr(t.account.notSaved);
    setBusy(true);
    saveMe({ name: name.trim().replace(/\s+/g, " ") || undefined, img: photo ? box.current!.toDataURL("image/jpeg", 0.88) : img });
    await cloudFlush(); // when this fails it is tried again, and SaveNotice says so
    onClose();
  };
  const keys: Record<string, [number, number, number]> = { ArrowLeft: [-0.04, 0, 1], ArrowRight: [0.04, 0, 1], ArrowUp: [0, -0.04, 1], ArrowDown: [0, 0.04, 1], "+": [0, 0, 1.1], "=": [0, 0, 1.1], "-": [0, 0, 1 / 1.1] };
  return (
    <Dialog title={t.account.edit} onClose={() => { if (!busy) onClose(); }}>
      <form onSubmit={(e) => void save(e)}>
        <div className="flex gap-6 max-sm:gap-4 short:gap-4">
          <div className="w-44 shrink-0 max-sm:w-28 short:w-28">
            {photo ? (
              <canvas ref={box} width={SIDE} height={SIDE} tabIndex={0} role="img" aria-label={t.stats.placeHelp}
                onKeyDown={(e) => { const k = keys[e.key]; if (k) { e.preventDefault(); move(...k); } }}
                onWheel={(e) => move(0, 0, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)))}
                onPointerDown={(e) => { if (!e.button) e.currentTarget.setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.movementX / e.currentTarget.clientWidth, e.movementY / e.currentTarget.clientHeight); }}
                className="block size-44 max-sm:size-28 short:size-28 cursor-move touch-none rounded-full" />
            ) : <Face name={name || email} img={img} className="size-44 text-8xl max-sm:size-28 short:size-28 max-sm:text-6xl short:text-6xl" />}
            {/* its place is kept, so nothing moves when a photo comes in */}
            <input type="range" aria-label={t.stats.zoom} title={t.stats.zoom} min={1} max={ZOOM} step={0.05} value={spot.z} onChange={(e) => move(0, 0, +e.target.value / spot.z)} className={`mt-2 h-11 w-full accent-accent ${photo ? "" : "invisible"}`} />
          </div>
          <div className="min-w-0 flex-1">
            <label className="block font-bold" htmlFor="my-name">{t.account.username}</label>
            <input id="my-name" data-focus value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder={t.account.player} autoComplete="nickname" spellCheck={false}
              className="mt-1.5 h-11 w-full rounded-lg border border-edge bg-bg px-3 outline-none hover:border-accent focus:border-accent" />
            <p className="mt-5 font-bold max-sm:hidden short:hidden">{t.account.photo}</p>
            <div className="mt-1.5 flex flex-wrap gap-2 max-sm:mt-3 short:mt-3">
              <FileButton onFiles={(f) => void take(f)} className={button}><Icon name="image" className="size-5 text-accent" />{t.stats.facePick}</FileButton>
              <PasteButton onFiles={(f) => void take(f)} onError={setErr} className={`${button} max-sm:hidden short:hidden`} />
            </div>
            <button type="button" disabled={!photo && !img} onClick={() => { turn.current++; setBusy(false); setPhoto(null); setImg(undefined); }} className={`min-h-11 text-muted hover:text-accent ${photo || img ? "" : "invisible"}`}>{t.stats.faceRemove}</button>
          </div>
        </div>
        {err && <p role="alert" className="mt-3 text-red-400">{err}</p>}
        <p className="mt-3 text-sm text-muted max-sm:mt-1 short:mt-1">{t.account.editNote}</p>
        <button disabled={busy} className="cta mt-4 max-sm:mt-3 short:mt-3 max-sm:w-full short:w-full min-h-11! px-6! text-xl! disabled:opacity-50">{t.stats.save}</button>
      </form>
    </Dialog>
  );
}
