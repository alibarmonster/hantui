import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import {
  SidebarBars,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarKit,
  SidebarSearch,
  SidebarSection,
} from "@/components/ui/app-sidebar-kit/app-sidebar-kit";

<div className="flex h-dvh">
  <SidebarKit defaultActiveId="home" globalShortcut>
    <SidebarHeader name="Pylonix" />
    <SidebarSearch placeholder="Search" />
    <SidebarSection>
      <SidebarItem id="home" icon={<House />} label="Home" count={8} />
      <SidebarItem id="inbox" icon={<Inbox />} label="Inbox" badge={3} badgeTone="solid" />
    </SidebarSection>
    <SidebarSection bottom>
      <SidebarBars values={runsPerHour} highlight={12} />
    </SidebarSection>
    <SidebarFooter name="Dana Wirawan" role="Owner" />
  </SidebarKit>
  <main>…</main>
</div>`,
  a11y: [
    "The sidebar is a labelled nav. The current row has aria-current=\"page\"; rows with href are links, the rest are buttons. Trees are nested lists with an aria-expanded button.",
    "`[` toggles the rail (never while typing) and Cmd/Ctrl+K focuses the search field, when focus is inside the sidebar, or anywhere with globalShortcut.",
    "The resize handle is a focusable separator: Left/Right resize by 10 px (40 with Shift), Home collapses to the rail, End goes to 360 px, Enter toggles. Double-click restores the default width.",
    "In the rail, labels stay in the accessibility tree, icons show a tooltip on hover and keyboard focus, and counts become dots. Data blocks are removed from the tab order.",
    "Tabs follow the tabs pattern with arrows, Home and End. Switches are real switches.",
    "Each chart is one tab stop: arrows move between cells, Home and End jump along the row, and every cell, bar and day has a spoken value. Spark lines, meters and stages have text equivalents.",
    "Below 768 px the sidebar is a modal drawer: focus is trapped, Escape closes it, focus returns to the trigger and page scroll is locked. Rows are 44 px.",
    "Under reduced motion the fills, sections, tabs and drawer change at once and charts show their final state.",
  ],
  notes: [
    "Parts: SidebarKit, Header, Footer, Rail, Search, Primary, Tabs, Section, Item, Tree and Action, plus the data blocks Heat, Bars, Spark, Meter, Stages, Calendar, Player, Flow and Agenda with Avatar, Switch and Status. Everything is imported from the component file; the blocks live in lib/sidebar/data-blocks.tsx, which installs with it and documents each prop.",
    "Surfaces are paper, cream and night: fixed palettes set as --sk-* variables on the frame, so they look the same in a light or dark app. Header, footer and rail can take their own surface.",
    "Width is a real size change, so it animates the frame's single grid column (the grid-rows trick, sideways) instead of scaling the panel: text is never distorted and the page beside it follows. Labels fade first, then the column moves. Dragging writes the column width directly and renders React only when it snaps to or from the rail; onWidthChange fires when the drag ends.",
    "The active fill is one Motion layout element shared by all rows. The hover fill is a single element moved by transform.",
    "The demo's ten presets are compositions of these parts only. Their drawings, names and numbers are invented.",
    "The frame takes its parent's height and scrolls inside; header and footer stay put. Set contained when the drawer should stay inside a positioned parent.",
    "SidebarPlayer is visual only: there is no audio, a simulated clock moves the waveform. SidebarCalendar takes today as a prop so server and client agree.",
  ],
};
