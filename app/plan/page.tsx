import type { Metadata } from "next";
import SharedPlan from "@/components/SharedPlan";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.plans.sharedTitle, robots: { index: false } };

export default function PlanPage() {
  return <SharedPlan />;
}
