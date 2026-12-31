import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MatchReviewLoader from "@/components/MatchReviewLoader";
import feed from "@/data/feed.json";
import { getT } from "@/lib/getT";
import { customEvent, FeedEvent } from "@/lib/tournaments";

const events = [...(feed.events as FeedEvent[]), customEvent].filter((e) => e.days.length > 0);

export const dynamicParams = false;
export const generateStaticParams = () => events.map((e) => ({ id: e.id }));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params, t = await getT();
  const e = events.find((x) => x.id === id);
  return { title: e === customEvent ? t.feed.custom : e ? e.name : t.feed.title };
}

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = events.find((x) => x.id === id);
  if (!event) notFound();
  return <MatchReviewLoader key={event.id} event={event} />;
}
