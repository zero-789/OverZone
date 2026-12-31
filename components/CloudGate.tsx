"use client";

import { usePath } from "@/lib/path";
import { useEffect, useState } from "react";
import { cloudOn, loadCloud, loadError } from "@/lib/cloud";
import { t } from "@/lib/i18n";
import type { IconName } from "./Icons";
import Loading from "./Loading";

// Tools open after the account's boards are loaded, so they start with the saved work.
// If loading fails they still open, with a notice, and nothing is saved to the account that visit.
// The Map Feed list and the other pages show nothing of the account, so they never wait.
type Tool = { text: string; icon?: IconName; load?: () => Promise<unknown> };
const toolAt = (path: string): Tool | null =>
  path === "/maps" ? { text: t.map.loading, load: () => import("./MapViewer") }
    : path === "/feed/vod" ? { text: t.vod.loading, icon: "video", load: () => import("./VodReview") }
    : path.startsWith("/feed/") ? { text: t.feed.loading, icon: "video", load: () => import("./MatchReview") }
      : path.startsWith("/stats") ? { text: t.stats.loading, icon: "chart" } : null;

export default function CloudGate({ children }: { children: React.ReactNode }) {
  const path = usePath();
  const tool = toolAt(path), needed = !!tool;
  const [state, setState] = useState<"wait" | "slow" | "ok" | "error">("wait");
  useEffect(() => {
    if (!needed) return;
    // the tool itself comes with the boards, so there is one loading screen, not two (a failure shows when the tool opens)
    const code = toolAt(path)?.load?.().catch(() => {});
    loadCloud().then(() => code).then(() => setState("ok"), () => setState("error"));
    // on a bad line, say so and offer another try. It never opens empty by itself, so saved work stays safe
    const id = setTimeout(() => setState((s) => (s === "wait" ? "slow" : s)), 10_000);
    return () => clearTimeout(id);
  }, [needed, path]);

  if (!tool || state === "ok" || cloudOn()) return children; // boards already here: no loading screen in between
  if (state === "wait")
    return <Loading text={tool.text} icon={tool.icon} />;
  if (state === "slow")
    return (
      <Loading text={t.auth.slow} icon={tool.icon}>
        <button className="cta" onClick={() => location.reload()}>{t.auth.retry}</button>
      </Loading>
    );
  return (
    <div className="flex h-full flex-col">
      <p role="alert" className="shrink-0 border-b border-line bg-panel px-4 py-2 text-center text-xs text-muted">
        {t.auth.loadFailed} {loadError && <span className="text-red-400">({loadError})</span>}{" "}
        <button className="font-bold text-link underline" onClick={() => location.reload()}>{t.auth.retry}</button>
      </p>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}