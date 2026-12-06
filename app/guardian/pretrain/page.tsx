import type { Metadata } from "next";
import Guardian from "@/components/Guardian";
import { PRETRAIN_GUARDIAN } from "@/lib/guardian/defs";

export const metadata: Metadata = { title: "Routhorn · Neural Clash" };

export default function Page() {
  return <Guardian def={PRETRAIN_GUARDIAN} />;
}
