import { siteConfig } from "../config/site";

export type CategoryId =
  | "buttons"
  | "inputs"
  | "toggles"
  | "overlays"
  | "navigation"
  | "navbars"
  | "text"
  | "data"
  | "cards"
  | "media"
  | "ai"
  | "web3-wallet"
  | "web3-defi"
  | "marketing"
  | "shaders"
  | "orbits"
  | "galleries"
  | "surfaces"
  | "markets"
  | "billing"
  | "html-canvas"
  | "studio";

export interface Category {
  id: CategoryId;
  name: string;
  description: string;
  /** Sidebar group heading shared by related categories, e.g. "Web3". */
  group?: string;
  /** Shorter name used under the group heading in the sidebar. */
  navName?: string;
}

export type ComponentStatus = "ready" | "planned";

export interface ComponentEntry {
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  status: ComponentStatus;
  /** Release that added the component, e.g. "0.2.0". */
  version: string;
  /** True for components added in the current release (shows the "New" badge). */
  isNew: boolean;
}

export const categories: Category[] = [
  { id: "buttons", name: "Buttons & Actions", description: "Presses, confirmations and micro-interactions." },
  { id: "inputs", name: "Inputs & Forms", description: "Fields that format, validate and feel alive." },
  { id: "toggles", name: "Toggles & Selection", description: "Switches, tabs, pickers and choice controls." },
  { id: "overlays", name: "Overlays & Feedback", description: "Modals, sheets, menus, tooltips and toasts." },
  { id: "navigation", name: "Navigation", description: "Docks, palettes, menus and wayfinding." },
  { id: "navbars", name: "Navbars & Headers", description: "Site headers with mega menus, floating islands and scroll-aware bars." },
  { id: "text", name: "Text Animations", description: "Type that scrambles, streams and reveals." },
  { id: "data", name: "Numbers & Data Display", description: "Counters, charts, rings and stat cards." },
  { id: "cards", name: "Cards & Layout", description: "Tilt, stack, flip, expand and reorder." },
  { id: "media", name: "Media, Scroll & Backgrounds", description: "Marquees, lightboxes and ambient fields." },
  { id: "ai", name: "Loaders, AI & Widgets", description: "Loading states and AI-native interfaces." },
  {
    id: "web3-wallet",
    name: "Web3: Wallet & Identity",
    navName: "Wallet & Identity",
    group: "Web3",
    description: "Connect, identify and track transactions.",
  },
  {
    id: "web3-defi",
    name: "Web3: DeFi & Trading",
    navName: "DeFi & Trading",
    group: "Web3",
    description: "Swaps, bridges, charts, staking and gas.",
  },
  { id: "marketing", name: "Marketing Sections & Logo Clouds", description: "Logo clouds, pricing, stats and CTAs." },
  { id: "shaders", name: "Shaders & Backgrounds", description: "GPU shaders and canvas scenes: clouds, gradients, fields and an ASCII aquarium." },
  { id: "orbits", name: "Orbits, Beams & Illustrations", description: "Orbits, beams, globes and graphs." },
  {
    id: "galleries",
    name: "3D Galleries & Carousels",
    navName: "Galleries & Carousels",
    group: "3D Galleries",
    description: "WebGL and CSS 3D image galleries you can drag, scroll and throw.",
  },
  {
    id: "surfaces",
    name: "Physical Surfaces & Navigation",
    navName: "Surfaces & Navigation",
    group: "Physical Surfaces",
    description: "Material cards and tab bars driven by continuous motion values.",
  },
  {
    id: "markets",
    name: "Prediction Markets",
    navName: "Market Components",
    group: "Prediction Markets",
    description: "Odds, trades, order books and leaderboards on simulated data.",
  },
  {
    id: "billing",
    name: "Usage, Billing & Agent Commerce",
    navName: "Usage, Billing & Agents",
    group: "Usage & Billing",
    description: "Spend meters, credit charts, receipts and a wallet agent.",
  },
  {
    id: "html-canvas",
    name: "HTML in Canvas",
    navName: "Live DOM Effects",
    group: "HTML in Canvas",
    description: "Live, interactive DOM drawn into a canvas and distorted (experimental).",
  },
  {
    id: "studio",
    name: "Studio Pieces & Glyph Art",
    navName: "Portfolio & Glyph Pieces",
    group: "Studio Pieces & Glyph Art",
    description: "Portfolio heroes, hanging cards, paper and images redrawn as glyphs and dithered pixels.",
  },
];

type Row = [slug: string, name: string, description: string, status?: ComponentStatus, version?: string];

/** First release; rows without a version belong to it. */
const INITIAL_VERSION = "0.1.0";
const V020 = "0.2.0";
const V030 = "0.3.0";
const V040 = "0.4.0";
const V050 = "0.5.0";
const V060 = "0.6.0";

