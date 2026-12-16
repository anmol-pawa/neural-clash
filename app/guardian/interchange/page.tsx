import type { Metadata } from "next";
import Guardian from "@/components/Guardian";
import { INTERCHANGE_GUARDIAN } from "@/lib/guardian/defs";

export const metadata: Metadata = { title: "Cachelon · Neural Clash" };

export default function Page() {
  return <Guardian def={INTERCHANGE_GUARDIAN} />;
}
