"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  AudioLines,
  Bell,
  BookOpen,
  Box,
  Briefcase,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronsUpDown,
  Clock,
  Cloud,
  Database,
  Ellipsis,
  FileText,
  Folder,
  FolderOpen,
  Funnel,
  Globe,
  History,
  Inbox,
  Layers,
  LayoutGrid,
  Library,
  Link2,
  Mail,
  MessageSquareText,
  Newspaper,
  PanelLeft,
  PenTool,
  PencilLine,
  Phone,
  Play,
  Plus,
  Receipt,
  Ruler,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Table2,
  Tag,
  Target,
  Truck,
  Users,
  UsersRound,
  Video,
  Workflow,
} from "lucide-react";
import { getPlaceholderBrand } from "@/components/site/placeholder-logos";
import {
  SidebarAction,
  SidebarAgenda,
  SidebarAvatar,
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
  SidebarRail,
  SidebarSearch,
  SidebarSection,
  SidebarSpark,
  SidebarStages,
  SidebarStatus,
  sidebarSurfaceStyle,
  SidebarSwitch,
  SidebarTabs,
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

/** A small square drawing for a product row. */
function Thumb({ ground, children }: { ground: string; children: ReactNode }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className="size-10 shrink-0 rounded-[10px]">
      <rect width="40" height="40" fill={ground} />
      {children}
    </svg>
  );
}

const SHOE = (
  <Thumb ground="#b9472f">
    <ellipse cx="21" cy="31" rx="15" ry="2" fill="#000" opacity=".22" />
    <path d="M5 27c0-5 1-10 3-12 2 2 4 3 7 2l3-3c3 5 8 8 13 9 4 1 6 3 6 5z" fill="#f6efe6" />
    <path d="M5 27h32c0 2-1 3-3 3H8c-2 0-3-1-3-3z" fill="#2a1c19" />
    <path d="m17 17 2 3m2-4 2 3m1-1.500 1.500 3" stroke="#b9472f" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M8 24c5 1 10 0 15-3" fill="none" stroke="#e4a03c" strokeWidth="2" strokeLinecap="round" />
  </Thumb>
);

const WATCH = (
  <Thumb ground="#d9dbda">
    <path d="M15 3h10l1 11H14zM14 26h12l-1 11H15z" fill="#4a4c50" />
    <circle cx="20" cy="20" r="10.500" fill="#f7f7f5" stroke="#76797e" strokeWidth="2.500" />
    <path d="M20 14.500V20l4 2.500" fill="none" stroke="#1f2022" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M31.500 18.500v3" stroke="#76797e" strokeWidth="2.500" strokeLinecap="round" />
  </Thumb>
);

const HEADPHONES = (
  <Thumb ground="#e3ab2f">
    <path d="M9 25v-4a11 11 0 0 1 22 0v4" fill="none" stroke="#1f1c17" strokeWidth="3" strokeLinecap="round" />
    <rect x="6.500" y="22" width="8" height="12" rx="4" fill="#1f1c17" />
    <rect x="25.500" y="22" width="8" height="12" rx="4" fill="#1f1c17" />
    <path d="M12.500 25v6M27.500 25v6" stroke="#6d665a" strokeWidth="1.500" strokeLinecap="round" />
  </Thumb>
);

