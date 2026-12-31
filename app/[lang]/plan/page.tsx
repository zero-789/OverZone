import type { Metadata } from "next";
import SharedPlan from "@/components/SharedPlan";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.plans.sharedTitle, robots: { index: false } };
}

export default function PlanPage() {
  return <SharedPlan />;
}
