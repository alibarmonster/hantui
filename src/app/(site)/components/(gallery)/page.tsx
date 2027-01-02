import type { Metadata } from "next";
import { Gallery } from "@/components/site/gallery";
import { allPreviews, allTechniques } from "@/lib/docs/previews";

export const metadata: Metadata = {
  title: "Components",
  description: "Search every animated component by name or behavior, with a live preview of each.",
};

export default async function ComponentsPage() {
  const [previews, techniques] = await Promise.all([allPreviews(), allTechniques()]);
  return <Gallery previews={previews} techniques={techniques} />;
}
