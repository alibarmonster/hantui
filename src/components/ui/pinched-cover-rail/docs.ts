import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PinchedCoverRail } from "@/components/ui/pinched-cover-rail/pinched-cover-rail";

<PinchedCoverRail
  items={[
    { id: "a", title: "Early Edge", caption: "A thin rim of sun.", meta: "960 × 540", tag: "WEBP", src: "/covers/a.webp" },
    { id: "b", title: "Flat Blue", caption: "Drawn in code.", render: (ctx, w, h) => { ctx.fillStyle = "#1e79b6"; ctx.fillRect(0, 0, w, h); } },
    { id: "c", title: "Quiet Air", caption: "Pale blue into blush.", src: "/covers/c.webp" },
  ]}
  primaryAction={{ label: "Save cover", onSelect: (item) => save(item.id) }}
  secondaryAction={{ label: "Make variations", onSelect: (item) => vary(item.id) }}
/>`,
  a11y: [
    "The rail is a carousel region. Every cover is a labeled slide (“2 of 6: Kiln Line”); only the middle one is exposed, the others are inert. The lens and the canvas are decorative.",
    "One button covers the middle slide: it opens the cover large, and the caption describes it. Left and right arrows, Home and End move the rail while it has focus; previous and next buttons do the same.",
    "The large view is a dialog. Escape or Close returns focus to the middle cover.",
    "Automatic movement stops on hover, keyboard focus, offscreen, in hidden tabs and with its pause button, and the caption is announced only when it is not moving by itself.",
    "Under prefers-reduced-motion there is no autoplay, no flare and no color split; covers change place at once and stay flat.",
  ],
  notes: [
    "One WebGL2 pass draws the covers from a texture array. Each pixel looks back through the lens, once per color channel in the bending zone, and reads a blurrier mip level toward the edge.",
    "The zone is 18% of the width on each side at rest and grows to 30% at speed. The middle cover grows on a spring once it lands, and the caption changes then.",
    "The labels on the landed cover, the caption and the buttons are real text. On the other covers the labels are painted into the picture so the lens can bend them.",
    "Without WebGL2, or when a picture cannot be read (another origin without CORS headers), the rail shows flat cards that stretch a little at the edges, behind a fade.",
    "Use 16:9 pictures. With one or two covers the rail does not loop. A drawing passed as render is painted again only when the cover's id or texts change, or the rail is resized.",
    "A mouse wheel over the rail moves it one cover per notch; when the rail loops, the page does not scroll while the pointer is on it.",
  ],
};
