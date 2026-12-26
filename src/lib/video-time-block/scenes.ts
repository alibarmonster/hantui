/**
 * Pure seeded procedural demo footage generator for Video Time Block (#283).
 * Produces 24 crisp, original vector frames per clip alongside matching subject track samples.
 * Contains no real people, brands, landmarks or external media URLs.
 */

import { createRandom } from "@/lib/random";
import { clamp, r2, type TrackGeometryInput, type TrackSample } from "@/lib/video-time-block/geometry";

/** Available built-in procedural demo scene identifiers. */
export type ProceduralSceneId =
  | "harbor-boats"
  | "canal-crossing"
  | "freight-switchyard"
  | "terrace-ridge"
  | "sorting-bay"
  | "breakwater-light";

/** A complete procedural clip bundle ready for the block and bottom shelf. */
export interface ProceduralClip {
  /** Stable identifier matching `ProceduralSceneId`. */
  id: ProceduralSceneId;
  /** Short accessible title for the clip. */
  title: string;
  /** Suggested search prompt for this clip. */
  prompt: string;
  /** Clip duration in seconds. */
  duration: number;
  /** 24 ordered SVG data URIs spanning `0..duration`. */
  frames: string[];
  /** Representative poster SVG data URI (frame 4). */
  poster: string;
  /** Tracked subjects mathematically locked to the moving objects inside `frames`. */
  tracks: TrackGeometryInput[];
}

/** Frame canvas dimensions for all procedural clips (320 x 208, ~1.54 aspect). */
export const SCENE_WIDTH = 320;
export const SCENE_HEIGHT = 208;
/** Standard procedural sequence length (24 frames per clip). */
export const SCENE_FRAME_COUNT = 24;

interface SubjectPose {
  x: number;
  y: number;
  angleDeg: number;
  confidence: number;
}

interface SceneBlueprint {
  id: ProceduralSceneId;
  title: string;
  prompt: string;
  duration: number;
  subjects: readonly {
    id: string;
    label: string;
    color: string;
    poseAt: (u: number) => SubjectPose;
  }[];
}

