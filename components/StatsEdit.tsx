"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { cloudFlush, cloudRemove } from "@/lib/cloud";
import { faceOf, profilesOf, saveFace, teamFace, teamsOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { type Meet, type Played, type Player, dayName, fill, listMeets, listPlayers, mapName, playedOf, saveMeet, savePlayers } from "@/lib/stats";
import Icon from "./Icons";
import { CardButton } from "./SavedCards";
import { NameWindow } from "./Sections";
import StatsAdd from "./StatsAdd";
import { Badge, FaceWindow, Flag, TeamLogo } from "./StatsFace";
import { tint } from "./StatsGames";

const plus = "inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-4 font-bold transition-colors hover:border-accent";
const newTeam = { id: teamFace(""), name: "", team: true, fresh: true };
const games = (n: number) => (n === 1 ? t.stats.oneGame : fill(t.stats.manyGames, { n }));
const card = "group flex min-h-16 w-full items-center gap-4 rounded-xl border border-line bg-panel p-2.5 pe-4 text-start transition-colors hover:border-accent hover:text-accent";

// The one place to change anything in Stats: names, pictures, countries, scrims, tournaments and games
export default function StatsEdit() {
  const router = useRouter(), q = useSearchParams(); // not location: on a click that is still the page before
  const [meets, setMeets] = useState(listMeets);
  const [players, setPlayers] = useState(listPlayers);
  const [open, setOpen] = useState(q.get("meet") ?? "");
  const [face, setFace] = useState<{ id: string; name: string; team?: boolean; fresh?: boolean } | null>(null);
  const [naming, setNaming] = useState<Meet | null>(null);
  const [direct] = useState(() => { const id = q.get("game"); return (id && playedOf(meets).find((p) => p.game.id === id)) || null; }); // straight to one game, and back when it is saved
  const [editing, setEditing] = useState<Played | null>(direct);
  const [err, setErr] = useState("");
  const [team, setTeam] = usePref("stats.team", "");
  const [me, setMe] = usePref("stats.me", "");
  const [who, setWho] = usePref("stats.who", "");
  const fresh = () => { setMeets(listMeets()); setPlayers(listPlayers()); };

  const without = async (m: Meet, id?: string) => {
    const rest = id ? m.games.filter((g) => g.id !== id) : [];
    if (rest.length) { saveMeet({ ...m, games: rest }); void cloudFlush(); } else if (!(await cloudRemove(`scrim:${m.id}`))) setErr(t.stats.deleteFailed);
    fresh();
  };
  // throws games out of every scrim and tournament. One that has no games left goes too
  const prune = async (keep: (g: Played["game"]) => Played["game"] | null) => {
    for (const m of listMeets()) {
      const rest = m.games.flatMap((g) => keep(g) ?? []);
      if (rest.length === m.games.length && rest.every((g, i) => g === m.games[i])) continue;
      if (rest.length) saveMeet({ ...m, games: rest }); else if (!(await cloudRemove(`scrim:${m.id}`))) { setErr(t.stats.deleteFailed); return fresh(); }
    }
    return true;
  };
  const deletePlayer = async (p: Player) => {
    const n = every.filter((x) => x.game.rows.some((r) => r.p === p.id)).length;
    if (!confirm(fill(n ? t.stats.deletePlayer : t.stats.deleteProfile, { name: p.name, games: games(n) }))) return;
    if (!(await prune((g) => { const rows = g.rows.filter((r) => r.p !== p.id); return rows.length === g.rows.length ? g : rows.length ? { ...g, rows } : null; }))) return;
    savePlayers(listPlayers().filter((x) => x.id !== p.id)); saveFace(p.id, {}); void cloudFlush();
    if (me === p.id) setMe(""); if (who === p.id) setWho("");
    fresh();
  };
  const deleteTeam = async (n: string, name: string) => {
    const count = every.filter((x) => (x.game.team ?? "") === n).length;
    if (!confirm(count ? fill(t.stats.deleteTeamGames, { name, games: games(count) }) : fill(t.stats.deleteTeam, { name }))) return;
    if (!(await prune((g) => ((g.team ?? "") === n ? null : g)))) return;
    saveFace(teamFace(n), {}); void cloudFlush();
    if (team === n) setTeam("");
    fresh();
  };
  if (editing)
    return (
      <StatsAdd files={[]} editing={{ meet: editing.meet, game: editing.game }} meets={meets} players={players} onClose={() => (editing === direct && history.length > 1 ? router.back() : setEditing(null))} onSave={(m, people, from) => {
        if (people !== players) savePlayers(people);
        saveMeet(m); void cloudFlush();
        if (from) void without(from, editing.game.id); else fresh();
        if (editing === direct && history.length > 1) return router.back();
        setOpen(m.id); setEditing(null);
      }} />
    );

  const every = playedOf(meets), { own, others } = teamsOf(every.map((p) => p.game.team ?? "")), teams = [...own, ...others];
  const last = (m: Meet) => m.games.map((g) => g.date).sort().at(-1) ?? "", list = [...meets].sort((a, b) => last(b).localeCompare(last(a)));
  const person = (p: Player) => <li key={p.id} className="flex items-center gap-1"><button onClick={() => setFace({ id: p.id, name: p.name })} className={card}><Badge id={p.id} className="h-14 w-12" /><span className="flex min-w-0 flex-1 items-center gap-3 text-lg font-bold"><Flag land={faceOf(p.id).land} className="w-6" /><span className="truncate">{p.name}</span></span><Icon name="edit" className="size-5 text-muted group-hover:text-accent" /></button><CardButton icon="trash" danger label={fill(t.saved.deleteName, { name: p.name })} onClick={() => void deletePlayer(p)} /></li>;
  return (
    <div className="px-4 pb-24 pt-6 md:px-10">
      <button onClick={() => { if (history.length > 1) router.back(); else router.push("/stats"); }} className="-ms-1.5 -mt-2 inline-flex min-h-9 items-center gap-1 pe-2 font-bold text-link hover:text-accent"><Icon name="chevron" className="size-5 rotate-90" />{t.stats.back}</button>
      <h1 className="display text-5xl leading-none max-sm:text-4xl short:text-4xl">{t.stats.edit}</h1>
      {err && <p role="alert" className="mt-4 font-bold text-red-400">{err}</p>}
      <div className="mt-8 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <section aria-labelledby="people">
          <h2 id="people" className="display text-3xl leading-none">{t.stats.editPeople}</h2>
          <p className="mt-1.5 text-muted">{t.stats.editPeopleHelp}</p>
          <div className="mt-6 flex min-h-11 items-center justify-between gap-4"><h3 className="display text-2xl leading-none">{t.stats.profiles}</h3><button onClick={() => setFace({ id: "", name: "", fresh: true })} className={plus}><Icon name="plus" className="size-5 text-accent" />{t.stats.newProfile}</button></div>
          <ul className="mt-2 grid gap-2">{profilesOf(players, "").own.map(person)}</ul>
          <div className="mt-8 flex min-h-11 items-center justify-between gap-4"><h3 className="display text-2xl leading-none">{t.stats.versus.teams}</h3><button onClick={() => setFace(newTeam)} className={plus}><Icon name="plus" className="size-5 text-accent" />{t.stats.newTeam}</button></div>
          {teams.map((n) => {
            const here = players.filter((p) => every.some((x) => (x.game.team ?? "") === n && x.game.rows.some((r) => r.p === p.id))), id = teamFace(n), name = n || t.stats.myTeam;
            return (
              <div key={n} className="mt-2 not-last:mb-5">
                <div className="flex items-center gap-1"><button onClick={() => setFace({ id, name, team: true })} className={card}><span className="display flex min-w-0 flex-1 items-center gap-3 ps-2 text-2xl"><TeamLogo face={faceOf(id)} className="size-10" /><Flag land={faceOf(id).land} /><span className="truncate">{name}</span></span><span className="text-sm text-muted">{own.includes(n) ? t.stats.yourTeam : t.stats.otherTeam}</span><Icon name="edit" className="size-5 text-muted group-hover:text-accent" /></button><CardButton icon="trash" danger label={fill(t.saved.deleteName, { name })} onClick={() => void deleteTeam(n, name)} /></div>
                {!here.length && <p className="py-1 ps-5 text-sm text-muted">{t.stats.emptyTeam}</p>}
                <ul className="mt-2 grid gap-2 ps-5">
                  {here.map(person)}
                </ul>
              </div>
            );
          })}
        </section>
        <section aria-labelledby="games">
          <h2 id="games" className="display text-3xl leading-none">{t.stats.editGames}</h2>
          <p className="mt-1.5 text-muted">{t.stats.editGamesHelp}</p>
          <ul className="mt-5 grid gap-2">
            {list.map((m) => {
              const on = open === m.id, of = playedOf([m]);
              return (
                <li key={m.id} className={`overflow-hidden rounded-xl border bg-panel transition-colors ${on ? "border-accent/60" : "border-line hover:border-edge"}`}>
                  <div className="flex items-center pe-2"><button aria-expanded={on} onClick={() => setOpen(on ? "" : m.id)} className="flex min-h-16 min-w-0 flex-1 items-center gap-4 pe-2 text-start hover:text-accent">
                    <span aria-hidden className={`w-1.5 self-stretch ${tint[m.kind]}`} />
                    <span className="min-w-0 flex-1 py-2"><b className="block truncate text-lg">{m.name}</b><span className="block text-sm text-muted">{[t.stats.kind[m.kind], dayName(last(m)), games(m.games.length)].join(", ")}</span></span>
                    <Icon name="chevron" className={`size-5 shrink-0 text-muted transition-transform duration-200 ${on ? "rotate-180" : ""}`} />
                  </button><CardButton icon="trash" danger label={fill(t.saved.deleteName, { name: m.name })} onClick={() => { if (confirm(fill(t.stats.deleteMeet, { name: m.name, n: m.games.length }))) void without(m); }} /></div>
                  {on && (
                    <div className="view-in border-t border-line px-3 pb-3 pt-2">
                      <div className="flex flex-wrap gap-x-6">
                        <button onClick={() => setNaming(m)} className="inline-flex min-h-11 items-center gap-2 px-2 font-bold hover:text-accent"><Icon name="edit" className="size-5 text-muted" />{t.stats.rename}</button>
                      </div>
                      <ul>
                        {of.map((p) => {
                          const name = `${fill(t.stats.gameN, { n: p.n })}${teams.length > 1 ? `, ${p.game.team || t.stats.myTeam}` : ""}`;
                          return (
                            <li key={p.game.id} className="flex items-center gap-3 border-t border-line">
                              <button onClick={() => setEditing(p)} className="min-w-0 flex-1 px-2 py-2 text-start hover:text-accent"><b className="block truncate">{name}</b><span className="block truncate text-sm text-muted">{[dayName(p.game.date), mapName(p.game.map), p.game.place && `#${p.game.place}`].filter(Boolean).join(", ")}</span></button>
                              <CardButton icon="edit" label={`${t.stats.editGame}: ${m.name}, ${name}`} onClick={() => setEditing(p)} />
                              <CardButton icon="trash" danger label={fill(t.saved.deleteName, { name: `${m.name}, ${name}` })} onClick={() => { if (confirm(fill(t.stats.deleteGame, { name: `${m.name}, ${name}` }))) void without(m, p.game.id); }} />
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!list.length && <p className="mt-5 text-muted">{t.stats.none}</p>}
        </section>
      </div>
      {face && <FaceWindow {...face} onClose={() => setFace(null)} onDone={(id) => {
        if (face.team) { if (face.fresh || teamFace(team) === face.id) setTeam(id.slice(5)); } else { if (face.fresh || me === face.id) setMe(id); if (who === face.id) setWho(id); }
        fresh(); setFace(null);
      }} />}
      {naming && <NameWindow title={t.stats.rename} start={naming.name} hint={t.stats.nameHint} action={t.stats.save} onClose={() => setNaming(null)} onSave={(name) => { saveMeet({ ...naming, name }); void cloudFlush(); fresh(); setNaming(null); }} />}
    </div>
  );
}
