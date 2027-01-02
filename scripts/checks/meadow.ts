import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  getMeadowLayers,
  MEADOW_SCENE_IDS,
  MEADOW_SCENES,
  MEADOW_TIMES,
  type MeadowLayer,
  type MeadowSceneId,
  type MeadowTime,
} from "../../src/lib/meadow";

const MAX_SCENE_BYTES = 220 * 1024;
const EXPECTED_SCENES: readonly MeadowSceneId[] = ["meadow", "coast", "flowers", "forest", "evening", "harbor"];
const EXPECTED_TIMES: readonly MeadowTime[] = ["morning", "noon", "evening"];

function assertValidWebp(src: string, label: string): number {
  assert.ok(src.startsWith("/studio/meadow/") && src.endsWith(".webp"), `${label}: unexpected src "${src}"`);
  const filePath = path.join(process.cwd(), "public", src.slice(1));
  assert.ok(fs.existsSync(filePath), `${label}: missing WebP file at ${filePath}`);
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length > 100, `${label}: WebP file is unexpectedly tiny (${buf.length} B)`);
  const riff = buf.subarray(0, 4).toString("ascii");
  const webp = buf.subarray(8, 12).toString("ascii");
  assert.equal(riff, "RIFF", `${label}: missing RIFF header`);
  assert.equal(webp, "WEBP", `${label}: missing WEBP signature`);
  return buf.length;
}

function assertLayerSet(layers: readonly MeadowLayer[], label: string): void {
  assert.ok(layers.length >= 3 && layers.length <= 5, `${label}: expected 3-5 layers, got ${layers.length}`);
  let prevDepth = -Infinity;
  let totalBytes = 0;
  const seen = new Set<string>();
  for (const layer of layers) {
    assert.ok(Number.isFinite(layer.depth) && layer.depth >= 0 && layer.depth <= 1, `${label}: depth out of [0,1]`);
    assert.ok(layer.depth >= prevDepth, `${label}: layers must be ordered back-to-front by depth`);
    prevDepth = layer.depth;
    assert.ok(!seen.has(layer.src), `${label}: duplicate layer src ${layer.src}`);
    seen.add(layer.src);
    totalBytes += assertValidWebp(layer.src, `${label} (${layer.src})`);
  }
  assert.ok(
    totalBytes <= MAX_SCENE_BYTES,
    `${label}: total layer size ${(totalBytes / 1024).toFixed(1)} kB exceeds ${MAX_SCENE_BYTES / 1024} kB cap`,
  );
}

/** Columns at each side of a cloud layer that must stay empty. */
const CLOUD_MARGIN_PX = 6;

/** Cloud layers drift sideways, so paint touching the image edge would slide into view as a straight cut. */
async function assertCloudClearOfEdges(src: string): Promise<void> {
  const file = path.join(process.cwd(), "public", src.slice(1));
  const { data, info } = await sharp(file).ensureAlpha().extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  let strongest = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < CLOUD_MARGIN_PX; x++) {
      strongest = Math.max(strongest, data[y * info.width + x], data[(y + 1) * info.width - 1 - x]);
    }
  }
  assert.ok(strongest <= 8, `${src}: a cloud touches the side of the image (alpha ${strongest}) and would look cut off as it drifts`);
}

export async function run(): Promise<void> {
  assert.deepEqual([...MEADOW_SCENE_IDS], [...EXPECTED_SCENES], "MEADOW_SCENE_IDS should list all six scenes");
  assert.deepEqual([...MEADOW_TIMES], [...EXPECTED_TIMES], "MEADOW_TIMES should list morning, noon, evening");

  for (const id of EXPECTED_SCENES) {
    const scene = MEADOW_SCENES[id];
    assert.ok(scene, `MEADOW_SCENES["${id}"] must exist`);
    assert.equal(scene.id, id, `MEADOW_SCENES["${id}"].id must match key`);
    assert.ok(typeof scene.alt === "string" && scene.alt.trim().length >= 12, `${id}: alt text must be descriptive`);
    assert.ok(Number.isInteger(scene.width) && scene.width >= 800, `${id}: width must be a reasonable integer`);
    assert.ok(Number.isInteger(scene.height) && scene.height >= 400, `${id}: height must be a reasonable integer`);
    assertLayerSet(scene.layers, `scene:${id}`);

    // Default helper returns valid layers for every scene and time
    for (const time of EXPECTED_TIMES) {
      const resolved = getMeadowLayers(id, time);
      assert.ok(resolved.length >= 3 && resolved.length <= 5, `${id}/${time}: getMeadowLayers count`);
    }
  }

  // First scene ("meadow") must provide three distinct time-of-day painted layer sets
  const meadow = MEADOW_SCENES.meadow;
  assert.ok(meadow.times, "meadow scene must define times");
  const skySrcs = new Set<string>();
  for (const time of EXPECTED_TIMES) {
    const timeLayers: ReturnType<typeof getMeadowLayers> | undefined = meadow.times?.[time];
    assert.ok(timeLayers, `meadow.times.${time} must be defined`);
    assertLayerSet(timeLayers, `scene:meadow:${time}`);
    skySrcs.add(timeLayers[0].src);
    assert.deepEqual(getMeadowLayers("meadow", time), timeLayers, `getMeadowLayers("meadow", "${time}") must return its time layers`);
  }
  assert.equal(skySrcs.size, 3, "meadow morning, noon and evening must have distinct painted sky layers");

  const clouds = new Set<string>();
  for (const id of EXPECTED_SCENES) {
    for (const time of EXPECTED_TIMES) {
      for (const layer of getMeadowLayers(id, time)) if (layer.role === "cloud") clouds.add(layer.src);
    }
  }
  for (const src of clouds) await assertCloudClearOfEdges(src);
}
