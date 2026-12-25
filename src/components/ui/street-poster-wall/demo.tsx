"use client";

import { useState } from "react";
import { StreetPosterWall } from "@/components/ui/street-poster-wall/street-poster-wall";

export function Default() {
  return <StreetPosterWall />;
}

export function PasteYourOwn() {
  const [last, setLast] = useState("Drop an image on a panel, or use its picture button.");
  return (
    <div className="w-full space-y-3">
      <StreetPosterWall editable onPosterChange={(id, file) => setLast(`${file.name} is up on the “${id}” panel.`)} />
      <p className="text-center text-sm text-muted-foreground">{last}</p>
    </div>
  );
}

export function AfterDark() {
  return <StreetPosterWall time="night" traffic={0.8} seed="late" />;
}