/** The project cover: a timber upper floor over a lit glass ground floor, drawn here. */
const HOUSE = (
  <svg role="img" aria-label="Drawing of a two-storey house at dusk" viewBox="0 0 264 120" preserveAspectRatio="xMidYMid slice">
    <rect width="264" height="120" fill="#c6d3da" />
    <path d="M0 36q60-12 130-4t134-6v94H0z" fill="#dde3e2" />
    <path d="M0 74c6-18 22-22 30-12 10-14 30-8 30 8v30H0zM214 70c8-16 30-16 34-2 6-6 14-4 16 4v30h-50z" fill="#5f7361" />
    <path d="M238 104V34m0 22-12-14m12 4 11-13" fill="none" stroke="#6e5a49" strokeWidth="3" strokeLinecap="round" />
    <g fill="#738a70">
      <circle cx="224" cy="38" r="11" />
      <circle cx="240" cy="26" r="14" />
      <circle cx="253" cy="36" r="10" />
    </g>
    <rect y="100" width="264" height="20" fill="#7f9368" />
    <path d="M66 24h112v40H66z" fill="#3a302b" />
    <path d="M73 24v40M80 24v40M87 24v40M94 24v40M101 24v40" stroke="#5a483b" strokeWidth="2" />
    <path d="M112 32h56v24h-56z" fill="#9db6c2" />
    <path d="M130 32v24M149 32v24" stroke="#2a2421" strokeWidth="2" />
    <path d="M60 20h124v5H60z" fill="#1f1c1b" />
    <path d="M46 64h164v38H46z" fill="#2b2624" />
    <path d="M94 70h108v32H94z" fill="#f0c374" />
    <path d="M94 70h108v7H94z" fill="#f8dca6" />
    <path d="M112 70v32M134 70v32M156 70v32M178 70v32" stroke="#2b2624" strokeWidth="2" />
    <path d="M118 92h14v10M160 90h12m-9 0v12" fill="none" stroke="#8a5a34" strokeWidth="2" />
    <path d="M54 70h30v32H54z" fill="#a9714a" />
    <path d="M60 70v32M66 70v32M72 70v32M78 70v32" stroke="#8a5636" />
    <path d="M42 61h172v5H42z" fill="#e8e3da" />
    <path d="M36 101h184v5H36z" fill="#b08a63" />
    <path d="M58 106h150" stroke="#000" strokeOpacity=".18" strokeWidth="3" />
  </svg>
);

/** A floor plan: outer walls, rooms and door swings. */
const PLAN = (
  <svg aria-hidden="true" viewBox="0 0 64 48" className="h-12 w-16 shrink-0 rounded-md border border-[var(--sk-line)]" fill="none" stroke="var(--sk-fg2)">
    <path d="M5 5h54v38H38m-8 0H5V5" strokeWidth="2.400" />
    <path d="M26 5v13m0 8v4H5M26 24h11m8 0h14M42 24v19M15 30v13" strokeWidth="1.400" />
    <path d="M26 18a8 8 0 0 1 8 8h-8M37 24a8 8 0 0 0 8 8v-8M30 43a8 8 0 0 1 8-8v8" strokeWidth=".8" />
    <path d="M9 9h10v7H9zM48 9h7v9h-7z" strokeWidth=".8" />
  </svg>
);

/** Rail state for presets that have their own collapse button. */
function useCollapse() {
  const [collapsed, setCollapsed] = useState(false);
  const button = <SidebarAction framed label="Collapse sidebar" icon={<PanelLeft />} onClick={() => setCollapsed(true)} />;
  return { collapsed, setCollapsed, button };
}

const HOURLY = [4, 3, 2, 2, 3, 5, 7, 10, 13, 16, 19, 17, 15, 13, 14, 17, 20, 18, 15, 12, 10, 8, 7, 5];

