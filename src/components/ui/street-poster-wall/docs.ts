import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { StreetPosterWall } from "@/components/ui/street-poster-wall/street-poster-wall";

export function Campaign() {
  return (
    <StreetPosterWall
      posters={[
        { id: "launch", label: "Launch night", content: <LaunchPoster />, background: "#2456c9" },
        { id: "lineup", label: "Line-up", content: <LineupPoster /> },
        { id: "tickets", label: "Tickets", content: <TicketPoster /> },
      ]}
    />
  );
}`,
  a11y: [
    "The city, the lamp and the passers-by are decorative and hidden from assistive technology. The posters are a list of buttons named after their label.",
    "Opening a poster moves focus into a dialog inside the frame, where the poster is drawn again with its text readable. Escape or a click closes it and focus returns to the panel.",
    "With editable on, every panel also has a 44 px file button, so dropping a file is never the only way. Refused files are announced politely.",
    "Under reduced motion nobody walks past, the layers stay still and the zoomed poster crossfades in without a camera move.",
  ],
  notes: [
    "Poster content is laid out on a fixed 480 × 640 px sheet and scaled to its panel, so write it in pixels for that size. On the wall it is inert.",
    "The zoomed view renders the same content a second time. A component that keeps its own state starts fresh there.",
    "Three to six panels. Sheets stay 3 : 4, so with five or six they get smaller, and with three the plain boards show at both ends.",
    "Without a time prop it is day on the light theme and night on the dark one, set by CSS alone.",
    "Narrow containers (under 640 px) show two panels and swipe along the wall, without parallax.",
    "Pasted images never leave the browser. The URL passed to onPosterChange is revoked when the image is replaced or the wall unmounts, so read the File if you need to keep it.",
  ],
};
