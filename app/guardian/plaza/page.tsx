import type { Metadata } from "next";
import Guardian from "@/components/Guardian";
import { PLAZA_GUARDIAN } from "@/lib/guardian/defs";

export const metadata: Metadata = { title: "Mandibrace · Neural Clash" };

export default function Page() {
  return <Guardian def={PLAZA_GUARDIAN} />;
}
