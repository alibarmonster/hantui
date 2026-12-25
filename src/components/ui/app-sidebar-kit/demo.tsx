"use client";

import { useState, type ReactNode } from "react";
import {
  BookOpen,
  ChevronsUpDown,
  Clock,
  Database,
  Ellipsis,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  History,
  Library,
  Link2,
  Mail,
  MessageSquareText,
  Newspaper,
  PanelLeft,
  Play,
  Plus,
  Receipt,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Users,
  Workflow,
} from "lucide-react";
import { getPlaceholderBrand } from "@/components/site/placeholder-logos";
import {
  SidebarAction,
  SidebarAgenda,
  SidebarBars,
  SidebarCalendar,
  SidebarFlow,
  SidebarFooter,
  SidebarHeader,
  SidebarHeat,
  SidebarItem,
  SidebarKit,
  SidebarMeter,
  SidebarPlayer,
  SidebarPrimary,
  SidebarSearch,
  SidebarSection,
  SidebarSpark,
  SidebarStages,
  sidebarSurfaceStyle,
  SidebarTree,
  type SidebarSurface,
} from "@/components/ui/app-sidebar-kit/app-sidebar-kit";
import { SegmentedControl } from "@/components/ui/segmented-control/segmented-control";
import { createRandom } from "@/lib/random";

function Tile({ brand }: { brand: string }) {
  const { Mark } = getPlaceholderBrand(brand);
  return (
    <span className="flex size-8 items-center justify-center rounded-[9px] bg-[var(--sk-primary)] text-[var(--sk-on-primary)]">
      <Mark className="size-5" />
    </span>
  );
}

const HOURLY = [4, 3, 2, 2, 3, 5, 7, 10, 13, 16, 19, 17, 15, 13, 14, 17, 20, 18, 15, 12, 10, 8, 7, 5];

function WorkflowsPreset() {
  return (
    <SidebarKit contained defaultActiveId="automations" label="Pylonix sidebar">
      <SidebarHeader name="Pylonix" logo={<Tile brand="Pylonix" />} tag="Team" actions={<SidebarAction framed label="New automation" icon={<Plus />} />} />
      <SidebarSearch placeholder="Find an automation" />
      <SidebarSection>
        <SidebarItem id="automations" icon={<Workflow />} label="Automations" count={21} />
        <SidebarItem id="assistants" icon={<Sparkles />} label="Assistants" count={5} />
        <SidebarItem id="activity" icon={<Clock />} label="Activity log" />
        <SidebarItem id="integrations" icon={<Link2 />} label="Integrations" count={14} />
      </SidebarSection>
      <SidebarSection label="Pinned automations" action={<SidebarAction label="Edit pinned automations" icon={<SlidersHorizontal />} />}>
        <SidebarFlow
          title="Route new sign-ups"
          defaultChecked
          meta="186 runs"
          pausedMeta="Paused"
          steps={[
            { label: "Forms", icon: <Table2 className="text-[#5a5fc7]" /> },
            { label: "Model A", icon: <Sparkles className="text-[#b4613f]" /> },
            { label: "Contacts", icon: <Users className="text-[#b4613f]" /> },
          ]}
        />
        <SidebarFlow
          title="Digest support mail"
          defaultChecked
          meta="92 runs"
          pausedMeta="Paused"
          steps={[
            { label: "Mail", icon: <Mail /> },
            { label: "Model B", icon: <Sparkles className="text-[#3f6fc4]" /> },
            { label: "Documents", icon: <FileText /> },
          ]}
        />
        <SidebarFlow
          title="File paid receipts"
          defaultChecked={false}
          meta="41 runs"
          pausedMeta="Paused"
          steps={[
            { label: "Billing", icon: <Receipt className="text-[#5a4bc4]" /> },
            { label: "Ledger", icon: <BookOpen className="text-[#3f7054]" /> },
            { label: "Warehouse", icon: <Database className="text-[#2f7f86]" /> },
          ]}
        />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarBars values={HOURLY} highlight={13} highlightNote="2 retries" status={{ label: "Healthy" }} footerStart="263 runs" footerEnd="2 retries" />
      </SidebarSection>
      <SidebarFooter name="Alia Pratama" role="Workspace admin" action={<SidebarAction framed label="Account settings" icon={<SlidersHorizontal />} />} />
    </SidebarKit>
  );
}

