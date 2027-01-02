import { categories, components } from "./components";

/** One category in the sidebar: only what its links show, so pages don't carry every description. */
export interface NavSection {
  id: string;
  /** Heading above the first category of a group, e.g. "Web3". */
  group?: string;
  name: string;
  total: number;
  /** Slug, name, and 1 when the component is new in this release. */
  items: (readonly [slug: string, name: string, isNew?: 1])[];
}

export const navSections: NavSection[] = categories.map((category, index) => {
  const all = components.filter((c) => c.category === category.id);
  return {
    id: category.id,
    group: category.group !== undefined && category.group !== categories[index - 1]?.group ? category.group : undefined,
    name: category.group ? (category.navName ?? category.name) : category.name,
    total: all.length,
    items: all.filter((c) => c.status === "ready").map((c) => (c.isNew ? ([c.slug, c.name, 1] as const) : ([c.slug, c.name] as const))),
  };
});