const random = createRandom("sidebar-blocks");
const HEAT = Array.from({ length: 7 }, (_, day) =>
  Array.from({ length: 24 }, (_, hour) => Math.round(Math.max(0, 40 - Math.abs(hour - 13) * 4) * (day > 4 ? 0.5 : 1) * random.range(0.7, 1.2))),
);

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
  const { collapsed, setCollapsed, button } = useCollapse();
  return (
    <SidebarKit contained surface="cream" collapsed={collapsed} onCollapsedChange={setCollapsed} defaultActiveId="notebook" label="Fernwick sidebar">
      <SidebarHeader
        name="Fernwick"
        nameClassName="font-serif text-[21px]"
        logo={<Tile brand="Fernwick" />}
        actions={button}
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

function AnalyticsPreset() {
  const [workspace, setWorkspace] = useState("WEB");
  return (
    <SidebarKit contained surface="night" defaultActiveId="overview" label="Orbiq sidebar">
      <SidebarHeader name="Orbiq" logo={<Tile brand="Orbiq" />} workspace={workspace} onWorkspaceClick={() => setWorkspace(workspace === "WEB" ? "APP" : "WEB")} className="pb-3" />
      <SidebarSection>
        <SidebarHeat data={HEAT} value="3,072" caption="active readers" />
      </SidebarSection>
      <SidebarSection className="pt-2">
        <SidebarItem id="overview" icon={<LayoutGrid />} label="Overview" />
        <SidebarItem id="events" icon={<AudioLines />} label="Events" count={96} />
        <SidebarItem id="funnels" icon={<Funnel />} label="Funnels" />
      </SidebarSection>
      <SidebarSection label="Saved reports" action={<SidebarAction label="Save a report" icon={<Plus />} />}>
        <SidebarSpark
          rows={[
            { id: "activation", label: "Activation", value: "61.3%", points: [3, 4, 3, 5, 5, 7, 6, 9] },
            { id: "trial", label: "Trial to paid", value: "11.2%", points: [8, 7, 8, 6, 5, 6, 4, 3], tone: "warn" },
            { id: "retention", label: "Retention", value: "38.9%", points: [4, 5, 5, 4, 6, 6, 8, 7] },
          ]}
        />
      </SidebarSection>
      <SidebarSection divider label="Data sources" action={<SidebarAction label="Add a data source" icon={<Plus />} />}>
        <SidebarItem icon={<Activity />} label="Product events" trailing={<SidebarStatus label="Connected" dotOnly />} />
        <SidebarItem icon={<Database />} label="Warehouse" trailing={<SidebarStatus label="Connected" dotOnly />} />
      </SidebarSection>
      <SidebarFooter name="Dimas Hartono" role="Growth team" divider={false} action={<SidebarAction label="Account settings" icon={<SlidersHorizontal />} />} />
    </SidebarKit>
  );
}

const VOICES = [
  { name: "Amara", meta: "KE · Conversational" },
  { name: "Teo", meta: "PT · Narration" },
  { name: "Juno", meta: "CA · Editorial" },
];

function VoicePreset() {
  const { collapsed, setCollapsed, button } = useCollapse();
  const [voice, setVoice] = useState(VOICES[0].name);
  const [playing, setPlaying] = useState(false);
  return (
    <SidebarKit contained surface="night" collapsed={collapsed} onCollapsedChange={setCollapsed} defaultActiveId="speech" label="Driftwell sidebar">
      <SidebarHeader name="Driftwell" logo={<Tile brand="Driftwell" />} actions={button} />
      <SidebarPrimary label="Create audio" shortcut="⌘ N" />
      <SidebarSection>
        <SidebarItem id="speech" icon={<AudioLines />} label="Text to speech" />
        <SidebarItem id="dubbing" icon={<Globe />} label="Dubbing" badge="Beta" />
        <SidebarItem id="projects" icon={<Layers />} label="Projects" count={11} />
      </SidebarSection>
      <SidebarSection divider label="Voice library" action={<SidebarAction label="Add a voice" icon={<Plus />} />}>
        {VOICES.map(({ name, meta }) => (
          <SidebarItem
            key={name}
            leading={<SidebarAvatar name={name} />}
            label={name}
            meta={meta}
            className={name === voice ? "bg-[var(--sk-hover)]" : undefined}
            onClick={() => setVoice(name)}
            action={{
              label: `Preview ${name}`,
              icon: <Play />,
              onClick: () => {
                setVoice(name);
                setPlaying(true);
              },
            }}
          />
        ))}
      </SidebarSection>
      <SidebarSection label="Engines" action={<SidebarAction label="Engine settings" icon={<SlidersHorizontal />} />}>
        <SidebarItem icon={<AudioLines />} label="Studio engine" trailing={<SidebarStatus label="Default" />} />
        <SidebarItem icon={<Cloud />} label="Cloud engine" trailing={<SidebarStatus label="Standby" tone="muted" />} />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarPlayer
          title="Chapter one intro"
          subtitle={`${voice} · 1.0×`}
          length={32}
          defaultTime={13}
          playing={playing}
          onPlayingChange={setPlaying}
          action={<SidebarAction label="Track options" icon={<Ellipsis />} />}
        />
      </SidebarSection>
      <SidebarFooter>
        <div className="flex h-10 items-center gap-3 pl-2.5">
          <SidebarMeter variant="ring" card={false} label="Credits used" value={41} max={90} />
          <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--sk-muted)] tabular-nums">41k of 90k credits</span>
          <SidebarAvatar name="Sari Wulandari" decorative={false} />
        </div>
      </SidebarFooter>
    </SidebarKit>
  );
}