const rows: Record<CategoryId, Row[]> = {
  buttons: [
    ["spring-press-button", "Spring Press Button", "Scales down on press and springs back on release.", "ready"],
    ["magnetic-button", "Magnetic Button", "Follows the cursor within a radius, then springs home.", "ready"],
    ["shimmer-button", "Shimmer Button", "A soft light sweep travels across the surface.", "ready"],
    ["stateful-button", "Stateful Button", "Idle, loading, success and reset, with a smooth width morph.", "ready"],
    ["hold-to-confirm-button", "Hold to Confirm", "A fill sweeps while held and cancels on early release.", "ready"],
    ["slide-to-confirm", "Slide to Confirm", "Drag the knob to the end to lock in a success state.", "ready"],
    ["like-button", "Like Button", "Heart fills, pops and bursts into particles with a rolling count.", "ready"],
    ["copy-button", "Copy Button", "Copy icon cross-fades into a check with a soft blur.", "ready"],
    ["tactile-button", "Tactile 3D Button", "A keycap with real depth that sinks when pressed.", "ready"],
    ["action-swap-button", "Action Swap Button", "Label and icon swap with blur and a vertical slide.", "ready"],
    ["invite-code-reveal", "Invite Code Reveal", "A ready pill that morphs into a labeled invite code with a copy button.", "ready", V040],
    ["plug-connect", "Plug Connect", "A connect button drawn as two line-art connectors you plug together by dragging or with one press.", "ready", V050],
    ["pixel-trail-swipe", "Pixel Trail Swipe", "A swipe button that drags a field of bright pixels behind its handle and stamps it black.", "ready", V060],
  ],
  inputs: [
    ["money-input", "Money Input", "Currency prefix, live separators and rolling digits (IDR/USD).", "ready"],
    ["otp-input", "OTP Input", "Gliding focus ring, rolling digits, shake on error, paste support.", "ready"],
    ["floating-label-input", "Floating Label Input", "The label glides into a notch in the border on focus.", "ready"],
    ["password-input", "Password Input", "Show/hide icon morph with an animated strength meter.", "ready"],
    ["search-input", "Search Input", "Clearing dissolves the query one word at a time.", "ready"],
    ["tag-input", "Tag Input", "Chips pop in and out with layout animation.", "ready"],
    ["quantity-stepper", "Quantity Stepper", "Minus and plus with a rolling number, clamped to range.", "ready"],
    ["range-slider", "Range Slider", "Tick dots and a thumb that bounces as it snaps to steps.", "ready"],
    ["phone-input", "Phone Input", "Country selector with live number formatting.", "ready"],
    ["file-dropzone", "File Upload Dropzone", "Drag-over morph, progress rings and per-file states.", "ready"],
    ["stretch-pill-slider", "Stretch Pill Slider", "A dark pill stretches across the track as you drag and carries its own rolling label.", "ready", V040],
    ["notch-datetime-picker", "Notch DateTime Picker", "Two dark pills joined by a stem to a popover that morphs between a calendar and time slots.", "ready", V040],
    ["melt-calendar", "Melt Calendar", "A calendar where chosen days flow together into one shape, like drops of ink.", "ready", V060],
    ["melt-code-input", "Melt Code Input", "A code field as one drop of ink that shakes into beads when wrong and pulls into a check when right.", "ready", V060],
    ["melt-price-range", "Melt Price Range", "A price filter whose two handles are drops on a thread that melt into one pill when close.", "ready", V060],
  ],
  toggles: [
    ["spring-switch", "Spring Switch", "A thumb with squash, stretch and a double bounce.", "ready"],
    ["animated-checkbox", "Animated Checkbox", "The check stroke draws itself on.", "ready"],
    ["radio-card-group", "Radio Card Group", "Selectable cards with animated borders and arrow-key focus.", "ready"],
    ["segmented-control", "Segmented Control", "A white pill slides between segments.", "ready"],
    ["sliding-tabs", "Sliding Tabs", "Pill, underline and segment indicators on a spring.", "ready"],
    ["expandable-tabs", "Expandable Tabs", "Icon tabs expand into labeled pills; content morphs height.", "ready"],
    ["theme-toggle", "Theme Toggle", "A circular clip-path reveal via the View Transition API.", "ready"],
    ["star-rating", "Star Rating", "Hover preview, staggered pops and half-star support.", "ready"],
    ["color-picker", "Color Picker", "Swatches, a hue slider and a hex input.", "ready"],
    ["animated-select", "Animated Select", "A filterable list that scales from its trigger.", "ready"],
    ["merge-filter-chips", "Merge Filter Chips", "Filter chips that melt into a results pill and pinch back out, with a rolling count.", "ready", V040],
    ["stack-swap-figure", "Stack Swap Figure", "A little stacked paper creature whose head, middle and base are three choices you can swap by arrow, swipe or radio button.", "ready", V050],
  ],
  overlays: [
    ["morphing-modal", "Morphing Modal", "One panel morphs between inner views with a blur cross-fade.", "ready"],
    ["bottom-sheet", "Bottom Sheet", "Draggable sheet with snap points and inertia.", "ready"],
    ["side-drawer", "Drawer", "Slides from either side with backdrop blur and scroll lock.", "ready"],
    ["origin-dropdown", "Origin-aware Dropdown", "A menu that scales out from its trigger.", "ready"],
    ["morph-menu", "Button-to-Menu Morph", "The trigger button morphs into the menu surface.", "ready"],
    ["glide-tooltip", "Tooltip", "Delayed in, glides between triggers, instant out.", "ready"],
    ["toast-stack", "Toast Stack", "Stacked toasts that expand on hover and swipe away.", "ready"],
    ["notification-badge", "Notification Badge", "A diagonal slide, spring pop and rolling count.", "ready"],
    ["error-shake-field", "Error Shake Field", "A crisp shake with a message that slides down.", "ready"],
    ["banner-stack", "Banner Stack", "Banners stacked three deep; dismissing reorders the deck.", "ready"],
    ["coin-connect-sheet", "Coin Connect Sheet", "A sheet that connects accounts while a ring of coins turns and the page behind fills in.", "ready", V060],
  ],
  navigation: [
    ["dock", "Dock", "Icons magnify based on cursor distance, with tooltips.", "ready"],
    ["command-palette", "Command Palette", "Fuzzy search, grouped results and a spring-driven active row.", "ready"],
    ["dynamic-island", "Dynamic Island", "A pill that morphs between compact and expanded activities.", "ready"],
    ["action-bar", "Expandable Action Bar", "Icon buttons expand into labeled controls.", "ready"],
    ["radial-menu", "Radial Menu", "Items bloom out radially with a stagger.", "ready"],
    ["hover-nav-indicator", "Hover Navigation Indicator", "A highlight glides to the hovered item.", "ready"],
    ["collapsible-sidebar", "Collapsible Sidebar", "Collapses to icons while labels fade out.", "ready"],
    ["animated-breadcrumb", "Animated Breadcrumb", "Items slide in; overflow collapses into a menu.", "ready"],
    ["animated-pagination", "Animated Pagination", "A sliding indicator with rolling page numbers.", "ready"],
    ["proximity-nav", "Proximity Navigation", "Items scale and brighten as the cursor approaches.", "ready"],
    ["app-sidebar-kit", "App Sidebar Kit", "Sidebar parts that snap together into ten different products, with trees, tabs, small charts and a rail.", "ready", V050],
    ["melt-type-toolbar", "Melt Type Toolbar", "A toolbar whose names and panels swell out of the bar itself and sink back into it.", "ready", V060],
  ],
  navbars: [
    ["island-nav", "Island Nav", "A compact dark pill floating at the top that tightens as you scroll.", "ready", V030],
    ["float-bar", "Float Bar", "A floating frosted bar with dropdowns and a solid call to action.", "ready", V030],
    ["split-islands", "Split Islands", "Logo and menus on one island, actions on another, the page between.", "ready", V030],
    ["duo-panel-menu", "Duo Panel Menu", "A dropdown pairing a light link list with a dark featured panel.", "ready", V030],
    ["catalog-menu", "Catalog Menu", "A two-column mega menu with icons, a gliding highlight and a spotlight card.", "ready", V030],
    ["ticker-header", "Ticker Header", "A scrolling announcement strip above the nav that tucks away on scroll.", "ready", V030],
    ["center-pill-nav", "Center Pill Nav", "Links in a centered pill with a sliding hover, actions in their own pill.", "ready", V030],
    ["morph-dropdown-nav", "Morphing Dropdown Nav", "One dropdown panel that reshapes and slides between menus.", "ready", V030],
    ["scroll-aware-nav", "Scroll-Aware Nav", "Clear over the hero, frosted on scroll, hides going down, with progress.", "ready", V030],
    ["sheet-nav", "Sheet Nav", "A hamburger that morphs into a full-screen sheet with staggered links.", "ready", V030],
    ["notch-nav", "Notch Nav", "A bar with the logo raised in a center notch and a dot that glides to the current page.", "ready", V030],
    ["gooey-nav", "Gooey Nav", "Capsules joined by liquid necks that stretch as you hover.", "ready", V030],
    ["liquid-tab-nav", "Liquid Tab Nav", "A bar whose bottom edge swells under the current section and flows to the next.", "ready", V030],
    ["overlay-menu-nav", "Overlay Menu Nav", "A mono Menu button that opens a dark, blurred overlay with link columns and story cards.", "ready", V030],
    ["takeover-nav", "Takeover Nav", "A glass bar whose dot button floods the page with color and giant stretched words.", "ready", V030],
    ["gather-nav", "Gather Nav", "A plain bar that melts on scroll, gathering its links into a frosted pill.", "ready", V030],
  ],
  text: [
    ["text-scramble", "Text Scramble", "Characters scramble, then resolve in place.", "ready"],
    ["typewriter", "Typewriter", "Types, deletes and cycles phrases with a blinking caret.", "ready"],
    ["shimmer-text", "Shimmer Text", "A masked gradient sweep for thinking states.", "ready"],
    ["blur-reveal-text", "Blur Reveal Text", "Words reveal from blur as they scroll into view.", "ready"],
    ["flip-text", "Flip Text", "Letters flip vertically one by one on hover.", "ready"],
    ["word-rotator", "Word Rotator", "A rotating word that morphs its width.", "ready"],
    ["letter-cascade", "Letter Cascade", "Letters drop and swap in sequence.", "ready"],
    ["streaming-text", "Streaming Text", "Words resolve through a soft cross-blur, like an AI stream.", "ready"],
    ["annotated-text", "Annotated Text", "Hand-drawn underlines, circles and highlights.", "ready"],
    ["gradient-text", "Gradient Text", "A slow gradient wash moves across the letters.", "ready"],
    ["misprint-text", "Misprint Text", "A paragraph that prints like a misregistered press, with stickers and glitches.", "ready", V040],
    ["ink-swell-headline", "Ink Swell Headline", "A headline that rises light, floods with ink from left to right and dries heavier.", "ready", V050],
    ["text-ring-tunnel", "Text Ring Tunnel", "A tunnel of text rings where falling statements come back as answers that disagree.", "ready", V050],
    ["sentence-chip-headline", "Sentence Chip Headline", "A sentence whose names, things and amounts stand on color blocks you can open and change.", "ready", V060],
  ],
  data: [
    ["number-ticker", "Number Ticker", "Counts up when it scrolls into view.", "ready"],
    ["rolling-digits", "Rolling Digits", "Each digit spins like an odometer reel.", "ready"],
    ["sparkline", "Sparkline", "An inline trend line that draws on, with a change badge.", "ready"],
    ["bar-chart", "Animated Bar Chart", "Bars spring in and reorder when data changes.", "ready"],
    ["area-chart", "Area Chart", "The line draws on, with a snapping crosshair and tooltip.", "ready"],
    ["donut-chart", "Donut Chart", "Segments sweep in; hover isolates one.", "ready"],
    ["progress-ring", "Progress Ring", "An SVG ring animates to its value as the label counts.", "ready"],
    ["activity-rings", "Activity Rings", "Three concentric rings for move, exercise and stand.", "ready"],
    ["contribution-heatmap", "Contribution Heatmap", "A calendar grid that fades in with a stagger.", "ready"],
    ["stat-card", "Stat Card", "A value, delta badge and mini chart that animate on change.", "ready"],
    ["cell-map-poster", "Cell Map Poster", "A map drawn in cells, set like a printed poster.", "ready", V050],
    ["palette-specimen-poster", "Palette Specimen Poster", "A color palette as a poster with living art, rows that copy each color and a button to try it on a page.", "ready", V050],
    ["signal-spectrogram", "Signal Spectrogram", "A live spectrogram in square dots that finds each fault, boxes it and lets you mark your own.", "ready", V050],
    ["dither-year-landscape", "Dither Year Landscape", "A year of values drawn as a pixel landscape that you can probe month by month.", "ready", V050],
    ["swatch-drawer-board", "Swatch Drawer Board", "A color system whose cards pull open into tints while a little solid with two eyes hops over to live there.", "ready", V060],
    ["outlier-strand-chart", "Outlier Strand Chart", "Every member as a beaded thread from one root, with the one drifting away bent against the rest.", "ready", V060],
  ],
  cards: [
    ["tilt-card", "Tilt Card", "3D perspective tilt with cursor-tracked glare.", "ready"],
    ["stacked-cards", "Stacked Cards", "A stack that fans out on hover.", "ready"],
    ["swipe-cards", "Swipe Card Stack", "Drag to dismiss with rotation and fling.", "ready"],
    ["bouncy-accordion", "Bouncy Accordion", "Single-open sections with a weighted spring.", "ready"],
    ["expandable-card", "Expandable Card", "A card that expands into a detail view.", "ready"],
    ["folder-card", "Folder Card", "A folder that opens to reveal its contents.", "ready"],
    ["flip-card", "Flip Card", "A front and back 3D flip, wallet-pass style.", "ready"],
    ["spotlight-card", "Spotlight Card", "A radial glow follows the cursor across the surface.", "ready"],
    ["bento-grid", "Bento Grid", "Tiles lift on hover and animate their contents.", "ready"],
    ["sortable-list", "Sortable List", "Drag to reorder with layout animation.", "ready"],
    ["foil-ticket-reel", "Foil Ticket Reel", "Holographic event tickets in a shuffling reel; tilt them and tear off the stub.", "ready", V040],
    ["trip-card-rolodex", "Trip Card Rolodex", "A stack of trip cards that rolls one expanded card between collapsed one-line rows.", "ready", V040],
    ["burst-pack-opening", "Burst Pack Opening", "A foil card pack you tear open in a burst of pixel rays, cards and confetti.", "ready", V040],
    ["peek-pocket-cards", "Peek Pocket Cards", "Pocket-shaped cards with things sticking out and eyes that follow you.", "ready", V050],
    ["lanyard-badge", "Lanyard Badge", "An event badge that hangs on a strap, swings when you drag it and turns over.", "ready", V050],
    ["texture-tile-cards", "Texture Tile Cards", "Feature cards whose upper half is a material that answers the pointer in five different ways.", "ready", V050],
    ["prism-dot-cards", "Prism Dot Cards", "Black cards with dotted forms that break into color under the cursor.", "ready", V060],
  ],
  media: [
    ["draggable-marquee", "Draggable Marquee", "An infinite loop you can pause and scrub.", "ready"],
    ["logo-carousel", "Logo Carousel", "Logos cycle through fixed slots with a blur swap.", "ready"],
    ["image-lightbox", "Image Lightbox", "Zooms from the thumbnail; swipe between images.", "ready"],
    ["hover-image-reveal", "Hover Image Reveal", "An image follows the cursor across a list.", "ready"],
    ["parallax-slider", "Parallax Slider", "Layers move at different speeds while sliding.", "ready"],
    ["scroll-reveal", "Scroll Reveal Section", "Content blurs in on scroll with a progress bar.", "ready"],
    ["dot-grid", "Interactive Dot Grid", "Dots scale and brighten around the cursor.", "ready"],
    ["aurora-background", "Light Aurora", "Soft pastel blobs drifting on white.", "ready"],
    ["particle-field", "Particle Field", "Canvas particles that repel from the cursor.", "ready"],
    ["shimmering-dots", "Shimmering Grid Dots", "Random dots twinkle across a grid.", "ready"],
    ["waveform-footnote-card", "Waveform Footnote Card", "A quote from a recording, with a trimmable waveform and a real footnote.", "ready", V050],
    ["compass-arrow-grid", "Compass Arrow Grid", "A grid of small compasses that all turn to point at one cell.", "ready", V050],
    ["petal-shutter-portrait", "Petal Shutter Portrait", "A portrait behind six rounded wedges that open like a camera shutter, in front of a fan of glossy petals.", "ready", V050],
    ["needle-vortex-field", "Needle Vortex Field", "A field of short needles that combs itself around a drifting or pointer-led center.", "ready", V050],
    ["video-time-block", "Video Time Block", "A video as a solid block of time: the front shows the current frame, the depth holds every other moment, and tracks run along the top.", "ready", V050],
    ["cable-spool-scroll", "Cable Spool Scroll", "A reading progress bar drawn as a cable spool that pays out down the page and clips to each stop.", "ready", V050],
    ["comb-fringe-edge", "Comb Fringe Edge", "A section edge cut into thin broken lines with a slow wave running through them.", "ready", V060],
    ["stepped-mask-frame", "Stepped Mask Frame", "A frame that cuts a picture into big soft-cornered pixel shapes that can change from one to another.", "ready", V060],
  ],
  ai: [
    ["skeleton-reveal", "Skeleton to Content", "A pulsing skeleton cross-fades into content.", "ready"],
    ["spinner-check", "Spinner to Check", "A spinner pops into a drawn checkmark.", "ready"],
    ["matrix-loader", "Matrix Dot Loader", "A 4×4 dot matrix pulsing in patterns.", "ready"],
    ["bars-loader", "Bars Loader", "Equalizer-style bars.", "ready"],
    ["thinking-states", "Thinking States", "A shimmering status line that steps through stages.", "ready"],
    ["ai-prompt-input", "AI Prompt Input", "Auto-growing input with attachments and an orbiting border.", "ready"],
    ["chat-bubbles", "Chat Bubbles", "Messages spring in, with a typing indicator.", "ready"],
    ["voice-orb", "Voice Orb", "A blob that reacts to audio level.", "ready"],
    ["agent-steps", "Agent Progress Steps", "Steps move from loading to done with drawn checks.", "ready"],
    ["swipe-row", "Swipeable List Row", "Swipe to reveal archive and delete actions.", "ready"],
    ["voice-note-pill", "Voice Note Pill", "A mic button that grows into a recorder with a live waveform, review, playback and send.", "ready", V040],
    ["pixel-build-progress", "Pixel Build Progress", "Pixel workers build a brick wall across a pill-shaped window as progress.", "ready", V040],
    ["skeleton-confirm-card", "Skeleton Confirm Card", "A small window that shows a task working, then turns its skeleton into the answer.", "ready", V050],
    ["dot-sphere-status", "Dot Sphere Status", "A sphere of tiny dots that shows what an AI agent is doing through light and shape.", "ready", V050],
    ["material-mascot", "Material Mascot", "One small creature for your assistant, made of jelly, LEDs or sticker foil.", "ready", V050],
    ["particle-lens-card", "Particle Lens Card", "A system card with a sphere of fine particles that folds like silk.", "ready", V050],
    ["answer-beam", "Answer Beam", "A beam of page names over a person asking, where only the pages that answer light up.", "ready", V050],
    ["cutout-agent-run", "Cutout Agent Run", "A torn-paper approval card for an AI agent, where a gloved hand answers the request and a running hound can be reined in.", "ready", V050],
    ["dot-space-loaders", "Dot Space Loaders", "Dotted space scenes that fill as the progress grows.", "ready", V060],
    ["dot-critter-loaders", "Dot Critter Loaders", "Dotted animals that act out a task and finish it when your promise does.", "ready", V060],
    ["sourced-answer-cards", "Sourced Answer Cards", "A question opens into three cards showing the sources, the answer with its bars, and what to ask next.", "ready", V060],
    ["night-lamp-row", "Night Lamp Row", "Your agents as desk lamps at night, each lit over its work, with yours the one left dark.", "ready", V060],
    ["call-agent-stage", "Call Agent Stage", "A video call where an AI note taker swims between the tiles as a creature made of striped dots.", "ready", V060],
  ],
  "web3-wallet": [
    ["connect-wallet-button", "Connect Wallet Button", "Opens a wallet list, spins while connecting, then morphs into an address pill.", "ready", V020],
    ["wallet-selector-modal", "Wallet Selector Modal", "Wallet list with a Recent badge that morphs into a QR code view.", "ready", V020],
    ["address-pill", "Address Pill", "Generated avatar, truncated address, copy morph and explorer link.", "ready", V020],
    ["network-switcher", "Network Switcher", "Chain dropdown with a switching state and a wrong-network warning.", "ready", V020],
    ["account-dropdown", "Account Dropdown", "Rolling total balance, address actions and disconnect.", "ready", V020],
    ["token-balance-list", "Token Balance List", "Token rows with USD value and 24h change, plus a hide-small-balances toggle.", "ready", V020],
    ["transaction-toast", "Transaction Toast", "A pending ring that resolves into a drawn check or a failure shake.", "ready", V020],
    ["transaction-history", "Transaction History", "Grouped by date; rows expand to show from, to, fee and hash.", "ready", V020],
    ["nft-card", "NFT Card", "Tilt and glare, a rarity badge, price, and traits on hover.", "ready", V020],
    ["transaction-review-modal", "Transaction Review Modal", "Summary, fees and total, confirmed with a hold-to-confirm button.", "ready", V020],
  ],
  "web3-defi": [
    ["token-swap-widget", "Token Swap Widget", "Flip-to-swap panels, a quote countdown, price impact and a staged button.", "ready", V020],
    ["token-selector-modal", "Token Selector Modal", "Search, popular chips and a keyboard-navigable token list.", "ready", V020],
    ["bridge-widget", "Cross-chain Bridge", "An animated route between chains, fee breakdown and progress tracker.", "ready", V020],
    ["slippage-settings", "Slippage Settings", "Preset chips with a sliding indicator, custom input and warnings.", "ready", V020],
    ["token-amount-input", "Token Amount Input", "Balance, percentage chips, USD value and a shake when over balance.", "ready", V020],
    ["price-chart", "Candlestick Chart", "Timeframe tabs, a crosshair with OHLC tooltip and smooth transitions.", "ready", V020],
    ["price-ticker", "Live Price Ticker", "A marquee of pairs with rolling digits and tick flashes.", "ready", V020],
    ["staking-card", "Staking Card", "APY badge, stake and unstake tabs, live rewards and a claim burst.", "ready", V020],
    ["liquidity-pool-card", "Liquidity Pool Card", "Pair icons, TVL and APR, and a two-handle price range.", "ready", V020],
    ["gas-fee-selector", "Gas Fee Selector", "Slow, standard and fast cards with a live pulse and cost.", "ready", V020],
    ["protocol-poster-set", "Protocol Poster Set", "Twelve tall geometric posters that each explain one blockchain idea by performing it as a short loop.", "ready", V050],
  ],
  marketing: [
    ["logo-grid", "Logo Grid Hover Reveal", "Logos lift on hover to reveal a Learn More link.", "ready", V020],
    ["dual-logo-marquee", "Dual Logo Marquee", "Two rows scrolling in opposite directions with edge fades.", "ready", V020],
    ["logo-cloud-cycle", "Logo Cloud Blur Cycle", "Fixed slots where logos swap one by one with a blur.", "ready", V020],
    ["spotlight-logo-grid", "Spotlight Logo Grid", "A cursor glow lights up the cell borders nearby.", "ready", V020],
    ["testimonial-wall", "Testimonial Wall", "Masonry columns auto-scrolling at different speeds.", "ready", V020],
    ["feature-bento", "Feature Bento Section", "Tiles that each run their own micro-animation.", "ready", V020],
    ["pricing-section", "Pricing Section", "A monthly/yearly pill toggle with rolling prices.", "ready", V020],
    ["stats-section", "Stats Section", "Number tickers that start in view, with hairline dividers.", "ready", V020],
    ["faq-section", "FAQ Section", "A searchable accordion that filters with layout animation.", "ready", V020],
    ["cta-section", "CTA with Border Beam", "A light beam travels around the call-to-action card.", "ready", V020],
    ["icon-headline", "Icon Headline", "A headline with app-icon tiles inline that pop in and flip.", "ready", V030],
    ["tumbling-tags", "Tumbling Tags", "Labelled blocks drop in, tumble and settle into a tilted pile.", "ready", V030],
    ["dot-burst-feature-tabs", "Dot Burst Feature Tabs", "Autoplaying feature tabs beside a color stage with dot bursts and a product card.", "ready", V040],
    ["coin-crew-hero", "Coin Crew Hero", "A hero card with a parade of coin characters you can poke, flip and fling.", "ready", V040],
    ["ink-bloom-footer", "Ink Bloom Footer", "A footer where dragging drops ink that blooms behind a giant wordmark.", "ready", V040],
    ["layered-plan-card", "Layered Plan Card", "A white plan card resting on a colored base that peeks out as the call to action.", "ready", V040],
    ["glass-tier-pricing", "Glass Tier Pricing", "Frosted pricing tiers with a spotlight that glides to the one you hover.", "ready", V040],
    ["blueprint-plan-duo", "Blueprint Plan Duo", "Two plans in a mono blueprint style with crop marks, wireframe boxes and scramble-in text.", "ready", V040],
    ["step-demo-showcase", "Step Demo Showcase", "A step list that drives small live product scenes in a square card beside it.", "ready", V040],
    ["dot-screen-footer", "Dot Screen Footer", "A footer whose giant wordmark is a halftone screen that parts around the pointer.", "ready", V040],
    ["pass-invite-hero", "Pass Invite Hero", "An invite hero where a holographic pass with a ghost floats in, spins and reveals a code.", "ready", V040],
    ["postage-window-hero", "Postage Window Hero", "A hero with a big postage stamp whose picture is a window: tilt it and the scene behind the glass moves.", "ready", V050],
    ["street-poster-wall", "Street Poster Wall", "A hoarding in a small illustrated city that hangs your campaign, with passers-by in front and a camera that moves in on a poster.", "ready", V050],
    ["section-stack-page", "Section Stack Page", "A landing-page shell of flat, round-shouldered color sections that slide up over each other, with objects peeking from behind every edge.", "ready", V050],
    ["facade-light-hero", "Facade Light Hero", "A flat archive hero whose shadows move with the sun, with night windows and doors that open.", "ready", V050],
    ["glass-arc-hero", "Glass Arc Hero", "A hero with a panel of glass domes that breathe, a frosted stat card and the same art set into the headline.", "ready", V050],
    ["guideline-board", "Guideline Board", "A brand guide on one board that builds itself, holds, clears and starts again.", "ready", V050],
    ["garden-sign-in", "Garden Sign-in", "A full-screen sign-in with one button, set in eight playable crayon gardens.", "ready", V050],
    ["engraved-hero", "Engraved Hero", "A white hero whose fine ink engraving draws itself in, with one blue part that keeps pulsing.", "ready", V050],
    ["dollar-split-pricing", "Dollar Split Pricing", "A fee shown as ten color strips, with your own number split between them.", "ready", V060],
    ["diamond-team-rail", "Diamond Team Rail", "A team list beside a panel where the chosen person stands out of a diamond.", "ready", V060],
    ["keycap-cta", "Keycap CTA", "A closing call to action with real keys: a keyboard you can play, or one glowing key under a lamp.", "ready", V060],
    ["dot-capacity-plans", "Dot Capacity Plans", "Pricing cards that show each plan's limit as dots, with one slider that picks the plan that fits.", "ready", V060],
    ["hotspot-specimen-hero", "Hotspot Specimen Hero", "A hero filled by one large dotted creature, with small windows that show parts of it in other print styles.", "ready", V060],
    ["dot-bird-sign-in", "Dot Bird Sign-in", "A sign-in page where a bird of square dots keeps flying as you type and carries you in when it works.", "ready", V060],
    ["sinking-wordmark-footer", "Sinking Wordmark Footer", "A footer whose giant wordmark sinks behind hills, into fog or into the dark and rises as you reach the end.", "ready", V060],
    ["grain-meadow-hero", "Grain Meadow Hero", "A hero like a page from a picture book: a grainy painted landscape, tumbling tiles and your product in the field.", "ready", V060],
    ["mosaic-bloom-hero", "Mosaic Bloom Hero", "Answers arrive as loose marks and grow into one mosaic flower, a petal for each theme.", "ready", V060],
    ["scanline-harbor-hero", "Scanline Harbor Hero", "A river port drawn in horizontal strokes, with one box you can follow from ship to road.", "ready", V060],
    ["storybook-sections", "Storybook Sections", "Painted landing-page sections with split cards, a forest quote, quote cards, plans framed by landscapes and a footer crossed by a plane.", "ready", V060],
  ],
  shaders: [
    ["cloud-shader", "Cloud Shader", "Soft procedural clouds drifting across a sky gradient.", "ready", V020],
    ["mesh-gradient", "Mesh Gradient", "A slowly flowing pastel mesh in four colors.", "ready", V020],
    ["grain-gradient", "Grain Gradient", "A soft gradient with animated film grain.", "ready", V020],
    ["dithered-waves", "Dithered Waves", "Bayer-dithered waves in black on white.", "ready", V020],
    ["liquid-ripple", "Liquid Ripple", "Pointer movement and clicks ripple across a surface.", "ready", V020],
    ["dot-matrix-field", "Dot Matrix Field", "A dot grid scaling with a moving noise field.", "ready", V020],
    ["light-rays", "Light Rays", "Soft rays falling from the top with a gentle sway.", "ready", V020],
    ["gpu-aurora", "GPU Aurora", "A light pastel aurora rendered on the GPU.", "ready", V020],
    ["glow-orb", "Glow Orb", "A noisy, pulsing orb for AI assistants.", "ready", V020],
    ["pixel-reveal-image", "Pixel Reveal Image", "An image resolves from pixelated to sharp.", "ready", V020],
    ["ascii-aquarium-background", "ASCII Aquarium Background", "Glyph sea creatures swim on grid paper and circle your chat input.", "ready", V020],
    ["ascii-koi-pond", "ASCII Koi Pond", "Shaded ASCII koi seen from above leave wakes and race for food you drop.", "ready", V030],
    ["pixel-mosaic", "Pixel Mosaic", "A living band of colored pixels with a dissolving edge.", "ready", V030],
    ["pixel-landscape", "Pixel Landscape", "A mountain range in dots, relit by a sun that follows the pointer.", "ready", V030],
    ["dither-wildlife", "Dither Wildlife", "Galloping horses, a wheeling flock or swaying trees in shaded, dithered ASCII.", "ready", V030],
    ["fluted-gradient", "Fluted Gradient", "A glowing gradient seen through ribbed glass, with bands for posters and heroes.", "ready", V050],
    ["halftone-bloom", "Halftone Bloom", "A flower that keeps opening, drawn in halftone cells of one ink.", "ready", V050],
    ["light-scene-gradient", "Light Scene Gradient", "Grainy light scenes made from math, from a sunrise on a planet's edge to silk, aurora and a glowing dusk line.", "ready", V050],
    ["riso-dot-screen", "Riso Dot Screen", "A looping soft gradient printed through a rotated screen of dots that swell when pressed.", "ready", V050],
    ["halftone-ribbon", "Halftone Ribbon", "A wide ribbon of dots that waves across the frame among small dot stars.", "ready", V050],
    ["contour-logo-reveal", "Contour Logo Reveal", "Contour lines spread out around a logo behind a front made of pixels.", "ready", V050],
    ["contour-well", "Contour Well", "Torn bands of color wrap around a button like a deep well, and the pointer raises a second hill.", "ready", V050],
    ["arrow-flock-field", "Arrow Flock Field", "Thousands of notched arrowheads streaming as one twisting ribbon that parts for the pointer and gathers toward cards.", "ready", V050],
    ["pixel-flow-gradient", "Pixel Flow Gradient", "A gradient that moves in steps of pixels, with drops of the wrong color that open, stretch and dissolve.", "ready", V060],
    ["cross-stitch-field", "Cross Stitch Field", "Embroidered landscapes, meters, bar charts and words, sewn in stitch by stitch.", "ready", V060],
    ["fold-layer-map", "Fold Layer Map", "Torn paper layers that breathe around a flower, with your places pinned to their edges.", "ready", V060],
  ],
  orbits: [
    ["orbiting-circles", "Orbiting Circles", "Icons orbit a center element on concentric rings.", "ready", V020],
    ["integration-hub", "Integration Hub", "Beams connect a center logo to the icons around it.", "ready", V020],
    ["animated-beam", "Animated Beam", "A gradient pulse travels along a curve between two elements.", "ready", V020],
    ["radar-sweep", "Radar Sweep", "A rotating sweep reveals blips as it passes.", "ready", V020],
    ["dotted-globe", "Dotted Globe", "A rotating globe of dots with arcs; drag to spin.", "ready", V020],
    ["ripple-rings", "Ripple Rings", "Concentric rings pulse outward behind an icon.", "ready", V020],
    ["icon-cloud", "Icon Cloud", "Icons on a 3D sphere that auto-rotates; drag to spin.", "ready", V020],
    ["border-beam", "Border Beam", "A light segment travels around any card's border.", "ready", V020],
    ["node-network", "Node Network", "Floating connected nodes; lines highlight on hover.", "ready", V020],
    ["animated-grid-pattern", "Animated Grid Pattern", "Grid squares light up in a subtle random pattern.", "ready", V020],
    ["ink-walker-card", "Ink Walker Card", "A line-art figure walks across a strip of paper, and you can poke it.", "ready", V040],
    ["line-art-street", "Line Art Street", "A living line-art street that runs from day to night and reacts to the pointer.", "ready", V040],
    ["cutout-boil-icons", "Cutout Boil Icons", "Paper-cut icons with ragged edges that tremble at eight frames a second, each one telling a tiny looping story.", "ready", V050],
    ["exploded-layers", "Exploded Layers", "A line-drawn product that comes apart as you scroll so every layer can be named and inspected.", "ready", V050],
    ["dot-pictograms", "Dot Pictograms", "Twelve round-dot pictures that act out what they mean and turn into one another.", "ready", V060],
    ["iso-pulse-blocks", "Iso Pulse Blocks", "Isometric blocks that rise in turn, wait for your approval or receive pulses from the tools around them.", "ready", V060],
    ["voxel-garden-layers", "Voxel Garden Layers", "A system diagram of five stacked layers, from soil to flowers that bloom only when everything below is healthy.", "ready", V060],
  ],
  galleries: [
    ["sleeve-rail", "Sleeve Rail", "A fanned rail of album sleeves; the focused record slides out and spins.", "ready", V030],
    ["curved-wall", "Curved Wall", "Image panels on the inside of a cylinder, with drift, steps and dial-like snapping.", "ready", V030],
    ["formation-gallery", "Formation Gallery", "Up to 160 cards flowing between rings, spiral, globe and field.", "ready", V030],
    ["darkroom-stream", "Darkroom Stream", "Photos stream out from the center and develop like prints.", "ready", V030],
    ["ring-reel", "Ring Reel", "A turning wheel of cards that zooms into an arc.", "ready", V030],
    ["helix-gallery", "Helix Gallery", "Cards wound on a vertical helix; scroll or drag to travel along it.", "ready", V030],
    ["depth-rail", "Depth Rail", "A lightweight CSS 3D coverflow with parallax and springy throws.", "ready", V030],
    ["page-flip-book", "Page Flip Book", "Pages turn with a curl and a shadow along the spine.", "ready", V030],
    ["infinite-canvas-gallery", "Infinite Canvas Gallery", "An endless pannable grid with momentum and column parallax.", "ready", V030],
    ["scattered-prints", "Scattered Prints", "Polaroids on a table you can pick up and throw.", "ready", V030],
    ["shelf-gallery", "Shelf Gallery", "Covers settle on floating shelves, tilt toward you and open forward.", "ready", V030],
    ["poster-step-rail", "Poster Step Rail", "A still headline beside a rail of flat-color posters that steps, stops and lets you read.", "ready", V050],
    ["moodboard-burst", "Moodboard Burst", "A mood as a constellation: pictures float around a title on thin strings, and another mood rearranges them all.", "ready", V050],
    ["banner-shuffle-stack", "Banner Shuffle Stack", "A stack of wide banners that turns like a card dealer, one in front and two peeking above and below.", "ready", V050],
    ["pinched-cover-rail", "Pinched Cover Rail", "A cover rail that is flat in the middle and flares into color-split glass at both edges.", "ready", V060],
  ],
  surfaces: [
    ["card-wallet", "Card Wallet", "Metal, black, glass and color cards you can fan, cycle and lift out.", "ready", V030],
    ["lens-tab-bar", "Lens Tab Bar", "A lens slides between tabs and redraws what passes under it inverted.", "ready", V030],
    ["foil-card-drift", "Foil Card Drift", "Cards drift past in 3D with a holographic foil that follows their turn.", "ready", V030],
  ],
  markets: [
    ["market-card", "Market Card", "A prediction market with odds, a gauge and Yes/No buttons.", "ready", V030],
    ["trade-ticket", "Trade Ticket", "Buy and sell outcome shares with a live payout summary.", "ready", V030],
    ["probability-chart", "Probability Chart", "Odds over time per outcome with a snapping crosshair.", "ready", V030],
    ["outcome-ladder", "Outcome Ladder", "Outcomes re-sort by probability as the odds move.", "ready", V030],
    ["order-book", "Order Book", "Bids and asks with animated depth bars and the spread.", "ready", V030],
    ["mobile-trade-bar", "Mobile Trade Bar", "A sticky bar that expands into a trade sheet.", "ready", V030],
    ["positions-panel", "Positions Panel", "Open, resolved and past positions with P&L and claims.", "ready", V030],
    ["market-leaderboard", "Market Leaderboard", "A podium and ranked list by profit, volume or accuracy.", "ready", V030],
    ["resolution-card", "Resolution & Rules Card", "A status timeline, rules and a dispute countdown.", "ready", V030],
    ["market-activity", "Market Activity & Discussion", "A live trade stream and a threaded discussion.", "ready", V030],
  ],
  billing: [
    ["spend-meter", "Spend Meter", "Monthly usage by resource against an adjustable limit.", "ready", V030],
    ["credit-trend", "Credit Trend", "Daily credit spend with stacked bars and a projection.", "ready", V030],
    ["credit-breakdown", "Credit Breakdown", "Credits by category, workflow and teammate.", "ready", V030],
    ["printed-receipt", "Printed Receipt", "An order receipt that feeds out of a thermal printer.", "ready", V030],
    ["wallet-agent-chat", "Wallet Agent Chat", "An AI wallet assistant that answers with transaction cards.", "ready", V030],
    ["coin-drop-bank", "Coin Drop Bank", "A savings goal as a faceted piggy bank that squashes, blinks and fills as coins drop through its slot.", "ready", V050],
    ["agent-deck-paywall", "Agent Deck Paywall", "An upgrade screen that deals your agents as a fan of cards above an honest trial offer.", "ready", V060],
  ],
  "html-canvas": [
    ["ripple-form", "Ripple Form", "A live sign-up form on a rippling water surface.", "ready", V030],
    ["peel-card", "Peel Card", "A DOM card that curls back like paper to reveal its back.", "ready", V030],
    ["living-book", "Living Book", "A 3D book whose pages are live, selectable DOM.", "ready", V030],
    ["dissolve-transition", "Dissolve Transition", "Outgoing content dissolves into pixels as the next resolves.", "ready", V030],
    ["crt-terminal", "CRT Terminal", "A real terminal on a curved, glowing CRT.", "ready", V030],
    ["disintegrate-delete", "Disintegrate Delete", "Deleted rows crumble into dust, with undo.", "ready", V030],
    ["magnifier-lens", "Magnifier Lens", "A loupe that magnifies the live DOM under the pointer.", "ready", V030],
    ["floating-screen", "Floating Screen", "A live mini-app on a tilted 3D device screen.", "ready", V030],
    ["cloth-banner", "Cloth Banner", "An announcement bar on gently waving cloth.", "ready", V030],
    ["liquid-glass-overlay", "Liquid Glass Overlay", "Draggable glass that refracts the live content below.", "ready", V030],
  ],
  studio: [
    ["retro-desktop-hero", "Retro Desktop Hero", "A portfolio hero as a tiny retro desktop with icons, windows and a taskbar.", "ready", V040],
    ["pane-stack-portfolio", "Pane Stack Portfolio", "Project panes standing in a receding diagonal row, with filters and a detail view.", "ready", V040],
    ["crumple-notes", "Crumple Notes", "Paper notes that crumple into balls and unfold again, creases and all.", "ready", V040],
    ["clothesline-cards", "Clothesline Cards", "Profile cards swaying on a string, with a foil shimmer and a flip to the back.", "ready", V040],
    ["pixel-bloom-select", "Pixel Bloom Select", "A select whose list grows out of colored pixels and dissolves back into them.", "ready", V040],
    ["palette-dither-field", "Palette Dither Field", "Layered waves Bayer-dithered to any palette, with live palette crossfades.", "ready", V040],
    ["ascii-shark-sea", "ASCII Shark Sea", "An ASCII ocean from above: shaded sharks hunt while fish schools scatter.", "ready", V040],
    ["glyph-map-card", "Glyph Map Card", "An image redrawn as a living glyph map that shifts under the cursor.", "ready", V040],
    ["flow-line-chat-card", "Flow Line Chat Card", "A feature card with a live chat channel over flowing lines.", "ready", V040],
    ["multiplayer-canvas-card", "Multiplayer Canvas Card", "A feature card where named cursors select, type and comment on a canvas.", "ready", V040],
    ["dithered-object", "Dithered Object", "Ray-marched 3D machine parts dithered onto a fixed grid of separate square dots in mono or three-ink print layers.", "ready", V050],
    ["dither-mode-plate", "Dither Mode Plate", "A poster whose drawing keeps jumping between print styles behind a calm plate of color swatches.", "ready", V060],
    ["redline-agreement", "Redline Agreement", "Two named cursors strike and rewrite a contract until both sides can sign.", "ready", V060],
    ["facet-morph", "Facet Morph", "A folded-paper solid that turns, goes flat as a line and unfolds as something else.", "ready", V060],
    ["ghost-flight-panel", "Ghost Flight Panel", "A bird at dusk whose every wing beat stays in the air as a dotted ghost, beside a calm panel of readings.", "ready", V060],
  ],
};

export const components: ComponentEntry[] = categories.flatMap((category) =>
  rows[category.id].map(([slug, name, description, status = "planned", version = INITIAL_VERSION]) => ({
    slug,
    name,
    category: category.id,
    description,
    status,
    version,
    isNew: version === siteConfig.version,
  })),
);

export const readyComponents = components.filter((c) => c.status === "ready");

export function getComponent(slug: string) {
  return components.find((c) => c.slug === slug);
}

export function getCategory(id: CategoryId) {
  return categories.find((c) => c.id === id)!;
}

/** Previous/next ready component in catalog order. */
export function getSiblings(slug: string) {
  const index = readyComponents.findIndex((c) => c.slug === slug);
  return {
    prev: index > 0 ? readyComponents[index - 1] : undefined,
    next: index >= 0 && index < readyComponents.length - 1 ? readyComponents[index + 1] : undefined,
  };
}
