import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

/**
 * Cuts the six illustrated people of generate-portrait-images.ts out of their backgrounds and
 * prints them in two inks into public/studio/team/: a transparent head-and-shoulders cutout and a
 * small face for each. The drawing is the portrait script's own, so the faces stay the same
 * people. Seeded, so a second run writes the same files: `bun scripts/generate-team-cutouts.ts`.
 */
const scripts = path.join(process.cwd(), "scripts");
const outDir = path.join(process.cwd(), "public", "studio", "team");

/** Deep ink, middle and paper of the two-tone print. */
const INKS = [
  [4, 33, 25],
  [92, 163, 134],
  [240, 250, 243],
] as const;
const FACE_GROUND = "#cfe7da";

interface Drawing {
  PEOPLE: { id: string }[];
  portrait: (person: { id: string }, tone: boolean) => string;
}

/** Loads the portrait script's drawing functions without running the part that writes its files. */
async function loadDrawing(): Promise<Drawing> {
  const source = fs.readFileSync(path.join(scripts, "generate-portrait-images.ts"), "utf8");
  const end = source.search(/\/\* -+ main \*\//);
  if (end < 0) throw new Error("generate-portrait-images.ts no longer has its main section marker.");
  // Written beside the original, so its relative imports still resolve.
  const copy = path.join(scripts, ".team-cutouts-drawing.ts");
  fs.writeFileSync(copy, `${source.slice(0, end)}\nexport { PEOPLE, portrait };\n`);
  try {
    return (await import(copy)) as Drawing;
  } finally {
    fs.rmSync(copy, { force: true });
  }
}

const svg = (body: string, width: number, height: number, viewBox: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${body}</svg>`);

/** Renders a drawing and maps its brightness onto the three inks, keeping the alpha. */
async function print(source: Buffer) {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const luma = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    // Open up the middle so every skin tone keeps its shading in one ink.
    const value = Math.min(1, Math.max(0, (luma - 0.05) / 0.84)) ** 0.78;
    const upper = value > 0.5 ? 1 : 0;
    const t = value * 2 - upper;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(INKS[upper][c] + (INKS[upper + 1][c] - INKS[upper][c]) * t);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
}

async function write(image: sharp.Sharp, name: string) {
  const file = path.join(outDir, `${name}.webp`);
  await image.webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(file);
  console.log(`${path.relative(process.cwd(), file).padEnd(44)} ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}

async function main() {
  const { PEOPLE, portrait } = await loadDrawing();
  fs.mkdirSync(outDir, { recursive: true });
  for (const person of PEOPLE) {
    const full = portrait(person, false);
    const body = full.replace(/<rect width="960" height="960" fill="url\(#(bg|halo)\)"\/>/g, "");
    if (body === full) throw new Error(`No background to remove for ${person.id}.`);
    await write(await print(svg(body, 560, 600, "60 60 840 900")), person.id);
    const face = await print(svg(body, 160, 160, "220 150 520 520"));
    await write(sharp(await face.png().toBuffer()).flatten({ background: FACE_GROUND }), `${person.id}-face`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
