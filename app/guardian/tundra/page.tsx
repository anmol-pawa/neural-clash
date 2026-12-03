import type { Metadata } from "next";
import Guardian from "@/components/Guardian";
import { TUNDRA_GUARDIAN } from "@/lib/guardian/defs";

export const metadata: Metadata = { title: "Mergodon · Neural Clash" };

export default function Page() {
  return <Guardian def={TUNDRA_GUARDIAN} />;
}
