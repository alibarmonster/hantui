import { demoCss } from "@/lib/docs/demo-css";

/** Puts one component's demo styles in the page, so its server-rendered demo shows at the first paint. */
export async function DemoCss({ slug }: { slug: string }) {
  return <style dangerouslySetInnerHTML={{ __html: await demoCss(slug) }} />;
}
