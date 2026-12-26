"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { BouncyAccordion, type AccordionSection } from "@/components/ui/bouncy-accordion/bouncy-accordion";
import { CableSpoolScroll, type CableSpoolStop } from "@/components/ui/cable-spool-scroll/cable-spool-scroll";
import { DotScreenFooter } from "@/components/ui/dot-screen-footer/dot-screen-footer";
import { EngravedHero } from "@/components/ui/engraved-hero/engraved-hero";
import { ExplodedLayers, type ExplodedLayerItem } from "@/components/ui/exploded-layers/exploded-layers";
import { StatsSection } from "@/components/ui/stats-section/stats-section";
import { cn } from "@/lib/utils";

/*
 * Fernwick is a fictional company. Everything on this page is a template built from hantui
 * components with invented copy, places and numbers.
 */

const brand = getPlaceholderBrand("Fernwick");

/** Paper and one blue ink. Every component on the page follows these tokens, in both themes. */
const THEME = cn(
  "[--background:#f8f3e6] [--card:#f8f3e6] [--popover:#f8f3e6] [--surface:#f1ead8] [--surface-2:#e7dec7] [--muted:#f1ead8] [--accent:#e7dec7]",
  "[--foreground:#1d2433] [--card-foreground:#1d2433] [--accent-foreground:#1d2433] [--muted-foreground:#5a5b5c] [--border:#d8cdb4] [--input:#857b62]",
  "[--primary:#2447b8] [--primary-foreground:#ffffff] [--primary-hover:#1a3690] [--link:#2447b8] [--ring:#2447b8]",
  "dark:[--background:#11151d] dark:[--card:#171c26] dark:[--popover:#171c26] dark:[--surface:#171c26] dark:[--surface-2:#222937] dark:[--muted:#171c26] dark:[--accent:#222937]",
  "dark:[--foreground:#ece6d6] dark:[--card-foreground:#ece6d6] dark:[--accent-foreground:#ece6d6] dark:[--muted-foreground:#9fa4ac] dark:[--border:#2c3442] dark:[--input:#747c8b]",
  "dark:[--primary:#3a5cd0] dark:[--link:#a3b8ff] dark:[--ring:#a3b8ff]",
);

/** The two hairlines of the hero, carried down the whole page. */
const sheet = "mx-2 border-x border-border md:mx-[3%]";
const inset = "px-5 md:px-16";

