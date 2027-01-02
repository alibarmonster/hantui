import type { Metadata } from "next";
import { NotFoundLoader } from "@/components/site/not-found-loader";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return <NotFoundLoader />;
}