const BLUEPRINTS: readonly SceneBlueprint[] = [
  {
    id: "harbor-boats",
    title: "Harbor Boats",
    prompt: "Follow both boats",
    duration: 8,
    subjects: [
      {
        id: "boat-1",
        label: "Boat 1",
        color: "#d95b16",
        poseAt: (u) => {
          // Graceful sweeping S-tack up the left harbor lane
          const x = clamp(0.24 + 0.095 * Math.sin(u * Math.PI * 1.35) + 0.04 * u, 0.14, 0.44);
          const y = clamp(0.71 - 0.27 * u + 0.03 * Math.cos(u * Math.PI * 1.4), 0.36, 0.8);
          const dx = 0.095 * Math.PI * 1.35 * Math.cos(u * Math.PI * 1.35) + 0.04;
          const dy = -0.27 - 0.03 * Math.PI * 1.4 * Math.sin(u * Math.PI * 1.4);
          // Sculptural wave profile: gentle dip in the first half, rising to a graceful crest near u = 0.85
          const confidence = clamp(
            0.46 + 0.34 * Math.sin(u * Math.PI * 0.78) + 0.14 * u - 0.14 * Math.sin(u * Math.PI * 1.85),
            0.26,
            0.92,
          );
          return { x, y, angleDeg: (Math.atan2(dy * SCENE_HEIGHT, dx * SCENE_WIDTH) * 180) / Math.PI, confidence };
        },
      },
      {
        id: "boat-2",
        label: "Boat 2",
        color: "#0b84a5",
        poseAt: (u) => {
          // Complementary wide coastal curve down the right harbor channel
          const x = clamp(0.74 - 0.09 * Math.sin(u * Math.PI * 1.15) + 0.06 * u, 0.56, 0.86);
          const y = clamp(0.45 + 0.25 * u - 0.03 * Math.sin(u * Math.PI * 1.5), 0.36, 0.8);
          const dx = -0.09 * Math.PI * 1.15 * Math.cos(u * Math.PI * 1.15) + 0.06;
          const dy = 0.25 - 0.03 * Math.PI * 1.5 * Math.cos(u * Math.PI * 1.5);
          // Smooth arch peaking gently in the middle-back
          const confidence = clamp(
            0.3 + 0.46 * Math.sin(u * Math.PI * 0.72 + 0.16) + 0.16 * u,
            0.22,
            0.88,
          );
          return { x, y, angleDeg: (Math.atan2(dy * SCENE_HEIGHT, dx * SCENE_WIDTH) * 180) / Math.PI, confidence };
        },
      },
    ],
  },
  {
    id: "canal-crossing",
    title: "Canal Crossing",
    prompt: "Track ferry and tugboat",
    duration: 10,
    subjects: [
      {
        id: "ferry",
        label: "Ferry",
        color: "#c87d14",
        poseAt: (u) => ({
          x: clamp(0.24 + 0.12 * u + 0.05 * Math.sin(u * Math.PI * 1.5), 0.14, 0.44),
          y: clamp(0.68 - 0.22 * u, 0.38, 0.78),
          angleDeg: -26,
          confidence: clamp(0.36 + 0.48 * Math.pow(u, 0.7) + 0.1 * Math.sin(u * Math.PI * 1.6), 0.24, 0.94),
        }),
      },
      {
        id: "tugboat",
        label: "Tugboat",
        color: "#0f766e",
        poseAt: (u) => ({
          x: clamp(0.76 - 0.08 * u + 0.04 * Math.cos(u * Math.PI * 1.6), 0.58, 0.86),
          y: clamp(0.5 + 0.2 * u, 0.42, 0.82),
          angleDeg: 148,
          confidence: clamp(0.28 + 0.46 * Math.sin(u * Math.PI * 0.85 + 0.35), 0.2, 0.88),
        }),
      },
    ],
  },
  {
    id: "freight-switchyard",
    title: "Freight Switchyard",
    prompt: "Isolate both locomotives",
    duration: 8,
    subjects: [
      {
        id: "loco-a",
        label: "Engine A",
        color: "#c2410c",
        poseAt: (u) => ({
          x: clamp(0.2 + 0.18 * u, 0.14, 0.44),
          y: clamp(0.72 - 0.24 * u, 0.38, 0.8),
          angleDeg: -24,
          confidence: clamp(0.42 + 0.44 * Math.pow(u, 0.65) + 0.08 * Math.sin(u * Math.PI * 2), 0.28, 0.95),
        }),
      },
      {
        id: "loco-b",
        label: "Engine B",
        color: "#2b59c3",
        poseAt: (u) => ({
          x: clamp(0.78 - 0.14 * u, 0.56, 0.86),
          y: clamp(0.44 + 0.22 * u, 0.36, 0.78),
          angleDeg: 156,
          confidence: clamp(0.32 + 0.48 * Math.pow(u, 0.8), 0.22, 0.88),
        }),
      },
    ],
  },
  {
    id: "terrace-ridge",
    title: "Terrace Ridge",
    prompt: "Track survey gliders",
    duration: 12,
    subjects: [
      {
        id: "glider-1",
        label: "Glider North",
        color: "#d94848",
        poseAt: (u) => ({
          x: clamp(0.26 + 0.08 * Math.sin(u * Math.PI * 1.8) + 0.05 * u, 0.14, 0.44),
          y: clamp(0.64 - 0.28 * u, 0.28, 0.76),
          angleDeg: -42 + 16 * Math.cos(u * Math.PI * 1.8),
          confidence: clamp(0.4 + 0.45 * Math.pow(u, 0.75) + 0.09 * Math.sin(u * Math.PI * 1.8), 0.26, 0.94),
        }),
      },
      {
        id: "glider-2",
        label: "Glider South",
        color: "#0b84a5",
        poseAt: (u) => ({
          x: clamp(0.74 - 0.06 * Math.sin(u * Math.PI * 1.6) + 0.04 * u, 0.56, 0.86),
          y: clamp(0.38 + 0.3 * u, 0.3, 0.8),
          angleDeg: 118,
          confidence: clamp(0.3 + 0.48 * Math.sin(u * Math.PI * 0.8 + 0.3), 0.22, 0.9),
        }),
      },
    ],
  },
  {
    id: "sorting-bay",
    title: "Sorting Bay",
    prompt: "Follow gantry and shuttle",
    duration: 8,
    subjects: [
      {
        id: "gantry",
        label: "Gantry",
        color: "#d97706",
        poseAt: (u) => ({
          x: clamp(0.24 + 0.14 * u + 0.04 * Math.sin(u * Math.PI * 2), 0.16, 0.44),
          y: clamp(0.46 + 0.08 * Math.sin(u * Math.PI * 1.5), 0.34, 0.64),
          angleDeg: 0,
          confidence: clamp(0.46 + 0.42 * Math.pow(u, 0.7), 0.32, 0.95),
        }),
      },
      {
        id: "shuttle",
        label: "Shuttle 04",
        color: "#2563eb",
        poseAt: (u) => ({
          x: clamp(0.76 - 0.12 * u - 0.04 * Math.cos(u * Math.PI * 1.5), 0.56, 0.86),
          y: clamp(0.68 - 0.12 * u, 0.46, 0.82),
          angleDeg: 180,
          confidence: clamp(0.34 + 0.48 * Math.pow(u, 0.85), 0.24, 0.9),
        }),
      },
    ],
  },
  {
    id: "breakwater-light",
    title: "Breakwater Light",
    prompt: "Track beam and skiff",
    duration: 10,
    subjects: [
      {
        id: "skiff",
        label: "Skiff",
        color: "#ea580c",
        poseAt: (u) => ({
          x: clamp(0.24 + 0.14 * u + 0.04 * Math.sin(u * Math.PI * 1.8), 0.14, 0.44),
          y: clamp(0.72 - 0.2 * u, 0.44, 0.82),
          angleDeg: -26,
          confidence: clamp(0.36 + 0.52 * Math.pow(u, 0.78), 0.22, 0.94),
        }),
      },
      {
        id: "beacon-sweep",
        label: "Light Sweep",
        color: "#eab308",
        poseAt: (u) => ({
          x: clamp(0.66 + 0.14 * Math.sin(u * Math.PI * 1.1), 0.56, 0.84),
          y: clamp(0.5 + 0.09 * Math.cos(u * Math.PI * 1.2), 0.36, 0.68),
          angleDeg: -24 + 42 * u,
          confidence: clamp(0.4 + 0.44 * Math.sin(u * Math.PI * 0.85 + 0.35), 0.26, 0.92),
        }),
      },
    ],
  },
];

