"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cloudFlush } from "@/lib/cloud";
import { cutOut, open } from "@/lib/cutout";
import { type Face, LANDS, regions, faceOf, landName, saveFace, smaller, teamFace, teamsOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import { uid } from "@/lib/plans";
import { type Game, fill, findPlayer, listMeets, listPlayers, saveMeet, savePlayers } from "@/lib/stats";
import Dialog from "./Dialog";
import Icon from "./Icons";
import { FileButton, PasteButton, useFiles } from "./StatsAdd";

const small = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-edge px-3 font-bold transition-colors hover:border-accent";
const ROWS = Math.ceil(LANDS.length / 16);
export function Flag({ land, className = "w-7" }: { land?: string; className?: string }) {
  const i = LANDS.indexOf(land ?? "");
  if (regions().includes(land ?? "")) return <span title={landName(land!)} className="shrink-0 rounded border border-edge bg-bg/80 px-1.5 font-sans text-sm font-bold leading-6 text-text">{land}</span>;
  if (i < 0) return null;
  return <span role="img" aria-label={landName(land!)} title={landName(land!)} className={`inline-block aspect-3/2 shrink-0 rounded-[2px] ${className}`}
    style={{ backgroundImage: "url(/flags.webp)", backgroundSize: `1600% ${ROWS * 100}%`, backgroundPosition: `${((i % 16) / 15) * 100}% ${(Math.floor(i / 16) / (ROWS - 1)) * 100}%` }} />;
}

// The own picture, or a player in a helmet when there is none yet. The picture sits in a 4:5 frame with the place and zoom the user gave it.
// A cut out person stands on the bottom of the box, a photo with background fills it
export function Portrait({ face, className = "" }: { face: Face; className?: string }) {
  if (face.img) return (
    <span className={`absolute inset-0 overflow-hidden [container-type:size] ${className}`}>
      <span className={`absolute left-1/2 block aspect-4/5 -translate-x-1/2 ${face.cut ? "bottom-0 w-[min(100cqw,80cqh)]" : "top-0 w-[max(100cqw,80cqh)]"}`}>
        <Image src={face.img} alt="" fill unoptimized draggable={false} className="origin-bottom object-contain object-bottom" style={{ transform: `translate(${face.x ?? 0}%, ${face.y ?? 0}%) scale(${face.z ?? 1})` }} />
      </span>
    </span>
  );
  return (
    <svg aria-hidden viewBox="0 0 80 100" preserveAspectRatio="xMidYMax meet" className={`absolute inset-0 size-full ${className}`}>
      <path className="fill-line" d="M4 100c1-20 10-27 26-31h20c16 4 25 11 26 31z" />
      <path className="fill-edge" d="M40 18c-15 0-23 10-23 25 0 11 2 20 8 26 4 4 9 6 15 6s11-2 15-6c6-6 8-15 8-26 0-15-8-25-23-25z" />
      <path className="fill-bg" d="M22 43c5-3 11-4 18-4s13 1 18 4c0 7-1 12-4 15-4 2-9 3-14 3s-10-1-14-3c-3-3-4-8-4-15z" />
      <path className="fill-accent/70" d="M27 45c4-2 8-2.5 13-2.5V46c-5 0-9 .5-12 2z" />
    </svg>
  );
}

export const TeamPhoto = ({ face, className = "" }: { face: Face; className?: string }) => <Image src={face.img!} alt="" fill unoptimized draggable={false} className={`object-cover ${className}`} style={{ objectPosition: `50% ${face.y ?? 30}%` }} />;

export const TeamLogo = ({ face, className = "size-12" }: { face: Face; className?: string }) => face.logo ? <span className={`relative block shrink-0 ${className}`}><Image src={face.logo} alt="" fill unoptimized draggable={false} className="object-contain" /></span> : null;

// Which team the page shows: your own teams first. onNew = the last line, for one more team
export function TeamPick({ teams: { own, others }, value, onPick, onNew, className }: { teams: ReturnType<typeof teamsOf>; value: string; onPick: (name: string) => void; onNew?: () => void; className: string }) {
  const line = (n: string) => <option key={n} value={`t:${n}`}>{n || t.stats.myTeam}</option>;
  return (
    <select aria-label={t.stats.teamName} value={`t:${value}`} onChange={(e) => { if (e.target.value === "new") onNew?.(); else onPick(e.target.value.slice(2)); }} className={className}>
      {own.length > 0 && others.length > 0 ? <><optgroup label={t.stats.yourTeams}>{own.map(line)}</optgroup><optgroup label={t.stats.otherTeams}>{others.map(line)}</optgroup></> : [...own, ...others].map(line)}
      {onNew && <option value="new">{t.stats.newTeam}</option>}
    </select>
  );
}

// Drag the picture (or arrow keys), zoom with the wheel, the slider or + and -
function Place({ face, team, busy, onChange, children }: { face: Face; team?: boolean; busy: boolean; onChange: (f: Face) => void; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), now = useRef({ face, onChange });
  useEffect(() => { now.current = { face, onChange }; });
  const put = (dx: number, dy: number, dz = 1) => {
    const { face: f, onChange: set } = now.current, to = (v: number, a: number, b: number) => Math.round(Math.max(a, Math.min(b, v)) * 100) / 100;
    if (!f.img) return;
    if (team) return set({ ...f, y: to((f.y ?? 30) - dy, 0, 100) });
    const z = to((f.z ?? 1) * dz, 0.5, 6), k = z / (f.z ?? 1), far = 60 * z + 60;
    set({ ...f, z, x: to((f.x ?? 0) * k + dx, -far, far), y: to((f.y ?? 0) * k + dy, -far, far * 1.6) });
  };
  const run = useRef(put);
  useEffect(() => { run.current = put; });
  useEffect(() => {
    const el = box.current!, wheel = (e: WheelEvent) => { if (team || !now.current.face.img) return; e.preventDefault(); run.current(0, 0, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [team]);
  const keys: Record<string, [number, number, number]> = { ArrowLeft: [-3, 0, 1], ArrowRight: [3, 0, 1], ArrowUp: [0, -3, 1], ArrowDown: [0, 3, 1], "+": [0, 0, 1.1], "=": [0, 0, 1.1], "-": [0, 0, 1 / 1.1] };
  return (
    <div ref={box} role="group" tabIndex={face.img ? 0 : -1} aria-label={t.stats.placeHelp}
      onKeyDown={(e) => { const k = keys[e.key]; if (k && face.img) { e.preventDefault(); e.stopPropagation(); put(...k); } }}
      onPointerDown={(e) => { if (face.img && !e.button) e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) put((e.movementX / e.currentTarget.clientWidth) * 100, (e.movementY / e.currentTarget.clientHeight) * 100); }}
      className={`relative touch-none select-none overflow-hidden rounded-xl border border-edge bg-linear-to-b from-line/70 to-bg ${team ? "aspect-4/1 w-full" : "h-60 w-48"} ${face.img ? "cursor-move" : ""}`}>
      {team ? face.img ? <TeamPhoto face={face} /> : <p className="grid size-full place-items-center px-6 text-center text-muted">{t.stats.faceTeamHint}</p> : <Portrait face={face} className={busy ? "opacity-30" : ""} />}
      {children}
    </div>
  );
}

// A small square picture beside a name
export function Badge({ id, className = "size-12" }: { id: string; className?: string }) {
  return <span className={`relative block shrink-0 overflow-hidden rounded-lg bg-bg ${className}`}><Portrait face={faceOf(id)} /></span>;
}

// Name, picture and country of a player or a team; a team also has a logo, and can be one of your own. fresh = a team or an own profile that is not there yet. Paste and drop work here too.
// onDone gets the id it has now: another one when two players or two teams were put together
export function FaceWindow({ id, name: start, team, fresh, onDone, onClose }: { id: string; name: string; team?: boolean; fresh?: boolean; onDone: (id: string) => void; onClose: () => void }) {
  const [face, setFace] = useState<Face>(() => (fresh ? { own: true } : faceOf(id)));
  const [name, setName] = useState(start);
  const [cut, setCut] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [file, setFile] = useState<File | null>(null), turn = useRef(0);
  const load = async (f: File, alone: boolean) => {
    const me = ++turn.current;
    setErr(""); setBusy(true); setFile(f);
    try {
      const photo = await open(f, team ? 1400 : 1200);
      let person: HTMLCanvasElement | null = null;
      if (!team && alone) try { person = await cutOut(photo); if (!person && me === turn.current) setErr(t.stats.noPerson); } catch { if (me === turn.current) setErr(t.stats.cutFailed); }
      const { url: img, shape } = smaller(person ?? photo, team ? 1400 : 900, 900, !!person);
      // with its background a photo starts filling the frame, with the top in sight
      const z = team || person ? 1 : Math.max(0.8 / shape, shape / 0.8), whole = team ? {} : person ? { cut: true as const } : { z, y: shape < 0.8 ? (z - 1) * 100 : 0 };
      if (me === turn.current) setFace(({ land, logo, own }) => ({ land, logo, own, img, ...whole }));
    } catch { if (me === turn.current) setErr(t.stats.notImage.replace("{name}", () => f.name)); }
    if (me === turn.current) setBusy(false);
  };
  const take = (f: File[]) => void load(f[0], cut);
  const takeLogo = async (f: File[]) => {
    setErr("");
    try { const { url: logo } = smaller(await open(f[0], 512), 256, 256, true); setFace((x) => ({ ...x, logo })); } catch { setErr(t.stats.notImage.replace("{name}", () => f[0].name)); }
  };
  const dropping = useFiles(take);
  const save = () => {
    const to = name.trim();
    if (!to) return setErr(t.stats.needOneName);
    if (fresh && !team) {
      // a name from your screenshots brings its games along
      const players = listPlayers(), known = findPlayer(players, to), me = known?.id ?? uid();
      if (known && faceOf(me).own) return setErr(t.stats.profileThere);
      if (!known) savePlayers([...players, { id: me, name: to, prints: [] }]);
      saveFace(me, { ...faceOf(me), ...face });
      void cloudFlush();
      return onDone(me);
    }
    if (fresh) {
      const { own, others } = teamsOf(listMeets().flatMap((m) => m.games.map((g) => g.team ?? "")));
      if ([t.stats.myTeam, ...own, ...others].some((n) => n.toLowerCase() === to.toLowerCase())) return setErr(t.stats.teamThere);
    }
    const next = fresh ? to : to === start ? id : team ? renameTeam(id.slice(5), to) : renamePlayer(id, to);
    if (next === null) return; // they said no
    if (next === "twice") return setErr(t.stats.twice);
    const now = team ? teamFace(next === id ? id.slice(5) : next) : next;
    // the team without a name is yours, so it stays yours when it gets one
    saveFace(now, now === id ? face : { ...faceOf(now), ...face, ...(id === teamFace("") && !fresh ? { own: true as const } : {}) });
    if (now !== id && !fresh) saveFace(id, {});
    void cloudFlush();
    onDone(now);
  };
  return (
    <>
    {dropping}
    <Dialog title={fresh ? (team ? t.stats.newTeam : t.stats.newProfile) : start} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className={team ? "grid gap-4" : "flex gap-5 max-sm:flex-col"}>
          <div className={team ? "" : "w-48 shrink-0"}>
            <Place face={face} team={team} busy={busy} onChange={setFace}>{busy && <p role="status" className="absolute inset-0 grid place-items-center px-3 text-center font-bold">{!team && cut ? t.stats.cutting : t.stats.wait}</p>}</Place>
            {face.img && !busy ? (
              <div className="mt-1 flex min-h-11 items-center gap-3">
                {team ? <p className="text-sm text-muted">{t.stats.placeTeam}</p> : <input type="range" aria-label={t.stats.zoom} title={t.stats.zoom} min={0.5} max={6} step={0.05} value={face.z ?? 1} onChange={(e) => { const z = +e.target.value, k = z / (face.z ?? 1); setFace({ ...face, z, x: (face.x ?? 0) * k, y: (face.y ?? 0) * k }); }} className="min-w-0 flex-1 accent-accent" />}
              </div>
            ) : null}
          </div>
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3">
            <div>
              <label className="block text-sm font-bold" htmlFor="face-name">{team ? t.stats.teamName : t.stats.playerName}</label>
              <input id="face-name" data-focus={fresh || undefined} list={fresh && !team ? "face-known" : undefined} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-edge bg-bg px-3 font-bold outline-none hover:border-accent focus:border-accent" />
              {fresh && !team && <><datalist id="face-known">{listPlayers().filter((p) => !faceOf(p.id).own).map((p) => <option key={p.id} value={p.name} />)}</datalist><p className="mt-1.5 text-sm text-muted">{t.stats.profileHelp}</p></>}
            </div>
            <div className="flex flex-wrap gap-2">
              <FileButton onFiles={take} className={small}><Icon name="image" className="size-5 text-accent" />{t.stats.facePick}</FileButton>
              <PasteButton onFiles={take} onError={setErr} className={small} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              {!team && <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" checked={cut} onChange={(e) => { setCut(e.target.checked); if (file) void load(file, e.target.checked); }} className="size-5 accent-accent" />{t.stats.cutIt}</label>}
              {face.img && !busy && <button type="button" onClick={() => { setFace({ land: face.land, logo: face.logo, own: face.own }); setFile(null); }} className="min-h-11 text-muted hover:text-accent">{t.stats.faceRemove}</button>}
            </div>
            {team && (
              <div className="flex items-center gap-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-lg border border-edge bg-bg p-1.5">{face.logo ? <TeamLogo face={face} className="size-full" /> : <Icon name="image" className="size-6 text-muted" />}</span>
                <div><p className="text-sm font-bold">{t.stats.logo}</p><div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <FileButton onFiles={(f) => void takeLogo(f)} className={small}>{t.stats.logoPick}</FileButton><PasteButton onFiles={(f) => void takeLogo(f)} onError={setErr} className={small} />
                  {face.logo && <button type="button" onClick={() => setFace({ ...face, logo: undefined })} className="min-h-11 px-1 text-muted hover:text-accent">{t.stats.logoRemove}</button>}
                </div></div>
              </div>
            )}
            <div>
              <label className="block text-sm font-bold" htmlFor="face-land">{team ? t.stats.landTeam : t.stats.land}</label>
              <div className="mt-1.5 flex items-center gap-3">
                <select id="face-land" value={face.land ?? ""} onChange={(e) => setFace({ ...face, land: e.target.value || undefined })} className="h-11 min-w-0 flex-1 rounded-lg border border-edge bg-bg px-3 outline-none hover:border-accent focus:border-accent">
                  <option value="">{team ? t.stats.landTeamNone : t.stats.landNone}</option>
                  {team && <optgroup label={t.stats.region}>{regions().map((r) => <option key={r} value={r}>{landName(r) === r ? r : `${r}, ${landName(r)}`}</option>)}</optgroup>}
                  {[...LANDS].sort((a, b) => landName(a).localeCompare(landName(b))).map((c) => <option key={c} value={c}>{landName(c)}</option>)}
                </select>
                {face.land && <Flag land={face.land} className="w-12" />}
              </div>
            </div>
            {!fresh && id !== teamFace("") && <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" checked={!!face.own} onChange={(e) => setFace({ ...face, own: e.target.checked || undefined })} className="size-5 accent-accent" />{team ? t.stats.ownTeam : t.stats.ownProfile}</label>}
          </div>
        </div>
        {err && <p role="alert" className="mt-3 text-red-400">{err}</p>}
        <p className="mt-3 text-sm text-muted">{t.stats.faceNote}</p>
        <button disabled={busy} className="cta mt-4 min-h-11! px-6! text-xl! disabled:opacity-50">{t.stats.save}</button>
      </form>
    </Dialog>
    </>
  );
}

// Both change the saved games and names, and give the id or team it has now. null = they did not want to put the two together
function renamePlayer(id: string, name: string): string | null {
  const players = listPlayers(), me = players.find((p) => p.id === id)!, twin = findPlayer(players.filter((p) => p.id !== id), name);
  if (!twin) { savePlayers(players.map((p) => (p.id === id ? { ...p, name } : p))); return id; }
  // two names for one person: their games go together, but not when both played in one game
  const has = (g: Game, who: string) => g.rows.some((r) => r.p === who), meets = listMeets();
  if (meets.some((m) => m.games.some((g) => has(g, id) && has(g, twin.id)))) return "twice";
  if (!confirm(fill(t.stats.merge, { name: twin.name }))) return null;
  savePlayers(players.filter((p) => p !== me).map((p) => (p === twin ? { ...p, prints: [...p.prints, ...me.prints].slice(0, 6) } : p)));
  for (const m of meets.filter((x) => x.games.some((g) => has(g, id)))) saveMeet({ ...m, games: m.games.map((g) => ({ ...g, rows: g.rows.map((r) => (r.p === id ? { ...r, p: twin.id } : r)) })) });
  return twin.id;
}
function renameTeam(from: string, name: string): string | null {
  const meets = listMeets(), names = meets.flatMap((m) => m.games.map((g) => g.team ?? "")), low = name.toLowerCase();
  const to = low === t.stats.myTeam.toLowerCase() ? "" : names.find((n) => n.toLowerCase() === low) ?? name;
  if (to === from) return to;
  if (names.includes(to) && !confirm(fill(t.stats.mergeTeam, { name: to || t.stats.myTeam }))) return null;
  for (const m of meets.filter((x) => x.games.some((g) => (g.team ?? "") === from))) saveMeet({ ...m, games: m.games.map((g) => ((g.team ?? "") === from ? { ...g, team: to || undefined } : g)) });
  return to;
}
