import { SiteLink } from "@/components/site/site-link";
import { ArrowRight } from "lucide-react";
import { InstallTabs } from "@/components/site/code-block";
import { Anatomy } from "@/components/site/landing/anatomy";
import { CategoryShelf, type ShelfCategory } from "@/components/site/landing/category-shelf";
import { LandingHero } from "@/components/site/landing/hero";
import { LandingWall, type WallItem } from "@/components/site/landing/wall";
import { NewBadge } from "@/components/site/sidebar-nav";
import { installTarget, siteConfig } from "@/config/site";
import { releaseAnchor, releases } from "@/content/changelog";
import { categories, getComponent, readyComponents, type CategoryId } from "@/content/components";
import { firstVariant } from "@/lib/docs/previews";
import { componentFiles, readProjectFile } from "@/lib/docs/source";
import { highlight } from "@/lib/docs/highlight";

// Structured data: the site, and the library as source code.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: siteConfig.name, url: siteConfig.url, description: siteConfig.description },
    {
      "@type": "SoftwareSourceCode",
      name: siteConfig.name,
      description: siteConfig.description,
      codeRepository: siteConfig.github,
      programmingLanguage: ["TypeScript", "React"],
      runtimePlatform: "Next.js",
      license: "https://opensource.org/licenses/MIT",
    },
  ],
};

/** The six components on the opening wall, in order. */
const WALL = ["card-wallet", "clothesline-cards", "wallet-agent-chat", "token-swap-widget", "ring-reel", "glyph-map-card"];
/** The component that stands for each category: the one you'd recognize it by, not the first in the list. */
const COVERS: Record<CategoryId, string> = {
  buttons: "tactile-button",
  inputs: "money-input",
  toggles: "stack-swap-figure",
  overlays: "banner-stack",
  navigation: "dock",
  navbars: "duo-panel-menu",
  text: "ink-swell-headline",
  data: "activity-rings",
  cards: "foil-ticket-reel",
  media: "petal-shutter-portrait",
  ai: "material-mascot",
  "web3-wallet": "nft-card",
  "web3-defi": "price-chart",
  marketing: "street-poster-wall",
  shaders: "ascii-koi-pond",
  orbits: "dotted-globe",
  galleries: "shelf-gallery",
  surfaces: "foil-card-drift",
  markets: "market-card",
  billing: "coin-drop-bank",
  "html-canvas": "crt-terminal",
  studio: "retro-desktop-hero",
};
const ANATOMY_LINES = 26;

const dateFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/** A landing section heading, with an optional line under it. */
function SectionTitle({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-10 max-w-2xl">
      <h2 id={id} className="text-[clamp(2rem,4.5vw,3.5rem)] leading-[1] font-semibold tracking-[-0.035em] text-balance text-foreground">
        {title}
      </h2>
      {children ? <p className="mt-4 text-[17px] leading-[1.6] text-pretty text-text-secondary">{children}</p> : null}
    </div>
  );
}

