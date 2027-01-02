"use client";

import { AtSign, Mail, Rss } from "lucide-react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { SinkingWordmarkFooter, type SinkingFooterColumn, type SinkingFooterSocial } from "@/components/ui/sinking-wordmark-footer/sinking-wordmark-footer";

const column = (title: string, ...labels: string[]): SinkingFooterColumn => ({ title, links: labels.map((label) => ({ label, href: "#" })) });

const SOCIAL: SinkingFooterSocial[] = [
  { label: "Newsletter", href: "#", icon: <Mail className="size-[18px]" aria-hidden="true" /> },
  { label: "Updates feed", href: "#", icon: <Rss className="size-[18px]" aria-hidden="true" /> },
  { label: "Community", href: "#", icon: <AtSign className="size-[18px]" aria-hidden="true" /> },
];

const logo = (name: string) => <PlaceholderLogo brand={getPlaceholderBrand(name)} className="text-2xl" />;

const FRAME = "overflow-hidden rounded-2xl border border-border";

/** The word stands in a sky while hills cross in front of it. */
export function Default() {
  return <SinkingWordmarkFooter wordmark="Driftwell" brand={logo("Driftwell")} social={SOCIAL} className={FRAME} />;
}

/** The letters run out into blur. */
export function Fog() {
  return (
    <SinkingWordmarkFooter
      ending="fog"
      wordmark="Lumivo"
      brand={logo("Lumivo")}
      description="One inbox for briefs, drafts and the notes around them."
      social={SOCIAL}
      columns={[column("Product", "Inbox", "Drafts", "Pricing"), column("Studio", "About", "Journal", "Careers"), column("Help", "Guides", "Contact", "Status")]}
      className={FRAME}
    />
  );
}

/** Hairline letters and a light that fills them, and the dark fade for the quietest pages. */
export function TorchAndGround() {
  return (
    <div className="flex w-full flex-col gap-6">
      <SinkingWordmarkFooter
        ending="torch"
        wordmark="Orbiq"
        brand={logo("Orbiq")}
        description="Move the pointer over the name, or let the light find its own way."
        columns={[column("Resources", "Docs", "Status", "Security"), column("Support", "Help center", "Contact"), column("Legal", "Privacy", "Terms")]}
        className={FRAME}
      />
      <SinkingWordmarkFooter
        ending="ground"
        wordmark="Halvane"
        brand={logo("Halvane")}
        description="Invoices and hours for people who work on their own."
        columns={[column("Product", "Invoices", "Timer", "Reports"), column("Company", "About", "Journal"), column("Legal", "Privacy", "Terms")]}
        className={FRAME}
      />
    </div>
  );
}
