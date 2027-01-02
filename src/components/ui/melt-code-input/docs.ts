import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { MeltCodeInput } from "@/components/ui/melt-code-input/melt-code-input";

// Resolve to true to accept the code, or to false to reject it.
<MeltCodeInput
  onComplete={async (code) => {
    const response = await fetch("/api/verify", { method: "POST", body: code });
    return response.ok;
  }}
  help={{ idle: "We texted six digits to 555-0142.", verified: "The door is open." }}
  resend={{ after: 30, onResend: sendNewCode }}
/>

// Or drive the state yourself.
const [state, setState] = useState<MeltCodeState>("idle");
<MeltCodeInput value={code} onValueChange={setCode} state={state} onStateChange={setState} />`,
  a11y: [
    "One labelled text input covers the drawn boxes, with inputmode numeric and autocomplete one-time-code, so screen readers meet a single field and phones can fill the code in.",
    "Arrows, Home and End move between digits: the digit under the caret is selected, so typing replaces it and Backspace removes it. The box with the caret has a focus ring.",
    "The line under the boxes is linked with aria-describedby and announced politely when it changes, including the error and the accepted state. The input is marked invalid on error and busy while checking.",
    "The Paste button asks for the clipboard only when pressed. If that is refused, the line says how to paste by hand.",
    "The ink is decorative and aria-hidden. Digits on it are drawn in the background color through a clip of the same path, so they keep their contrast in both themes.",
    "Under prefers-reduced-motion boxes fill at once, nothing shakes or bumps, and a wrong code is shown by the text and a red outline.",
  ],
  notes: [
    "One SVG path from lib/melt follows a spring per box and join. The animation loop runs only while something moves, and the checking bump stops while the field is off screen.",
    "A wrong code turns into beads, shakes, shrinks away from right to left and empties the field. Typing during that starts a new code at once.",
    "Letters are rejected. Pasted text such as \"274 916\" or \"274-916\" keeps its digits only.",
    "onComplete runs when the last box is filled. An answer that arrives after the code has changed, or after the field is gone, is dropped. A rejected promise counts as a wrong code.",
    "A string help sets the line shown while waiting; pass an object to also set the checking and accepted lines.",
    "The input is read only while checking and after the code is accepted. To start again, set value and state yourself or give the component a new key.",
  ],
};
