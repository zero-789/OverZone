"use client";

import dynamic from "next/dynamic";
import { t } from "@/lib/i18n";
import { KeymapProvider } from "./Keymap";
import Loading from "./Loading";
import type { FeedEvent } from "@/lib/tournaments";

const MatchReview = dynamic(() => import("./MatchReview"), {
  ssr: false,
  loading: () => <Loading text={t.feed.loading} icon="video" />,
});

export default function MatchReviewLoader({ event }: { event: FeedEvent }) {
  return <KeymapProvider><MatchReview event={event} /></KeymapProvider>;
}
