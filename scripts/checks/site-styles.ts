import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

function files(folder: string): string[] {
  return fs.readdirSync(path.join(process.cwd(), folder), { withFileTypes: true }).flatMap((entry) => {
    const file = `${folder}/${entry.name}`;
    return entry.isDirectory() ? files(file) : /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

/**
 * Site pages wait only for site.css, which holds just the classes of the files it lists. A library component
 * they import directly has to be listed there, or it would show up unstyled until full.css loads.
 */
export function run(): void {
  const css = read("src/app/site.css");
  const pages = [...files("src/components/site"), ...files("src/app/(site)").filter((file) => !file.startsWith("src/app/(site)/demos/"))];
  for (const file of pages) {
    for (const [, target] of read(file).matchAll(/^import [^\n]*from "@\/(components\/(?:ui|bits)\/[^"]+)";$/gm)) {
      assert.ok(css.includes(`../${target}`), `${file} renders ${target}, so src/app/site.css needs: @source "../${target}.tsx";`);
    }
  }
  const order = /^@layer theme, base, components, site, demo, utilities;$/m;
  for (const file of ["src/app/site.css", "src/app/full.css", "src/lib/docs/demo-css.ts"]) assert.match(read(file), order, `${file} must declare the layers in the shared order`);
}
