"use client";

import { useEffect, useMemo, useRef } from "react";
import { paperGrain } from "@/lib/paper-grain";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** The drawings in the set. */
export type CutoutIcon = "eye" | "key" | "gate" | "compass" | "sun" | "hand" | "leaf" | "moon";

/** When an icon tells its story. */
export type CutoutPlay = "loop" | "hover" | "once";

export interface CutoutBoilIconProps {
  /** Which drawing to show. @default "eye" */
  icon?: CutoutIcon;
  /** Width and height in pixels; it shrinks to fit narrower parents. Flying specks are left out below 96. @default 160 */
  size?: number;
  /** Colour of the main cut shape. @default "#c2541d" */
  color?: string;
  /** Colour of the loose accent scrap. @default "#e8a13a" */
  accent?: string;
  /** `loop` repeats the story, `hover` rests until hovered or focused, `once` plays on first sight. @default "loop" */
  play?: CutoutPlay;
  /** How strongly the edges tremble, from 0 (still edges) to 1. @default 1 */
  boil?: number;
  /** Changes the torn edges. The same seed always cuts the same shape. @default 1 */
  seed?: string | number;
  /** Accessible name. Without it the icon is decorative and hidden from screen readers. */
  label?: string;
  /** Classes for the SVG element. */
  className?: string;
}

export interface CutoutPosterProps {
  /** Small wordmark at the top. @default "Quorvex" */
  brand?: string;
  /** Headline, wrapped to about two lines; a line break forces the split. @default "See the whole run." */
  title?: string;
  /** Small mono line at the bottom. @default "Sample poster · every run on record" */
  footer?: string;
  /** Solid ground colour. Each icon has its own earthy default. */
  background?: string;
  /** Which drawing to show. @default "eye" */
  icon?: CutoutIcon;
  /** Colour of the icon's main shape. Defaults to suit the icon's ground. */
  color?: string;
  /** Colour of the icon's accent scrap. Defaults to suit the icon's ground. */
  accent?: string;
  /** Colour of the poster text. @default "#f6ead6" */
  ink?: string;
  /** How the icon plays. @default "loop" */
  play?: CutoutPlay;
  /** Changes the torn edges and the paper grain. @default 1 */
  seed?: string | number;
  /** Classes for the poster. */
  className?: string;
}

/* ───────────────────────── drawings ───────────────────────── */

/**
 * "b" filled scrap, "h" hole, "s" blunt stroke, "t" tapering curved stroke, "r" closed ring.
 * Numbers are x, y pairs in a 200 × 200 box.
 */
type Shape = ["b" | "h" | "s" | "t" | "r", number, number[]];
/** [name, "m" main or "a" accent, shapes] */
type Part = [string, "m" | "a", Shape[]];

