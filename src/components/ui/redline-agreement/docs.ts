import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { RedlineAgreement } from "@/components/ui/redline-agreement/redline-agreement";

<RedlineAgreement
  mode="review"
  title="Letting agreement"
  authors={[{ id: "lena", name: "Lena", side: "Corvane Bakery" }]}
  clauses={[
    {
      id: "rent",
      heading: "Rent",
      parts: [
        "The rent is paid ",
        { id: "rent-when", remove: "every quarter", insert: "every month", author: "lena" },
        ".",
      ],
    },
  ]}
  onResolve={(id, resolution) => save(id, resolution)}
  onSign={() => sendSignature()} // a promise shows "Signing"; a rejection leaves it unsigned
/>`,
  a11y: [
    "Struck and added words are del and ins elements that say \"removed\" and \"added\" to screen readers. All of it is real, selectable text.",
    "Each open change has two labelled buttons, Accept and Reject. They are in the tab order; focus opens the menu, Escape closes it, and after a keyboard decision focus moves to the next change or to Sign.",
    "The moving cursors are decorative and aria-hidden, and the scene is not announced. Only your own decisions and signing are.",
    "The demo has a pause button. Focusing a change, deciding or signing ends the scene at once.",
    "Under prefers-reduced-motion the finished marked-up document is shown with both cursors at rest, and words swap in place.",
  ],
  notes: [
    "In demo mode one clock of about nine seconds moves the cursors to measured word boxes, strikes the old words, types the new ones, brings in the note and then the agreement. It holds at the end and can be played again while nothing has been decided.",
    "Accepting keeps the new words as plain text and rejecting keeps the old ones. The remaining words glide to their new places on a spring while the dropped ones fade.",
    "A hidden copy of the marked-up text reserves the card height, so the footer never jumps while words are typed or removed.",
    "Give a change a state to control it from your data, and set signed to control the lock. Left out, the card keeps both itself.",
    "The ground is a fixed wine-to-cream gradient with fixed text colors, the same in light and dark themes. The clock stops offscreen, in hidden tabs and while a change menu is open.",
  ],
};
