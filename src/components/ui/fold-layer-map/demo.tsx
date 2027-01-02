"use client";

import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { FoldLayerMap, type FoldMarker } from "@/components/ui/fold-layer-map/fold-layer-map";

const PLACES: FoldMarker[] = [
  { id: "lighthouse", label: "The lighthouse", layer: 0, angle: 0, note: "Night one. You stopped halfway up the stairs, with the lamp still lit." },
  { id: "shut", label: "Shut for a week", layer: 1, angle: 80, note: "Face down on the radiator shelf. The letter inside could wait." },
  { id: "train", label: "On the late train", layer: 2, angle: 216, note: "You missed your stop and did not mind at all." },
  { id: "ferry", label: "The ferry song", layer: 3, angle: 36, note: "You copied four lines onto the back of a ticket." },
  { id: "margin", label: "In the margin", layer: 4, angle: 192, note: "One word in pencil: home. You have not rubbed it out." },
];

/** Fernwick, a reading diary, with five marked places in this month's book. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <FoldLayerMap markers={PLACES}>
        <div className="absolute right-3 bottom-3 left-3 rounded-xl bg-background p-5 text-foreground shadow-[0_18px_50px_rgb(40_10_50/0.22)] @2xl:right-auto @2xl:bottom-6 @2xl:left-6 @2xl:w-[22rem] @2xl:p-7">
          <PlaceholderLogo brand={getPlaceholderBrand("Fernwick")} className="text-sm" />
          <h3 className="mt-4 text-2xl leading-tight font-medium tracking-tight text-balance @2xl:mt-14 @2xl:text-3xl">
            Where you stopped.
            <br />
            Why you stayed.
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">A quiet record of the books on your nightstand.</p>
        </div>
      </FoldLayerMap>
    </div>
  );
}

/** Seven upright strips. Scroll, drag sideways or use the slider to make the picture whole. */
export function Strips() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <FoldLayerMap strips={{ count: 7, shift: 0.8 }} markers={PLACES.slice(0, 3)} seed={7} />
    </div>
  );
}

/** The other two forms: layers climbing a slope, and folds massed on one side. */
export function Slopes() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 lg:grid-cols-2">
      <FoldLayerMap
        form="slope"
        markers={[
          { id: "latch", label: "Door on the latch", layer: 3, angle: 30, note: "You marked the sentence and folded the corner." },
          { id: "weather", label: "The weather pages", layer: 1, angle: -60, note: "Two pages of fog. You may go back to them." },
        ]}
      />
      <FoldLayerMap form="cliff">
        <p className="absolute right-5 bottom-5 max-w-[11rem] rounded-xl bg-background p-4 text-sm leading-5 text-foreground shadow-[0_14px_40px_rgb(40_10_50/0.2)]">
          Twelve books this winter, and one you keep reopening.
        </p>
      </FoldLayerMap>
    </div>
  );
}
