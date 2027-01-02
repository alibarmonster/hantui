import type { CritterArt, Stage } from "@/lib/critters/stage";

// ---- hippo: dives, then comes up mouth first ---------------------------------------------

const HIPPO_PEEK = "..H.....H.........../..hh...hh.........../.hwwhhhhhh......hh../.hw_hhhhhhhhhhhhhhhh/hhhhhhhhhhhhhhhhhhhh";
const HIPPO_MAW = 
  "...H...H......hhhhhhhhhhh.../..hhhhhhhhhhhhhhhhhhhhhhhhh./..hwwhhhhhhhhhhhhhhhhhhh_hh./..hw_hhhhhhhrRRwRRRRRRRRwRr./..hhhhhhhhrRRRwRRRRRRRRwRR../..hhhhhhhrRRRRRRRRRRRRRR..../..hhhhhhhrRRRRRRRRRRRRR...../..hhhhhhhrRRppppppRRwRRw..../..hhhhhhhhrppppppppRwRRwr.../...hhhhhhhhhhhhhhhhhhhhhhh...";
const HIPPO_FLOAT =
  "....................H...H..../...................hhhh_hh.../...................hhh_h_hhhh./........hhhhhhhh..hhhhhhhhhhh/.....hhhhhhhhhhhhhhhhhhhhh_h_/..hhhhhhhhhhhhhhhhhhhhhhhhhhh/h.hhhhhhhhhhhhhhhhhhhhhhhhhhh/.hhhhhhhhhhhhhhhhhhhhhhhhhhh.";
const HIPPO_FACE = 
  "....HH.........HH..../...hhhh.......hhhh.../.....hhhhhhhhhhh...../.....hhhhhhhhhhh...../...hhhhhhhhhhhhhhh.../.hhhhhhhhhhhhhhhhhhh./hhhHHhhhhhhhhhhhHHhhh/hhhHHhhhhhhhhhhhHHhhh/hhhhhhhhhhhhhhhhhhhhh/.hhhwHHHHHHHHHHHwhhh.";
const TICKET = "ggg/gwg";

/** Draws only what sits above the water line. */
function surfaced(stage: Stage, x: number, y: number, art: string) {
  stage.put(x, y, art.split("/").slice(0, Math.max(0, 10 - y)).join("/") || ".");
}

export const hippo: CritterArt = {
  loop: 16,
  end: 10,
  rest: [0, 1, 2, 3, 14, 15],
  reach: 4,
  draw(stage, { mode, t, gaze }) {
    stage.water(mode === "loop" ? t : 0);
    if (mode === "look") {
      surfaced(stage, 20, 0, HIPPO_FACE);
      stage.eye(25, 2, gaze);
      stage.eye(33, 2, gaze);
      return;
    }
    if (mode === "end") {
      const y = [6, 4, 3][t] ?? 2 + (t >> 2) % 2;
      surfaced(stage, 14, y, HIPPO_FLOAT);
      if (t >= 5) stage.put(46, 0, "r.r/rrr/.r.");
      if (t >= 7) stage.put(52, 3, "r");
      return;
    }
    const ticket = (x: number, y: number) => stage.put(x, y, TICKET);
    // Tickets bob on the water until the mouth takes them.
    if (t < 10) {
      ticket(48, 8 + ((t >> 2) % 2));
      ticket(55, 8 + (((t >> 2) + 1) % 2));
    }
    if (t <= 3 || t >= 14) surfaced(stage, 16, 5 + (t === 1 || t === 2 ? 1 : 0), HIPPO_PEEK);
    else if (t <= 5) surfaced(stage, 16, t === 4 ? 7 : 8, HIPPO_PEEK);
    else if (t <= 7) {
      stage.put(24, t === 6 ? 8 : 6, "u....u/....../..u...");
      stage.put(34, 7, "u");
    } else if (t === 13) surfaced(stage, 18, 3, HIPPO_FLOAT);
    else {
      surfaced(stage, 16, t === 8 ? 5 : t === 9 ? 2 : 0, HIPPO_MAW);
      // One ticket over the lip, one already on the way down.
      if (t >= 10) {
        const p = (t - 10) / 2;
        ticket(Math.round(44 - p * 10), Math.round(5 + p));
        ticket(Math.round(54 - p * 12), Math.round(4 + p * 1.5));
      }
    }
  },
};

// ---- puffer: swims into a hook, blows up, slowly lets the air out -------------------------

const FISH = "....YY...../Y..yyyyy.../YY.yyyyw_y./YYYyyyyyyyy/YY.wwwwwwyp/Y...wwww...";
const HOOK = "S/S/S/S/S/S.S/S.S/.SS";

function bubbles(stage: Stage, t: number) {
  stage.pinned(() => {
    for (let i = 0; i < 6; i++) stage.dot((i * 11 + 5 - (t >> 2) + 60) % 60, (i * 5 + 12 - (t >> 1)) % 12, "c");
  });
}

