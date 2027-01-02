import type { Metadata } from "next";
import { SiteLink } from "@/components/site/site-link";
import { notFound } from "next/navigation";
import { CodeBlock, InstallTabs } from "@/components/site/code-block";
import { ComponentPreview } from "@/components/site/component-preview";
import { DemoCss } from "@/components/site/demo-css";
import { Callout, PageHeader, Pager, PropsTable, SectionHeading, Step, Steps } from "@/components/site/docs-blocks";
import { DocsPage } from "@/components/site/docs-layout";
import { HtmlCanvasNotice } from "@/components/site/html-canvas-status";
import { NewBadge } from "@/components/site/sidebar-nav";
import type { TocItem } from "@/components/site/toc";
import { installTarget, registryNamespace, registryTemplate, siteConfig } from "@/config/site";
import { getCategory, getComponent, getSiblings, readyComponents } from "@/content/components";
import { docsLoaders } from "@/content/docs";
import { demoUrl, sourceUrl } from "@/lib/docs/code-url";
import { getInstallInfo, tokenCssSnippet, tokenStepIntro } from "@/lib/docs/install";
import { componentFiles, extractDemoVariants, extractProps, readProjectFile } from "@/lib/docs/source";

export const dynamicParams = false;

export function generateStaticParams() {
  return readyComponents.map((entry) => ({ slug: entry.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const entry = getComponent((await params).slug);
  if (!entry) return {};
  return {
    title: entry.name,
    description: `${entry.description} An animated, accessible React component you can copy or install with the shadcn CLI.`,
    // Metadata merges shallowly, so restate the site-wide Open Graph fields alongside the override.
    openGraph: { type: "article", siteName: siteConfig.name, locale: "en_US" },
  };
}

export default async function ComponentPage({ params }: Params) {
  const { slug } = await params;
  const entry = getComponent(slug);
  const loadDocs = docsLoaders[slug];
  if (!entry || entry.status !== "ready" || !loadDocs) notFound();

  const files = componentFiles(slug);
  const [componentSource, demoSource, { docs }, install] = await Promise.all([
    readProjectFile(files.component),
    readProjectFile(files.demo),
    loadDocs(),
    getInstallInfo(slug),
  ]);

  const variants = extractDemoVariants(demoSource).map(({ name, label, code }) => ({
    name,
    label,
    lines: code.trimEnd().split("\n").length,
    src: demoUrl(slug, name),
  }));
  const propGroups = extractProps(componentSource);
  const category = getCategory(entry.category);
  const { prev, next } = getSiblings(slug);
  const libFiles = await Promise.all(
    install.libFiles.map(async (path) => ({ path, source: await readProjectFile(path) })),
  );
  const tokenCss = tokenCssSnippet(install.tokens);

  const toc: TocItem[] = [
    { id: "installation", title: "Installation" },
    { id: "usage", title: "Usage" },
    { id: "api", title: "API reference" },
    { id: "accessibility", title: "Accessibility" },
  ];

  return (
    <DocsPage toc={toc}>
      <PageHeader
        title={entry.name}
        description={entry.description}
        eyebrow={
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted-foreground">
            <SiteLink href={`/components?category=${category.id}`} className="focus-ring rounded-sm text-link hover:underline hover:underline-offset-4">
              {category.name}
            </SiteLink>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[12px] tabular-nums">v{entry.version}</span>
            {entry.isNew ? (
              <>
                <span aria-hidden="true">·</span>
                <NewBadge />
              </>
            ) : null}
          </p>
        }
      />

      {entry.category === "html-canvas" ? <HtmlCanvasNotice className="mb-6" /> : null}

      <DemoCss slug={slug} />
      <ComponentPreview
        slug={slug}
        variants={variants}
        copy={{ name: entry.name, description: entry.description, install: `npx shadcn@latest add ${installTarget(slug)}`, registry: `"${registryNamespace}": "${registryTemplate}"`, usage: docs.usage, source: sourceUrl(files.component) }}
        wide={entry.category === "navbars"}
      />

      <SectionHeading id="installation">Installation</SectionHeading>
      <h3 className="mb-3 text-[15px] font-semibold text-foreground">CLI</h3>
      <InstallTabs kind="dlx" command={`shadcn@latest add ${installTarget(slug)}`} />
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        First time? Add the hantui registry to <code className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">components.json</code> once, as shown in{" "}
        <SiteLink href="/docs/installation#cli" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
          Installation
        </SiteLink>
        .
      </p>

      <h3 id="manual" className="mt-10 mb-5 scroll-mt-24 text-[15px] font-semibold text-foreground">
        Manual
      </h3>
      <Steps>
        <Step title="Install the dependencies">
          <InstallTabs kind="packages" packages={install.manualPackages} />
        </Step>
        <Step title="Add the shared helpers">
          <p className="text-sm leading-6 text-muted-foreground">
            Components use <code className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">cn()</code>{" "}
            from <code className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">lib/utils.ts</code>
            {libFiles.length ? " and the motion tokens below" : ""}. See{" "}
            <SiteLink href="/docs/installation" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
              Installation
            </SiteLink>{" "}
            if you have not set them up yet.
          </p>
          {libFiles.map((file) => (
            <CodeBlock key={file.path} code={file.source} lang="ts" title={file.path.replace(/^src\//, "")} src={sourceUrl(file.path)} collapsible />
          ))}
        </Step>
        {tokenCss ? (
          <Step title="Add the theme tokens">
            <p className="text-sm leading-6 text-muted-foreground">
              {tokenStepIntro(install.tokens)}
            </p>
            <CodeBlock code={tokenCss} lang="css" title="app/globals.css" />
          </Step>
        ) : null}
        <Step title="Copy the source">
          <CodeBlock code={componentSource} title={files.component.replace(/^src\//, "")} src={sourceUrl(files.component)} collapsible />
        </Step>
      </Steps>

      <SectionHeading id="usage">Usage</SectionHeading>
      <CodeBlock code={docs.usage} />

      <SectionHeading id="api">API reference</SectionHeading>
      <PropsTable groups={propGroups} />
      {docs.notes?.length ? (
        <Callout className="mt-5">
          <ul className="list-disc space-y-1 pl-4">
            {docs.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Callout>
      ) : null}

      <SectionHeading id="accessibility">Accessibility</SectionHeading>
      <ul className="space-y-2.5 text-[15px] leading-7 text-muted-foreground">
        {docs.a11y.map((note) => (
          <li key={note} className="flex gap-3">
            <span aria-hidden="true" className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-border" />
            <span>{note}</span>
          </li>
        ))}
      </ul>

      <Pager
        prev={prev ? { href: `/components/${prev.slug}`, title: prev.name } : undefined}
        next={next ? { href: `/components/${next.slug}`, title: next.name } : undefined}
      />
    </DocsPage>
  );
}