export default async function HomePage() {
  // Every number on this page comes from the catalog and the changelog.
  const latestShipped = releases.find((r) => r.date);
  const release = latestShipped
    ? { version: latestShipped.version, anchor: releaseAnchor(latestShipped.version), title: latestShipped.title, added: readyComponents.filter((c) => c.version === latestShipped.version).length }
    : null;

  const wall: WallItem[] = await Promise.all(
    WALL.map(async (slug) => {
      const { name, category, description } = getComponent(slug)!;
      return { slug, name, category, description, variant: await firstVariant(slug) };
    }),
  );

  const shelf: ShelfCategory[] = await Promise.all(
    categories.map(async ({ id, name }) => ({
      id,
      name,
      count: readyComponents.filter((r) => r.category === id).length,
      preview: { slug: COVERS[id], variant: await firstVariant(COVERS[id]) },
    })),
  );

  const anatomySource = await readProjectFile(componentFiles("hold-to-confirm-button").component);
  const anatomyHtml = await highlight(anatomySource.split("\n").slice(0, ANATOMY_LINES).join("\n"));

  const recent = releases.slice(0, 3);
  const added = (version: string) => readyComponents.filter((c) => c.version === version).length;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <LandingHero
        subhead={`${readyComponents.length} React components that move, work from the keyboard and calm down when asked to. Copy the source or install with the shadcn CLI.`}
        installCommand={`npx shadcn@latest add ${installTarget("lens-tab-bar")}`}
        release={release}
      />

      <LandingWall items={wall} />

      <section aria-labelledby="categories" className="mx-auto max-w-[1600px] scroll-mt-20 px-4 pt-24 sm:px-6 md:pt-36">
        <SectionTitle id="categories" title="Find yours by looking.">
          {categories.length} categories, from buttons to WebGL backgrounds, each with one of its components running.
        </SectionTitle>
        <CategoryShelf categories={shelf} />
      </section>

      <section aria-labelledby="anatomy" className="mx-auto max-w-[1600px] px-4 pt-24 sm:px-6 md:pt-36" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 900px" }}>
        <SectionTitle id="anatomy" title="Anatomy of a component.">
          Every component ships with keyboard support, a visible focus ring, a reduced-motion fallback and tokens that follow your theme. Flip the switches and watch this one change.
        </SectionTitle>
        <Anatomy
          files={["hold-to-confirm-button.tsx", "demo.tsx", "docs.ts"]}
          source={<div dangerouslySetInnerHTML={{ __html: anatomyHtml }} />}
          sourceLines={anatomySource.split("\n").length}
        />
      </section>

      <section aria-labelledby="install" className="mx-auto max-w-[1600px] px-4 pt-24 sm:px-6 md:pt-36" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 500px" }}>
        <SectionTitle id="install" title="Install it." />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3">
            <h3 className="text-[20px] leading-[1.4] font-semibold text-foreground">With the shadcn CLI</h3>
            <p className="text-[16px] leading-[1.6] text-text-secondary">
              Add the hantui registry to <code className="font-mono text-[0.9em] text-foreground">components.json</code> once, as shown in{" "}
              <SiteLink href="/docs/installation#cli" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
                Installation
              </SiteLink>
              . After that, one command adds a component, its dependencies and the shared helpers.
            </p>
            <InstallTabs kind="dlx" command={`shadcn@latest add ${installTarget("hold-to-confirm-button")}`} />
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="text-[20px] leading-[1.4] font-semibold text-foreground">By copying the source</h3>
            <ol className="list-decimal space-y-2 pl-5 text-[16px] leading-[1.6] text-text-secondary marker:font-mono marker:text-muted-foreground">
              <li>Open a component and switch to its Code tab.</li>
              <li>Copy the file into components/ui in your project.</li>
              <li>Install the packages listed under Manual on the same page.</li>
            </ol>
            <SiteLink href="/docs/installation" className="focus-ring touch-target group inline-flex w-fit items-center gap-1.5 rounded-sm text-[15px] font-semibold text-link underline-offset-4 hover:underline">
              Installation guide
              <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </SiteLink>
          </div>
        </div>
      </section>

      <section aria-labelledby="releases" className="mx-auto max-w-[1600px] px-4 pt-24 pb-24 md:pt-36 md:pb-36 sm:px-6" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 400px" }}>
        <SectionTitle id="releases" title="What's new." />
        <ul className="divide-y divide-border border-y border-border">
          {recent.map((r, i) => (
            <li key={r.version}>
              <SiteLink href={`/changelog#${releaseAnchor(r.version)}`} className="focus-ring group grid gap-1 py-5 sm:grid-cols-[9rem_10rem_minmax(0,1fr)_auto] sm:items-baseline sm:gap-6">
                <span className="flex items-center gap-2 text-[24px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-foreground">
                  v{r.version}
                  {i === 0 ? <NewBadge /> : null}
                </span>
                <span className="text-[15px] text-muted-foreground tabular-nums">{r.date ? dateFormat.format(new Date(`${r.date}T00:00:00Z`)) : "In progress"}</span>
                <span className="text-[16px] leading-[1.6] text-text-secondary group-hover:text-foreground">{r.title}</span>
                <span className="text-[15px] text-muted-foreground tabular-nums">{added(r.version)} components</span>
              </SiteLink>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
