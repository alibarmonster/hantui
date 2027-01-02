"use client";

import { useState } from "react";
import {
  RedlineAgreement,
  type RedlineAuthor,
  type RedlineClause,
  type RedlineResolution,
} from "@/components/ui/redline-agreement/redline-agreement";

const AUTHORS: readonly RedlineAuthor[] = [
  { id: "lena", name: "Lena", side: "Corvane Bakery", color: "#1b1320", avatar: "/studio/people/03-lena.webp" },
  { id: "felix", name: "Felix", side: "Landlord", color: "#a8174a", avatar: "/studio/people/08-felix.webp" },
];

/** The scene: a bakery and its landlord settle a letting agreement. */
export function Default() {
  return <RedlineAgreement authors={AUTHORS} />;
}

const HOUSE_RULES: readonly RedlineClause[] = [
  {
    id: "deposit",
    heading: "Deposit",
    parts: ["The deposit equals ", { id: "deposit", remove: "three months", insert: "two months", author: "lena" }, " of rent and is returned when the keys come back."],
  },
  {
    id: "sign",
    heading: "Shop sign",
    parts: ["One hanging sign is allowed", { id: "sign", insert: ", lit until ten in the evening", author: "lena" }, "."],
  },
  {
    id: "yard",
    heading: "The yard",
    parts: ["Deliveries use the yard ", { id: "yard", remove: "at any hour", insert: "between five and nine", author: "felix" }, ", and the gate stays shut after."],
  },
];

/** Review mode: nothing moves by itself. Accept or reject each change, then sign. */
export function Review() {
  const [decisions, setDecisions] = useState<Record<string, RedlineResolution>>({});
  const [signed, setSigned] = useState(false);
  const count = Object.keys(decisions).length;
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <RedlineAgreement
        mode="review"
        title="House rules"
        clauses={HOUSE_RULES}
        authors={AUTHORS}
        headline={["Read it.", "Decide on it.", "Sign it."]}
        message={{ author: "lena", text: "Hover a change, or tap it, to decide." }}
        signed={signed}
        onSign={() => setSigned(true)}
        onResolve={(id, resolution) => setDecisions((before) => ({ ...before, [id]: resolution }))}
      />
      <p className="text-sm text-muted-foreground">
        {count} of 3 decided{signed ? ", signed" : ""}.
      </p>
    </div>
  );
}
