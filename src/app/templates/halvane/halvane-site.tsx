"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { galleryImages } from "@/components/site/gallery-images";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { InkBloomFooter } from "@/components/ui/ink-bloom-footer/ink-bloom-footer";
import { MisprintText } from "@/components/ui/misprint-text/misprint-text";
import { PageFlipBook } from "@/components/ui/page-flip-book/page-flip-book";
import { SpecimenWall } from "@/components/ui/palette-specimen-poster/palette-specimen-poster";
import { PosterStepRail } from "@/components/ui/poster-step-rail/poster-step-rail";
import { PrintedReceipt, type ReceiptOrder } from "@/components/ui/printed-receipt/printed-receipt";
import { QuantityStepper } from "@/components/ui/quantity-stepper/quantity-stepper";
import { RisoDotScreen } from "@/components/ui/riso-dot-screen/riso-dot-screen";
import { StreetPosterWall } from "@/components/ui/street-poster-wall/street-poster-wall";
import { specimenPalette } from "@/lib/specimen-palettes";
import { cn } from "@/lib/utils";
import { RAIL, STREET } from "./halvane-art";

/*
 * Halvane is a fictional studio. Everything on this page is a template built from hantui
 * components with invented work, artists and prices. The shop takes no payment.
 */

const brand = getPlaceholderBrand("Halvane");

/** Newsprint by day, a dark press room by night. Every component on the page follows these tokens. */
const THEME = cn(
  "[--background:#f4efe2] [--card:#f4efe2] [--popover:#f4efe2] [--surface:#e9e3d2] [--surface-2:#ddd5bf] [--muted:#e9e3d2] [--accent:#ddd5bf]",
  "[--foreground:#171412] [--card-foreground:#171412] [--accent-foreground:#171412] [--muted-foreground:#5b544a] [--border:#171412] [--input:#171412]",
  "[--primary:#c92a15] [--primary-foreground:#ffffff] [--primary-hover:#a51f0d] [--link:#c92a15] [--ring:#2b4fc7]",
  "dark:[--background:#14111c] dark:[--card:#1d1928] dark:[--popover:#1d1928] dark:[--surface:#1d1928] dark:[--surface-2:#2a2538] dark:[--muted:#1d1928] dark:[--accent:#2a2538]",
  "dark:[--foreground:#f4efe2] dark:[--card-foreground:#f4efe2] dark:[--accent-foreground:#f4efe2] dark:[--muted-foreground:#aaa3b4] dark:[--border:#f4efe2] dark:[--input:#f4efe2]",
  "dark:[--link:#ff8b73] dark:[--ring:#ffc56b]",
);

const wrap = "mx-auto w-full max-w-7xl px-4 sm:px-8";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const shout = "text-[clamp(2.75rem,8vw,6.5rem)] leading-[0.86] font-black tracking-[-0.05em] text-balance uppercase";

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-background">
      <nav aria-label="Main" className={cn(wrap, "flex min-h-16 items-center gap-6")}>
        <Link href="/templates/halvane" className={cn("rounded-sm", focus)}>
          <PlaceholderLogo brand={brand} className="text-xl" />
        </Link>
        <ul className="ml-auto hidden items-center gap-1 text-sm font-semibold md:flex">
          {["Work", "Inks", "Catalogue"].map((label) => (
            <li key={label}>
              <a href={`#${label.toLowerCase()}`} className={cn("inline-flex min-h-11 items-center rounded-sm px-3 underline-offset-4 hover:underline", focus)}>
                {label}
              </a>
            </li>
          ))}
        </ul>
        <a href="#shop" className={cn("ml-auto inline-flex min-h-11 items-center bg-foreground px-5 text-sm font-bold text-background transition-opacity hover:opacity-85 md:ml-0", focus)}>
          Shop prints
        </a>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <RisoDotScreen fade="none" pitch={9} seed={4} className="flex min-h-[min(46rem,86svh)] items-end border-b-2 border-border p-4 sm:p-8">
      <h1 className="sr-only">Halvane, a two-color print studio</h1>
      {/* A flat sheet, light in both themes, so the misprinted plates always land on paper. */}
      <div className="w-full max-w-3xl bg-[#f4efe2] p-6 text-[#171412] sm:p-10">
        <MisprintText text="We print loud things in two colors." seed="halvane" stickers={0.3} className="text-[clamp(2.75rem,8.5vw,6.25rem)] leading-[0.92] font-black tracking-[-0.05em]" />
        <p className="mt-6 max-w-md text-lg leading-snug">Posters, zines and small editions, pulled by hand from one tired press and a shelf of very good ink.</p>
        <div className="mt-7 flex flex-wrap gap-3 text-base font-bold">
          <a href="#shop" className={cn("inline-flex min-h-12 items-center bg-[#c92a15] px-6 text-white transition-colors hover:bg-[#a51f0d]", focus)}>
            Shop the edition
          </a>
          <a href="#work" className={cn("inline-flex min-h-12 items-center border-2 border-[#171412] px-6 transition-colors hover:bg-[#171412] hover:text-[#f4efe2]", focus)}>
            See the work
          </a>
        </div>
      </div>
    </RisoDotScreen>
  );
}

