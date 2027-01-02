import { FileCode2, Terminal } from "lucide-react";
import { previewOf } from "@/lib/docs/code-preview";
import { highlight, type CodeLanguage } from "@/lib/docs/highlight";
import { CodeFrame } from "./code-frame";
import { InstallTabsClient } from "./install-tabs";
import { dlxCommand, installPackagesCommand, packageManagers, type PackageManager } from "./package-manager";

export async function CodeBlock({
  code,
  lang = "tsx",
  title,
  collapsible,
  src,
  className,
}: {
  code: string;
  lang?: CodeLanguage;
  title?: string;
  collapsible?: boolean;
  /** For a collapsible block: where the full code is served (see lib/docs/code-url.ts), so the page carries only its first lines. */
  src?: string;
  className?: string;
}) {
  const preview = collapsible && src ? previewOf(code) : null;
  const html = await highlight(preview ?? code, lang);
  const icon =
    lang === "bash" ? (
      <Terminal className="size-3.5" aria-hidden="true" />
    ) : (
      <FileCode2 className="size-3.5" aria-hidden="true" />
    );
  return (
    <CodeFrame
      html={html}
      src={preview === null ? undefined : src}
      lines={code.trimEnd().split("\n").length}
      title={title}
      icon={title ? icon : undefined}
      collapsible={collapsible}
      className={className}
    />
  );
}

/** A shell command rendered once per package manager, with tabs to switch. */
export async function InstallTabs(
  props: { kind: "dlx"; command: string } | { kind: "packages"; packages: string[] },
) {
  const entries = await Promise.all(
    packageManagers.map(async (pm) => {
      const text = props.kind === "dlx" ? dlxCommand(pm, props.command) : installPackagesCommand(pm, props.packages);
      return [pm, { text, html: await highlight(text, "bash") }] as const;
    }),
  );
  return <InstallTabsClient commands={Object.fromEntries(entries) as Record<PackageManager, { text: string; html: string }>} />;
}
