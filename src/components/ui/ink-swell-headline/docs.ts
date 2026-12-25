import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { useRef } from "react";
import {
  InkSwellHeadline,
  type InkSwellHeadlineHandle,
} from "@/components/ui/ink-swell-headline/ink-swell-headline";

export function Example() {
  const ref = useRef<InkSwellHeadlineHandle>(null);

  return (
    <InkSwellHeadline
      ref={ref}
      as="h1"
      glow="#d2f24b"
      className="font-serif text-6xl"
    >
      {"Many hands.\\nOne table.\\nRoom for\\nyou"}
    </InkSwellHeadline>
  );
}`,
  a11y: [
    "A single visually hidden copy provides the accessible name; all split, glow, and sizing layers are aria-hidden so screen readers never read letter by letter.",
    "The `as` prop renders the semantic tag your document outline needs (`h1`–`h4`, `p`, `div`, or `span`).",
    "The final dried headline is real, selectable DOM text with no SVG filter left attached.",
    "Under prefers-reduced-motion, the headline renders in its final crisp state immediately with a short fade, and stays readable even if scripts are delayed or view triggers never fire.",
  ],
  notes: [
    "Four overlapping layers share the exact bounding box reserved by a hidden copy rendered at the final heavy weight, so layout never shifts during or after the wave.",
    "The SVG blur-plus-threshold filters stay static per font size and are only attached during the swell wave or a hover pulse. One rAF loop moves CSS masks across all lines together.",
    "Variable fonts with a `wght` axis animate from a lighter start weight to a heavier final weight; fixed fonts fall back to a subtle rounded ink-gain text shadow with no filter left on the settled state.",
    "Unique SVG filter IDs come from `useId()`, and the filter region is capped to the measured text box plus glow padding.",
  ],
};