const ROLES = [
  {
    title: "Product designer",
    stages: [
      { id: "applied", label: "Applied", value: 23 },
      { id: "screen", label: "Screening", value: 12 },
      { id: "interview", label: "Interview", value: 7 },
      { id: "offer", label: "Offer", value: 3 },
    ],
  },
  {
    title: "Data engineer",
    stages: [
      { id: "applied", label: "Applied", value: 31 },
      { id: "screen", label: "Screening", value: 8 },
      { id: "interview", label: "Interview", value: 4 },
      { id: "offer", label: "Offer", value: 1 },
    ],
  },
];

const INTERVIEWS = [
  { name: "Lina Hapsari", meta: "Portfolio review", time: "09:30" },
  { name: "Owen Brandt", meta: "Design exercise", time: "13:00" },
  { name: "Kofi Mensah", meta: "Team interview", time: "15:45" },
];

const PEOPLE = [
  { name: "Yusuf Ramli", meta: "Design lead" },
  { name: "Clara Vance", meta: "Engineering" },
  { name: "Ayu Kirana", meta: "People partner" },
  { name: "Mateo Ruiz", meta: "Hiring manager" },
];

function HiringPreset() {
  const [role, setRole] = useState(0);
  const { title, stages } = ROLES[role];
  return (
    <SidebarKit contained defaultActiveId="candidates" label="Mosaiq sidebar">
      <SidebarHeader
        name="Mosaiq"
        logo={<Tile brand="Mosaiq" />}
        actions={
          <>
            <SidebarAction label="Notifications" icon={<Bell />} />
            <SidebarAction framed label="Add a candidate" icon={<Plus />} />
          </>
        }
      />
      <SidebarTabs
        tabs={[
          {
            id: "hiring",
            label: "Hiring",
            content: (
              <>
                <SidebarSection>
                  <SidebarItem id="inbox" icon={<Inbox />} label="Inbox" badge={4} badgeTone="solid" />
                  <SidebarItem id="roles" icon={<Briefcase />} label="Open roles" count={7} />
                  <SidebarItem id="candidates" icon={<UsersRound />} label="Candidates" count={96} />
                </SidebarSection>
                <SidebarSection divider>
                  <SidebarStages title={title} icon={<PenTool />} onTitleClick={() => setRole((role + 1) % ROLES.length)} stages={stages} />
                </SidebarSection>
                <SidebarSection label="Today" action={<SidebarAction label="Open calendar" icon={<CalendarDays />} />}>
                  {INTERVIEWS.map(({ name, meta, time }) => (
                    <SidebarItem
                      key={name}
                      leading={<SidebarAvatar name={name} />}
                      label={name}
                      meta={meta}
                      value={time}
                      trailing={<Video role="img" aria-label="Video call" className="size-4 text-[var(--sk-amber)]" />}
                    />
                  ))}
                </SidebarSection>
              </>
            ),
          },
          {
            id: "people",
            label: "People",
            content: (
              <SidebarSection label="Your panel" action={<SidebarAction label="Invite someone" icon={<Plus />} />}>
                {PEOPLE.map(({ name, meta }) => (
                  <SidebarItem key={name} id={name} leading={<SidebarAvatar name={name} />} label={name} meta={meta} />
                ))}
              </SidebarSection>
            ),
          },
          {
            id: "reports",
            label: "Reports",
            content: (
              <>
                <SidebarSection label="This quarter">
                  <SidebarSpark
                    rows={[
                      { id: "applications", label: "Applications", value: "214", points: [3, 4, 6, 5, 7, 8, 8, 9] },
                      { id: "days", label: "Days to hire", value: "26", points: [9, 8, 8, 7, 6, 6, 5, 4], tone: "warn" },
                      { id: "accepted", label: "Offers taken", value: "82%", points: [5, 5, 6, 6, 7, 6, 8, 8] },
                    ]}
                  />
                </SidebarSection>
                <SidebarSection divider label="Exports">
                  <SidebarItem id="funnel" icon={<FileText />} label="Funnel summary" count="PDF" />
                  <SidebarItem id="sources" icon={<FileText />} label="Source quality" count="CSV" />
                </SidebarSection>
              </>
            ),
          },
        ]}
      />
      <SidebarSection bottom>
        <SidebarItem id="scorecards" icon={<PencilLine />} label="Scorecards due" badge={2} badgeTone="warn" />
      </SidebarSection>
      <SidebarFooter name="Nadia Kusuma" role="Recruiting lead" people={["Yusuf Ramli", "Clara Vance", "Ayu Kirana"]} />
    </SidebarKit>
  );
}

