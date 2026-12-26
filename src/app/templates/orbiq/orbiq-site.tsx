"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Building2, Layers, PenTool } from "lucide-react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { AIPromptInput } from "@/components/ui/ai-prompt-input/ai-prompt-input";
import { AnswerBeam, type AnswerBeamSource, type AnswerBeamState } from "@/components/ui/answer-beam/answer-beam";
import { CutoutAgentRun, type CutoutAgentState } from "@/components/ui/cutout-agent-run/cutout-agent-run";
import { DotScreenFooter } from "@/components/ui/dot-screen-footer/dot-screen-footer";
import { FaqSection } from "@/components/ui/faq-section/faq-section";
import { GlassArcHero, GlassArcPill } from "@/components/ui/glass-arc-hero/glass-arc-hero";
import { GlassTierPricing } from "@/components/ui/glass-tier-pricing/glass-tier-pricing";
import { PlugConnect } from "@/components/ui/plug-connect/plug-connect";
import { SignalSpectrogram, type SignalEvent } from "@/components/ui/signal-spectrogram/signal-spectrogram";
import type { Plan } from "@/lib/pricing/types";
import { cn } from "@/lib/utils";

/*
 * Orbiq is a fictional company. Everything on this page is a template built from hantui
 * components with invented copy, people and numbers. No model is called.
 */

const brand = getPlaceholderBrand("Orbiq");

/** The page is always dark (`data-theme="dark"` below); these tokens tint it and add one mint accent. */
const THEME = cn(
  "[--background:#0b0f11] [--card:#12181b] [--popover:#12181b] [--surface:#10161a] [--surface-2:#1c2529] [--muted:#161d20] [--accent:#1c2529] [--secondary:#1c2529]",
  "[--foreground:#eaf3f1] [--card-foreground:#eaf3f1] [--accent-foreground:#eaf3f1] [--muted-foreground:#95a7a8] [--border:#243034] [--input:#6a7d7f]",
  "[--primary:#7df0d0] [--primary-foreground:#06231c] [--primary-hover:#a5f6e0] [--link:#7df0d0] [--ring:#7df0d0]",
);

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const heading = "text-[clamp(2.1rem,4.6vw,3.75rem)] leading-[1.06] font-normal tracking-[-0.03em] text-balance";

function Lead({ id, title, children, className }: { id: string; title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <h2 id={id} className={heading}>
        {title}
      </h2>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">{children}</p>
    </div>
  );
}

function Hero() {
  return (
    <div className="p-2 sm:p-3">
      <h1 className="sr-only">Orbiq, AI agents that ask before they act</h1>
      <GlassArcHero
        colors={{ deep: "#06302f", mid: "#1b7f78", haze: "#a8f5e2", corner: "#ff9d6c", edge: "#2f9c8c" }}
        nav={
          <>
            <Link href="/templates/orbiq" className={cn("rounded-md", focus)}>
              <PlaceholderLogo brand={brand} className="text-xl" />
            </Link>
            <span className="hidden gap-1 text-sm @3xl:flex">
              {[
                ["Ask", "#ask"],
                ["Approve", "#approve"],
                ["Connect", "#connect"],
                ["Pricing", "#pricing"],
              ].map(([label, href]) => (
                <a key={href} href={href} className={cn("inline-flex min-h-11 items-center rounded-full px-3.5 transition-colors hover:bg-white/10", focus)}>
                  {label}
                </a>
              ))}
            </span>
            <a href="#pricing" className={cn("inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover", focus)}>
              Start free
            </a>
          </>
        }
        badge="Agents for careful teams"
        title={
          <>
            Agents that <GlassArcPill /> ask <em className="font-serif font-normal italic">before they act.</em>
          </>
        }
        description="Orbiq reads your docs, drafts the work and waits for a yes on anything that matters."
        checks={["Free for three agents", "Nothing sent without you"]}
        action={
          <a href="#ask" className={cn("inline-flex min-h-12 items-center rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover", focus)}>
            Try it on this page
          </a>
        }
        stats={[
          { value: 1284, label: "tasks finished this week", quote: "“It drafts, I nod, it's gone by lunch.” Ayu, operations", note: "Sample data" },
          { value: 97, label: "percent approved on the first ask", quote: "“It knows what to bring me and what to leave alone.” Theo, finance", note: "Sample data" },
          { value: 41, label: "minutes saved per person, per day", quote: "“I stopped dreading Mondays.” Mina, support", note: "Sample data" },
        ]}
      />
    </div>
  );
}

