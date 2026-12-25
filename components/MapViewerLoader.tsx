"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { KeymapProvider } from "./Keymap";
import Loading from "./Loading";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";

const MapViewer = dynamic(() => import("./MapViewer"), {
  ssr: false,
  loading: () => <Loading text={t.map.loading} />,
});

// /maps?map=rondo opens that map (links on Home, your own maps from Saved), /maps?plan=<id> a saved strategy
function Viewer() {
  const params = useSearchParams();
  const asked = params.get("map");
  return <MapViewer openMap={asked && (asked.startsWith("custom-") || maps.some((m) => m.id === asked)) ? asked : undefined} openPlan={params.get("plan") ?? undefined} />;
}

export default function MapViewerLoader() {
  return <KeymapProvider><Suspense><Viewer /></Suspense></KeymapProvider>;
}
