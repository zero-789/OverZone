import type { Metadata } from "next";
import { Suspense } from "react";
import Stats from "@/components/Stats";
import { getT } from "@/lib/getT";

const kinds = { scrims: "scrim", tournaments: "tournament" } as const;
type Props = { params: Promise<{ kind: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(kinds).map((kind) => ({ kind }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  return { title: t.stats.pages[kinds[(await params).kind as keyof typeof kinds]] };
}

export default async function StatsKindPage({ params }: Props) {
  const kind = kinds[(await params).kind as keyof typeof kinds];
  return <Suspense><Stats key={kind} kind={kind} /></Suspense>;
}