function ResearchPreset() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <SidebarKit contained surface="cream" collapsed={collapsed} onCollapsedChange={setCollapsed} defaultActiveId="notebook" label="Fernwick sidebar">
      <SidebarHeader
        name="Fernwick"
        nameClassName="font-serif text-[21px]"
        logo={<Tile brand="Fernwick" />}
        actions={<SidebarAction framed label="Collapse sidebar" icon={<PanelLeft />} onClick={() => setCollapsed(true)} />}
      />
      <SidebarPrimary label="New study" icon={<Sparkles />} shortcut="⌘ N" />
      <SidebarSection>
        <SidebarItem id="library" icon={<Library />} label="Library" count={46} />
        <SidebarItem id="notebooks" icon={<Folder />} label="Notebooks" action={{ label: "New notebook", icon: <Plus /> }} />
        <SidebarItem id="watch" icon={<Globe />} label="Web watch" badge={3} />
      </SidebarSection>
      <SidebarSection divider label="Open notebook" action={<SidebarAction label="Notebook options" icon={<Ellipsis />} />}>
        <SidebarTree
          id="notebook"
          icon={<FolderOpen />}
          label="Urban cooling"
          items={[
            { id: "notes", icon: <FileText />, label: "Reading notes", count: "12 pp" },
            { id: "map", icon: <Workflow />, label: "Source map", count: 31 },
            { id: "ask", icon: <Sparkles />, label: "Ask this notebook", shortcut: "⌘ J" },
          ]}
        />
      </SidebarSection>
      <SidebarSection label="Research history" action={<SidebarAction label="All history" icon={<History />} />}>
        <SidebarItem id="roofs" icon={<MessageSquareText />} label="Reflective roof coatings" count="8m" />
        <SidebarItem id="canopy" icon={<MessageSquareText />} label="Street canopy targets" count="2h" />
        <SidebarItem id="night" icon={<MessageSquareText />} label="Night-time heat in flats" count="1d" />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarFlow
          choices={["Model A", "Model B", "Model C"]}
          icon={<Sparkles className="text-[#b4613f]" />}
          switchLabel="Deep research"
          defaultChecked
          divider
          arrows={false}
          meta="36 sources"
          onMetaClick={() => {}}
          steps={[
            { label: "Books", icon: <BookOpen className="text-[#a83a32]" /> },
            { label: "Journals", icon: <Newspaper /> },
            { label: "Drive", icon: <Database className="text-[#3f7054]" /> },
          ]}
        />
      </SidebarSection>
      <SidebarFooter name="Maya Lestari" role="Research group" action={<SidebarAction label="Switch account" icon={<ChevronsUpDown />} />} />
    </SidebarKit>
  );
}

/** Ready-made sidebars, built only from the kit's parts. */
export const presets: { value: string; label: string; Preset: () => ReactNode }[] = [
  { value: "workflows", label: "Workflows", Preset: WorkflowsPreset },
  { value: "research", label: "Research", Preset: ResearchPreset },
];

function Placeholder() {
  return (
    <div aria-hidden="true" className="hidden min-w-0 flex-1 flex-col gap-4 p-6 md:flex">
      <div className="h-7 w-40 rounded-lg bg-foreground/10" />
      <div className="grid grid-cols-3 gap-3">
        <div className="h-24 rounded-xl border border-border bg-background" />
        <div className="h-24 rounded-xl border border-border bg-background" />
        <div className="h-24 rounded-xl border border-border bg-background" />
      </div>
      <div className="flex-1 rounded-xl border border-border bg-background" />
    </div>
  );
}

