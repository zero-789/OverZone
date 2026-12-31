"use client";

import { useRef, useState } from "react";
import { cloudFlush, cloudOn } from "@/lib/cloud";
import { open } from "@/lib/cutout";
import { NAME_MAX, meOf, saveMe } from "@/lib/me";
import { t } from "@/lib/i18n";
import Dialog from "./Dialog";
import { Face } from "./AccountPanel";
import Icon from "./Icons";
import PhotoCrop from "./PhotoCrop";
import { FileButton, PasteButton } from "./StatsAdd";

const button = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-edge px-3 font-bold max-sm:px-2 transition-colors hover:border-accent";

// "Edit profile" in the account menu: your username and picture. The circle is a canvas, and what it shows is what gets saved
export default function EditProfile({ name: start, email, onClose }: { name: string; email: string; onClose: () => void }) {
  const [name, setName] = useState(start), [img, setImg] = useState(() => meOf().img);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null), [shot, setShot] = useState(0);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const box = useRef<HTMLCanvasElement>(null), turn = useRef(0);

  const take = async ([f]: File[]) => {
    const me = ++turn.current;
    setErr(""); setBusy(true);
    try {
      const p = await open(f, 1400);
      if (me === turn.current) { setPhoto(p); setShot(me); }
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
  return (
    <Dialog title={t.account.edit} onClose={() => { if (!busy) onClose(); }}>
      <form onSubmit={(e) => void save(e)}>
        <div className="flex gap-6 max-sm:gap-4 short:gap-4">
          <div className="w-44 shrink-0 max-sm:w-28 short:w-28">
            {photo ? <PhotoCrop key={shot} photo={photo} box={box} className="size-44 max-sm:size-28 short:size-28" />
              : <Face name={name || email} img={img} className="size-44 text-8xl max-sm:size-28 short:size-28 max-sm:text-6xl short:text-6xl" />}
            {/* its place is kept, so nothing moves when a photo comes in */}
            {!photo && <div className="mt-2 h-11" />}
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
