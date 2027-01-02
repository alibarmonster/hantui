import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DotBirdSignIn } from "@/components/ui/dot-bird-sign-in/dot-bird-sign-in";

<DotBirdSignIn
  title="Come in,"
  emphasis="it is windy out."
  brand={<span>Lumivo</span>}
  onSubmit={async ({ email, password, remember }) => {
    await signIn({ email, password, remember });
  }}
/>`,
  a11y: [
    "The sign-in form comes first in DOM and tab order, even though the sky panel sits on the left on wide screens and above on narrow screens.",
    "Every input has a real label, correct autocomplete attributes (email and current-password), and allows pasting.",
    "Validation and external errors are linked to their field with aria-describedby and aria-invalid, announced via role=\"alert\", and move focus to the offending input.",
    "The dot-grid canvas, corner brackets and numbered tracking tags are decorative and aria-hidden. The form works immediately before the canvas paints.",
    "All controls meet 44 px minimum touch targets and maintain at least 4.5:1 text contrast on both the sky and card surfaces.",
    "Under prefers-reduced-motion the bird renders as a calm still frame and state changes appear only in the form.",
  ],
  notes: [
    "Built on src/lib/flight.ts (24-step articulated bird pose and stripe mask) and src/lib/dot-grid/ (square dots of 3 to 8 px, at most about 6,000 drawn, stepped at 20 fps) driven by one runCanvasLoop that pauses offscreen and in hidden tabs.",
    "The bird is our own drawing: nine key wing poses blended into a 24-step beat that takes about four seconds, printed as a one-dot outline filled with broad diagonal stripes. Thin corner marks and three numbered tags follow its beak, wing tip and tail.",
    "The clouds are seeded noise on the same grid, kept clear of the brand and headline and thinned on large screens so no more than about 6,000 dots are drawn.",
    "The bird reacts to the form: focusing Email turns its head toward the card, focusing Password turns its head away, revealing the password makes it peek, pending speeds up the wing beat, error scatters the dots and reassembles them, and success sends the bird flying out over the card.",
    "Clicking the bird launches an expanding pulse ring that briefly breaks the bird into dots before snapping back.",
    "The component never stores, caches or sends credentials anywhere; it only calls onSubmit({ email, password, remember }). Pass children to replace the built-in form completely.",
    "Below 52rem wide the sky collapses into a 220 px band above the form card.",
  ],
};
