import type { Metadata } from "next";
import Guardian from "@/components/Guardian";
import { REEF_GUARDIAN } from "@/lib/guardian/defs";

export const metadata: Metadata = { title: "Rankraken · Neural Clash" };

export default function Page() {
  return <Guardian def={REEF_GUARDIAN} />;
}