interface Topic {
  id: string;
  question: string;
  /** Words in a question that lead to this topic. */
  words: RegExp;
  hits: { id: string }[];
  title: string;
  answer: string;
}

const TOPICS: readonly Topic[] = [
  {
    id: "refund",
    question: "Who can approve a refund?",
    words: /refund|approv|money back/i,
    hits: [{ id: "refunds" }, { id: "roles" }],
    title: "Team leads, up to $500.",
    answer: "Anything larger goes to finance, usually the same day.",
  },
  {
    id: "launch",
    question: "When does the spring release ship?",
    words: /ship|release|launch|spring|date/i,
    hits: [{ id: "release" }, { id: "roadmap" }],
    title: "Tuesday, March 9.",
    answer: "The date moved a week in the last planning notes.",
  },
  {
    id: "leave",
    question: "How much leave do new parents get?",
    words: /leave|parent|baby|holiday|vacation/i,
    hits: [{ id: "leave" }],
    title: "Eighteen weeks, paid.",
    answer: "Take it in up to three parts during the first year.",
  },
];

const PAGES: readonly AnswerBeamSource[] = [
  { id: "refunds", label: "Refund policy", snippet: "Team leads approve refunds up to $500." },
  { id: "roles", label: "Roles and limits", snippet: "Finance signs off anything over $500." },
  { id: "release", label: "Spring release", snippet: "New date: Tuesday, March 9." },
  { id: "roadmap", label: "Roadmap", snippet: "Spring release moved by one week." },
  { id: "leave", label: "Parental leave", snippet: "Eighteen weeks at full pay." },
  ...["Onboarding", "Brand guide", "Price list", "Security", "Travel", "Expenses", "On-call", "Glossary", "Team map", "Standup notes", "Style guide", "Vendors", "Contracts", "Hiring plan", "Budget", "Offsite", "Support macros", "Incidents", "Changelog", "Research"].map((label) => ({ id: label, label })),
];

const NO_HITS: { id: string }[] = [];

function Ask() {
  const [query, setQuery] = useState(TOPICS[0].question);
  const [state, setState] = useState<AnswerBeamState>("scanning");
  const [run, setRun] = useState(0);
  const topic = TOPICS.find((item) => item.words.test(query));

  useEffect(() => {
    if (state !== "scanning") return;
    const timer = window.setTimeout(() => setState(topic ? "found" : "empty"), 2600);
    return () => window.clearTimeout(timer);
  }, [state, run, topic]);

  const ask = (question: string) => {
    const text = question.trim();
    if (!text) return;
    setQuery(text);
    setState("scanning");
    setRun((value) => value + 1);
  };

  return (
    <section id="ask" aria-labelledby="ask-title" className="scroll-mt-4 pt-24 sm:pt-32">
      <div className={wrap}>
        <Lead id="ask-title" title="Ask once. It reads everything." className="mx-auto text-center [&>p]:mx-auto">
          Orbiq looks through every page your team has written and shows you the ones it used.
        </Lead>
        <div className="mx-auto mt-10 max-w-xl">
          <AIPromptInput allowAttachments={false} placeholder="Ask about refunds, the release or leave" loading={state === "scanning"} onStop={() => setState("idle")} onSubmit={ask} />
          <div role="group" aria-label="Questions to try" className="mt-3 flex flex-wrap justify-center gap-2">
            {TOPICS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => ask(item.question)}
                className={cn("min-h-11 cursor-pointer rounded-full border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground", focus)}
              >
                {item.question}
              </button>
            ))}
          </div>
        </div>
      </div>
      <AnswerBeam
        className="mt-6 dark:[--beam-bg:#0b0f11] dark:[--beam-ink:#c4d3d2] dark:[--beam-lit:#4f6a68] dark:[--beam-pill:#223033] dark:[--beam-plate:#121a1d]"
        state={state}
        query={query}
        sources={PAGES}
        matches={topic?.hits ?? NO_HITS}
        seed={7}
        answer={
          topic ? (
            <>
              <p className="font-semibold">{topic.title}</p>
              <p>{topic.answer}</p>
            </>
          ) : null
        }
      />
    </section>
  );
}

const RUN_NOTES: Record<CutoutAgentState, string> = {
  asking: "Waiting for you. Nothing has left the building.",
  approved: "You said yes, so the agent is off.",
  denied: "You said no. The drafts stay, the emails don't go.",
  running: "Working through the list. Hold the picture to rein it in.",
  paused: "Stopped mid-step, and it remembers where.",
  done: "All three sent. The log has every step.",
};