const ART: Record<CutoutIcon, Part[]> = {
  eye: [
    ["scrapL", "a", [["b", 0, [20, 88, 38, 72, 62, 68, 84, 73, 66, 87, 76, 103, 56, 106, 62, 126, 44, 122, 36, 108, 14, 110]]]],
    ["scrapR", "a", [["b", 0, [122, 100, 142, 103, 154, 90, 188, 93, 172, 112, 186, 134, 156, 130, 148, 148, 134, 130, 112, 136, 128, 118]]]],
    ["ring", "m", [["r", 10, [15, 104, 30, 89, 50, 77, 74, 69, 100, 66, 128, 69, 152, 77, 172, 91, 186, 104, 170, 118, 150, 130, 126, 139, 100, 142, 72, 139, 48, 130, 29, 118]], ["s", 8, [17, 104, 7, 102]], ["s", 8, [184, 104, 194, 107]]]],
    ["lashes", "m", [["t", 11, [37, 85, 30, 73, 33, 62, 29, 55]], ["t", 12, [56, 74, 52, 60, 58, 50, 55, 40]], ["t", 11, [77, 68, 77, 54, 71, 45, 74, 35]], ["t", 13, [100, 66, 105, 52, 100, 42, 104, 30]], ["t", 11, [123, 69, 130, 55, 127, 47, 134, 36]], ["t", 12, [146, 75, 157, 64, 155, 54, 163, 46]], ["t", 10, [167, 87, 179, 80, 181, 70, 188, 65]], ["t", 9, [44, 127, 36, 136, 38, 146]], ["t", 10, [66, 137, 63, 149, 68, 159]], ["t", 9, [90, 142, 93, 154, 88, 165]], ["t", 10, [115, 141, 114, 153, 121, 163]], ["t", 9, [139, 134, 147, 144, 145, 155]], ["t", 9, [160, 124, 171, 130, 174, 140]]]],
    ["iris", "m", [["b", 0, [123.9, 111.4, 116.1, 123.1, 103.2, 128.8, 89.3, 126.6, 78.8, 117.2, 75, 103.6, 79.2, 90.2, 89.9, 81.1, 103.9, 79.3, 116.6, 85.3, 124.1, 97.3]]]],
    ["pupil", "a", [["b", 0, [99.9, 106.4, 91.9, 108.3, 85.4, 103.1, 85.5, 94.9, 91.9, 89.7, 99.9, 91.6, 103.5, 99]]]],
    ["slit", "m", [["b", 0, [10, 104, 34, 101, 66, 102.5, 98, 99.5, 132, 102, 164, 100.5, 192, 104, 162, 107.5, 130, 106, 100, 108.5, 68, 106, 36, 107.5]]]],
  ],
  key: [
    ["scrap", "a", [["b", 0, [20, 96, 38, 74, 62, 68, 60, 84, 82, 86, 72, 106, 84, 122, 60, 124, 52, 146, 42, 124, 18, 128, 32, 110]]]],
    ["bow", "m", [["b", 0, [12, 100, 30, 82, 50, 61, 70, 79, 90, 99, 72, 117, 52, 139, 32, 119]], ["h", 0, [29, 100, 51, 78, 72, 100, 52, 122]]]],
    ["shaft", "m", [["s", 11, [84, 100, 108, 98, 134, 101, 160, 99, 186, 100]]]],
    ["teeth", "m", [["s", 10, [128, 101, 126, 118, 129, 131]], ["s", 11, [149, 101, 151, 122, 147, 144]], ["s", 10, [171, 101, 173, 115, 171, 127]]]],
  ],
  gate: [
    ["lightA", "a", [["b", 0, [62, 46, 100, 42, 140, 48, 132, 64, 112, 68, 120, 92, 100, 84, 80, 110, 82, 80, 64, 74]]]],
    ["lightB", "a", [["b", 0, [58, 50, 94, 44, 136, 42, 128, 60, 142, 76, 114, 80, 106, 102, 90, 84, 68, 94, 74, 68]]]],
    ["frame", "m", [["s", 11, [53, 40, 57, 90, 53, 130, 55, 170]], ["s", 11, [147, 40, 143, 94, 147, 134, 144, 170]], ["s", 11, [28, 34, 62, 30, 104, 33, 142, 29, 174, 35]], ["s", 7, [40, 53, 90, 55, 128, 52, 162, 54]], ["s", 8, [22, 173, 62, 175, 108, 171, 150, 175, 180, 172]]]],
    ["star", "m", [["b", 0, [100, 64, 104.1, 75.3, 116.2, 75.7, 106.7, 83.2, 110, 94.8, 100, 88, 90, 94.8, 93.3, 83.2, 83.8, 75.7, 95.9, 75.3]]]],
    ["body", "m", [["b", 0, [108.3, 110.7, 104.7, 116.1, 98.3, 117.3, 92.9, 113.7, 91.7, 107.3, 95.3, 101.9, 101.7, 100.7, 107.1, 104.3]], ["s", 7, [100, 117, 99, 128, 101, 141]], ["s", 5.5, [100, 122, 85, 114, 88, 95]], ["s", 5.5, [100, 122, 116, 113, 112, 95]]]],
    ["legsA", "m", [["s", 6, [101, 139, 90, 153, 91, 168]], ["s", 6, [101, 139, 113, 152, 111, 168]]]],
    ["legsB", "m", [["s", 6, [101, 139, 95, 154, 83, 168]], ["s", 6, [101, 139, 109, 154, 106, 168]]]],
  ],
  compass: [
    ["patch", "a", [["b", 0, [100, 64, 110, 86, 134, 82, 118, 102, 132, 124, 108, 116, 96, 138, 90, 114, 66, 118, 82, 100, 70, 78, 92, 86]]]],
    ["north", "m", [["s", 8.5, [100, 75, 101, 60, 99, 45, 100, 36]], ["b", 0, [100, 17, 108, 28, 118, 41, 105, 38, 100, 43, 94, 38, 82, 42, 91, 28]]]],
    ["east", "m", [["s", 8.5, [100, 75, 101, 60, 99, 45, 100, 36]], ["b", 0, [100, 17, 108, 28, 118, 41, 105, 38, 100, 43, 94, 38, 82, 42, 91, 28]]]],
    ["south", "m", [["s", 8.5, [100, 75, 101, 60, 99, 45, 100, 36]], ["b", 0, [100, 17, 108, 28, 118, 41, 105, 38, 100, 43, 94, 38, 82, 42, 91, 28]]]],
    ["west", "m", [["s", 8.5, [100, 75, 101, 60, 99, 45, 100, 36]], ["b", 0, [100, 17, 108, 28, 118, 41, 105, 38, 100, 43, 94, 38, 82, 42, 91, 28]]]],
    ["centre", "m", [["b", 0, [100, 77, 111, 89, 123, 100, 111, 112, 100, 124, 88, 111, 77, 100, 89, 88]], ["h", 0, [100, 90, 110, 100, 100, 110, 90, 100]]]],
    ["dot", "a", [["b", 0, [106.1, 103.1, 101.7, 106.5, 96.6, 104.3, 95.9, 98.9, 100.3, 95.5, 105.4, 97.7]]]],
    ["ticks", "m", [["t", 9, [123, 77, 137, 63]], ["t", 9, [123, 123, 137, 137]], ["t", 9, [77, 123, 63, 137]], ["t", 9, [77, 77, 63, 63]]]],
  ],
  sun: [
    ["raysA", "m", [["b", 0, [136.8, 103.7, 130.9, 120.4, 117.9, 132.4, 100.8, 137, 83.5, 133.1, 70, 121.6, 63.4, 105.2, 65.1, 87.6, 74.9, 72.8, 90.4, 64.3, 108.1, 63.9, 124, 71.8, 134.3, 86.2]], ["t", 21, [100, 78, 105.6, 54.3, 96.7, 36.1, 108.8, 16.5]], ["t", 21, [112.6, 82, 121.6, 59.4, 139.4, 49.6, 133.9, 38.8]], ["t", 21, [120.9, 93.2, 145.2, 91.2, 159.7, 77.1, 184.1, 82.1]], ["t", 21, [121, 106.4, 142, 118.7, 162.1, 115.5, 162.6, 126.6]], ["t", 21, [113.5, 117.3, 132.5, 132.5, 136.7, 152.4, 157, 159]], ["t", 21, [99.2, 122, 92.8, 145.4, 101.1, 164, 90, 171.3]], ["t", 21, [87.1, 117.8, 68.6, 133.6, 65.1, 153.7, 42.5, 163.9]], ["t", 21, [79, 106.4, 58, 118.7, 37.9, 115.5, 39.2, 125.8]], ["t", 21, [79.1, 93.2, 58.3, 80.6, 38.2, 83.4, 23.3, 65.8]], ["t", 21, [87.7, 81.8, 79.1, 59, 61.5, 48.9, 67.1, 38.2]]]],
    ["raysB", "m", [["b", 0, [136.8, 103.7, 130.9, 120.4, 117.9, 132.4, 100.8, 137, 83.5, 133.1, 70, 121.6, 63.4, 105.2, 65.1, 87.6, 74.9, 72.8, 90.4, 64.3, 108.1, 63.9, 124, 71.8, 134.3, 86.2]], ["t", 21, [100, 78, 97.5, 54.1, 101.5, 36, 96, 16.1]], ["t", 21, [112.6, 82, 128.4, 63.8, 135.5, 46.7, 142.8, 44.6]], ["t", 21, [120.9, 93.2, 142.9, 83.4, 161.3, 81.7, 180.4, 69.6]], ["t", 21, [121, 106.4, 144.7, 111, 160.7, 120.1, 165.9, 116.8]], ["t", 21, [113.5, 117.3, 126.3, 137.7, 140.6, 149.5, 147.4, 166.9]], ["t", 21, [99.2, 122, 100.9, 146, 96.3, 163.9, 100.9, 172]], ["t", 21, [87.1, 117.8, 75, 138.6, 61.2, 150.9, 52.8, 171.9]], ["t", 21, [79, 106.4, 55.3, 111, 39.3, 120.1, 36, 116.3]], ["t", 21, [79.1, 93.2, 55.5, 88.2, 39.6, 78.8, 19, 77.8]], ["t", 21, [87.7, 81.8, 72.2, 63.3, 65.5, 46.1, 58.2, 43.9]]]],
    ["ring", "a", [["b", 0, [100, 75, 118, 83, 126, 99, 120, 117, 103, 126, 85, 120, 74, 104, 80, 86]]]],
    ["core", "m", [["b", 0, [101, 88, 111, 95, 112, 107, 102, 113, 91, 108, 89, 96]]]],
    ["specks", "m", [["b", 0, [34.4, 36.9, 30.5, 40.5, 25.9, 37.9, 27, 32.7, 32.2, 32.1]], ["b", 0, [14.6, 109.8, 10.2, 110.6, 9.4, 106.2, 13.8, 105.4]], ["b", 0, [162.2, 175.4, 157.5, 175.1, 156.3, 170.5, 160.2, 168, 163.9, 171]], ["b", 0, [181, 44.3, 177.7, 47, 175, 43.7, 178.3, 41]], ["b", 0, [148, 180, 144, 180, 144, 176, 148, 176]], ["b", 0, [38.9, 164.9, 35.1, 166.9, 33.1, 163.1, 36.9, 161.1]]]],
  ],
  hand: [
    ["scrap", "a", [["b", 0, [52, 96, 88, 88, 92, 102, 134, 92, 150, 118, 130, 126, 146, 156, 108, 150, 96, 178, 76, 154, 48, 156, 66, 130]]]],
    ["open", "m", [["b", 0, [73, 112, 90, 104, 112, 104, 130, 112, 130, 144, 118, 164, 116, 184, 82, 184, 82, 164, 68, 144]], ["s", 15, [82, 118, 73, 86, 66, 50]], ["s", 15.5, [98, 114, 97, 70, 98, 30]], ["s", 15, [113, 116, 121, 78, 128, 46]], ["s", 13, [124, 128, 142, 102, 156, 78]], ["s", 17, [80, 148, 56, 132, 36, 106]]]],
    ["half", "m", [["b", 0, [73, 112, 90, 104, 112, 104, 130, 112, 130, 144, 118, 164, 116, 184, 82, 184, 82, 164, 68, 144]], ["s", 15.5, [82, 118, 74, 90, 76, 70, 86, 68]], ["s", 16, [98, 114, 96, 80, 100, 60, 110, 66]], ["s", 15.5, [114, 116, 120, 86, 124, 72, 134, 80]], ["s", 13.5, [124, 128, 140, 108, 146, 102, 148, 116]], ["s", 17, [80, 148, 58, 130, 58, 108, 70, 100]]]],
    ["fist", "m", [["b", 0, [70, 100, 80, 82, 92, 90, 100, 78, 112, 88, 122, 81, 130, 92, 142, 92, 144, 116, 134, 146, 118, 164, 116, 184, 82, 184, 82, 164, 66, 138]], ["h", 0, [91, 94, 95, 93, 96, 116, 93, 117]], ["h", 0, [111, 93, 115, 94, 112, 117, 109, 116]], ["h", 0, [129, 97, 133, 99, 128, 117, 125, 115]], ["h", 0, [68, 128, 92, 121, 118, 127, 120, 134, 94, 130, 72, 136]]]],
    ["spark", "a", [["b", 0, [158, 25, 160.8, 37.2, 173, 40, 160.8, 42.8, 158, 55, 155.2, 42.8, 143, 40, 155.2, 37.2]], ["b", 0, [40, 46, 42.1, 53.9, 50, 56, 42.1, 58.1, 40, 66, 37.9, 58.1, 30, 56, 37.9, 53.9]]]],
  ],
  leaf: [
    ["scrap", "a", [["b", 0, [72, 66, 112, 76, 128, 52, 176, 58, 156, 82, 170, 106, 134, 104, 122, 134, 104, 112, 70, 110, 88, 94]]]],
    ["blade", "m", [["b", 0, [46, 120, 54, 98, 74, 86, 84, 72, 112, 68, 136, 70, 170, 50, 160, 76, 162, 94, 146, 104, 140, 120, 116, 128, 102, 138, 76, 134, 60, 130]], ["h", 0, [58, 117, 92, 101, 126, 84, 152, 64, 130, 87, 94, 106, 60, 121]], ["h", 0, [84, 101, 88, 84, 92, 85, 90, 100]], ["h", 0, [110, 90, 114, 77, 118, 78, 116, 88]], ["h", 0, [94, 111, 112, 116, 111, 120, 92, 115]], ["h", 0, [122, 96, 138, 99, 137, 103, 119, 100]]]],
    ["stem", "m", [["s", 8, [52, 119, 36, 128, 26, 140, 22, 152]]]],
    ["ground", "m", [["s", 9, [30, 181, 62, 178, 104, 182, 140, 179, 174, 181]]]],
    ["dust", "m", [["t", 8, [44, 166, 30, 158, 20, 160]], ["t", 8, [156, 166, 170, 156, 182, 158]], ["b", 0, [37.4, 142.7, 33.3, 145.4, 30.6, 141.3, 34.7, 138.6]], ["b", 0, [171.9, 142.3, 167.7, 141.9, 168.1, 137.7, 172.3, 138.1]]]],
  ],
  moon: [
    ["scrap", "a", [["b", 0, [96, 30, 134, 30, 128, 52, 166, 60, 156, 88, 182, 108, 152, 118, 160, 148, 128, 142, 112, 170, 100, 140, 120, 100]]]],
    ["crescent", "m", [["b", 0, [82, 34, 107.3, 39, 128.7, 53.3, 143, 74.7, 148, 100, 143, 125.3, 128.7, 146.7, 107.3, 161, 82, 166, 92.6, 161, 101.6, 146.7, 107.6, 125.3, 109.7, 100, 107.6, 74.7, 101.6, 53.3, 92.6, 39]]]],
    ["half", "m", [["b", 0, [86, 34, 111.3, 39, 132.7, 53.3, 147, 74.7, 152, 100, 147, 125.3, 132.7, 146.7, 111.3, 161, 86, 166, 86.5, 161, 86.9, 146.7, 87.2, 125.3, 87.3, 100, 87.2, 74.7, 86.9, 53.3, 86.5, 39]]]],
    ["gibbous", "m", [["b", 0, [94, 34, 119.3, 39, 140.7, 53.3, 155, 74.7, 160, 100, 155, 125.3, 140.7, 146.7, 119.3, 161, 94, 166, 80.1, 161, 68.3, 146.7, 60.5, 125.3, 57.7, 100, 60.5, 74.7, 68.3, 53.3, 80.1, 39]], ["h", 0, [126.6, 72.7, 121.3, 78.4, 113.5, 77.8, 109.1, 71.3, 111.4, 63.9, 118.7, 61, 125.4, 64.9]], ["h", 0, [126.8, 88.9, 122.1, 89.5, 120.1, 85.3, 123.4, 82, 127.6, 84.2]], ["h", 0, [101.9, 129.2, 97.9, 133.7, 92, 132.5, 90.1, 126.8, 94.1, 122.3, 100, 123.5]]]],
    ["full", "m", [["b", 0, [165.7, 106.6, 159.5, 128.7, 146.1, 147.3, 127.1, 160.2, 104.9, 165.8, 82.1, 163.5, 61.5, 153.6, 45.5, 137.2, 36, 116.3, 34.3, 93.4, 40.5, 71.3, 53.9, 52.7, 72.9, 39.8, 95.1, 34.2, 117.9, 36.5, 138.5, 46.4, 154.5, 62.8, 164, 83.7]], ["h", 0, [135.6, 71, 129.6, 77.3, 121, 76.7, 116.1, 69.5, 118.7, 61.2, 126.8, 58, 134.3, 62.4]], ["h", 0, [141.1, 91.2, 135.9, 92, 133.6, 87.2, 137.4, 83.5, 142, 86]], ["h", 0, [90.5, 121.8, 83.4, 127.5, 74.2, 126.5, 68.5, 119.4, 69.5, 110.2, 76.6, 104.5, 85.8, 105.5, 91.5, 112.6]], ["h", 0, [105, 136.5, 102.1, 140.6, 97.1, 140.1, 95, 135.5, 97.9, 131.4, 102.9, 131.9]]]],
    ["specks", "m", [["b", 0, [26, 33, 28.5, 41.5, 37, 44, 28.5, 46.5, 26, 55, 23.5, 46.5, 15, 44, 23.5, 41.5]], ["b", 0, [176, 153, 178.1, 159.9, 185, 162, 178.1, 164.1, 176, 171, 173.9, 164.1, 167, 162, 173.9, 159.9]], ["b", 0, [36, 159.5, 37.8, 164.2, 42.5, 166, 37.8, 167.8, 36, 172.5, 34.2, 167.8, 29.5, 166, 34.2, 164.2]]]],
  ],
};

