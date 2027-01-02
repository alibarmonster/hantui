"use client";

import { SentenceChipHeadline, type SentenceChip, type SentenceStory } from "@/components/ui/sentence-chip-headline/sentence-chip-headline";

const EUROS: Intl.NumberFormatOptions = { style: "currency", currency: "EUR", maximumFractionDigits: 0 };

/** The headline on a warm stage: pick another person, thing or day and the amount follows. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-4xl bg-[radial-gradient(120%_90%_at_50%_0%,#fffaf3_35%,#ffe9d3_70%,#ffd3dc_100%)] px-4 py-14 text-center text-[#24101a] sm:px-10 sm:py-20">
      <p className="mb-5 font-mono text-[11px] tracking-[0.16em] uppercase">Nimbra energy helper</p>
      <SentenceChipHeadline as="h1" className="mx-auto max-w-[44rem]" />
      <p className="mx-auto mt-6 max-w-sm text-[15px] leading-relaxed text-pretty">
        Nobody meant to. Nimbra sees what stays on after hours and asks before it switches anything off.
      </p>
      <p className="mt-6 text-xs text-[#6d4f5b]">Sample data</p>
    </div>
  );
}

const ROWS: readonly { id: string; template: string; chips: Record<string, SentenceChip> }[] = [
  {
    id: "monitors",
    template: "{who} left {what} glowing all night {cost}",
    chips: {
      who: { value: "Priyam", kind: "person", ref: "priyam", detail: "Sits by the stairs. Leaves through the back door." },
      what: { value: "two screens", kind: "thing", ref: "screens", detail: "60 W for the pair, all night." },
      cost: { value: 4, kind: "amount", format: EUROS },
    },
  },
  {
    id: "urn",
    template: "Nobody told {what} that lunch was over {cost}",
    chips: {
      what: { value: "the tea urn", kind: "thing", ref: "urn", detail: "1.5 kW to keep ten liters hot." },
      cost: { value: 23, kind: "amount", format: EUROS },
    },
  },
  {
    id: "room",
    template: "{where} was heated for a meeting that moved {cost}",
    chips: {
      where: { value: "Room two", kind: "place", ref: "room-two", detail: "The corner room with the big window." },
      cost: { value: 58, kind: "amount", format: EUROS },
    },
  },
  {
    id: "again",
    template: "{who} forgot the porch light, twice {cost}",
    chips: {
      who: { value: "Priyam", kind: "person", ref: "priyam", detail: "Sits by the stairs. Leaves through the back door." },
      cost: { value: 2, kind: "amount", format: EUROS },
    },
  },
];

/** Rows with the amount at the right edge. Hover a name and it lights up in every row it appears in. */
export function Rows() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <h2 className="border-b border-current/15 pb-4 font-serif text-[clamp(2rem,7vw,3.25rem)] leading-tight tracking-[-0.022em]">It was not only the heater</h2>
      {ROWS.map((row) => (
        <SentenceChipHeadline key={row.id} size="line" template={row.template} chips={row.chips} />
      ))}
      <p className="mt-4 text-xs text-muted-foreground">Sample data for Nimbra, one week.</p>
    </div>
  );
}

const STORY_CHIPS: Record<string, SentenceChip> = {
  who: { value: "Ines", kind: "person", detail: "Opens the studio most mornings." },
  what: { value: "the dryer", kind: "thing", detail: "2.4 kW on the long program." },
  where: { value: "the back room", kind: "place", detail: "No window, so the door stays shut." },
  cost: { value: 12, kind: "amount", format: EUROS },
};

const STORIES: readonly SentenceStory[] = [
  {},
  { values: { who: "Bram", what: "the fan heater", where: "the loading bay", cost: 47 } },
  { template: "{where} kept {what} running for {who}, who was already home: {cost}.", values: { who: "Noor", what: "the dehumidifier", where: "The cellar", cost: 9 } },
];

/** Inside body text, with icons, telling a new story every few seconds until paused. */
export function Stories() {
  return (
    <div className="mx-auto w-full max-w-xl text-lg">
      <SentenceChipHeadline
        size="inline"
        template="Last night {who} left {what} on in {where}, and Nimbra put it at {cost}."
        chips={STORY_CHIPS}
        stories={STORIES}
      />
      <p className="mt-2 text-xs text-muted-foreground">Sample data</p>
    </div>
  );
}
