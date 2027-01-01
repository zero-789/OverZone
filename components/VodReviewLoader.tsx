"use client";

import dynamic from "next/dynamic";
import { t } from "@/lib/i18n";
import { KeymapProvider } from "./Keymap";
import Loading from "./Loading";

const VodReview = dynamic(() => import("./VodReview"), { ssr: false, loading: () => <Loading text={t.vod.loading} icon="video" /> });

export default function VodReviewLoader() {
  return <KeymapProvider><VodReview /></KeymapProvider>;
}