/* ───────────────────────── cutting ───────────────────────── */

const STEP = 3.2;
const FPS = 8;
const SPECK_SIZE = 96;

type Point = [number, number];
/** A point of the cut edge with the direction it trembles in and its distance along the edge. */
type Edge = { x: number; y: number; nx: number; ny: number; s: number };
/** One closed outline in its three boil variants, as path data. */
type Contour = [string, string, string];

const toPoints = (flat: number[]): Point[] => Array.from({ length: flat.length / 2 }, (_, i): Point => [flat[i * 2], flat[i * 2 + 1]]);

/** Catmull-Rom through the points, for the few strokes that bend. */
function curve(points: Point[]): Point[] {
  const out: Point[] = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, last)];
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const at = (j: 0 | 1) =>
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      out.push([at(0), at(1)]);
    }
  }
  out.push(points[last]);
  return out;
}

function resample(points: Point[], closed: boolean) {
  const path = closed ? [...points, points[0]] : points;
  const out: { x: number; y: number; s: number }[] = [];
  let length = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i];
    const [bx, by] = path[i + 1];
    const d = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
    if (d === 0) continue;
    const steps = Math.max(1, Math.ceil(d / STEP));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, s: length + d * t });
    }
    length += d;
  }
  if (!closed) {
    const [x, y] = path[path.length - 1];
    out.push({ x, y, s: length });
  }
  return { points: out, length };
}

