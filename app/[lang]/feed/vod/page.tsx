import type { Metadata } from "next";
import { Suspense } from "react";
import VodReviewLoader from "@/components/VodReviewLoader";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.vod.title, description: t.vod.about };
}

export default function VodPage() {
  return <Suspense><VodReviewLoader /></Suspense>;
}