const RUNS = [
  { id: "cite", label: "Answer grounding", meta: "#061 · Running", value: "58%", done: 58, tone: "text-[var(--sk-fg)]" },
  { id: "tools", label: "Tool choice", meta: "#060 · 3h ago", value: "93/100", done: 93, tone: "text-[var(--sk-green)]" },
  { id: "search", label: "Search recall", meta: "#059 · Monday", value: "81/100", done: 81, tone: "text-[var(--sk-amber)]" },
];

const MODELS = [
  { name: "Model A", on: true, color: "text-[#b4613f]" },
  { name: "Model B", on: true, color: "text-[#3f6fc4]" },
  { name: "Model C", on: false, color: "text-[#7a55b8]" },
];

function EvalsPreset() {
  const { Mark } = getPlaceholderBrand("Quorvex");
  return (
    <SidebarKit
      contained
      defaultWidth={308}
      defaultActiveId="experiments"
      label="Quorvex sidebar"
      rail={
        <SidebarRail
          logo={<Mark />}
          items={[
            { id: "experiments", label: "Experiments", icon: <Layers /> },
            { id: "assistants", label: "Assistants", icon: <Sparkles /> },
            { id: "sets", label: "Data sets", icon: <Box /> },
            { id: "pipelines", label: "Pipelines", icon: <Workflow /> },
            { id: "charts", label: "Charts", icon: <ChartNoAxesColumn /> },
          ]}
          footer={
            <>
              <SidebarAction label="Settings" icon={<SlidersHorizontal />} />
              <SidebarAvatar name="Bayu Santoso" size={32} decorative={false} />
            </>
          }
        />
      }
    >
      <SidebarHeader name="Quorvex" logo={false} actions={<SidebarAction framed label="New experiment" icon={<Plus />} />} />
      <SidebarSearch placeholder="Search runs" />
      <SidebarSection>
        <SidebarItem id="experiments" icon={<Layers />} label="Experiments" count={9} />
        <SidebarItem id="sets" icon={<Box />} label="Data sets" count={6} />
        <SidebarItem id="scorers" icon={<Target />} label="Scorers" count={4} />
      </SidebarSection>
      <SidebarSection label="Model pool" action={<SidebarAction label="Pool settings" icon={<SlidersHorizontal />} />}>
        {MODELS.map(({ name, on, color }) => (
          <SidebarItem key={name} interactive={false} icon={<Sparkles className={color} />} label={name} trailing={<SidebarSwitch label={`Use ${name}`} defaultChecked={on} />} />
        ))}
      </SidebarSection>
      <SidebarSection divider label="Recent runs" action={<SidebarAction label="Run options" icon={<Ellipsis />} />}>
        {RUNS.map(({ id, label, meta, value, done, tone }) => (
          <SidebarItem key={id} id={id} leading={<SidebarMeter variant="ring" card={false} label={`${label} score`} value={done} className={tone} />} label={label} meta={meta} value={value} />
        ))}
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarMeter label="Monthly spend" value={57} max={150} valueLabel="38%" footerStart="$57.00 / $150" onOpen={() => {}} />
      </SidebarSection>
      <SidebarPrimary label="Compare models" icon={<Layers />} shortcut="⌘ ↵" className="pt-2" />
    </SidebarKit>
  );
}

const DEALS = [
  { brand: "Nimbra", stage: "Renewal review", value: "$21,600", when: "Today" },
  { brand: "Lumivo", stage: "Quote sent", value: "$16,800", when: "Thu" },
  { brand: "Brightloom", stage: "Negotiation", value: "$7,450", when: "Fri" },
];

