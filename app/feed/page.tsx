import type { Metadata } from "next";
import { Suspense } from "react";
import FeedList from "@/components/FeedList";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t.feed.title,
  description: t.feed.subtitle,
};

export default function FeedPage() {
  return (
    <Suspense>
      <FeedList />
    </Suspense>
  );
}
