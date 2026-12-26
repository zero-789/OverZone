"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { find, topics, type Quote, type TopicId } from "@/lib/journey";
import Dialog from "./Dialog";

const h = t.hype;
export default function HypeSearch({ onPick, onTopic, onClose }: { onPick: (q: Quote) => void; onTopic: (id: TopicId) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const hits = find(text);
  return (
    <Dialog title={h.search} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (hits[0]) onPick(hits[0]); }}>
        <input data-focus type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={h.searchHint} aria-label={h.search} enterKeyHint="search" autoComplete="off" className="min-h-12 w-full rounded-lg border border-edge bg-bg px-4 text-lg" />
      </form>
      {text.trim() ? (
        <>
          <p role="status" className="my-3 text-sm text-muted">{hits.length ? h.found.replace("{n}", String(hits.length)) : h.none.replace("{q}", text.trim())}</p>
          <ul>
            {hits.slice(0, 30).map((q) => (
              <li key={q.id} className="border-t border-line"><button onClick={() => onPick(q)} className="glow block w-full rounded-lg px-2 py-3 text-left"><span className="block text-lg leading-snug">{q.l.join(" ")}</span><b className="text-sm text-accent">{q.who}</b> <span className="text-sm text-muted">{h.chapters[q.c].name}</span></button></li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="mb-2 mt-5 text-muted">{h.ideas}</p>
          <div className="flex flex-wrap gap-2">{topics.map(([id]) => <button key={id} onClick={() => onTopic(id)} className="glow min-h-11 rounded-lg border border-line px-3 font-bold">{h.topics[id].name}</button>)}</div>
        </>
      )}
    </Dialog>
  );
}
