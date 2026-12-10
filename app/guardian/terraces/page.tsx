import type { Metadata } from "next";
import Guardian from "@/components/Guardian";
import { TERRACES_GUARDIAN } from "@/lib/guardian/defs";

export const metadata: Metadata = { title: "Graftox · Neural Clash" };

export default function Page() {
  return <Guardian def={TERRACES_GUARDIAN} />;
}