function getBlueprint(sceneId: ProceduralSceneId): SceneBlueprint {
  return BLUEPRINTS.find((b) => b.id === sceneId) ?? BLUEPRINTS[0];
}

/** Renders a stylized boat with wake and sail/cabin centered at `(cx, cy)`. */
function drawHarborBoat(
  cx: number,
  cy: number,
  angleDeg: number,
  hullColor: string,
  kind: "sloop" | "launch",
  u: number,
): string {
  const pulse = 1 + 0.12 * Math.sin(u * Math.PI * 6);
  const wakeLen = (kind === "sloop" ? 36 : 42) * pulse;
  const wakeHalf = kind === "sloop" ? 10 : 12;

  const wake = `
    <path d="M-8,0 L${r2(-8 - wakeLen)},${r2(-wakeHalf)} L${r2(-12 - wakeLen * 0.72)},0 L${r2(-8 - wakeLen)},${r2(wakeHalf)} Z" fill="#ffffff" fill-opacity="0.26"/>
    <path d="M-10,-2 L${r2(-10 - wakeLen * 0.82)},${r2(-wakeHalf * 0.65)} M-10,2 L${r2(-10 - wakeLen * 0.82)},${r2(wakeHalf * 0.65)}" stroke="#ffffff" stroke-opacity="0.52" stroke-width="1.3" stroke-linecap="round"/>
  `;

  if (kind === "sloop") {
    return `<g transform="translate(${r2(cx)},${r2(cy)}) rotate(${r2(angleDeg)})">
      ${wake}
      <ellipse cx="1" cy="5.5" rx="15" ry="5.5" fill="#102a38" fill-opacity="0.34"/>
      <path d="M-15,-4.5 L6,-5.5 Q16,-3 19,0 Q16,3 6,5.5 L-15,4.5 Z" fill="${hullColor}" stroke="#fff7ed" stroke-width="0.9"/>
      <path d="M-12,-3 L6,-3.8 Q13,-1.8 15,0 Q13,1.8 6,3.8 L-12,3 Z" fill="#f8f2e8"/>
      <rect x="-10" y="-2.2" width="7.5" height="4.4" rx="1.4" fill="#3a2a24" fill-opacity="0.82"/>
      <path d="M1,-1 L-9,-18 L11,-4 Z" fill="#ffffff" fill-opacity="0.96"/>
      <path d="M1,-1 L-9,-18 L-2,-2 Z" fill="#e8e2d8" fill-opacity="0.88"/>
      <line x1="1" y1="-1" x2="-9" y2="-18" stroke="#6b5c52" stroke-width="0.9"/>
    </g>`;
  }

  return `<g transform="translate(${r2(cx)},${r2(cy)}) rotate(${r2(angleDeg)})">
    ${wake}
    <ellipse cx="0" cy="5.5" rx="16" ry="6" fill="#0d2534" fill-opacity="0.34"/>
    <path d="M-16,-5.5 L7,-6 Q17,-3.5 20,0 Q17,3.5 7,6 L-16,5.5 Z" fill="${hullColor}" stroke="#e0f2fe" stroke-width="0.9"/>
    <path d="M-13,-3.8 L7,-4.2 Q13,-2 15.5,0 Q13,2 7,4.2 L-13,3.8 Z" fill="#f1f5f9"/>
    <rect x="-6.5" y="-3.3" width="12.5" height="6.6" rx="1.8" fill="#ffffff"/>
    <path d="M2,-2.6 L6,-2.1 L6,2.1 L2,2.6 Z" fill="#1e3a4c"/>
    <rect x="-12.5" y="-2.6" width="4.5" height="5.2" rx="0.8" fill="#cbd5e1"/>
    <circle cx="-1" cy="0" r="1.2" fill="${hullColor}"/>
  </g>`;
}

