import type { Metadata } from "next";
import MapViewerLoader from "@/components/MapViewerLoader";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.nav.maps };

export default function MapsPage() {
  return (
    <div className="h-full">
      <h1 className="sr-only">{t.nav.maps}</h1>
      <MapViewerLoader />
    </div>
  );
}