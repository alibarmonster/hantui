import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PlugConnect } from "@/components/ui/plug-connect/plug-connect";

<PlugConnect
  from={{ name: "Lumivo" }}
  to={{ name: "Corvane" }}
  onConnect={async () => {
    const res = await fetch("/api/integrations/corvane", { method: "POST" });
    if (!res.ok) throw new Error("Auth token expired");
  }}
  onDisconnect={() => fetch("/api/integrations/corvane", { method: "DELETE" })}
/>`,
  a11y: [
    "A single native button handles every state change (Connect, Connecting, Disconnect, Retry) without ever becoming disabled, so keyboard focus stays on the button across transitions.",
    "The button sets aria-busy while connecting or playing the automated plug-in travel, and exposes a full accessible name such as Connect Lumivo to Corvane.",
    "The isometric connector drawing is decorative (aria-hidden); pointer dragging is a progressive enhancement, never the only way to connect or disconnect.",
    "Current state is always written as real DOM text with 4.5:1+ contrast in light and dark themes and announced once per transition in a polite role=status live region.",
    "The plug grab area stays larger than 56 px even at 320 px width and uses touch-action: pan-y pinch-zoom with a vertical swipe deadzone so mobile page scrolling keeps working.",
    "Under prefers-reduced-motion, the plugs swap position immediately with a brief opacity fade, cable pulses and blinking stop, and all interactions keep working.",
  ],
  notes: [
    "Uses the isometric connector geometry from @/lib/iso-parts/connectors on @/lib/iso-line. Lit faces and strokes bind to theme-aware CSS custom properties, overridden when ink or body is passed.",
    "Pointer deltas are converted through svg.getScreenCTM() and projected onto connectorAxisVector so drag travel stays 1:1 with the plug axis at any rendered size.",
    "Within 28 SVG units of the socket the plug magnetically snaps with a 6-unit recoil and latch click. Pulling out while connected resists up to 50 SVG units before releasing; rejecting onConnect ejects the plug 40 SVG units with the thrown error message.",
    "Each populated cable (1 to 8 via pins) animates two 3D damped spring control points inside a single requestAnimationFrame loop that pauses offscreen or in hidden tabs and sleeps completely once springs and pulses finish.",
    "A monotonic attempt counter ignores any onConnect promise that settles after unmount, disconnect, external controlled state override, or a newer attempt.",
  ],
};