const RULES = [
  ["It asks", "Sending, paying and deleting always wait for a person."],
  ["It stops", "Pause a run at any step and it picks up right there."],
  ["It tells", "Every step is written down, with the page that led to it."],
];

function Approve() {
  const [state, setState] = useState<CutoutAgentState>("asking");

  useEffect(() => {
    if (state !== "running") return;
    const timer = window.setTimeout(() => setState("done"), 9000);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <section id="approve" aria-labelledby="approve-title" className="scroll-mt-4 py-24 sm:py-32">
      <div className={cn(wrap, "grid items-center gap-14 lg:grid-cols-[1fr_24rem] lg:gap-20")}>
        <div>
          <Lead id="approve-title" title="You hold the leash.">
            Agents are quick and eager. Orbiq makes sure the big steps stop at your desk first.
          </Lead>
          <dl className="mt-10 border-t border-border">
            {RULES.map(([term, text]) => (
              <div key={term} className="grid gap-1 border-b border-border py-5 sm:grid-cols-[8rem_1fr]">
                <dt className="font-serif text-2xl leading-tight italic">{term}</dt>
                <dd className="text-base leading-relaxed text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="mx-auto w-full max-w-sm">
          <CutoutAgentRun state={state} onStateChange={setState} brand="Orbiq" request={{ title: "Send 3 invoices to Halvane?", detail: "Sample data · $4,280.00 in total" }} />
          <div className="mt-4 flex min-h-11 items-center justify-between gap-4 text-sm text-muted-foreground">
            <p>{RUN_NOTES[state]}</p>
            {state === "done" || state === "denied" ? (
              <button type="button" onClick={() => setState("asking")} className={cn("min-h-11 shrink-0 cursor-pointer rounded-full border border-border px-4 text-foreground transition-colors hover:bg-surface-2", focus)}>
                Ask again
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

const SERVICES = ["Tessaly", "Driftwell", "Nimbra", "Mosaiq"].map(getPlaceholderBrand);
const DOES: Record<string, string> = {
  Tessaly: "Reads your help pages and drafts replies.",
  Driftwell: "Files receipts and chases the missing ones.",
  Nimbra: "Watches the forecast and moves the site visits.",
  Mosaiq: "Finds the right image and asks before it crops.",
};

const connect = () => new Promise<void>((resolve) => window.setTimeout(resolve, 900));

function Connect() {
  const [picked, setPicked] = useState(0);
  const service = SERVICES[picked];
  return (
    <section id="connect" aria-labelledby="connect-title" className="scroll-mt-4 border-y border-border bg-surface py-24 sm:py-32">
      <div className={cn(wrap, "grid items-center gap-14 lg:grid-cols-[1.15fr_1fr] lg:gap-20")}>
        <div className="order-last lg:order-first">
          <PlugConnect key={service.name} from={{ name: brand.name, icon: <brand.Mark /> }} to={{ name: service.name, icon: <service.Mark /> }} onConnect={connect} />
          <p className="mt-4 min-h-6 text-center text-base text-muted-foreground">{DOES[service.name]}</p>
        </div>
        <div>
          <Lead id="connect-title" title="Plug in the tools you already have.">
            Pick one and push the plug home. Pull it out again and access ends that second.
          </Lead>
          <div role="group" aria-label="Choose a tool" className="mt-9 grid grid-cols-2 gap-2">
            {SERVICES.map((item, index) => (
              <button
                key={item.name}
                type="button"
                aria-pressed={index === picked}
                onClick={() => setPicked(index)}
                className={cn("flex min-h-14 cursor-pointer items-center rounded-2xl border border-border px-5 text-base transition-colors hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-surface-2", focus)}
              >
                <PlaceholderLogo brand={item} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const EVENTS: readonly SignalEvent[] = [
  { id: "loop", start: 9, end: 11.4, low: 3600, high: 6800, label: "stuck in a loop", description: "the same step, over and over" },
  { id: "steady", low: 150, high: 900, label: "working normally", tone: "plain" },
];

function Listen() {
  return (
    <section id="listen" aria-labelledby="listen-title" className="scroll-mt-4 pt-24 sm:pt-32">
      <div className={cn(wrap, "pb-12")}>
        <Lead id="listen-title" title="A healthy agent hums.">
          Orbiq turns a run into sound you can see. A steady hum is good work; evenly spaced knocks mean it&apos;s stuck, and we stop it for you.
        </Lead>
      </div>
      <SignalSpectrogram
        events={EVENTS}
        seed="orbiq"
        rows={56}
        colors={{ background: "#0e1517", dot: "#2f7d73", bright: "#c9fff0", accent: "#ff9d6c", accentText: "#2b1206", paper: "#eaf3f1", paperText: "#0b0f11" }}
        label="Spectrogram of an agent run: a steady hum with one stretch of regular knocks. Sample data"
      />
    </section>
  );
}

const PLANS: Plan[] = [
  {
    id: "solo",
    name: "Solo",
    icon: <PenTool />,
    description: "For one person with too many tabs open.",
    price: { amount: { monthly: 0, yearly: 0 }, currency: "USD" },
    features: ["Three agents", "Approval on every step", "Two connected tools"],
    cta: { label: "Start free", href: "#ask" },
  },
  {
    id: "team",
    name: "Team",
    icon: <Layers />,
    badge: "Popular",
    description: "For teams that want help without surprises.",
    price: { amount: { monthly: 24, yearly: 19 }, currency: "USD" },
    features: ["Unlimited agents", "Approval rules by amount", "Every connection", "Loop detection", "A log you can search"],
    cta: { label: "Start a trial", href: "#ask" },
  },
  {
    id: "company",
    name: "Company",
    icon: <Building2 />,
    description: "For companies with their own rules to follow.",
    customPrice: "Let's talk",
    features: ["Everything in Team", "Your own approval chain", "Runs in your cloud", "A named person to call"],
    cta: { label: "Write to us", href: "mailto:hello@example.com" },
  },
];

export function OrbiqSite() {
  return (
    <div data-theme="dark" className={cn(THEME, "min-h-dvh overflow-x-clip bg-background font-sans text-foreground antialiased")}>
      <main>
        <Hero />
        <Ask />
        <Approve />
        <Connect />
        <Listen />
        <div id="pricing" className={cn(wrap, "scroll-mt-4 py-24 sm:py-32")}>
          <GlassTierPricing title="Pay for people, not for prompts." description="Per person, per month. Agents are included." plans={PLANS} featuredId="team" defaultBilling="yearly" />
        </div>
        <section aria-label="Questions" className="border-t border-border py-24 sm:py-32">
          <div className={wrap}>
            <FaqSection
              className="mx-auto"
              title="Before you ask"
              items={[
                { question: "Can an agent act without me?", answer: "Only on the steps you allow. Sending, paying and deleting ask first until you change the rule yourself." },
                { question: "What does it read?", answer: "Only the tools you plug in, with the same access you have. Unplug one and it can't read it any more." },
                { question: "What happens when it gets something wrong?", answer: "Stop the run, open the log and undo the step. The page that led to the mistake is linked right there." },
                { question: "Do you train on our data?", answer: "This is a template, so that answer is yours to write. Say it plainly and put it near the top." },
                { question: "Is Orbiq a real product?", answer: "No. The company, the people and the numbers are made up, and no model runs on this page." },
              ]}
            />
          </div>
        </section>
        <section aria-labelledby="start-title" className="border-t border-border py-28 text-center sm:py-40">
          <div className={wrap}>
            <h2 id="start-title" className={cn(heading, "mx-auto max-w-3xl")}>
              Give it something small. <em className="font-serif italic">See if it asks.</em>
            </h2>
            <a href="#ask" className={cn("mt-9 inline-flex min-h-12 items-center rounded-full bg-primary px-8 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-hover", focus)}>
              Try it again
            </a>
          </div>
        </section>
      </main>
      <DotScreenFooter
        wordmark="orbiq"
        brand={<PlaceholderLogo brand={brand} />}
        meta={
          <>
            © 2026 Orbiq (fictional)
            <br />
            <Link href="/templates" className="underline underline-offset-4">
              Built with hantui · More templates
            </Link>
          </>
        }
        palette={{ ground: "#0e1517", ink: "#d8efe9", warm: "#ff9d6c" }}
        columns={[
          { title: "Product", links: [{ label: "Ask", href: "#ask" }, { label: "Approve", href: "#approve" }, { label: "Connect", href: "#connect" }, { label: "Pricing", href: "#pricing" }] },
          { title: "Contact", links: [{ label: "hello@example.com", href: "mailto:hello@example.com" }, { label: "(555) 010-0142", href: "tel:5550100142" }] },
        ]}
      />
    </div>
  );
}