export function Default() {
  const [value, setValue] = useState(presets[0].value);
  const { Preset } = presets.find((preset) => preset.value === value) ?? presets[0];
  return (
    <div className="flex w-full max-w-4xl flex-col items-center gap-3">
      <div className="max-w-full overflow-x-auto p-1">
        <SegmentedControl aria-label="Sidebar preset" value={value} onValueChange={setValue} options={presets.map(({ value: id, label }) => ({ value: id, label }))} />
      </div>
      <div className="relative flex h-[852px] w-full overflow-hidden rounded-2xl border border-border bg-surface-2">
        <Preset key={value} />
        <Placeholder />
      </div>
    </div>
  );
}

const random = createRandom("sidebar-blocks");
const HEAT = Array.from({ length: 7 }, (_, day) =>
  Array.from({ length: 24 }, (_, hour) => Math.round(Math.max(0, 40 - Math.abs(hour - 13) * 4) * (day > 4 ? 0.5 : 1) * random.range(0.7, 1.2))),
);
const SURFACE_NAMES: SidebarSurface[] = ["paper", "cream", "night"];

function Blocks({ surface }: { surface: SidebarSurface }) {
  return (
    <section aria-label={`Data blocks on ${surface}`} style={sidebarSurfaceStyle(surface)} className="flex w-[292px] max-w-full flex-col gap-6 rounded-2xl bg-[var(--sk-bg)] px-3.5 py-5">
      <SidebarHeat data={HEAT} value="2,318" caption="readers online" />
      <SidebarBars values={HOURLY} highlight={13} highlightNote="2 retries" status={{ label: "Healthy" }} footerStart="263 runs" footerEnd="2 retries" />
      <SidebarSpark
        rows={[
          { id: "signup", label: "Sign-ups", value: "68.2%", points: [3, 4, 4, 6, 5, 7, 7, 9] },
          { id: "trial", label: "Trial to paid", value: "9.4%", points: [8, 7, 8, 5, 6, 4, 5, 3], tone: "warn" },
          { id: "keep", label: "Retention", value: "43.7%", points: [4, 5, 4, 6, 6, 7, 6, 8] },
        ]}
      />
      <SidebarMeter variant="ticks" monoLabel label="Q3 target" value={142} max={200} valueLabel="71.0%" headline="$142k" headlineNote="of $200k" status={{ label: "On track" }} />
      <SidebarMeter label="Monthly spend" value={63} max={150} valueLabel="42%" footerStart="$63.00 / $150" onOpen={() => {}} />
      <SidebarStages
        title="Product designer"
        icon={<Users />}
        stages={[
          { id: "applied", label: "Applied", value: 21 },
          { id: "screen", label: "Screening", value: 11 },
          { id: "interview", label: "Interview", value: 6 },
          { id: "offer", label: "Offer", value: 2 },
        ]}
      />
      <SidebarCalendar today="2026-03-12" events={["2026-03-04", "2026-03-06", "2026-03-12", "2026-03-17", "2026-03-17", "2026-03-25"]} />
      <SidebarPlayer title="Opening credits" subtitle="Narrator 2 · 1.0×" length={25} defaultTime={11} action={<SidebarAction label="Track options" icon={<Ellipsis />} />} />
      <SidebarFlow
        title="Weekly digest"
        defaultChecked
        meta="57 runs"
        pausedMeta="Paused"
        steps={[
          { label: "Mail", icon: <Mail /> },
          { label: "Model A", icon: <Sparkles /> },
          { label: "Player", icon: <Play /> },
        ]}
      />
      <SidebarAgenda
        events={[
          { id: "a", time: "09:30", title: "Design review", meta: "30 min · Studio", people: ["Raka Putra", "Sana Malik"] },
          { id: "b", time: "11:00", title: "Customer call", meta: "45 min · Video", tone: "warn", people: ["Tomas Ferri", "Aiko Mori"] },
          { id: "c", time: "14:15", title: "Weekly planning", meta: "60 min · Room 2", tone: "muted", done: true },
        ]}
      />
    </section>
  );
}

export function DataBlocks() {
  return (
    <div className="flex w-full flex-wrap items-start justify-center gap-4">
      {SURFACE_NAMES.map((surface) => (
        <Blocks key={surface} surface={surface} />
      ))}
    </div>
  );
}
