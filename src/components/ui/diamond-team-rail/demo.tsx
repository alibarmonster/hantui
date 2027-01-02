"use client";

import { useState } from "react";
import { DiamondTeamRail, type DiamondTeamPerson } from "@/components/ui/diamond-team-rail/diamond-team-rail";

const person = (id: string, name: string, role: string, ask: string): DiamondTeamPerson => ({
  id,
  name,
  role,
  ask,
  src: `/studio/team/${id}-face.webp`,
  cutout: `/studio/team/${id}.webp`,
});

const TEAM = [
  person("mara", "Mara Lindqvist", "Co-founder, product", "Ask Mara why the doors are green."),
  person("idris", "Idris Okoye", "Co-founder, platform", "Ask Idris how the queue stays short."),
  person("noor", "Noor Haddad", "Research", "Ask Noor what people said last week."),
  person("teo", "Teo Marsh", "Customer help", "Ask Teo where to start on Monday."),
  person("priya", "Priya Raman", "Engineering lead", "Ask Priya what ships on Thursday."),
  person("kenji", "Kenji Sato", "Data and privacy", "Ask Kenji what the numbers leave out."),
];

/** Lumivo's six, taking turns until you pick someone. */
export function Default() {
  return <DiamondTeamRail people={TEAM} className="mx-auto max-w-5xl" />;
}

/** The parent holds the choice and hears who was written to. The people wait to be picked. */
export function Controlled() {
  const [activeId, setActiveId] = useState("noor");
  const [written, setWritten] = useState("");
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
      <DiamondTeamRail
        people={TEAM.slice(0, 4)}
        activeId={activeId}
        onActiveChange={setActiveId}
        onWrite={setWritten}
        autoplay={false}
        fringe={false}
        title="Four desks, no ticket numbers."
        description="Lumivo support is answered by the people who build it."
      />
      <p role="status" className="text-muted-foreground min-h-5 text-sm">
        {written ? `A note to ${TEAM.find((member) => member.id === written)?.name ?? written} would open here.` : ""}
      </p>
    </div>
  );
}
