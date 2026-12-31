import type { Metadata } from "next";
import MapViewerLoader from "@/components/MapViewerLoader";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.nav.maps };
}

export default async function MapsPage() {
  const t = await getT();
  return (
    <div className="h-full">
      <h1 className="sr-only">{t.nav.maps}</h1>
      <MapViewerLoader />
    </div>
  );
}