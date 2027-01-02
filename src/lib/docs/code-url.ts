/** Where the full highlighted source of a project file is served (app/code). Code boxes that start closed load it when opened or copied. */
export function sourceUrl(path: string) {
  return `/code/${path.replace(/^src\//, "")}`;
}

/** The same for one demo variant's code. */
export function demoUrl(slug: string, variant: string) {
  return `/code/demo/${slug}/${variant}`;
}
