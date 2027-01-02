"use client";

import { createElement, lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { demoLoaders } from "@/content/demos";

// The demos' stylesheet: started as soon as this code runs, and awaited below so no demo ever mounts without it.
const loadStyles = () => import("./demo-styles");
if (typeof window !== "undefined") void loadStyles().catch(() => {});

const cache = new Map<string, LazyExoticComponent<ComponentType>>();

function loadDemo(slug: string, name: string) {
  const key = `${slug}:${name}`;
  let demo = cache.get(key);
  if (!demo) {
    demo = lazy(async () => {
      const loader = demoLoaders[slug];
      if (!loader) throw new Error(`No demo registered for "${slug}" in src/content/demos.ts`);
      const [mod] = await Promise.all([loader(), loadStyles()]);
      const component = mod[name];
      if (typeof component !== "function") throw new Error(`demo.tsx for "${slug}" has no export "${name}"`);
      return { default: component as ComponentType };
    });
    cache.set(key, demo);
  }
  return demo;
}

export function DemoFallback() {
  return (
    <div className="flex items-center gap-1.5" role="status" aria-label="Loading preview">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 animate-pulse rounded-full bg-border"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </div>
  );
}

export function DemoRenderer({ slug, name }: { slug: string; name: string }) {
  return (
    <>
      {/* site.css shows the dots and hides the demo; DemoCss on the page, or full.css, swaps them once the demo's classes are in. */}
      <div className="demo-wait">
        <DemoFallback />
      </div>
      <div className="demo-gate">
        <Suspense fallback={<DemoFallback />}>{createElement(loadDemo(slug, name))}</Suspense>
      </div>
    </>
  );
}
