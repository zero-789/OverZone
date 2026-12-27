"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cloudFlush, loadCloud } from "@/lib/cloud";
import { canFolder, downloadAll, folderOpen, folderPick, folderResume, folderStart, folderStop, folderSync, importPlans, useFolder } from "@/lib/folder";
import { picked } from "@/lib/customMaps";
import { locale, t } from "@/lib/i18n";
import Icon from "./Icons";

const btn = "glow inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-4 font-bold";
const quiet = "min-h-11 px-2 font-bold text-link hover:text-accent";

// A strategy from this computer, straight on its own map. With a folder it starts there, otherwise anywhere
export function OpenLocal({ text, onOpened, onSay }: { text: string; onOpened: () => void; onSay: (text: string) => void }) {
  const f = useFolder(), router = useRouter(), input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (job: Promise<string[]>, must: boolean) => {
    setBusy(true); onSay("");
    try {
      const ids = await job;
      if (!ids.length) return onSay(must ? t.folder.badFile : "");
      if (!(await cloudFlush())) return onSay(t.plans.failed);
      if (ids.length === 1) return router.push(`/maps?plan=${encodeURIComponent(ids[0])}`);
      onSay(t.folder.opened.replace("{n}", String(ids.length)));
      onOpened();
    } catch (e) { if ((e as Error).name !== "AbortError") onSay(t.folder.failed); } // AbortError = the window was closed
    finally { setBusy(false); }
  };
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json,image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => {
        const l = [...(e.target.files ?? [])], pic = l.find((x) => x.type.startsWith("image/"));
        e.target.value = "";
        if (pic) { picked.file = pic; return router.push("/maps"); } // a picture becomes a map of your own
        if (l.length) void take(loadCloud().then(() => importPlans(l)), true);
      }} />
      <button disabled={busy} title={t.folder.openHelp} className={btn} onClick={() => { if (f.status === "none") input.current!.click(); else void take(folderOpen(), false); }}><Icon name="folder" className="size-5 text-accent" />{text}</button>
    </>
  );
}

// Saved: the backup of your work on this computer, the only place for it on the site
export default function FolderBox() {
  const f = useFolder();
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void loadCloud().then(folderStart, () => {}); }, []);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true); setSaid("");
    try { await loadCloud(); await job(); }
    catch (e) { if ((e as Error).name !== "AbortError") setSaid(t.folder.failed); } // AbortError = the window was closed
    finally { setBusy(false); }
  };
  const time = f.at ? new Date(f.at).toLocaleTimeString(locale(undefined), { timeStyle: "short" }) : "";
  return (
    <section id="folder" aria-labelledby="folder-title" className="mt-14 rounded-xl border border-line bg-panel p-5 md:mt-20 md:p-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <Icon name="folder" className="size-9 shrink-0 text-accent" />
        <div className="min-w-0 flex-1 basis-72">
          <h2 id="folder-title" className="display text-2xl leading-tight">{t.folder.title}</h2>
          <p className="mt-1 max-w-[70ch] text-muted">{f.status === "on" ? (f.failed ? t.folder.failed : !f.at ? t.folder.saving : t.folder.on.replace("{time}", () => time)) : f.status === "ask" ? t.folder.ask : canFolder() ? t.folder.text : t.folder.noFolder}</p>
          {f.status !== "none" && <p className="mt-1 break-words font-bold">{f.path}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {f.status === "none" && (canFolder()
            ? <button disabled={busy} className={btn} onClick={() => void run(folderPick)}><Icon name="folder" className="size-5 text-accent" />{t.folder.choose}</button>
            : <button disabled={busy} className={btn} onClick={() => void run(async () => { if (!downloadAll()) setSaid(t.folder.empty); })}><Icon name="download" className="size-5 text-accent" />{t.folder.download}</button>)}
          {f.status === "ask" && <button disabled={busy} className={btn} onClick={() => void run(folderResume)}>{t.folder.allow}</button>}
          {f.status === "on" && <button disabled={busy} className={btn} onClick={() => void run(async () => { await cloudFlush(); await folderSync(); })}>{t.folder.now}</button>}
          {f.status !== "none" && <><button className={quiet} disabled={busy} onClick={() => void run(folderPick)}>{t.folder.change}</button><button className={quiet} disabled={busy} onClick={() => void run(folderStop)}>{t.folder.stop}</button></>}
        </div>
      </div>
      <p role="status" className={`font-bold text-accent ${said ? "mt-4" : ""}`}>{said}</p>
    </section>
  );
}
