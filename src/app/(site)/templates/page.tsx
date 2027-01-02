import type { Metadata } from "next";
import Image from "next/image";
import { SiteLink } from "@/components/site/site-link";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/site/docs-blocks";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Templates",
  description: "Complete websites built from hantui components. Open one, then copy the parts you need.",
};

const templates = [
  {
    slug: "fernwick",
    name: "Fernwick",
    kind: "Company site",
    description: "A footbridge builder's site drawn like an engraved field notebook: a hero that draws itself, a cable that unwinds as you scroll and a deck that comes apart in layers.",
    image: "/templates/fernwick.png",
    source: "src/app/templates/fernwick/fernwick-site.tsx",
    components: ["Engraved Hero", "Cable Spool Scroll", "Exploded Layers", "Stats Section", "Bouncy Accordion", "Dot Screen Footer"],
  },
  {
    slug: "halvane",
    name: "Halvane",
    kind: "Portfolio and shop",
    description: "A print studio as loud as a fresh poster: misprinted type, a rail of work, a street wall, ink swatches, a catalogue to flip and a small shop that prints your receipt.",
    image: "/templates/halvane.png",
    source: "src/app/templates/halvane/halvane-site.tsx",
    components: ["Riso Dot Screen", "Misprint Text", "Poster Step Rail", "Street Poster Wall", "Palette Specimen Poster", "Page Flip Book", "Quantity Stepper", "Printed Receipt", "Ink Bloom Footer"],
  },
  {
    slug: "orbiq",
    name: "Orbiq",
    kind: "AI product launch",
    description: "A dark launch page for an agent platform where every section works: ask a question, approve a run, plug in a tool and watch the agent hum.",
    image: "/templates/orbiq.png",
    source: "src/app/templates/orbiq/orbiq-site.tsx",
    components: ["Glass Arc Hero", "AI Prompt Input", "Answer Beam", "Cutout Agent Run", "Plug Connect", "Signal Spectrogram", "Pricing Section", "Bouncy Accordion", "Dot Screen Footer"],
  },
  {
    slug: "pennant",
    name: "Pennant",
    kind: "SaaS marketing site",
    description: "Spend control for teams and their AI agents: a live dashboard hero, agent cards, a feature bento, pricing, FAQ and more.",
    image: "/templates/pennant.png",
    source: "src/app/templates/pennant/pennant-site.tsx",
    components: ["Icon Headline", "Spend Meter", "Credit Trend", "Logo Grid", "Foil Card Drift", "Feature Bento", "Agent Steps", "Spring Switch", "Tumbling Tags", "Stats Section", "Testimonial Wall", "Pricing Section", "FAQ Section", "CTA with Border Beam"],
  },
];

export default function TemplatesPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-24 sm:px-6">
      <PageHeader title="Templates" description="Complete websites built from hantui components. Open one to see it live, then copy the parts you need." />
      <ul className="mt-10 grid gap-8">
        {templates.map((t, index) => (
          <li key={t.slug} className="overflow-hidden rounded-2xl border border-border bg-background">
            <SiteLink href={`/templates/${t.slug}`} className="focus-ring group block overflow-hidden border-b border-border bg-surface">
              <Image src={t.image} alt={`${t.name} template preview`} width={1440} height={900} sizes="(min-width: 1152px) 1104px, 100vw" className="w-full transition-transform duration-500 ease-out group-hover:scale-[1.015] motion-reduce:transition-none" preload={index === 0} fetchPriority={index === 0 ? "high" : undefined} />
            </SiteLink>
            <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-start">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t.kind}</p>
                <h2 className="mt-1 text-xl font-semibold text-foreground">{t.name}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{t.description}</p>
                <ul aria-label="Components used" className="mt-4 flex flex-wrap gap-1.5">
                  {t.components.map((c) => (
                    <li key={c} className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-foreground">
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex gap-2 md:flex-col">
                <SiteLink href={`/templates/${t.slug}`} className="focus-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-medium text-background">
                  Open template
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </SiteLink>
                <a href={`${siteConfig.github}/blob/main/${t.source}`} target="_blank" rel="noreferrer" className="focus-ring inline-flex h-9 items-center justify-center rounded-full border border-border px-4 text-sm font-medium text-foreground hover:bg-surface-2">
                  View source
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
