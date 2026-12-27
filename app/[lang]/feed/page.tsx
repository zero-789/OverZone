import type { Metadata } from "next";
import { Suspense } from "react";
import FeedList from "@/components/FeedList";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.feed.title, description: t.feed.subtitle };
}

export default function FeedPage() {
  return (
    <Suspense>
      <FeedList />
    </Suspense>
  );
}
