import type { Metadata } from "next";
import { FernwickSite } from "./fernwick-site";

export const metadata: Metadata = {
  title: "Fernwick: footbridge builder template",
  description: "A complete website for a fictional footbridge builder, drawn like an engraved field notebook and built from hantui components.",
};

export default function FernwickPage() {
  return <FernwickSite />;
}
