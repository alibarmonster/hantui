export type ChangeType = "Added" | "Changed" | "Fixed";

export interface Release {
  version: string;
  /** ISO date of the release. Leave it out while the release is in progress. */
  date?: string;
  title: string;
  summary: string;
  changes: { type: ChangeType; items: string[] }[];
}

/**
 * Release notes, newest first. Each release's component list comes from the catalog
 * (`version` on each entry), so only the prose lives here.
 */
export const releases: Release[] = [
  {
    version: "0.6.0",
    title: "Ink, dots and small stories",
    summary:
      "40 components for existing categories. Among them are a calendar and three more controls whose shapes melt together, dotted animals and planets that load your work, a folded-paper solid that turns into a hare or a boat, painted meadows, a fish that joins your call, and heroes made of moths, flowers, harbors and torn paper.",
    changes: [
      {
        type: "Added",
        items: [
          "Call Agent Stage: an AI note taker swims between the video tiles and shows what it is doing by how it moves.",
          "Storybook Sections: five painted landing-page blocks, from split cards to a footer a little plane flies across.",
          "Fold Layer Map: torn paper layers breathe around a flower with your places pinned on them.",
          "Pinched Cover Rail: covers pass flat through the middle and flare into split color at both edges.",
          "Scanline Harbor Hero: follow one container through a port drawn entirely in horizontal lines.",
          "Mosaic Bloom Hero: a flower of countable marks that grows with your answers, one petal per theme.",
          "Ghost Flight Panel: a flight that explains itself, one dotted wing beat at a time.",
          "Grain Meadow Hero: a painted landscape, tumbling headline tiles and your product standing in the field.",
          "Outlier Strand Chart: spot the one account, member or series that is drifting from the rest.",
          "Night Lamp Row: see every agent at a glance as a lit or dark desk.",
          "Facet Morph: one sheet of folded paper that can be a hare, a whale, a boat or a crane.",
          "Coin Connect Sheet: connect accounts while coins spin, then watch them gather into one badge.",
          "Agent Deck Paywall: a swipeable fan of agent cards above a clear trial offer.",
          "Melt Type Toolbar: names and panels grow out of a toolbar as one shape and slide along it.",
          "Melt Price Range: two drop handles on a thread that melt into one pill, over a histogram.",
          "Melt Code Input: code boxes that melt together, shake apart when wrong and pull into a verified pill.",
          "Redline Agreement: watch two sides settle a contract, or settle it yourself.",
          "Sourced Answer Cards: an answer that shows where it came from, one step at a time.",
          "Sinking Wordmark Footer: a giant wordmark that rises out of hills, fog or the dark.",
          "Stepped Mask Frame: cut pictures into soft pixel signs that morph, open and crumble.",
          "Dot Bird Sign-in: a sign-in page with a dotted dove that reacts to the form.",
          "Hotspot Specimen Hero: a giant dotted moth with lenses that show exactly what you want seen.",
          "Melt Calendar: picked days join into one liquid shape and tear apart again when you remove one.",
          "Prism Dot Cards: grey dotted drawings that break into color where you point.",
          "Dot Capacity Plans: every plan shows its limit as dots, and one slider picks the plan for you.",
          "Dot Critter Loaders: twelve dotted animals act out your tasks and finish them when your promise does.",
          "Dot Space Loaders: six dotted space scenes fill with your progress and play an ending at 100%.",
          "Keycap CTA: type and the keys go down, or swing a lamp over the one key that matters.",
          "Voxel Garden Layers: a diagram that grows, where every flower can show what it stands on.",
          "Cross Stitch Field: landscapes, meters, charts and words embroidered in one small stitch.",
          "Pixel Flow Gradient: five looping gradients made of pixel steps, with drops that open, stretch and dissolve.",
          "Diamond Team Rail: pick a name and that person steps out of a diamond, ready for your question.",
          "Comb Fringe Edge: hundreds of thin broken lines hang into a section and hum as a slow wave passes through.",
          "Dither Mode Plate: one drawing, many presses, behind a color plate you can copy from.",
          "Iso Pulse Blocks: isometric blocks that rise in turn and wait for your yes, and a wire cube fed by the tools around it.",
          "Swatch Drawer Board: color cards that open into tints, with a hopping little resident.",
          "Pixel Trail Swipe: swipe to confirm with a trail of bright pixels that turns into a black stamp.",
          "Dot Pictograms: twelve dotted pictures that move, show live text and time, and turn into each other.",
          "Dollar Split Pricing: see a fee as ten strips and try it with your own number.",
          "Sentence Chip Headline: a sentence you can change, with color blocks that resize on a spring as the words flow along.",
        ],
      },
      {
        type: "Changed",
        items: [
          "The site has a new look built on a deep green and its pink afterimage, with a redrawn mark.",
          "The components page is now a search screen with filters, a grid and a list, and an address you can share for every search.",
          "Search understands synonyms and typos, and the command palette runs the highlighted component next to the list.",
          "Galleries, Lanyard Badge, Glow Orb, Voice Orb, Card Wallet, Tilt Card, Flip Card and Burst Pack Opening react to light like real objects.",
          "Pages load faster on phones: demos, long code and other pages load when you need them.",
        ],
      },
      {
        type: "Fixed",
        items: [
          "HTML in Canvas components draw again in Chrome 155 and later, where they had turned solid black.",
          "Seven components keep their text readable when your theme's primary color is light.",
        ],
      },
    ],
  },
  {
    version: "0.5.0",
    date: "2026-12-27",
    title: "Pockets, posters and small creatures",
    summary:
      "48 components for existing categories. Among them are pocket cards with eyes, halftone flowers, paper creatures that swap parts, twelve shader posters, line-drawn plugs and circuit boards that move, a crayon garden to sign in from, engraved heroes that draw themselves, a stacked landing page and a kit of app sidebars.",
    changes: [
      {
        type: "Added",
        items: [
          "Three website templates: Fernwick, a bridge builder's notebook; Halvane, a loud print shop; and Orbiq, a dark launch page for an agent platform.",
          "Engraved Hero: an ink engraving that draws itself around your headline, with a single blue accent.",
          "Exploded Layers: a product drawing that comes apart, layer by layer.",
          "Plug Connect: connect two services by actually plugging them together.",
          "Cable Spool Scroll: scroll, and a spool pays out a cable that links every stop down the page.",
          "Garden Sign-in: one button to sign in, with a crayon garden to play with while you decide.",
          "Stack Swap Figure: swap the head, middle or base of a little paper creature and it stays one creature.",
          "Cutout Agent Run: a torn-paper card where you approve or deny an agent, then pause its run or hold the picture to rein it in.",
          "Video Time Block: a clip that grows into a solid block of time you can scrub, turn and search.",
          "Arrow Flock Field: thousands of arrowheads flying as one twisting ribbon that parts for the pointer and streams into cards.",
          "Dithered Object: 3D machine parts printed as square dots that turn, come apart and wear.",
          "Guideline Board: a brand guide that sets itself up like a stage, from one brand object.",
          "Glass Arc Hero: glass domes that rise and breathe, copied live into a word-sized pill in the headline.",
          "Facade Light Hero: move the sun and every shadow on a flat vector building moves with it.",
          "Coin Drop Bank: every deposit drops a coin into a piggy bank that fills toward your goal.",
          "Answer Beam: a person asks, a beam of pages is scanned and only the ones that matter light up.",
          "Text Ring Tunnel: statements drop into a tunnel and come back as rings of answers that never agree.",
          "Dither Year Landscape: read a year of numbers as dry, rainy and green hills.",
          "Signal Spectrogram: see a sound, with faults boxed and labeled as they scroll in.",
          "Contour Well: torn color bands that wrap around your button and squeeze toward the pointer.",
          "Contour Logo Reveal: a logo with contour lines that grow out around it behind a pixel edge.",
          "Banner Shuffle Stack: wide banners that flip through themselves and hold when you hover.",
          "Palette Specimen Poster: a color palette you can copy from or try on your page.",
          "Texture Tile Cards: five cards whose textures rise, gather, bend, break and make way under the pointer.",
          "Needle Vortex Field: a field of needles that combs itself around your pointer.",
          "Halftone Ribbon: a waving ribbon of dots, banded or braided, that lifts under your pointer.",
          "Riso Dot Screen: a soft looping gradient made entirely of dots, with a scrubbable loop.",
          "Light Scene Gradient: eight grainy scenes of light, from a sunrise on a planet's edge to aurora and silk.",
          "Section Stack Page: a landing-page shell of round-shouldered color sheets that slide over each other, with a folder that peeks, naps and ends up inside the wordmark.",
          "Street Poster Wall: your campaign on a hoarding in a small illustrated street, by day, dusk or night, with passers-by and a camera that moves in on a poster.",
          "App Sidebar Kit: a header, rail, search, tabs, trees and nine small data blocks that snap into app sidebars, with ten complete examples.",
          "Protocol Poster Set: twelve tall posters that each perform one blockchain idea as a short loop.",
          "Postage Window Hero: a hero around a postage stamp whose picture is a window with depth, which a click postmarks.",
          "Cutout Boil Icons and Material Mascot: paper-cut icons that tremble at eight frames a second, and an assistant creature in jelly, LED matrix or sticker foil.",
          "Dot Sphere Status, Particle Lens Card and Skeleton Confirm Card: three ways to show what an agent is doing.",
          "Halftone Bloom and Fluted Gradient: a turning flower printed in one ink, and a drifting gradient behind ribbed glass.",
          "Peek Pocket Cards and Lanyard Badge: pocket cards with eyes that follow you, and an event badge that swings on its strap.",
          "Poster Step Rail, Moodboard Burst and Cell Map Poster: a stepping rail of posters, a mood as a draggable constellation, and an editorial cell map with a crosshair.",
          "Petal Shutter Portrait, Compass Arrow Grid, Waveform Footnote Card and Ink Swell Headline: a portrait behind a petal shutter, a field of compasses, a quote cut from its recording, and a headline that floods with ink.",
          "Shared helpers: a screen-locked halftone shader chunk, eyes that follow the pointer and blink on a seeded schedule, dot sphere projection, and a tiling paper grain.",
        ],
      },
      {
        type: "Fixed",
        items: [
          "Glass Tier Pricing now looks like glass, with clear panes, lit edges and color that blurs where it passes behind, and it is readable in dark mode.",
        ],
      },
    ],
  },
  {
    version: "0.4.0",
    date: "2026-12-25",
    title: "Studio pieces and glyph art",
    summary:
      "31 components: a new category of portfolio heroes, hanging cards, crumpling paper, feature cards and images redrawn as glyphs and dithered pixels on a shared glyph engine, plus merging filter chips, a misprinted paragraph, a feature tab stage, holographic tickets, a coin parade, ink and halftone footers, pricing sections, invite pieces, a date and time picker, a voice recorder, and pixel-art and line-art scenes.",
    changes: [
      {
        type: "Added",
        items: [
          "Studio Pieces & Glyph Art, a new category built on a shared glyph engine: per-cell image sampling, glyph sprite atlases, Bayer dithering, named palettes and one canvas loop that pauses offscreen and holds still under reduced motion.",
          "Glyph Map Card: an image redrawn as a living glyph map that scrambles under the pointer, with a serif title, watchers and an expanded view.",
          "ASCII Shark Sea: five kinds of shark seen from above, drawn as shaded blocks and glyphs, hunting fish schools that scatter, mill into bait balls and regroup while wakes light the water; click to drop bait.",
          "Palette Dither Field: layered waves Bayer-dithered to any 2–8 color palette, with pointer ripples and dithered palette crossfades.",
          "Clothesline Cards: profile cards swaying on a string that you can brush, pull and flip, with a holographic shimmer.",
          "Pixel Bloom Select: a select whose options bloom out of dithered pixels in each option's palette and fall away when it closes.",
          "Pane Stack Portfolio: project panes receding in a diagonal row, with filters, an index grid and a detail view the front pane morphs into.",
          "Retro Desktop Hero: a tiny retro desktop with draggable pixel icons, windows you can move, minimize and maximize, a hello window and a taskbar.",
          "Flow Line Chat Card and Multiplayer Canvas Card: a pair of animated feature cards for a chat and a collaboration product, sharing a FlowLines background of flowing, pointer-bending lines.",
          "Crumple Notes: paper notes that crumple into WebGL paper balls and unfold again, keeping faint creases.",
          "Merge Filter Chips: filter chips that melt into a results pill through a gooey neck and pinch back out, while the count rolls.",
          "Misprint Text: a paragraph that prints like a misregistered press, with shattering words, peeling stickers, plate offsets and band tears, then reprints on demand.",
          "Dot Burst Feature Tabs: an autoplaying feature list beside a color stage where dot clusters burst and regrow and a product card blurs from one feature to the next.",
          "Foil Ticket Reel: holographic event tickets that shuffle through a reel on a grainy grid; tilt them and tear off the stub to get stamped in.",
          "Coin Crew Hero: a hero card with a parade of coin characters that blink, follow your pointer, flip when poked and tumble when flung.",
          "Ink Bloom Footer: a footer on warm paper where dragging drops watercolor ink that blooms, mixes and dries behind a giant wordmark.",
          "Burst Pack Opening: a foil card pack you tear open in a burst of pixel rays, cards and confetti.",
          "Pixel Build Progress: pixel workers build a brick wall across a pill-shaped window as progress fills, on shared pixel sprite sheets.",
          "Layered Plan Card, Glass Tier Pricing and Blueprint Plan Duo: three pricing sections, a plan card on a colored base, frosted tiers with a gliding spotlight and two plans in a mono blueprint style, sharing pricing helpers and a billing toggle.",
          "Notch DateTime Picker: two dark pills joined by a stem to a popover that morphs between a calendar and time slots.",
          "Line Art Street and Ink Walker Card: a line-art street that runs from day to night and reacts to the pointer, and a card where one ink figure walks across a strip of paper, on a shared line-art toolkit.",
          "Dot Screen Footer: a footer whose giant wordmark is a halftone screen that parts around the pointer.",
          "Stretch Pill Slider: a dark pill stretches across the track as you drag and carries its own rolling label.",
          "Voice Note Pill: a mic button that grows into a recorder with a live waveform, review, playback and send.",
          "Invite Code Reveal and Pass Invite Hero: a ready pill that morphs into an invite code with a copy button, and a hero where a holographic pass floats in, spins and reveals a code.",
          "Step Demo Showcase: a step list that drives small live product scenes in a square card beside it.",
          "Trip Card Rolodex: a stack of trip cards that rolls one expanded card between collapsed one-line rows.",
          "Dark mode for the site: a Light, Dark and System switch in the header, applied before the first paint so pages never flash the wrong theme. Every component up to #228 was checked in dark.",
          "Theme tokens --success-foreground, for text on solid success fills, plus --link and --destructive-text for terracotta and red text. Installed components map the last two with a fallback to --primary and --destructive, so your theme looks the same unless you set them.",
          "A seed prop on Particle Field, Shimmering Dots, ASCII Aquarium Background and ASCII Shark Sea: the same seed and size give the same opening scene on every load, and the reduced-motion still frame matches.",
          "Component pages preview a demo in the other theme or open it alone in a new tab, icon-only controls on the site have tooltips, and docs pages get a section select where the table of contents doesn't fit.",
        ],
      },
      {
        type: "Changed",
        items: [
          "The project is now hantui (formerly alibar/ui), at hantui.alibar.xyz.",
          "Install components by name with the @hantui namespace, after adding the hantui registry to components.json once. Full registry URLs still work.",
          "The site takes on the hantui look: warm stone neutrals, terracotta actions, Source Sans 3, Playfair Display and Fira Code.",
          "Accent colors in components follow your theme's primary color instead of a fixed blue.",
          "ASCII Koi Pond is redrawn from above with shaded, patterned bodies, translucent fins, soft edges and wakes that light the water. Its props are unchanged.",
          "ASCII Aquarium Background lights its creatures from the top left, leaves glowing wakes behind them and has fish dart away from the cursor.",
          "Dither Wildlife now draws its horses, flock and grove as shaded, dithered ASCII with dust and trails; look=\"dither\" keeps the pixel look.",
          "The New badge moves to 0.4.0 components; components from 0.3.0 no longer show it.",
          "Search opens instantly, groups results into Components, Categories and Docs, and shows each component's category.",
          "Sparkle and robot icons give way to ones that say what they mean, in Wallet Agent Chat, Staking Card, Market Card, Banner Stack and the demos.",
          "Code blocks have a dark theme in dark mode and line numbers; docs prose is 16px with a 72-character measure; site controls get 44px touch targets on touch screens.",
        ],
      },
      {
        type: "Fixed",
        items: [
          "Canvases that draw with theme colors (Dot Grid, Particle Field, Shimmering Dots, Dotted Globe, Ring Reel, Formation Gallery, Dissolve Transition, Dot Burst Feature Tabs and the ASCII scenes) repaint when the theme switches instead of keeping the old colors.",
          "Text that fell short of 4.5:1 in dark or light now passes: success states and Swipeable List Row actions, small terracotta and red text in 24 components, the Center Pill Nav button, Tumbling Tags tones, Market Leaderboard ranks, the ember Glyph Map Card, the Living Book demo, the demo state switcher, Candlestick Chart and Staking Card tabs, Agent Progress Steps, Foil Ticket Reel's serial, Retro Desktop Hero, Crumple Notes and the site chrome.",
          "Stacked Cards and Swipe Card Stack demos use theme tokens instead of hardcoded white cards.",
          "Scroll-Aware Nav, Ticker Header and Island Nav no longer change height as the page scrolls, which made them flicker just past their threshold and made the scroll position jump.",
          "Retro Desktop Hero: dropped icons and windows land where they were let go instead of flashing back first, and an icon dropped on another slides back.",
          "Reduced motion: Voice Orb, ASCII Aquarium Background, Flow Line Chat Card and Multiplayer Canvas Card hold still, and Shimmering Dots' still frame keeps a few dots lit.",
          "Dual Logo Marquee, Testimonial Wall, Live Price Ticker and Foil Card Drift pause offscreen, and Voice Orb and Dot Burst Feature Tabs no longer tick a second loop offscreen.",
          "Visible focus rings on Sliding Tabs, Foil Ticket Reel's stub and Token Amount Input; covered Retro Desktop icons leave the tab order.",
          "On phones, Token Amount Input's figure stays readable, Coin Crew Hero wraps its copy before the coins, and Floating Screen's demo shows the phone.",
          "Position lines, pagination dots, ruler ticks, contact shadows and selection boxes in six components animate with transforms instead of layout properties.",
          "Links and buttons in 11 navbars, small icon buttons in 20 components and 36px buttons in 12 more components now catch clicks at 40px without changing how they look.",
          "Search closes reliably and returns focus to its button; demos no longer invent component counts or a release.",
        ],
      },
    ],
  },
  {
    version: "0.3.0",
    date: "2026-11-07",
    title: "3D galleries, physical surfaces, prediction markets, billing, HTML in Canvas and navbars",
    summary:
      "Sixty-one components, most in six new categories, built on a shared WebGL2 gallery engine, simulated market and billing data, and an adapter for the experimental HTML-in-Canvas API.",
    changes: [
      {
        type: "Added",
        items: [
          "Five categories: 3D Galleries & Carousels, Physical Surfaces & Navigation, Prediction Markets, Usage, Billing & Agent Commerce, and HTML in Canvas, each with its own sidebar group.",
          "A shared gallery engine: a WebGL2 renderer for textured cards (rounded corners, soft shadows, edge fades and floor reflections in one instanced draw), one input hook for drag, wheel, keyboard and autoplay, and a hidden DOM list that keeps every gallery keyboard and screen-reader operable.",
          "24 original generated placeholder images for gallery demos.",
          "Prediction market foundations (integer basis-point and cent math, formatting, a hydration-safe clock) and two demo pages built from the ten market components: a full market page at /demos/prediction-market and a filterable feed at /demos/prediction-feed. All market data is simulated.",
          "Usage and billing components built on integer minor-unit money (USD and IDR) and integer credits: Spend Meter, Credit Trend, Credit Breakdown, Printed Receipt and Wallet Agent Chat. Totals roll instead of swapping, every category color has a label, and the wallet agent is scripted and never signs anything without an explicit approve click.",
          "HTML in Canvas: ten components that draw live DOM through the experimental WICG API (Ripple Form, Dissolve Transition, CRT Terminal, Disintegrate Delete, Magnifier Lens, Cloth Banner, Peel Card, Liquid Glass Overlay, Floating Screen and Living Book), all through one adapter that keeps clicks, focus and selection on the drawn pixels, each with a CSS fallback for every other browser, and a demo page at /demos/html-in-canvas.",
          "ASCII Koi Pond in Shaders & Backgrounds: glyph-cell koi that swim, leave wakes, come to look at the cursor and race for food you drop.",
          "Shelf Gallery, Foil Card Drift, Icon Headline, Pixel Mosaic and Tumbling Tags: covers on floating shelves, foil cards drifting in 3D, a headline with inline app icons, a living pixel band and a pile of tumbling product blocks.",
          "Pixel Landscape: a dot-mosaic mountain range the pointer relights like a moving sun.",
          "Dither Wildlife: galloping horses, a wheeling flock or a swaying grove, drawn in dithered gray pixels.",
          "Navbars & Headers: sixteen site headers (Island Nav, Float Bar, Split Islands, Duo Panel Menu, Catalog Menu, Ticker Header, Center Pill Nav, Morphing Dropdown Nav, Scroll-Aware Nav, Sheet Nav, Notch Nav, Gooey Nav, Liquid Tab Nav, Overlay Menu Nav, Takeover Nav and Gather Nav) sharing menu, scroll and mobile-menu helpers, all keyboard operable and sized by container queries.",
        ],
      },
      {
        type: "Changed",
        items: ["The New badge moves to 0.3.0 components; components from 0.2.0 no longer show it."],
      },
    ],
  },
  {
    version: "0.2.0",
    date: "2026-11-01",
    title: "Web3, marketing sections, shaders and orbits",
    summary:
      "Fifty-one new components in five new categories, built on shared foundations for WebGL2 shaders and bigint-safe on-chain formatting.",
    changes: [
      {
        type: "Added",
        items: [
          "Five categories: Web3: Wallet & Identity, Web3: DeFi & Trading, Marketing Sections & Logo Clouds, Shaders & Backgrounds, and Orbits, Beams & Illustrations.",
          "useShaderCanvas: renders a fragment shader with WebGL2 (no three.js), caps the pixel ratio, pauses offscreen and in hidden tabs, draws one static frame under reduced motion and recovers from context loss.",
          "Shared GLSL snippets (hash, simplex noise, fBm, Bayer dither), a hex-to-vec3 color helper, and web3 formatting built on bigint math and viem.",
          "A version badge in the navbar and this changelog.",
          "Landing page: a What's new section with live showcases (Token Swap Widget, Orbiting Circles, ASCII Aquarium Background), Logo Grid Hover Reveal under the hero and an optional Cloud Shader hero background.",
          "useShaderCanvas also takes texture uniforms (images, canvases, video) and per-frame uniform functions, and exposes its clock. On software WebGL (no GPU), shaders use their CSS fallback instead of blocking the main thread.",
        ],
      },
      {
        type: "Changed",
        items: [
          "The New badge marks every component added in the latest release, instead of a hand-picked list. Components from 0.1.0 no longer show it.",
          "Registry items can ship the new shared lib files (color, shader and web3 helpers) next to a component, just like lib/motion.ts.",
        ],
      },
    ],
  },
  {
    version: "0.1.0",
    date: "2026-11-01",
    title: "Initial release",
    summary: "100 animated, accessible components in ten categories, with a docs site and a shadcn-compatible registry.",
    changes: [
      {
        type: "Added",
        items: [
          "100 components: Buttons & Actions, Inputs & Forms, Toggles & Selection, Overlays & Feedback, Navigation, Text Animations, Numbers & Data Display, Cards & Layout, Media, Scroll & Backgrounds, and Loaders, AI & Widgets.",
          "A shadcn registry that installs each component with its dependencies, helpers, design tokens and sibling components.",
          "A docs site with live previews, variants, code, install commands, props tables and accessibility notes for every component.",
          "Shared motion tokens (durations, easings, springs) and design tokens for color, radius and shadows.",
        ],
      },
    ],
  },
];

export const releaseAnchor = (version: string) => `v${version.replace(/\./g, "-")}`;