/** A light tile with a company mark. */
function Company({ brand }: { brand: string }) {
  const { Mark } = getPlaceholderBrand(brand);
  return (
    <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg border border-[var(--sk-line)] bg-[var(--sk-card)]">
      <Mark className="size-[18px]" />
    </span>
  );
}

function DealsPreset() {
  return (
    <SidebarKit contained surface="cream" defaultActiveId="pipeline" label="Corvane sidebar">
      <SidebarHeader
        name="Corvane"
        nameClassName="font-serif text-[21px]"
        logo={<Tile brand="Corvane" />}
        actions={
          <>
            <SidebarAction label="Search deals" icon={<Search />} />
            <SidebarAction framed label="New deal" icon={<Plus />} />
          </>
        }
      />
      <SidebarTabs
        tabs={[
          {
            id: "mine",
            label: "My deals",
            content: (
              <>
                <SidebarSection>
                  <SidebarItem id="inbox" icon={<Inbox />} label="Inbox" badge={3} />
                  <SidebarItem id="pipeline" icon={<Briefcase />} label="Pipeline" count={19} />
                  <SidebarItem id="meetings" icon={<CalendarDays />} label="Meetings" count={2} />
                </SidebarSection>
                <SidebarSection className="pt-2">
                  <SidebarMeter variant="ticks" monoLabel label="Q3 target" value={162} max={220} valueLabel="73.6%" headline="$162k" headlineNote="of $220k" status={{ label: "On track" }} />
                </SidebarSection>
                <SidebarSection collapsible label="Closing this week">
                  {DEALS.map(({ brand, stage, value, when }) => (
                    <SidebarItem key={brand} id={brand} leading={<Company brand={brand} />} label={brand} meta={stage} value={value} valueMeta={when} />
                  ))}
                </SidebarSection>
              </>
            ),
          },
          {
            id: "team",
            label: "Team",
            content: (
              <SidebarSection label="Open by owner">
                {[
                  { name: "Citra Anggraini", value: "$64,200", deals: "8 deals" },
                  { name: "Hugo Lindqvist", value: "$41,900", deals: "5 deals" },
                  { name: "Priya Nair", value: "$33,050", deals: "6 deals" },
                ].map(({ name, value, deals }) => (
                  <SidebarItem key={name} id={name} leading={<SidebarAvatar name={name} />} label={name} value={value} valueMeta={deals} />
                ))}
              </SidebarSection>
            ),
          },
          {
            id: "forecast",
            label: "Forecast",
            content: (
              <SidebarSection label="Likely to close">
                <SidebarItem id="july" icon={<CalendarDays />} label="July" value="$58,400" />
                <SidebarItem id="august" icon={<CalendarDays />} label="August" value="$72,100" />
                <SidebarItem id="september" icon={<CalendarDays />} label="September" value="$49,800" />
              </SidebarSection>
            ),
          },
        ]}
      />
      <SidebarSection divider label="Connected" action={<SidebarAction label="Connect an app" icon={<Plus />} />}>
        <SidebarItem icon={<Users />} label="Contact book" trailing={<span className="font-mono text-xs text-[var(--sk-muted)]">4m ago</span>} />
        <SidebarItem icon={<Mail />} label="Mail" trailing={<Check role="img" aria-label="Synced" className="size-4" />} />
      </SidebarSection>
      <SidebarFooter name="Citra Anggraini" role="Sales lead" people={["Hugo Lindqvist", "Priya Nair", "Raka Putra"]} />
    </SidebarKit>
  );
}

