import faces from "@/data/faces.json";
import { getT } from "@/lib/getT";
import { byId, look, PHOTOS, topics, type TopicId } from "@/lib/journey";
import { voices } from "@/lib/voices";
import HypeStage, { type Said } from "./HypeStage";

// Motivation on Home: five subjects with one real quote each, in the letters and the light they have on the page itself.
// The backgrounds in public/hype are photos of its own sea (Arena.tsx)
const picks: [TopicId, string][] = [["trash", "chovy-2"], ["dedication", "zywoo-1"], ["back", "deft-3"], ["pressure", "ropz-2"], ["team", "faker-2"]];
export default async function HypeShow() {
  const t = await getT();
  const said: Said[] = picks.map(([topic, id]) => {
  const q = byId.get(id)!, p = faces[q.pic as keyof typeof faces], v = voices[topic];
  return {
    topic, name: t.hype.topics[topic].name, color: look[topics.find((x) => x[0] === topic)![1]][0], lines: q.l, who: q.who, role: [t.hype.player.replace("{team}", () => q.team).trim(), q.g && t.hype.games[q.g]].filter(Boolean).join(", "),
    source: [t.hype.source.replace("{s}", () => q.s), q.u], font: { fontFamily: v.font, fontWeight: v.weight, "--k": topic === "pressure" ? 1.4 : 1 } as React.CSSProperties, photo: PHOTOS ? { pic: q.pic!, alt: p.cap, by: t.hype.photo.replace("{by}", () => p.by), url: p.url } : null,
  };
});
  return <HypeStage said={said} />;
}