function Heading({ id, note, title, children }: { id: string; note: string; title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="font-display text-lg text-link italic">{note}</p>
      <h2 id={id} className="mt-2 text-[clamp(2rem,3.9vw,3.25rem)] leading-[1.12] font-light tracking-[-0.03em] text-balance">
        {title}
      </h2>
      {children ? <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground">{children}</p> : null}
    </div>
  );
}

const STOPS: readonly CableSpoolStop[] = [
  {
    id: "walk",
    title: "We walk it first",
    content: <p>Two of us spend a day on both banks with a level, a line and a flask. You get a sketch the same week, with the water at its highest mark drawn in.</p>,
  },
  {
    id: "draw",
    title: "We draw it to scale",
    content: <p>Every beam, cable and stone goes on one sheet at 1:50. If a part can&apos;t be carried up the path by four people, we draw it again.</p>,
  },
  {
    id: "test",
    title: "We load it before you do",
    content: <p>The deck stands in our yard for ten days under sandbags, at twice the weight it will ever carry. You are welcome to come and jump on it.</p>,
  },
  {
    id: "carry",
    title: "We carry it in",
    content: <p>No road, no crane. The span travels in pieces, by hand and by winch, and the path is raked behind us on the way out.</p>,
  },
  {
    id: "listen",
    title: "It tells us how it is",
    content: <p>A thin sheet of sensors under the boards weighs each crossing. When a cable needs a turn, we know before anyone feels it.</p>,
  },
];

const LAYERS: readonly ExplodedLayerItem[] = [
  {
    id: "deck",
    kind: "plate",
    label: "Walking deck",
    description: "Slotted so rain and grit fall straight through.",
    detail: "The slots run across the path, narrower than a walking pole tip, and the corners lift out by hand for cleaning.",
  },
  {
    id: "pads",
    kind: "pads",
    label: "Quiet pads",
    description: "Twelve rubber rings take the knock out of each step.",
    detail: "Each ring sits over one sensing cell, so the pad that softens a footstep also passes its weight on.",
  },
  {
    id: "sensor",
    kind: "sensor",
    label: "Weighing sheet",
    description: "Counts crossings and notices a slack cable.",
    detail: "Twelve cells share one ribbon to the near bank. It runs for a season on a battery you can hold in one hand.",
  },
  {
    id: "cradle",
    kind: "frame",
    label: "Steel cradle",
    description: "Holds the stack true between the hangers.",
    detail: "Windows cut from the frame save a third of its weight, which is one less trip up the path.",
  },
];

const CROSSINGS = [
  { name: "Heron Ford", place: "Upper Marl Valley", span: "42 m", kind: "Cable-stayed", year: 2026 },
  { name: "Little Ash", place: "Ashbeck Wood", span: "11 m", kind: "Timber beam", year: 2026 },
  { name: "Saddle Gap", place: "Corrie Path", span: "67 m", kind: "Suspension", year: 2025 },
  { name: "Millrace", place: "Tarn Lane", span: "18 m", kind: "Steel truss", year: 2025 },
  { name: "Two Pines", place: "North Fell Loop", span: "29 m", kind: "Cable-stayed", year: 2024 },
];

const QUESTIONS: AccordionSection[] = [
  { id: "q1", title: "How long does a crossing take?", content: "A short timber beam takes about six weeks from the first walk. A cable-stayed span takes a season, most of it in our yard and not on your path." },
  { id: "q2", title: "Do you need a road to the site?", content: "No. Every part is sized so four people can carry it. We have worked half a day's walk from the nearest gate." },
  { id: "q3", title: "Who looks after it once it's up?", content: "You sweep the leaves, we do the rest. The weighing sheet tells us when a cable needs a turn, and we visit once a year either way." },
  { id: "q4", title: "Can you repair an old bridge?", content: "Often, yes. If the stone is sound we keep it and hang a new deck from it. We'll tell you honestly when it isn't." },
  { id: "q5", title: "Is Fernwick a real company?", content: "No. Fernwick, its crossings and its numbers are made up for this template." },
];

function Process() {
  return (
    <section id="process" aria-labelledby="process-title" className={cn(sheet, inset, "scroll-mt-6 border-t pt-24 pb-16 md:pt-32")}>
      <Heading id="process-title" note="From bank to bank" title="One cable, five stops">
        Scroll to pay out the line. It&apos;s the same order we work in, every time.
      </Heading>
      <CableSpoolScroll className="mt-14" stops={STOPS} navLabel="How we build" highlight="#c9d6ff" />
    </section>
  );
}

function Crossings() {
  return (
    <section id="crossings" aria-labelledby="crossings-title" className={cn(sheet, "scroll-mt-6 border-t py-24 md:py-32")}>
      <div className={inset}>
        <Heading id="crossings-title" note="The ledger" title="Crossings you can walk today">
          Five of the latest, with their numbers. Sample data.
        </Heading>
      </div>
      <ul className="mt-14 border-y border-border">
        {CROSSINGS.map((crossing) => (
          <li key={crossing.name} className={cn(inset, "grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 border-b border-border py-6 transition-colors last:border-b-0 hover:bg-surface md:grid-cols-[1.3fr_1fr_1fr_6rem_4rem]")}>
            <h3 className="text-2xl font-light tracking-[-0.02em] md:text-3xl">{crossing.name}</h3>
            <p className="text-right font-mono text-lg tabular-nums md:order-3">{crossing.span}</p>
            <p className="text-muted-foreground md:order-1">{crossing.place}</p>
            <p className="text-right text-muted-foreground md:order-2 md:text-left">{crossing.kind}</p>
            <p className="hidden text-right font-mono text-muted-foreground tabular-nums md:order-4 md:block">{crossing.year}</p>
          </li>
        ))}
      </ul>
      <StatsSection
        className={cn(inset, "mt-16")}
        stats={[
          { value: 148, label: "Crossings built", description: "None closed since" },
          { value: 3.2, suffix: " km", decimals: 1, label: "Of deck laid", description: "If you lined them all up" },
          { value: 67, suffix: " m", label: "Longest span", description: "Saddle Gap, in one lift" },
          { value: 0, label: "Roads cut to get there", description: "And we mean to keep it so" },
        ]}
      />
    </section>
  );
}

export function FernwickSite() {
  return (
    <div className={cn(THEME, "min-h-dvh overflow-x-clip bg-background font-sans text-foreground antialiased")}>
      <main>
        <EngravedHero
          scene="footbridge"
          nav={{
            brand: (
              <Link href="/templates/fernwick" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <PlaceholderLogo brand={brand} className="text-lg" />
              </Link>
            ),
            links: [
              { label: "Process", href: "#process" },
              { label: "The deck", href: "#deck" },
              { label: "Crossings", href: "#crossings" },
              { label: "Questions", href: "#questions" },
            ],
            action: { label: "Plan a crossing", href: "#start" },
          }}
          title="Footbridges for places without roads"
          description="We survey, draw and build crossings for trails, woods and riverbanks, then carry them in by hand."
          actions={[
            { label: "Plan a crossing", href: "#start" },
            { label: "See how we build", href: "#process" },
          ]}
        />
        <Process />
        <section id="deck" aria-label="Inside the deck" className={cn(sheet, "scroll-mt-6 border-t py-10 md:py-16")}>
          <ExplodedLayers
            layers={LAYERS}
            title={<span className="font-light">Four layers under every step</span>}
            className="rounded-none border-0 [--el-ground:var(--background)] dark:[--el-ground:var(--background)]"
            brand={<PlaceholderLogo brand={brand} />}
            caption="Deck module, pulled apart"
            markerColor="var(--link)"
          />
        </section>
        <Crossings />
        <section id="questions" aria-labelledby="questions-title" className={cn(sheet, inset, "grid gap-10 scroll-mt-6 border-t py-24 md:py-32 lg:grid-cols-[1fr_1.4fr] lg:gap-16")}>
          <Heading id="questions-title" note="Before you write" title="Asked on the bank" />
          <BouncyAccordion items={QUESTIONS} />
        </section>
        <div id="start" className="scroll-mt-6 border-t border-border">
          <EngravedHero
            as="h2"
            scene="terrain"
            title="Where does your path stop?"
            description="Send us a pin and a photo of both banks. We'll write back with a sketch and an honest guess at the cost."
            actions={[
              { label: "Send a pin", href: "mailto:hello@example.com" },
              { label: "Call (555) 010-0142", href: "tel:5550100142" },
            ]}
          />
        </div>
      </main>
      <DotScreenFooter
        wordmark="Fernwick"
        brand={<PlaceholderLogo brand={brand} />}
        meta={
          <>
            © 2026 Fernwick (fictional)
            <br />
            <Link href="/templates" className="underline underline-offset-4">
              Built with hantui · More templates
            </Link>
          </>
        }
        shape="line"
        angle={15}
        palette={{ ground: "#14203c", ink: "#f1ead8", warm: "#8fa8ff" }}
        columns={[
          { title: "Work", links: [{ label: "Process", href: "#process" }, { label: "The deck", href: "#deck" }, { label: "Crossings", href: "#crossings" }] },
          { title: "Contact", links: [{ label: "hello@example.com", href: "mailto:hello@example.com" }, { label: "(555) 010-0142", href: "tel:5550100142" }] },
        ]}
      />
    </div>
  );
}
