import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CoinConnectSheet } from "@/components/ui/coin-connect-sheet/coin-connect-sheet";

<CoinConnectSheet
  groups={[
    { id: "bank", title: "Bank accounts", description: "Balances and payments", services: [{ id: "corvane", name: "Corvane Bank", mark: "C", color: "#1d6b57" }] },
  ]}
  steps={[{ title: "Choose where to look", text: "Sign in once. Passwords stay with the service." }]}
  onConnect={(groupId) => connect(groupId)}
>
  {({ connected, openSheet }) => (
    <button type="button" onClick={openSheet}>{connected ? "Connect another" : "Connect an account"}</button>
  )}
</CoinConnectSheet>`,
  a11y: [
    "A modal dialog with a focus trap, titled by the heading of the current step. Focus moves to that heading at every step, and back to your page's opener when the sheet closes.",
    "Back and Close are 44 px buttons in fixed corners. Escape and a tap outside close the sheet; while connecting, the first try asks whether to stop.",
    "The coins are decorative and aria-hidden. Every service name is in the row's accessible name, and connecting is announced.",
    "Dragging the coins only turns them. Nothing depends on it.",
    "Under prefers-reduced-motion the coins stand still in a fan, the steps crossfade and the sheet changes height at once.",
  ],
  notes: [
    "Coins are plain DOM with CSS 3D, at most 12, each with a rim of 20 slats. One requestAnimationFrame loop moves them and sleeps when they come to rest or leave the screen.",
    "Open it from state.openSheet() in the children render prop, or control it with open and onOpenChange. The sheet takes the data-theme of the area around the component.",
    "A rejected onConnect shows the error step. A result that arrives after the sheet was closed is ignored.",
    "Below 640 px it is a bottom sheet that can be pulled down by its handle; above, a centered dialog 420 px wide.",
  ],
};
