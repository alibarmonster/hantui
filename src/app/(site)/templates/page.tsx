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
    <div className="mx-auto w-full max-w-[1600px] px-4 pt-10 pb-24 sm:px-6 sm:pt-14">
      <PageHeader title="Templates" description="Complete websites built from hantui components. Open one to see it live, then copy the parts you need." />
      <ul className="mt-12 grid gap-x-6 gap-y-14 lg:grid-cols-2">
        {templates.map((t, index) => (
          <li key={t.slug} className="group relative flex min-w-0 flex-col">
            <div className="overflow-hidden rounded-xl bg-surface">
              <Image src={t.image} alt={`${t.name} template preview`} width={1440} height={900} sizes="(min-width: 1600px) 764px, (min-width: 1024px) 50vw, 100vw" className="w-full transition-transform duration-500 ease-out group-hover:scale-[1.015] motion-reduce:transition-none" preload={index === 0} fetchPriority={index === 0 ? "high" : undefined} />
            </div>
            <div className="mt-5 flex items-baseline justify-between gap-4 px-1">
              <h2 className="text-[24px] leading-tight font-semibold tracking-[-0.025em] text-foreground">
                <SiteLink href={`/templates/${t.slug}`} className="focus-ring rounded-sm underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
                  {t.name}
                </SiteLink>
              </h2>
              <p className="shrink-0 text-[15px] text-muted-foreground">{t.kind}</p>
            </div>
            <p className="mt-2 max-w-[62ch] px-1 text-[16px] leading-[1.55] text-pretty text-text-secondary">{t.description}</p>
            <p className="mt-3 max-w-[68ch] px-1 text-[14px] leading-[1.55] text-muted-foreground">Uses {t.components.join(", ")}.</p>
            <a
              href={`${siteConfig.github}/blob/main/${t.source}`}
              target="_blank"
              rel="noreferrer"
              className="focus-ring touch-target relative z-10 mt-3 ml-1 inline-flex w-fit items-center gap-1 rounded-sm text-[15px] font-semibold text-link underline-offset-4 hover:underline"
            >
              View source
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