/** Faceted value noise in -1..1 along an edge; knots are joined with straight lines so it stays angular. */
function noise(seed: () => number, length: number, spacing: number, closed: boolean) {
  const count = Math.max(2, Math.round(length / spacing));
  const knots = Array.from({ length: count + 1 }, () => seed() * 2 - 1);
  if (closed) knots[count] = knots[0];
  return (s: number) => {
    const x = length ? Math.min(Math.max(s / length, 0), 1) * count : 0;
    const i = Math.min(Math.floor(x), count - 1);
    return knots[i] + (knots[i + 1] - knots[i]) * (x - i);
  };
}

function normals(points: { x: number; y: number }[], closed: boolean): Point[] {
  const n = points.length;
  return points.map((_, i): Point => {
    const a = points[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
    const b = points[closed ? (i + 1) % n : Math.min(i + 1, n - 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    return [dy / d, -dx / d];
  });
}

const area = (edge: Edge[]) =>
  edge.reduce((sum, p, i) => {
    const q = edge[(i + 1) % edge.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0);

const round = (value: number) => Math.round(value * 10) / 10;

/** The same points nudged three ways. Outlines wind one way and holes the other, so overlaps merge. */
function contour(edge: Edge[], hole: boolean, seed: string, boil: number, length: number): Contour {
  const flip = area(edge) < 0 !== hole;
  const variant = (v: number) => {
    const tremble = noise(createRandom(`${seed}:v${v}`).next, length, 8, true);
    const points = edge.map((p) => {
      const d = tremble(p.s) * 1.15 * boil;
      return `${round(p.x + p.nx * d)} ${round(p.y + p.ny * d)}`;
    });
    if (flip) points.reverse();
    return `M${points.join(" ")}Z`;
  };
  return [variant(0), variant(1), variant(2)];
}

function cutScrap(flat: number[], seed: string, boil: number, hole: boolean): Contour[] {
  const { points, length } = resample(toPoints(flat), true);
  const ns = normals(points, true);
  const next = createRandom(seed).next;
  const big = noise(next, length, 13, true);
  const small = noise(next, length, 4, true);
  const rough = hole ? 0.6 : 1;
  const edge = points.map(({ x, y, s }, i): Edge => {
    let d = (big(s) * 1.7 + small(s) * 0.8) * rough;
    // A nick where the knife caught.
    if (next() < 0.035) d -= 2.4 * rough * (hole ? -1 : 1);
    const [nx, ny] = ns[i];
    return { x: x + nx * d, y: y + ny * d, nx, ny, s };
  });
  return [contour(edge, hole, seed, boil, length)];
}

function cutStroke(kind: "s" | "t" | "r", width: number, flat: number[], seed: string, boil: number): Contour[] {
  const closed = kind === "r";
  const spine = kind === "t" ? curve(toPoints(flat)) : toPoints(flat);
  const { points, length } = resample(spine, closed);
  const ns = normals(points, closed);
  const next = createRandom(seed).next;
  const [left, right] = [1, -1].map((side) => {
    const big = noise(next, length, 14, closed);
    const small = noise(next, length, 4.2, closed);
    return points.map(({ x, y, s }, i): Edge => {
      let half = width / 2;
      if (kind === "t") half = Math.max(0.7, half * (1 - s / length) ** 0.8 + 0.5);
      let h = half * (1 + big(s) * 0.3) + small(s) * Math.min(1, half * 0.3);
      if (next() < 0.045) h *= 0.55;
      const [nx, ny] = ns[i];
      return { x: x + nx * h * side, y: y + ny * h * side, nx: nx * side, ny: ny * side, s };
    });
  });
  if (closed) {
    const [outer, inner] = Math.abs(area(left)) > Math.abs(area(right)) ? [left, right] : [right, left];
    return [contour(outer, false, `${seed}o`, boil, length), contour(inner, true, `${seed}i`, boil, length)];
  }
  // Blunt ends: one off-centre point past each end; a tapering stroke keeps a plain tip.
  const cap = (end: number, before: number): Edge => {
    const a = points[end];
    const b = points[before];
    const d = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) || 1;
    const dx = (a.x - b.x) / d;
    const dy = (a.y - b.y) / d;
    const tip = kind === "t" && end !== 0;
    const reach = tip ? 1.5 : width * 0.22 * (0.3 + next());
    const skew = tip ? 0 : (next() - 0.5) * width * 0.35;
    return { x: a.x + dx * reach - dy * skew, y: a.y + dy * reach + dx * skew, nx: dx, ny: dy, s: a.s };
  };
  const n = points.length;
  const far = cap(n - 1, n - 2);
  const edge = [...left, far, ...right.reverse(), cap(0, 1)];
  return [contour(edge, false, seed, boil, length)];
}

type Cut = { id: string; fill: "m" | "a"; d: Contour };

function cutIcon(icon: CutoutIcon, seed: string | number, boil: number): Cut[] {
  return ART[icon].map(([id, fill, shapes]) => {
    const contours = shapes.flatMap(([kind, width, flat], i) => {
      const key = `${icon}:${seed}:${id}:${i}`;
      if (kind === "b" || kind === "h") return cutScrap(flat, key, boil, kind === "h");
      return cutStroke(kind, width, flat, key, boil);
    });
    return { id, fill, d: [0, 1, 2].map((v) => contours.map((c) => c[v]).join("")) as Contour };
  });
}

/* ───────────────────────── stories ───────────────────────── */

/** What a part does in one frame; parts a story does not mention sit still and visible. */
type Pose = { transform: string; on: boolean };
type Scene = Record<string, Pose>;

const pose = (transform: string, on = true): Pose => ({ transform, on });
const move = (x: number, y: number) => `translate(${x} ${y})`;
const turn = (degrees: number, cx = 100, cy = 100) => `rotate(${degrees} ${cx} ${cy})`;
const scale = (cx: number, cy: number, sx: number, sy: number) => `translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`;
/** Stepped keyframes: the value of the last entry that has started. */
function step<T>(frame: number, table: [number, T][], initial: T): T {
  let value = initial;
  for (const [start, next] of table) if (frame >= start) value = next;
  return value;
}
const poses = (ids: string[], value: Pose): Scene => Object.fromEntries(ids.map((id) => [id, value]));

/** Leaf path: x, y, turn, squash for each frame of the fall and landing. */
const FALL: [number, number, number, number][] = [
  [0, -38, -20, 1], [0, -38, -20, 1], [3, -34, -12, 1], [10, -30, 0, 1], [16, -25, 10, 1], [18, -20, 16, 1], [14, -15, 8, 1], [6, -12, -4, 1],
  [-6, -8, -14, 1], [-14, -3, -18, 1], [-16, 2, -8, 1], [-10, 7, 4, 1], [0, 10, 16, 1], [10, 14, 32, 1], [14, 20, 42, 1], [10, 26, 40, 1],
  [4, 27, 30, 1], [-2, 30, 24, 1], [-4, 33, 27, 1], [-2, 35, 30, 1], [0, 37, 30, 1], [0, 39, 30, 0.82], [0, 38, 30, 0.92], [0, 37, 30, 1],
];

/** Each story is a pure function of the frame, at eight frames a second. `best` is the still picture. */
const STORIES: Record<CutoutIcon, { length: number; best: number; scene: (f: number) => Scene }> = {
  eye: {
    length: 44,
    best: 8,
    scene: (f) => {
      const open = step(f, [[4, 0.35], [5, 0.75], [6, 1], [30, 1.08], [31, 1.16], [34, 1.06], [35, 1], [38, 0.62], [39, 0.3], [40, 0]], 0);
      const look = step(f, [[10, -12], [11, -24], [17, -4], [18, 22], [25, 8], [26, 0]], 0);
      const wide = step(f, [[30, 1.1], [31, 1.18], [34, 1.08], [35, 1]], 1);
      const lid = scale(100, 104, 1, open || 1);
      const on = open > 0;
      return {
        ...poses(["scrapL", "scrapR", "ring", "lashes"], pose(lid, on)),
        iris: pose(`${lid} ${move(look, 0)} ${scale(100, 104, wide, wide)}`, on),
        pupil: pose(`${lid} ${move(round(look * 1.2), look ? 1 : 0)} ${scale(94, 99, wide, wide)}`, on),
        slit: pose("", !on),
      };
    },
  },
  key: {
    length: 44,
    best: 0,
    scene: (f) => {
      const flip = step(f, [[14, 0.62], [15, 0.16], [16, -0.55], [17, -1.06], [18, -1], [30, -0.62], [31, -0.16], [32, 0.55], [33, 1.08], [34, 1]], 1);
      const tilt = step(f, [[6, -2], [10, 0], [13, 3], [16, 0], [22, -2], [26, 0], [34, 3], [36, -2], [38, 0]], 0);
      return poses(["scrap", "bow", "shaft", "teeth"], pose(`${turn(tilt)} ${scale(100, 100, 1, flip)}`));
    },
  },
  gate: {
    length: 40,
    best: 2,
    scene: (f) => {
      const bob = [0, 0, -2, -4, -4, -2, 0, 1][f % 8];
      const shifted = f >= 16 && f < 30;
      const lean = step(f, [[16, 3], [18, 4], [30, 0]], 0);
      const flicker = [3, 4, 7].includes(f % 10);
      const body = `${move(0, bob)} ${turn(lean, 100, 168)}`;
      const pulse = [1, 1.12, 1, 0.9][Math.floor(f / 3) % 4];
      return {
        lightA: pose("", !flicker),
        lightB: pose("", flicker),
        body: pose(body),
        star: pose(`${body} ${turn((Math.floor(f / 2) % 4) * 9, 100, 81)} ${scale(100, 81, pulse, pulse)}`),
        legsA: pose("", !shifted),
        legsB: pose("", shifted),
      };
    },
  },
  compass: {
    length: 44,
    best: 5,
    scene: (f) => {
      const burst = step(f, [[38, 7], [39, 10], [41, 5], [42, 0]], 0);
      const arrow = (degrees: number, start: number) => {
        const reach = [6, 11, 14, 14, 14, 10, 5, 2][f - start] ?? 0;
        return pose(`${turn(degrees)} ${move(0, -(reach + burst))}`);
      };
      return {
        north: arrow(0, 11),
        east: arrow(90, 29),
        south: arrow(180, 2),
        west: arrow(270, 20),
        patch: pose(turn((Math.floor(f / 3) * 30) % 360)),
      };
    },
  },
  sun: {
    length: 44,
    best: 22,
    scene: (f) => {
      const breath = step(f, [[3, 0.92], [6, 0.88], [12, 0.94], [15, 1], [17, 1.07], [19, 1.13], [25, 1.08], [28, 1.02], [31, 0.96], [36, 0.92], [40, 0.96]], 0.96);
      const bent = Math.floor(f / 4) % 2 === 1;
      const sway = [0, 3, 0, -3][Math.floor(f / 3) % 4];
      const fly = f >= 33 ? 0 : step(f, [[15, 0.9], [17, 0.96], [19, 1.02], [21, 1.07], [23, 1.11], [26, 1.15], [29, 1.18]], 0);
      const rays = `${scale(100, 100, breath, breath)} ${turn(sway)}`;
      const core = Math.round((2 - breath) * 100) / 100;
      return {
        raysA: pose(rays, !bent),
        raysB: pose(rays, bent),
        ring: pose(`${turn((Math.floor(f / 5) * 12) % 360)} ${scale(100, 100, breath, breath)}`),
        core: pose(scale(101, 101, core, core)),
        specks: pose(scale(100, 100, fly || 1, fly || 1), fly > 0),
      };
    },
  },
  hand: {
    length: 40,
    best: 2,
    scene: (f) => {
      const shape = step(f, [[12, "half"], [14, "fist"], [26, "half"], [28, "open"]], "open");
      const wiggle = shape === "open" ? [0, -3, 0, 3][Math.floor(f / 3) % 4] : 0;
      const squeeze = step(f, [[14, 0.94], [16, 1], [24, 1.04], [26, 1]], 1);
      const hand = `${turn(wiggle, 100, 184)} ${scale(100, 184, squeeze, squeeze)}`;
      return {
        open: pose(hand, shape === "open"),
        half: pose(hand, shape === "half"),
        fist: pose(hand, shape === "fist"),
        scrap: pose(move(0, step(f, [[14, 8], [26, 0]], 0))),
        spark: pose("", f >= 28 && f < 36 && f % 4 < 3),
      };
    },
  },
  leaf: {
    length: 44,
    best: 9,
    scene: (f) => {
      const [x, y, degrees, squash] =
        FALL[f] ??
        step<[number, number, number, number]>(f, [[37, [5, 35, 33, 1]], [39, [0, 37, 30, 1]], [40, [12, 24, 44, 1]], [41, [34, 14, 70, 1]], [42, [66, -6, 104, 1]], [43, [104, -26, 140, 1]]], [0, 37, 30, 1]);
      const fall = `${move(x, y)} ${scale(100, 140, 1, squash)} ${turn(degrees, 97, 96)}`;
      return { ...poses(["scrap", "blade", "stem"], pose(fall)), dust: pose("", f >= 21 && f < 25) };
    },
  },
  moon: {
    length: 48,
    best: 14,
    scene: (f) => {
      const phase = step(f, [[6, "half"], [12, "gibbous"], [18, "full"], [30, "gibbous"], [36, "half"], [42, "crescent"]], "crescent");
      const rock = [0, 3, 5, 3, 0, -3, -5, -3][Math.floor(f / 3) % 8];
      const disc = `${turn(rock)} ${scale(100, 100, f >= 30 ? -1 : 1, 1)}`;
      return {
        ...Object.fromEntries(["crescent", "half", "gibbous", "full"].map((id) => [id, pose(disc, id === phase)])),
        scrap: pose(turn(step(f, [[12, 8], [18, 16], [30, -8], [42, 0]], 0))),
        specks: pose(move(0, [0, -2, 0, 2][Math.floor(f / 5) % 4]), f % 12 !== 7 && f % 12 !== 8),
      };
    },
  },
};

const STILL = pose("");

/* ───────────────────────── the shared clock ───────────────────────── */

type Listener = (tick: number) => void;

const listeners = new Set<Listener>();
let timer: number | undefined;
let tick = 0;

function advance() {
  tick++;
  for (const listener of listeners) listener(tick);
}

/** Runs the one timer only while someone is listening and the tab is showing. */
function syncClock() {
  const run = listeners.size > 0 && !document.hidden;
  if (run && timer === undefined) timer = window.setInterval(advance, 1000 / FPS);
  else if (!run && timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
}

function listen(listener: Listener) {
  if (listeners.has(listener)) return;
  listeners.add(listener);
  document.addEventListener("visibilitychange", syncClock);
  syncClock();
}

function unlisten(listener: Listener) {
  if (!listeners.delete(listener)) return;
  if (!listeners.size) document.removeEventListener("visibilitychange", syncClock);
  syncClock();
}

function write(node: Element, name: string, value: string) {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/* ───────────────────────── components ───────────────────────── */

/** A torn paper-cut icon whose edges tremble at eight frames a second while it tells a short story. */
export function CutoutBoilIcon({
  icon = "eye",
  size = 160,
  color = "#c2541d",
  accent = "#e8a13a",
  play = "loop",
  boil = 1,
  seed = 1,
  label,
  className,
}: CutoutBoilIconProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const tremble = Math.min(1, Math.max(0, boil));
  const cuts = useMemo(() => cutIcon(icon, seed, tremble), [icon, seed, tremble]);
  const specks = size >= SPECK_SIZE;
  const story = STORIES[icon];
  const first = story.scene(story.best);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const { length, best, scene } = STORIES[icon];
    const nodes = cuts.map((cut) => svg.querySelector(`[data-part="${cut.id}"]`));
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let elapsed = 0;
    // Frames left of a one-off telling; a loop ignores it.
    let left = 0;
    let seen = false;

    const draw = (frame: number, variant: number) => {
      const poseOf = scene(frame);
      cuts.forEach((cut, i) => {
        const node = nodes[i];
        if (!node) return;
        const { transform, on } = poseOf[cut.id] ?? STILL;
        write(node, "opacity", on ? "1" : "0");
        if (!on) return;
        write(node, "transform", transform);
        write(node, "d", cut.d[variant]);
      });
    };
    const wanted = () => !motion.matches && visible && (play === "loop" || left > 0);
    const onTick = (now: number) => {
      elapsed++;
      if (play !== "loop") left--;
      const resting = play !== "loop" && left <= 0;
      draw((best + elapsed) % length, resting || tremble === 0 ? 0 : now % 3);
      if (resting) unlisten(onTick);
    };
    const sync = () => (wanted() ? listen(onTick) : unlisten(onTick));
    const restart = () => {
      elapsed = 0;
      left = length;
      draw(best, 0);
    };
    const replay = () => {
      if (motion.matches) return;
      restart();
      sync();
    };
    const onMotion = () => {
      if (motion.matches) {
        left = 0;
        elapsed = 0;
        draw(best, 0);
      }
      sync();
    };

    draw(best, 0);
    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1]?.isIntersecting ?? false;
      if (visible && play === "once" && !seen && !motion.matches) {
        seen = true;
        restart();
      }
      sync();
    });
    observer.observe(svg);
    const trigger: Element = svg.closest("a[href], button, [role='button']") ?? svg;
    trigger.addEventListener("pointerenter", replay);
    trigger.addEventListener("focus", replay);
    motion.addEventListener("change", onMotion);
    return () => {
      unlisten(onTick);
      observer.disconnect();
      trigger.removeEventListener("pointerenter", replay);
      trigger.removeEventListener("focus", replay);
      motion.removeEventListener("change", onMotion);
    };
  }, [cuts, icon, play, tremble, specks]);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={cn("h-auto max-w-full shrink-0", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      data-cutout={icon}
    >
      {cuts.map((cut) => {
        if (cut.id === "specks" && !specks) return null;
        const { transform, on } = first[cut.id] ?? STILL;
        return <path key={`${icon}-${cut.id}`} data-part={cut.id} d={cut.d[0]} transform={transform} opacity={on ? 1 : 0} fill={cut.fill === "m" ? color : accent} />;
      })}
    </svg>
  );
}

const CREAM = "#f6ead6";

/** Ground, main and accent colour that suit each icon on its poster. */
const GROUNDS: Record<CutoutIcon, [string, string, string]> = {
  eye: ["#38211a", CREAM, "#dd7a32"],
  key: ["#283a62", CREAM, "#d9897a"],
  gate: ["#a84a15", CREAM, "#ec9a2e"],
  compass: ["#33201b", CREAM, "#d4682a"],
  sun: ["#a84a15", "#140f0d", "#e8842c"],
  hand: ["#30503f", CREAM, "#dd9a3c"],
  leaf: ["#6d3a32", CREAM, "#8fa35a"],
  moon: ["#2b2b47", CREAM, "#c98a4b"],
};

/** A grained, solid-ground poster: brand, headline, one cut-out icon and a small mono footer. */
export function CutoutPoster({
  brand = "Quorvex",
  title = "See the whole run.",
  footer = "Sample poster · every run on record",
  background,
  icon = "eye",
  color,
  accent,
  ink = CREAM,
  play = "loop",
  seed = 1,
  className,
}: CutoutPosterProps) {
  const [ground, main, scrap] = GROUNDS[icon];
  const grain = useMemo(() => paperGrain({ seed, opacity: 0.11 }), [seed]);

  return (
    <div
      className={cn("flex aspect-[3/4] w-full max-w-80 flex-col overflow-hidden rounded-lg p-6", className)}
      style={{ backgroundColor: background ?? ground, backgroundImage: `url("${grain}")`, color: ink }}
    >
      <p className="text-sm font-extrabold uppercase tracking-tight">{brand}</p>
      <h3 className="mt-2 max-w-[12ch] text-balance whitespace-pre-line text-3xl font-semibold leading-[1.05] tracking-tight">{title}</h3>
      <div className="flex min-h-0 flex-1 items-center justify-center py-2">
        <CutoutBoilIcon icon={icon} size={220} color={color ?? main} accent={accent ?? scrap} play={play} seed={seed} />
      </div>
      <p className="text-center font-mono text-[0.6875rem] uppercase leading-relaxed tracking-wider">{footer}</p>
    </div>
  );
}
