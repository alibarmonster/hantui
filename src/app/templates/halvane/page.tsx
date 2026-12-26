import type { Metadata } from "next";
import { HalvaneSite } from "./halvane-site";

export const metadata: Metadata = {
  title: "Halvane: print studio template",
  description: "A complete website and shop for a fictional print studio, loud as a fresh poster and built from hantui components.",
};

export default function HalvanePage() {
  return <HalvaneSite />;
}