/** Generates raw SVG markup for one frame (`0..totalFrames-1`) of a procedural scene. */
export function renderSceneFrameSvg(
  sceneId: ProceduralSceneId,
  frameIndex: number,
  totalFrames: number = SCENE_FRAME_COUNT,
  seed = 1,
): string {
  const bp = getBlueprint(sceneId);
  const safeTotal = Math.max(1, totalFrames);
  const u = safeTotal > 1 ? clamp(frameIndex / (safeTotal - 1), 0, 1) : 0;
  const rng = createRandom(`${seed}:${sceneId}`);
  const idPrefix = `${sceneId.slice(0, 3)}${seed}`;

  if (sceneId === "harbor-boats") {
    const p1 = bp.subjects[0].poseAt(u);
    const p2 = bp.subjects[1].poseAt(u);

    // Seeded water glints drifting subtly across frames
    let glints = "";
    for (let i = 0; i < 24; i++) {
      const gx = ((rng.range(0, SCENE_WIDTH) + u * rng.range(10, 26)) % (SCENE_WIDTH + 20)) - 10;
      const gy = rng.range(64, SCENE_HEIGHT - 10);
      const gw = rng.range(8, 22);
      const op = r2(0.12 + 0.14 * Math.sin((u * Math.PI * 2) + i));
      glints += `<line x1="${r2(gx)}" y1="${r2(gy)}" x2="${r2(gx + gw)}" y2="${r2(gy)}" stroke="#d9f0f7" stroke-opacity="${op}" stroke-width="1.2" stroke-linecap="round"/>`;
    }

    // Subtle wave bands across the harbor
    let waves = "";
    for (let row = 0; row < 7; row++) {
      const y = 72 + row * 20;
      const shift = (u * 24 * (row % 2 === 0 ? 1 : -0.7)) % 32;
      waves += `<path d="M${r2(-24 + shift)},${y} Q60,${y - 4} 140,${y + 2} T344,${y - 1}" fill="none" stroke="#85bacb" stroke-opacity="0.18" stroke-width="1.4"/>`;
    }

    const buoyBob1 = r2(1.4 * Math.sin(u * Math.PI * 4));
    const buoyBob2 = r2(1.4 * Math.cos(u * Math.PI * 4 + 1.2));
    const cloudShift = r2(u * 26);

    const b1 = drawHarborBoat(p1.x * SCENE_WIDTH, p1.y * SCENE_HEIGHT, p1.angleDeg, "#d95b16", "sloop", u);
    const b2 = drawHarborBoat(p2.x * SCENE_WIDTH, p2.y * SCENE_HEIGHT, p2.angleDeg, "#0b84a5", "launch", u);
    // Draw farther boat (smaller y) first for proper depth overlap
    const boatsOrdered = p1.y < p2.y ? `${b1}${b2}` : `${b2}${b1}`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">
      <defs>
        <linearGradient id="${idPrefix}-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#cfe0e8"/>
          <stop offset="100%" stop-color="#eef2ee"/>
        </linearGradient>
        <linearGradient id="${idPrefix}-sea" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stop-color="#4e8599"/>
          <stop offset="45%" stop-color="#356e85"/>
          <stop offset="100%" stop-color="#234d61"/>
        </linearGradient>
      </defs>
      <rect width="${SCENE_WIDTH}" height="62" fill="url(#${idPrefix}-sky)"/>
      <g opacity="0.72" transform="translate(${cloudShift},0)">
        <path d="M18,22 Q36,12 58,20 Q74,14 92,24 L16,26 Z" fill="#ffffff"/>
        <path d="M186,18 Q210,8 238,17 Q254,13 272,21 L182,22 Z" fill="#ffffff"/>
      </g>
      <path d="M0,48 Q74,34 156,43 Q236,30 320,44 L320,62 L0,62 Z" fill="#a8bcc4"/>
      <path d="M0,53 Q96,42 188,50 Q256,42 320,52 L320,64 L0,64 Z" fill="#89a1ac"/>
      <rect y="56" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT - 56}" fill="url(#${idPrefix}-sea)"/>
      ${waves}
      ${glints}
      <polygon points="0,56 178,64 170,73 0,68" fill="#dfd9cf"/>
      <polygon points="0,68 170,73 168,78 0,74" fill="#b4aca0"/>
      <polygon points="170,73 178,64 180,68 168,78" fill="#9a9287"/>
      <rect x="163" y="49" width="6" height="16" rx="1.5" fill="#f7f4ee"/>
      <rect x="163" y="53" width="6" height="4" fill="#c2410c"/>
      <circle cx="166" cy="48.5" r="2.2" fill="#fbbf24"/>
      <rect x="34" y="59" width="4" height="5" rx="1" fill="#57534e"/>
      <rect x="78" y="61" width="4" height="5" rx="1" fill="#57534e"/>
      <rect x="122" y="63" width="4" height="5" rx="1" fill="#57534e"/>
      <polygon points="248,56 320,56 320,80 264,74" fill="#d5cfc4"/>
      <polygon points="264,74 320,80 320,86 262,79" fill="#9c958a"/>
      <g transform="translate(148,${r2(126 + buoyBob1)})">
        <ellipse cx="0" cy="3" rx="6" ry="2" fill="#ffffff" fill-opacity="0.28"/>
        <path d="M-3,1 L0,-6 L3,1 Z" fill="#fafaf9"/>
        <rect x="-3.2" y="0" width="6.4" height="2.4" rx="1" fill="#d95b16"/>
      </g>
      <g transform="translate(238,${r2(152 + buoyBob2)})">
        <ellipse cx="0" cy="3" rx="5.5" ry="1.8" fill="#ffffff" fill-opacity="0.24"/>
        <path d="M-2.6,1 L0,-5 L2.6,1 Z" fill="#e2e8f0"/>
        <rect x="-3" y="0" width="6" height="2.2" rx="1" fill="#334155"/>
      </g>
      ${boatsOrdered}
      <polygon points="0,198 34,193 64,208 0,208" fill="#e5dfd5" fill-opacity="0.92"/>
      <polygon points="0,198 34,193 38,197 0,203" fill="#f5f2eb"/>
    </svg>`;
  }

  if (sceneId === "canal-crossing") {
    const p1 = bp.subjects[0].poseAt(u);
    const p2 = bp.subjects[1].poseAt(u);
    let ripples = "";
    for (let i = 0; i < 16; i++) {
      const rx = ((rng.range(0, SCENE_WIDTH) + u * 18) % SCENE_WIDTH);
      const ry = rng.range(54, 178);
      ripples += `<line x1="${r2(rx)}" y1="${r2(ry)}" x2="${r2(rx + rng.range(10, 24))}" y2="${r2(ry)}" stroke="#bce0db" stroke-opacity="0.22" stroke-width="1.2"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">
      <rect width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}" fill="#2b5d66"/>
      <polygon points="0,0 320,0 320,52 0,44" fill="#d9d2c5"/>
      <polygon points="0,44 320,52 320,60 0,52" fill="#a89f91"/>
      <polygon points="0,180 320,174 320,208 0,208" fill="#cfc7b8"/>
      <polygon points="0,176 320,170 320,176 0,182" fill="#e7e1d6"/>
      ${ripples}
      <polygon points="86,0 132,0 168,208 122,208" fill="#132c33" fill-opacity="0.16"/>
      ${drawHarborBoat(p1.x * SCENE_WIDTH, p1.y * SCENE_HEIGHT, p1.angleDeg, "#c87d14", "launch", u)}
      ${drawHarborBoat(p2.x * SCENE_WIDTH, p2.y * SCENE_HEIGHT, p2.angleDeg, "#0f766e", "sloop", u)}
    </svg>`;
  }

  if (sceneId === "freight-switchyard") {
    const p1 = bp.subjects[0].poseAt(u);
    const p2 = bp.subjects[1].poseAt(u);
    let ties = "";
    for (let i = 0; i < 18; i++) {
      const tx = i * 19 + 4;
      ties += `<line x1="${tx}" y1="${r2(148 - tx * 0.24)}" x2="${tx + 4}" y2="${r2(160 - tx * 0.24)}" stroke="#78716c" stroke-width="2" stroke-opacity="0.45"/>`;
      ties += `<line x1="${tx}" y1="${r2(76 + tx * 0.16)}" x2="${tx + 3}" y2="${r2(87 + tx * 0.16)}" stroke="#78716c" stroke-width="2" stroke-opacity="0.42"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">
      <rect width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}" fill="#d8cfc0"/>
      <polygon points="0,0 320,0 320,56 0,44" fill="#c7bead"/>
      ${ties}
      <line x1="0" y1="150" x2="320" y2="73" stroke="#57534e" stroke-width="2"/>
      <line x1="0" y1="159" x2="320" y2="82" stroke="#57534e" stroke-width="2"/>
      <line x1="0" y1="78" x2="320" y2="128" stroke="#57534e" stroke-width="2"/>
      <line x1="0" y1="86" x2="320" y2="136" stroke="#57534e" stroke-width="2"/>
      <g transform="translate(${r2(p2.x * SCENE_WIDTH)},${r2(p2.y * SCENE_HEIGHT)}) rotate(${r2(p2.angleDeg)})">
        <rect x="-24" y="-7" width="48" height="14" rx="2.5" fill="#1c1917" fill-opacity="0.22" transform="translate(2,4)"/>
        <rect x="-24" y="-7" width="48" height="14" rx="2.5" fill="#2b59c3"/>
        <rect x="-18" y="-4.5" width="26" height="9" rx="1.2" fill="#93c5fd"/>
      </g>
      <g transform="translate(${r2(p1.x * SCENE_WIDTH)},${r2(p1.y * SCENE_HEIGHT)}) rotate(${r2(p1.angleDeg)})">
        <rect x="-26" y="-8" width="52" height="16" rx="2.5" fill="#1c1917" fill-opacity="0.25" transform="translate(2,4)"/>
        <rect x="-26" y="-8" width="52" height="16" rx="2.5" fill="#c2410c"/>
        <rect x="6" y="-5.5" width="14" height="11" rx="1.5" fill="#fed7aa"/>
        <rect x="-20" y="-5" width="20" height="10" rx="1.2" fill="#9a3412"/>
      </g>
    </svg>`;
  }

  if (sceneId === "terrace-ridge") {
    const p1 = bp.subjects[0].poseAt(u);
    const p2 = bp.subjects[1].poseAt(u);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">
      <rect width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}" fill="#6e8c58"/>
      <path d="M0,48 Q110,18 220,42 T320,34 L320,208 L0,208 Z" fill="#849e66"/>
      <path d="M0,88 Q96,62 196,86 T320,76 L320,208 L0,208 Z" fill="#a2ab6c"/>
      <path d="M0,126 Q124,104 236,128 T320,120 L320,208 L0,208 Z" fill="#b8aa70"/>
      <path d="M0,164 Q108,146 218,168 T320,158 L320,208 L0,208 Z" fill="#7c9660"/>
      <g transform="translate(${r2(p1.x * SCENE_WIDTH + 6)},${r2(p1.y * SCENE_HEIGHT + 16)}) rotate(${r2(p1.angleDeg)})" opacity="0.24">
        <polygon points="14,0 -8,-14 -4,0 -8,14" fill="#1c2b16"/>
      </g>
      <g transform="translate(${r2(p1.x * SCENE_WIDTH)},${r2(p1.y * SCENE_HEIGHT)}) rotate(${r2(p1.angleDeg)})">
        <polygon points="15,0 -9,-15 -5,0 -9,15" fill="#ffffff" stroke="#d94848" stroke-width="1.6"/>
        <line x1="-8" y1="0" x2="14" y2="0" stroke="#d94848" stroke-width="2"/>
      </g>
      <g transform="translate(${r2(p2.x * SCENE_WIDTH + 6)},${r2(p2.y * SCENE_HEIGHT + 16)}) rotate(${r2(p2.angleDeg)})" opacity="0.24">
        <polygon points="13,0 -7,-13 -4,0 -7,13" fill="#1c2b16"/>
      </g>
      <g transform="translate(${r2(p2.x * SCENE_WIDTH)},${r2(p2.y * SCENE_HEIGHT)}) rotate(${r2(p2.angleDeg)})">
        <polygon points="14,0 -8,-14 -4,0 -8,14" fill="#f8fafc" stroke="#0b84a5" stroke-width="1.6"/>
        <line x1="-7" y1="0" x2="13" y2="0" stroke="#0b84a5" stroke-width="2"/>
      </g>
    </svg>`;
  }

  if (sceneId === "sorting-bay") {
    const p1 = bp.subjects[0].poseAt(u);
    const p2 = bp.subjects[1].poseAt(u);
    let grid = "";
    for (let x = 32; x < SCENE_WIDTH; x += 36) {
      grid += `<line x1="${x}" y1="24" x2="${x - 16}" y2="${SCENE_HEIGHT}" stroke="#b8b3aa" stroke-width="1" stroke-opacity="0.5"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">
      <rect width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}" fill="#e6e2db"/>
      <polygon points="0,0 320,0 320,38 0,38" fill="#d0cbc2"/>
      ${grid}
      <line x1="0" y1="138" x2="320" y2="138" stroke="#f59e0b" stroke-width="2" stroke-dasharray="10 6" stroke-opacity="0.7"/>
      <g transform="translate(${r2(p2.x * SCENE_WIDTH)},${r2(p2.y * SCENE_HEIGHT)})">
        <rect x="-15" y="-9" width="30" height="18" rx="3" fill="#1e293b" fill-opacity="0.2" transform="translate(2,4)"/>
        <rect x="-15" y="-9" width="30" height="18" rx="3" fill="#2563eb"/>
        <rect x="-9" y="-5" width="18" height="10" rx="1.5" fill="#dbeafe"/>
      </g>
      <line x1="0" y1="${r2(p1.y * SCENE_HEIGHT)}" x2="320" y2="${r2(p1.y * SCENE_HEIGHT)}" stroke="#78716c" stroke-width="4"/>
      <g transform="translate(${r2(p1.x * SCENE_WIDTH)},${r2(p1.y * SCENE_HEIGHT)})">
        <rect x="-14" y="-12" width="28" height="24" rx="2.5" fill="#d97706" stroke="#fef3c7" stroke-width="1.2"/>
        <rect x="-7" y="-5" width="14" height="10" rx="1" fill="#451a03" fill-opacity="0.6"/>
      </g>
    </svg>`;
  }

  // breakwater-light (dusk cove with sweeping beacon)
  const p1 = bp.subjects[0].poseAt(u);
  const p2 = bp.subjects[1].poseAt(u);
  const beamTipX = r2(p2.x * SCENE_WIDTH);
  const beamTipY = r2(p2.y * SCENE_HEIGHT);
  let swells = "";
  for (let i = 0; i < 14; i++) {
    const sx = ((rng.range(0, SCENE_WIDTH) - u * 16 + SCENE_WIDTH) % SCENE_WIDTH);
    const sy = rng.range(78, 198);
    swells += `<line x1="${r2(sx)}" y1="${r2(sy)}" x2="${r2(sx + rng.range(12, 26))}" y2="${r2(sy)}" stroke="#7dd3fc" stroke-opacity="0.16" stroke-width="1.3"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">
    <defs>
      <linearGradient id="${idPrefix}-dusk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="${idPrefix}-beam" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="#fde047" stop-opacity="0.62"/>
        <stop offset="100%" stop-color="#fde047" stop-opacity="0.04"/>
      </linearGradient>
    </defs>
    <rect width="${SCENE_WIDTH}" height="68" fill="url(#${idPrefix}-dusk)"/>
    <rect y="68" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT - 68}" fill="#172538"/>
    ${swells}
    <polygon points="0,68 96,74 84,88 0,88" fill="#334155"/>
    <rect x="74" y="42" width="11" height="34" rx="2" fill="#f1f5f9"/>
    <rect x="74" y="51" width="11" height="7" fill="#dc2626"/>
    <circle cx="79.5" cy="44" r="4" fill="#fef08a"/>
    <polygon points="81,44 ${r2(beamTipX + 26)},${r2(beamTipY - 22)} ${r2(beamTipX - 18)},${r2(beamTipY + 26)}" fill="url(#${idPrefix}-beam)"/>
    ${drawHarborBoat(p1.x * SCENE_WIDTH, p1.y * SCENE_HEIGHT, p1.angleDeg, "#ea580c", "sloop", u)}
  </svg>`;
}

/** Encodes raw SVG markup cleanly as a compact UTF-8 data URI safe for `<img>` and CSS `url()`. */
export function svgToDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}

