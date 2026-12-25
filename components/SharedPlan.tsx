"use client";

import Link from "@/components/Link";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { Plan, unpackPlan } from "@/lib/plans";
import BoardPreview from "./BoardPreview";
import { mapArt } from "./MapPanels";
import { HANDOFF } from "./StrategyMenu";

// Somebody opened a shared link: look first, no account needed. The strategy itself is in the address.
export default function SharedPlan() {
  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  useEffect(() => {
    const read = () => void unpackPlan(location.hash.slice(1), maps.map((m) => m.id)).then(setPlan);
    read();
    window.addEventListener("hashchange", read); // another link in the same tab
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (plan === undefined) return null;
  if (!plan) {
    return (
      <div className="flex min-h-full flex-col items-start justify-center px-4 py-16 md:px-10">
        <h1 className="display text-6xl leading-[0.95] md:text-8xl">{t.plans.badLink}</h1>
        <p className="mt-6 max-w-md text-lg">{t.plans.badLinkHelp}</p>
        <Link href="/" className="cta mt-8">{t.lost.home}</Link>
      </div>
    );
  }
  const map = maps.find((m) => m.id === plan.map)!;
  return (
    <div className="grid gap-8 px-4 py-8 md:px-10 lg:grid-cols-[auto_1fr] lg:gap-14">
      <div className="relative aspect-square w-full max-w-[calc(100dvh-9rem)] overflow-hidden rounded-xl border border-line bg-[#123a4d] max-lg:max-w-xl lg:w-[calc(100dvh-9rem)]">
        <BoardPreview data={plan.data} map={plan.map} metres={map.metres} art={mapArt[plan.map]} big />
      </div>
      <div className="self-center">
        <p className="text-lg text-muted">{t.plans.sharedTitle}, {map.name}</p>
        <h1 className="display mt-2 break-words text-[clamp(2.75rem,5vw,4.5rem)] leading-[0.95]">{plan.name}</h1>
        <p className="mt-5 max-w-[42ch] text-lg">{t.plans.sharedHelp}</p>
        <Link href="/maps" className="cta mt-8" onClick={() => sessionStorage.setItem(HANDOFF, location.hash.slice(1))}>{t.plans.openHere}</Link>
      </div>
    </div>
  );
}