/** The fish at size 0 (slim) to 1 (a spiny ball). */
function puff(stage: Stage, cx: number, size: number, gaze = 1) {
  if (size < 0.2) {
    stage.put(cx - 5, 4, FISH);
    return;
  }
  const r = 2.5 + size * 3.2;
  stage.oval(cx, 6.5, r, r, "y");
  for (let y = 8; y < 13; y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - (y - 6.5) ** 2))) - 1;
    for (let x = -half; x <= half; x++) stage.dot(cx + x, y, "w");
  }
  if (size > 0.6) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      stage.dot(cx + Math.cos(a) * (r + 1.6), 6.5 + Math.sin(a) * (r + 0.8), "Y");
    }
  }
  stage.eye(Math.round(cx + r * 0.35 - 1), 4, gaze < 0 ? -1 : gaze > 0 ? 1 : 0);
  stage.put(Math.round(cx + r - 1), 8, "p/p");
}

export const puffer: CritterArt = {
  loop: 16,
  end: 12,
  rest: [8, 9, 10, 11],
  reach: 4,
  draw(stage, { mode, t, gaze }) {
    bubbles(stage, mode === "loop" ? t : 0);
    if (mode === "look") {
      puff(stage, 30, 0.75, gaze);
      return;
    }
    if (mode === "end") {
      const size = [1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.1, 0.1, 0.1][t];
      puff(stage, 30, size);
      // The air leaves backwards in a string of bubbles.
      for (let i = 0; i < Math.min(5, t - 1); i++) stage.put(Math.round(22 - i * 3 - (t % 2)), 6 - ((i + t) % 3), i % 2 ? "u" : "uu/uu");
      return;
    }
    const x = [10, 15, 21, 27, 32, 35, 36, 33, 30, 30, 30, 30, 27, 22, 17, 13][t];
    const size = [0, 0, 0, 0, 0, 0, 0, 0.45, 1, 0.92, 1, 0.92, 0.5, 0, 0, 0][t];
    if (t < 7 || t > 12) {
      stage.put(40, 0, HOOK);
      if (t !== 6) stage.put(40, 7, "r/.r");
    } else stage.put(44, 0, HOOK);
    puff(stage, x, size);
    if (t === 6) stage.put(40, 3, "w.w/.../..w");
  },
};

// ---- whale: passes in full length, then spouts --------------------------------------------

const WHALE =
  "bb....bb................................/bbb..bbb..........bbbbbbbbbbbbbbbb....../.bbbbbb.......bbbbbbbbbbbbbbbbbbbbbbbb../...bb.......bbbbbbbbbbbbbbbbbbbbbbbbbbb./...bbb....bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/....bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/.....bbbbbbbbbbbbbbbbbbbbbbbbBBBBBBBBBBb/.......BBBBbbbbbbbbbbbbbbbbBBwwwwwwwwwww/............BBwwuwwwuwwwuwwwuwwwuwwwww..";
const FLIPPER = "BBBBB/.BBBB/...BB";
const SPOUT = ["..cc...cc../.c..c.c..c./c....c....c/.....c...../....uuu....", "...c...c.../.cc.c.c.cc./.c...c...c./c....c....c/....uuu...."];

function whaleAt(stage: Stage, x: number, gaze = 0) {
  stage.put(x, 4, WHALE);
  stage.put(x + 18, 10, FLIPPER);
  stage.put(x + 31, 7, "ww/ww");
  stage.dot(x + (gaze < 0 ? 31 : 32), 8, "_");
}

export const whale: CritterArt = {
  loop: 16,
  end: 10,
  rest: [0, 1, 2, 15],
  reach: 6,
  draw(stage, { mode, t, gaze }) {
    if (mode === "look") {
      bubbles(stage, 0);
      whaleAt(stage, 10, gaze);
      return;
    }
    if (mode === "end") {
      const x = [22, 16, 12][t] ?? 10;
      whaleAt(stage, x);
      stage.water(0, 11);
      // The spout: a short jet first, then it opens into two falls of drops.
      if (t === 3) stage.put(x + 27, 3, "uuu/uuu");
      if (t >= 4) stage.put(x + 23, 0, SPOUT[(t >> 1) % 2]);
      return;
    }
    bubbles(stage, t);
    // Two copies, 64 dots apart, so one follows the other with no seam.
    whaleAt(stage, 10 - t * 4);
    whaleAt(stage, 74 - t * 4);
  },
};

// ---- pelican: dives for a fish and flies up with it ---------------------------------------

const FLYER =
  "...............www.........../..............ww_ww........../..............wwwoooooooooooo/..........w..wwwyyyyyyyyyyyo./.wwwwwwwwwwwwww..yyyyyyyY..../wwwwwwwwwwwwww....yyyyY....../..wwwwwwwwwww................/.....wwwwww..................";