const CATALOGUE = ["paper-sun", "field-notes", "kite-weather", "lemon-grove", "salt-season", "sundial", "amber-loop", "glass-orchard", "small-planets", "northern-lines", "afterglow"].flatMap((slug) => galleryImages.filter((image) => image.src.includes(slug)));

const PRINTS = [
  { slug: "paper-sun", price: 4800, note: "A2 · three inks · edition of 80" },
  { slug: "lemon-grove", price: 4800, note: "A2 · three inks · edition of 80" },
  { slug: "salt-season", price: 3600, note: "A3 · two inks · edition of 120" },
  { slug: "sundial", price: 3600, note: "A3 · two inks · edition of 120" },
].flatMap((print) => galleryImages.filter((image) => image.src.includes(print.slug)).map((image) => ({ ...print, image })));

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function Shop() {
  const [cart, setCart] = useState<Record<string, number>>({ "paper-sun": 1 });
  const [order, setOrder] = useState<ReceiptOrder | null>(null);
  const [run, setRun] = useState(0);
  const items = PRINTS.filter((print) => (cart[print.slug] ?? 0) > 0);
  const subtotal = items.reduce((sum, print) => sum + print.price * cart[print.slug], 0);

  const checkout = () => {
    setOrder({
      number: `HV-${String(1042 + run)}`,
      date: "2026-12-04T15:20:00Z",
      items: items.map((print) => ({ id: print.slug, name: print.image.title, qty: cart[print.slug], price: print.price, note: print.note })),
      adjustments: [{ id: "tube", label: "Tube and stamps", amount: 600 }],
      payment: { type: "card", brand: "Sample card", lastFour: "0142" },
    });
    setRun((value) => value + 1);
  };

  return (
    <section id="shop" aria-labelledby="shop-title" className="scroll-mt-16 border-t-2 border-border py-20 sm:py-28">
      <div className={wrap}>
        <h2 id="shop-title" className={shout}>
          Take one home
        </h2>
        <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_20rem]">
          <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2">
            {PRINTS.map((print) => (
              <li key={print.slug}>
                <Image src={print.image.src} alt={print.image.alt} width={800} height={800} sizes="(min-width: 1024px) 26rem, (min-width: 640px) 45vw, 92vw" className="aspect-square w-full border-2 border-border object-cover" />
                <div className="mt-4 flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-2xl leading-none font-black tracking-[-0.03em]">{print.image.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">{print.note}</p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums">{money(print.price)}</p>
                  </div>
                  <QuantityStepper size="lg" max={9} label={`Copies of ${print.image.title}`} value={cart[print.slug] ?? 0} onValueChange={(value) => setCart((current) => ({ ...current, [print.slug]: value }))} />
                </div>
              </li>
            ))}
          </ul>
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="flex items-baseline justify-between border-b-2 border-border pb-3">
              <span className="font-bold">Your roll</span>
              <span className="font-mono text-xl font-semibold tabular-nums">{money(subtotal)}</span>
            </div>
            <button
              type="button"
              onClick={checkout}
              disabled={items.length === 0}
              className={cn("mt-4 min-h-12 w-full cursor-pointer bg-primary px-6 font-bold text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50", focus)}
            >
              {items.length === 0 ? "Pick a print first" : "Print my order"}
            </button>
            <p className="mt-3 text-sm text-muted-foreground">Sample shop. Nothing is charged or sent.</p>
            <div className="mt-8 flex min-h-40 justify-center">
              {order ? <PrintedReceipt merchant={{ name: "Halvane", address: ["Unit 4, Press Yard", "Vale Harbor"], phone: "(555) 010-0142" }} order={order} printKey={run} footer="Let it dry flat" /> : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HalvaneSite() {
  return (
    <div className={cn(THEME, "min-h-dvh overflow-x-clip bg-background font-sans text-foreground antialiased")}>
      <Header />
      <main>
        <Hero />
        <div id="work" className="scroll-mt-16">
          <PosterStepRail posters={RAIL} brand={null} title="Work for plant libraries, harbor swims and a radio hour" label="Selected posters" />
        </div>
        <section aria-labelledby="street-title" className="border-t-2 border-border py-20 sm:py-28">
          <div className={wrap}>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h2 id="street-title" className={shout}>
                Made to be
                <br />
                walked past
              </h2>
              <p className="max-w-xs text-lg leading-snug text-muted-foreground">Paste is cheap and walls are free. Pick a poster to step up close.</p>
            </div>
            <StreetPosterWall posters={STREET} seed="halvane" className="mt-12 rounded-none border-2 border-border" />
          </div>
        </section>
        <section id="inks" aria-labelledby="inks-title" className="scroll-mt-16 border-t-2 border-border pt-20 sm:pt-28">
          <div className={cn(wrap, "flex flex-wrap items-end justify-between gap-6 pb-12")}>
            <h2 id="inks-title" className={shout}>
              On the shelf
            </h2>
            <p className="max-w-xs text-lg leading-snug text-muted-foreground">Three ink sets we mix this season. Click a color to copy it.</p>
          </div>
          <SpecimenWall palettes={["poppy", "marigold", "inkwell"].map(specimenPalette)} />
        </section>
        <section id="catalogue" aria-labelledby="catalogue-title" className="scroll-mt-16 border-t-2 border-border py-20 sm:py-28">
          <div className={cn(wrap, "grid items-center gap-12 lg:grid-cols-[1fr_minmax(0,41rem)]")}>
            <div>
              <h2 id="catalogue-title" className={shout}>
                Turn the page
              </h2>
              <p className="mt-6 max-w-xs text-lg leading-snug text-muted-foreground">The winter catalogue. Drag a corner, or use the arrows.</p>
            </div>
            <PageFlipBook items={CATALOGUE} startSpread={1} ariaLabel="Winter catalogue" />
          </div>
        </section>
        <Shop />
      </main>
      <InkBloomFooter
        wordmark={<span className="font-sans font-black tracking-[-0.06em]">Halvane</span>}
        quote={null}
        paper="#f4efe2"
        inks={["#e2442b", "#2b4fc7", "#f2b934"]}
        note={
          <>
            © 2026 Halvane (fictional) ·{" "}
            <Link href="/templates" className="underline underline-offset-4">
              Built with hantui
            </Link>
          </>
        }
        columns={[
          { title: "Studio", links: [{ label: "Work", href: "#work" }, { label: "Inks", href: "#inks" }, { label: "Catalogue", href: "#catalogue" }] },
          { title: "Say hi", links: [{ label: "hello@example.com", href: "mailto:hello@example.com" }, { label: "(555) 010-0142", href: "tel:5550100142" }] },
        ]}
        className="border-t-2 border-border"
      />
    </div>
  );
}
