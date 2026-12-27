"use client";

import Link from "@/components/Link";
import { say, t } from "@/lib/i18n";
import { eventDate, FeedEvent } from "@/lib/tournaments";

// One event with games, on solid amber: result, every game as a direct link, and the teams running past.
export default function EventBlock({ event: e, as: H = "h2" }: { event: FeedEvent; as?: "h2" | "h3" }) {
  const top = e.info?.standings ?? [];
  const best = Math.max(1, ...top.map((s) => s.pts));
  const teams = e.info?.teams ?? [];
  return (
    <section>
      <div className="mx-4 grid gap-7 rounded-xl bg-accent px-5 py-7 text-bg md:mx-10 md:grid-cols-2 md:gap-20 md:p-14 short:gap-10 short:p-6">
        <div className="flex flex-col items-start">
          <H lang="en" className="display text-balance text-[clamp(3rem,8vw,8rem)] leading-[0.93] short:text-5xl">{e.name}</H>
          <p className="mt-6 max-sm:mt-3 short:mt-3 font-semibold">{e.info?.venue ? say(e.info.venue) : [say(e.region), eventDate(e.date)].filter(Boolean).join(", ")}</p>
          {e.placeholder && <p className="mt-1 text-sm font-bold">{t.feed.placeholder}</p>}
          <Link href={`/feed/${e.id}`} className="cta mt-8 max-sm:mt-5 short:mt-5 bg-bg! text-text! hover:text-accent!">{t.feed.review}</Link>
        </div>
        <div className="min-w-0 self-end">
          {top.length > 0 && (
            <ol>
              {top.map((s, i) => (
                <li key={s.team} className="mb-2.5 max-sm:mb-1.5 short:mb-1.5">
                  <span className="grow-bar flex h-14 max-sm:h-11 short:h-10! items-center justify-between gap-3 bg-bg px-4 text-text lg:h-16"
                    style={{ width: `${(s.pts / best) * 100}%`, animationDelay: `${i * 0.12}s` }}>
                    <span className="display truncate text-2xl max-lg:text-xl lg:text-3xl">{i + 1}. {s.team}</span>
                    <span className="shrink-0 tabular-nums text-accent"><b className="display text-2xl lg:text-3xl">{s.pts}</b> {t.feed.pts}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-8 space-y-2.5 max-sm:mt-5 max-sm:space-y-2 short:mt-4 short:space-y-1.5">
            {e.days.map((d) => (
              <div key={d.day} className="flex items-center gap-2">
                <span className="display w-14 shrink-0 text-lg">{t.feed.day} {d.day}</span>
                {d.matches.map((m) => (
                  <Link key={m.n} href={`/feed/${e.id}?day=${d.day}&game=${m.n}`} aria-label={`${t.feed.day} ${d.day}, ${t.feed.game} ${m.n}`}
                    className="display grid h-11 short:h-9 min-w-0 flex-1 place-items-center border-2 border-bg text-lg tabular-nums transition-colors duration-150 hover:bg-bg hover:text-accent focus-visible:outline-bg">
                    {m.n}
                  </Link>
                ))}
              </div>
            ))}
          </div>
          {e.info && <p className="mt-4 text-sm">{t.feed.infoNote}</p>}
        </div>
      </div>
      {teams.length > 0 && (
        <div dir="ltr" className="mt-4 overflow-hidden py-3 text-muted md:mt-10" role="group" aria-label={t.feed.teams}>
          <div lang="en" className="ticker display flex w-max text-2xl">
            {[0, 1, 2].map((n) => (
              <ul key={n} aria-hidden={n > 0} className="flex shrink-0">
                {teams.map((x) => <li key={x.name} className="whitespace-nowrap px-7">{x.name}</li>)}
              </ul>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