const WINGS = ["SS..../SSSS../.SSSSS/...SSS", "....../SSSSSS/SSSSSS/......"];
const DIVER = "SSS......./SSSS....../wwSSS...../.wwwSS..../..wwwww.../...wwwwww./....wwww_w/......wyyy/.......yyy/........yy";
const FISHY = "u.uu/uuu_/u.uu";
const PREY = "o.oo/ooo_/o.oo";
const PELICAN_FACE = "..wwwww../.wwwwwww./wwwwwwwww/wwwwwwwww/wwwyyywww/.wwyyyww./..yyyyy../...yYy.../...yyy...";

const flyer = (stage: Stage, x: number, y: number, flap: number) => {
  stage.put(x, y, FLYER);
  stage.put(x + 4, y + (flap ? 3 : 0), WINGS[flap]);
};

export const pelican: CritterArt = {
  loop: 16,
  end: 10,
  rest: [0, 1, 2, 3, 15],
  reach: 4,
  draw(stage, { mode, t, gaze }) {
    stage.water(mode === "loop" ? t : 0);
    if (mode === "look") {
      stage.put(25, 1, PELICAN_FACE);
      stage.eye(26, 2, gaze);
      stage.eye(31, 2, gaze);
      stage.put(17, 7, "SSSSSSSSwww/.SSSSSSwwww/...wwwwwww");
      stage.put(33, 7, "wwwSSSSSSSS/wwwwSSSSSS./wwwwwww");
      return;
    }
    if (mode === "end") {
      const x = 16 + Math.min(6, t);
      const y = [4, 3, 2, 1, 0][t] ?? (t >> 1) % 2;
      flyer(stage, x, y, t % 4 < 2 ? 0 : 1);
      stage.put(x + 24, y, FISHY);
      if (t < 3) stage.put(x + 2, 8, "c...c/.c.c./....c");
      if (t >= 6) stage.put(50, 0, ".y./yyy/.y.");
      return;
    }
    // A fish jumps just ahead of it; the dive goes after it.
    if (t >= 2 && t <= 6) stage.put(42, [7, 5, 4, 5, 7][t - 2], PREY);
    if (t <= 5) flyer(stage, 4 + t * 3, t % 4 < 2 ? 0 : 1, t % 4 < 2 ? 0 : 1);
    else if (t <= 7) stage.put(28 + (t - 6) * 4, t === 6 ? 0 : 1, DIVER);
    else if (t <= 10) {
      // Only the tail shows while it is under, in a crown of spray.
      if (t === 8) stage.put(36, 5, "SS/wSS/.ww/.ww/..w");
      stage.put(34, t === 8 ? 6 : 7, ["c...c.....c/.c....c..c./..c.......c", "..c....c.../c.........c", "...c..c"][t - 8]);
    } else flyer(stage, 32 - (t - 11) * 6, [4, 2, 1, 0, 0][t - 11], t % 2);
  },
};

// ---- seal: keeps a ball up, then catches it on its nose -----------------------------------

const SEAL =
  "..................hh...../................hhhhh..../...............hh_hhhh.S./...............hhhhhh.S../.............hhhhhhh...../H.....hhhhhhhhhhhhhh...../.HhhhhhhhhhhhhhhhhHH...../HH...hhhhhhhhh...HHHHHH..";
const BALL = ".rr./rwwr/rrrr/.rr.";
const SEAL_FACE = "...hhhhh.../.hhhhhhhhh./hhhhhhhhhhh/hhhhhhhhhhh/hhhhssshhhh/hhhss_sshhh/.hhsssssh./..hhhhhhh..";

export const seal: CritterArt = {
  loop: 12,
  end: 10,
  rest: [0, 1, 11],
  reach: 8,
  draw(stage, { mode, t, gaze }) {
    stage.ground();
    if (mode === "look") {
      stage.put(16, 9, SEAL.split("/").slice(4).join("/"));
      stage.put(28, 2, SEAL_FACE);
      stage.eye(29, 3, gaze);
      stage.eye(35, 3, gaze);
      stage.put(25, 6, "SS./.../.SS");
      stage.put(39, 6, ".SS/.../SS.");
      stage.put(44, 9, BALL);
      return;
    }
    stage.put(18, 5, SEAL);
    // Rows above the nose, and a little drift to either side.
    const up = mode === "end" ? [1, 2, 2, 1][t] ?? 0 : [0, 1, 1, 2, 2, 2, 2, 2, 1, 1, 0, 0][t];
    const side = mode === "loop" ? [0, -1, -3, -5, -6, -6, -5, -4, -3, -1, 0, 0][t] : 0;
    stage.put(35 + side, 2 - up, BALL);
    // The flippers clap while the ball is in the air.
    const clap = (mode === "loop" && t % 4 < 2 && up > 1) || (mode === "end" && t >= 5 && t % 2 === 0);
    if (clap) stage.put(37, 9, "..HH/.HHH/HH..");
    if (mode === "end" && t >= 5) stage.put(46, 2, ".y./yyy/.y.");
    if (mode === "end" && t >= 7) stage.put(26, 2, "y");
  },
};
