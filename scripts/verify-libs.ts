import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Runs every assertion script in scripts/checks. Each one exports `run()` and throws when a shared helper breaks. */
async function main() {
  const folder = path.join(process.cwd(), "scripts/checks");
  const files = fs.readdirSync(folder).filter((file) => file.endsWith(".ts")).sort();
  for (const file of files) {
    const { run } = (await import(pathToFileURL(path.join(folder, file)).href)) as { run: () => void | Promise<void> };
    await run();
    process.stdout.write(`ok ${file}\n`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
