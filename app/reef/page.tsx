import type { Metadata } from "next";
import ReefBench from "@/components/ReefBench";

export const metadata: Metadata = { title: "Retrieval Reef bench · Neural Clash" };

export default function Page() {
  return <ReefBench />;
}