function OrdersPreset() {
  const [site, setSite] = useState("WH-03");
  return (
    <SidebarKit contained defaultActiveId="orders" label="Tessaly sidebar">
      <SidebarHeader surface="night" name="Tessaly" logo={<Tile brand="Tessaly" />} workspace={site} onWorkspaceClick={() => setSite(site === "WH-03" ? "WH-07" : "WH-03")}>
        <SidebarSearch placeholder="Order or tracking ID" />
      </SidebarHeader>
      <SidebarSection className="pt-2">
        <SidebarItem id="overview" icon={<LayoutGrid />} label="Overview" />
        <SidebarItem id="orders" icon={<ShoppingBag />} label="Orders" badge={58} />
        <SidebarItem id="shipments" icon={<Send />} label="Shipments" count={14} />
      </SidebarSection>
      <SidebarSection label="Sales channels" action={<SidebarAction label="Add a channel" icon={<Plus />} />}>
        <SidebarItem id="main" icon={<Store />} label="Main store" count={31} />
        <SidebarItem id="outlet" icon={<Tag />} label="Outlet" count={7} />
      </SidebarSection>
      <SidebarSection divider label="Low stock" status={<span className="rounded-md bg-[color-mix(in_srgb,var(--sk-mark)_16%,var(--sk-bg))] px-1.5 font-mono text-[11px] text-[var(--sk-amber)]">3</span>}>
        <SidebarItem id="shoe" leading={SHOE} label="Trail runner" meta="RN-18 · Clay" value="3 left" valueTone="warn" />
        <SidebarItem id="watch" leading={WATCH} label="Dial watch" meta="DW-05 · Steel" value="5 left" valueTone="warn" />
        <SidebarItem id="headphones" leading={HEADPHONES} label="Desk headphones" meta="HP-11 · Ink" value="1 left" valueTone="warn" />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarMeter
          variant="ring"
          label="Orders packed"
          value={11}
          max={16}
          leading={
            <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-[10px] bg-[#e8bd45] text-[#2a2210]">
              <Truck className="size-6" />
            </span>
          }
          title="Courier pickup"
          subtitle="Today, 15:45"
          footerStart="11 of 16 packed"
          onOpen={() => {}}
        />
      </SidebarSection>
      <SidebarFooter name="Rio Mahendra" role="Warehouse lead" action={<SidebarAction label="Account settings" icon={<SlidersHorizontal />} />} />
    </SidebarKit>
  );
}

function ProjectsPreset() {
  return (
    <SidebarKit contained surface="cream" defaultActiveId="drawings" label="Halvane sidebar">
      <SidebarHeader
        name="Halvane"
        nameClassName="font-serif text-[21px]"
        logo={<Tile brand="Halvane" />}
        actions={<SidebarAction label="Switch project" icon={<ChevronsUpDown />} />}
        cover={{ art: HOUSE, title: "Larkspur House", meta: "B–017 / Design", people: ["Larasati Dewi", "Jonas Weber", "Tariq Aziz"] }}
      />
      <SidebarSection>
        <SidebarItem id="overview" icon={<LayoutGrid />} label="Project overview" />
        <SidebarTree
          id="drawings"
          icon={<Layers />}
          label="Drawings"
          count={27}
          items={[
            { id: "plans", code: "A1", label: "Plans", count: 11 },
            { id: "elevations", code: "A2", label: "Elevations", count: 9 },
            { id: "sections", code: "A3", label: "Sections", count: 7 },
          ]}
        />
        <SidebarItem id="queries" icon={<MessageSquareText />} label="Site queries" badge={2} />
      </SidebarSection>
      <SidebarSection divider label="Linked files" action={<SidebarAction label="Link a file" icon={<Plus />} />}>
        <SidebarItem id="model" icon={<Box />} label="Site model" count="v9" />
        <SidebarItem id="floor" icon={<Ruler />} label="Ground floor plan" count="v04" />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarMeter
          variant="none"
          label="Ground floor"
          leading={PLAN}
          title="Ground floor"
          subtitle="A1.02 · Revision 04"
          footerStart={<SidebarStatus label="In review" tone="warn" />}
          footerEnd="3 comments"
          onOpen={() => {}}
        />
      </SidebarSection>
      <SidebarFooter name="Larasati Dewi" role="Project architect" divider={false} action={<SidebarAction label="Switch account" icon={<ChevronsUpDown />} />} />
    </SidebarKit>
  );
}

/** Three events on the 14th; the other days have one or two. */
const BOOKINGS = ["2026-05-05", "2026-05-07", "2026-05-11", "2026-05-14", "2026-05-14", "2026-05-14", "2026-05-15", "2026-05-19", "2026-05-27"];

function CalendarPreset() {
  const { collapsed, setCollapsed, button } = useCollapse();
  const [local, setLocal] = useState(true);
  return (
    <SidebarKit contained collapsed={collapsed} onCollapsedChange={setCollapsed} defaultActiveId="schedule" label="Brightloom sidebar">
      <SidebarHeader
        name="Brightloom"
        logo={<Tile brand="Brightloom" />}
        actions={
          <>
            <SidebarAction framed label="New event" icon={<Plus />} />
            {button}
          </>
        }
      />
      <SidebarSection>
        <SidebarCalendar today="2026-05-14" events={BOOKINGS} />
      </SidebarSection>
      <SidebarSection className="pt-2">
        <SidebarItem id="schedule" icon={<CalendarDays />} label="My schedule" count={3} />
        <SidebarItem id="availability" icon={<Clock />} label="Availability" />
        <SidebarItem id="booking" icon={<Link2 />} label="Booking links" count={4} />
      </SidebarSection>
      <SidebarSection divider label="Thu, 14 May" action={<SidebarAction label="Day options" icon={<Ellipsis />} />}>
        <SidebarAgenda
          events={[
            { id: "review", time: "09:15", title: "Sprint review", meta: "30 min · Video", people: ["Raka Putra", "Sana Malik"] },
            { id: "call", time: "11:30", title: "Partner call", meta: "45 min · Phone", tone: "warn", people: ["Tomas Ferri", "Aiko Mori"] },
            { id: "plan", time: "15:00", title: "Roadmap hour", meta: "60 min · Studio", tone: "muted", people: ["Intan Permata", "Jonas Weber", "Priya Nair"] },
          ]}
        />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarItem interactive={false} icon={<Globe />} label="Show local time" trailing={<SidebarSwitch label="Show local time" checked={local} onCheckedChange={setLocal} />} />
      </SidebarSection>
      <SidebarSection divider>
        <SidebarFlow
          card={false}
          arrows={false}
          meta={local ? "UTC +07:00" : "UTC +00:00"}
          steps={[
            { label: "Calendar", icon: <CalendarDays className="text-[#3f6fc4]" /> },
            { label: "Video calls", icon: <Video className="text-[#8a5a14]" /> },
            { label: "Phone", icon: <Phone className="text-[#3f7054]" /> },
          ]}
        />
      </SidebarSection>
      <SidebarFooter name="Intan Permata" role="Personal calendar" action={<SidebarAction label="Switch account" icon={<ChevronsUpDown />} />} />
    </SidebarKit>
  );
}

/** Ready-made sidebars, built only from the kit's parts. */
export const presets: { value: string; label: string; Preset: () => ReactNode }[] = [
  { value: "workflows", label: "Workflows", Preset: WorkflowsPreset },
  { value: "analytics", label: "Analytics", Preset: AnalyticsPreset },
  { value: "research", label: "Research", Preset: ResearchPreset },
  { value: "voice", label: "Voice", Preset: VoicePreset },
  { value: "hiring", label: "Hiring", Preset: HiringPreset },
  { value: "evals", label: "Evals", Preset: EvalsPreset },
  { value: "deals", label: "Deals", Preset: DealsPreset },
  { value: "orders", label: "Orders", Preset: OrdersPreset },
  { value: "projects", label: "Projects", Preset: ProjectsPreset },
  { value: "calendar", label: "Calendar", Preset: CalendarPreset },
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
  const picker = useRef<HTMLDivElement>(null);

  // On narrow screens the picker scrolls; keep the chosen entry in view without moving the page.
  useEffect(() => {
    const box = picker.current;
    const item = box?.querySelector('[aria-checked="true"]');
    if (!box || !item) return;
    const outer = box.getBoundingClientRect();
    const inner = item.getBoundingClientRect();
    box.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
  }, [value]);

  return (
    <div className="flex w-full max-w-4xl flex-col items-center gap-3">
      <div ref={picker} className="max-w-full min-w-0 overflow-x-auto p-1 [scrollbar-width:none]">
        <SegmentedControl
          aria-label="Sidebar preset"
          value={value}
          onValueChange={setValue}
          options={presets.map(({ value: id, label }) => ({ value: id, label }))}
          className="sm:flex-wrap sm:justify-center sm:gap-y-2"
        />
      </div>
      <div className="relative flex h-[852px] w-full overflow-hidden rounded-2xl border border-border bg-surface-2">
        <Preset key={value} />
        <Placeholder />
      </div>
    </div>
  );
}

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
