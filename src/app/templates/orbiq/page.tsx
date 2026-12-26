import type { Metadata } from "next";
import { OrbiqSite } from "./orbiq-site";

export const metadata: Metadata = {
  title: "Orbiq: AI agent platform template",
  description: "A complete launch site for a fictional AI agent platform, with working demos in every section, built from hantui components.",
};

export default function OrbiqPage() {
  return <OrbiqSite />;
}
