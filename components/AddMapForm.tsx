"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";

const field = "w-full rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-text placeholder:text-muted";
const MAX_BYTES = 25 * 1024 * 1024;

// Upload a top-down image to use as a map. size = real width in km, so the grid and distances fit.
export default function AddMapForm({ onAdd, onClose }: {
  onAdd: (file: File, name: string, km: number) => Promise<void>; onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [km, setKm] = useState(8);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!file) return;
    if (file.size > MAX_BYTES) return setErr(t.map.mapTooBig);
    setBusy(true);
    try {
      await onAdd(file, name.trim() || file.name.replace(/\.[^.]+$/, ""), Math.min(16, Math.max(1, km)));
      onClose();
    } catch {
      setErr(t.map.mapSaveFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-line bg-bg/60 p-2.5">
      <label className="block text-xs font-bold">{t.map.mapImage}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="mt-1 block w-full text-xs text-muted file:mr-2 file:rounded-md file:border-0 file:bg-line file:px-2 file:py-1 file:text-xs file:font-bold file:text-text"
          onChange={(e) => { setErr(""); setFile(e.target.files?.[0] ?? null); }} />
      </label>
      <div className="flex gap-2">
        <label className="block flex-1 text-xs font-bold">{t.map.mapName}
          <input className={`${field} mt-1`} value={name} maxLength={24} placeholder={file?.name.replace(/\.[^.]+$/, "") ?? ""}
            onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block w-24 text-xs font-bold">{t.map.mapSize}
          <input className={`${field} mt-1`} type="number" inputMode="numeric" min={1} max={16} value={km}
            onChange={(e) => setKm(Number(e.target.value) || 8)} />
        </label>
      </div>
      <p className="text-xs text-muted">{t.map.customHint}</p>
      {err && <p role="alert" className="text-xs font-bold text-accent">{err}</p>}
      <div className="flex gap-2">
        <button onClick={() => void submit()} disabled={!file || busy}
          className="glow rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-bg disabled:opacity-40">{t.map.saveMap}</button>
        <button onClick={onClose} className="glow rounded-lg px-3 py-1.5 text-xs font-bold text-muted hover:text-text">{t.map.close}</button>
      </div>
    </div>
  );
}