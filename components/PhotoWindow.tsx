"use client";

import { useRef, useState } from "react";
import { open } from "@/lib/cutout";
import { t } from "@/lib/i18n";
import type { Unit } from "@/lib/units";
import Dialog from "./Dialog";
import Icon from "./Icons";
import PhotoCrop from "./PhotoCrop";
import { FileButton, PasteButton } from "./StatsAdd";

const SIZE = 128; // small, so a map with many logos stays light
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-edge px-3 font-bold transition-colors hover:border-accent pointer-coarse:min-h-14";

// The logo of a team or the photo of a player: camera, pictures or files, or paste. Loaded when it is opened
export default function PhotoWindow({ unit, onSave, onClose }: { unit: Unit; onSave: (photo: string | undefined) => void; onClose: () => void }) {
  const logo = unit.kind === "team";
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null), [n, setN] = useState(0);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const box = useRef<HTMLCanvasElement>(null), turn = useRef(0);
  const take = async ([f]: File[]) => {
    const me = ++turn.current;
    setErr(""); setBusy(true);
    try {
      const p = await open(f, 1000);
      if (me === turn.current) { setPhoto(p); setN(me); }
    } catch { if (me === turn.current) setErr(t.stats.notImage.replace("{name}", () => f.name)); }
    if (me === turn.current) setBusy(false);
  };
  const save = () => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = c.height = SIZE;
    g.imageSmoothingQuality = "high";
    g.drawImage(box.current!, 0, 0, SIZE, SIZE);
    onSave(c.toDataURL("image/jpeg", 0.88));
  };
  const shape = `size-40 max-sm:size-32 short:size-28 ${logo ? "rounded-xl" : "rounded-full"}`;
  return (
    <Dialog title={logo ? t.squad.logo : t.squad.face} onClose={onClose} sheet>
      <div className="flex gap-4">
        <div className="w-40 shrink-0 max-sm:w-32 short:w-28">
          {photo ? <PhotoCrop key={n} photo={photo} box={box} logo={logo} className="size-40 max-sm:size-32 short:size-28" />
            // eslint-disable-next-line @next/next/no-img-element
            : unit.photo ? <img src={unit.photo} alt="" className={`${shape} object-cover`} />
              : <span className={`${shape} grid place-items-center border-2 border-dashed border-edge text-muted`}><Icon name="image" className="size-10" /></span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* its own button: Chrome on Android 14 and newer leaves the camera out of "Choose picture" */}
          <label className={`${button} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-fine:hidden`}>
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void take(f); }} />
            <Icon name="camera" className="size-5 text-accent" />{t.squad.camera}
          </label>
          <FileButton onFiles={(f) => void take(f)} className={button}><Icon name="image" className="size-5 text-accent" />{t.stats.facePick}</FileButton>
          <PasteButton onFiles={(f) => void take(f)} onError={setErr} className={button} />
          {unit.photo && !photo && <button onClick={() => onSave(undefined)} className="min-h-11 text-muted hover:text-accent">{t.stats.faceRemove}</button>}
        </div>
      </div>
      {err && <p role="alert" className="mt-3 text-red-400">{err}</p>}
      <button disabled={!photo || busy} onClick={save} className="cta mt-4 min-h-11! px-6! text-xl! disabled:opacity-50 max-sm:w-full">{t.stats.save}</button>
    </Dialog>
  );
}
