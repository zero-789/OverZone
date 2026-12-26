"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { find, topics, type Quote, type TopicId } from "@/lib/journey";
import Dialog from "./Dialog";
import Icon from "./Icons";

const h = t.hype;
type Props = { saved: Quote[]; seen: Quote[]; onSave: (id: string) => void; onPick: (q: Quote) => void; onTopic: (id: TopicId) => void; onClose: () => void };
// Search, the quotes you saved, and the ones that just went past
export default function HypeSearch({ saved, seen, onSave, onPick, onTopic, onClose }: Props) {
  const [text, setText] = useState("");
  const hits = find(text);
  const list = (l: Quote[]) => (
    <ul>
      {l.map((q) => { const on = saved.includes(q); return (
        <li key={q.id} className="flex items-center gap-1 border-t border-line">
          <button onClick={() => onPick(q)} className="glow block min-w-0 flex-1 rounded-lg px-2 py-3 text-left"><span className="block text-lg leading-snug">{q.l.join(" ")}</span><b className="text-sm text-accent">{q.who}</b> <span className="text-sm text-muted">{h.chapters[q.c].name}</span></button>
          <button onClick={() => onSave(q.id)} aria-pressed={on} aria-label={on ? h.unsave : h.save} title={on ? h.unsave : h.save} className={`glow grid size-11 shrink-0 place-items-center rounded-full ${on ? "text-accent" : "text-muted"}`}><Icon name="heart" className={`size-5 ${on ? "fill-current" : ""}`} /></button>
        </li>); })}
    </ul>
  );
  return (
    <Dialog title={h.find} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (hits[0]) onPick(hits[0]); }}>
        <input data-focus type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={h.searchHint} aria-label={h.search} enterKeyHint="search" autoComplete="off" className="min-h-12 w-full rounded-lg border border-edge bg-bg px-4 text-lg" />
      </form>
      {text.trim() ? (
        <>
          <p role="status" className="my-3 text-sm text-muted">{hits.length ? h.found.replace("{n}", String(hits.length)) : h.none.replace("{q}", text.trim())}</p>
          {list(hits.slice(0, 30))}
        </>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">{topics.map(([id]) => <button key={id} onClick={() => onTopic(id)} className="glow min-h-11 rounded-lg border border-line px-3 font-bold">{h.topics[id].name}</button>)}</div>
          {saved.length > 0 && <><h3 className="display mb-2 mt-6 text-xl">{h.savedList}</h3>{list(saved)}</>}
          {seen.length > 0 && <><h3 className="display mb-2 mt-6 text-xl">{h.seenList}</h3>{list(seen)}</>}
        </>
      )}
    </Dialog>
  );
}