/** Generates a full procedural clip (24 frames, poster, tracks) for one built-in scene. */
export function createProceduralClip(
  sceneId: ProceduralSceneId,
  seed = 1,
  frameCount: number = SCENE_FRAME_COUNT,
): ProceduralClip {
  const bp = getBlueprint(sceneId);
  const count = Math.max(4, Math.min(36, Math.round(frameCount)));
  const frames: string[] = [];
  for (let i = 0; i < count; i++) {
    frames.push(svgToDataUri(renderSceneFrameSvg(sceneId, i, count, seed)));
  }

  const tracks: TrackGeometryInput[] = bp.subjects.map((subject) => {
    const sampleCount = 17;
    const points: TrackSample[] = [];
    for (let i = 0; i < sampleCount; i++) {
      const u = i / (sampleCount - 1);
      const pose = subject.poseAt(u);
      points.push({
        t: Math.round(u * bp.duration * 1000) / 1000,
        x: Math.round(pose.x * 10000) / 10000,
        y: Math.round(pose.y * 10000) / 10000,
        value: Math.round(pose.confidence * 10000) / 10000,
      });
    }
    return {
      id: subject.id,
      label: subject.label,
      color: subject.color,
      points,
    };
  });

  return {
    id: bp.id,
    title: bp.title,
    prompt: bp.prompt,
    duration: bp.duration,
    frames,
    poster: frames[Math.min(4, frames.length - 1)],
    tracks,
  };
}

/** Returns all six built-in procedural clips for the skewed bottom shelf. */
export function createDefaultClips(seed = 1): ProceduralClip[] {
  return BLUEPRINTS.map((bp) => createProceduralClip(bp.id, seed));
}
