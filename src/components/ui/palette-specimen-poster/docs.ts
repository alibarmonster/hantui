import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PaletteSpecimenPoster, SpecimenWall } from "@/components/ui/palette-specimen-poster/palette-specimen-poster";
import { specimenPalette, specimenPalettes } from "@/lib/specimen-palettes";

<PaletteSpecimenPoster palette={specimenPalette("reef")} index={3} loop={20} />

<SpecimenWall palettes={specimenPalettes} columns={4} format="rgb" />`,
  a11y: [
    "Each color row is a button named with its role and hex value, for example \"Copy primary, #4C56D6\". Copying is announced once in a polite status.",
    "The loop scrubber is a range input: arrow keys, Page keys, Home and End move it, and its value text is the time in the loop.",
    "Contrast chips give the ratio in numbers and the word AA or Low, so the result never depends on color alone. Row labels switch to black or white when the palette's text color would not reach 4.5:1.",
    "Hovering or focusing a row only changes the art, so nothing is lost without a pointer. The art is decorative.",
    "With reduced motion rows do not grow, colors change without a fade, the art holds a still frame and the scrubber still moves it.",
  ],
  notes: [
    "Art goes through the `art` render prop, which receives the palette, the scrubbed progress and the highlighted role. The default is Halftone Ribbon.",
    "The art is mounted only while its slot is on screen, including inside the sideways snap row on phones, and a SpecimenWall runs at most 12 at once, so WebGL contexts do not run out.",
    "Until the slider is moved the art plays on its own clock and the slider reads \"Playing\". Moving it holds that point; Play lets it run again. Pass `progress` to control it.",
    "Try it sets --background, --foreground, --card, --primary and --accent (with their foreground pairs) on `target`, with a 400 ms color cross-fade. Undo restores the exact inline values that were there.",
    "Clicking a row always copies hex, whichever format is written on it.",
  ],
};
