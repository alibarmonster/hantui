import type { CritterArt, Gaze, Pose, Stage } from "@/lib/critters/stage";

// ---- gator: snaps up tickets that fly in -------------------------------------------------

const GATOR_HEADS = [
  // shut
  "..gg............../.gwwg.........ggg./ggw_gggggggggggggg/gggggggggggggggggg/gggwgwgwgwgwgwgwg./.GGGGGGGGGGGGGGG..",
  // half
  "..gg............../.gwwg.........ggg./ggw_gggggggggggggg/ggggggggggwgwgwgwg/ggggggrrr........./ggggggrrrrw.w.w.w./gggggggggggggggggg/.GGGGGGGGGGGGGGG..",
  // wide
  "...............ggg./............ggggggg/..gg......ggggggwgw/.gwwg...gggggggw.../ggw_gggggggggww..../gggggggggggww....../ggggggrrr........../ggggggrrrrw.w.w.w../gggggggggggggggggg./.GGGGGGGGGGGGGGG...",
] as const;
// Row of each head's first line.
const GATOR_TOP = [5, 3, 1];
const GATOR_FACE = ".gggg.....gggg./gggggg...gggggg/.ggggggggggggg./ggggggggggggggg/gg_ggggggggg_gg/wgwgwgwgwgwgwgw/.GGGGGGGGGGGGG.";
const PAPER = "wwww/wSSw/wwww";

function gatorBody(stage: Stage, fat: number) {
  // Tail, thin and curled up at the tip.
  for (let x = 3; x < 19; x++) {
    const p = (x - 3) / 15;
    // The tip curls up off the ground.
    const top = Math.round(10 - p * 3 - Math.max(0, 7 - x) * 0.55);
    stage.line(x, top, x, Math.max(top, Math.round(8.6 + p * 1.6)), "g");
    if (x % 3 === 0 && x > 6) stage.dot(x, top - 1, "G");
  }
  stage.put(19, 6, "G..G..G..G..G../ggggggggggggggg/ggggggggggggggg/ggggggggggggggg/GGGGGGGGGGGGGGG");
  if (fat > 0) stage.oval(26, 8.6, 9, 2.4 + fat * 0.9, "g");
  if (fat > 0) stage.put(20, 11, "GGGGGGGGGGGGG");
  stage.put(19, 11, "ggg./.ggg");
  stage.put(32, 11, "ggg./.ggg");
}

const gatorHead = (stage: Stage, jaw: number, happy = false) => {
  stage.put(34, GATOR_TOP[jaw], GATOR_HEADS[jaw]);
  if (happy) stage.put(35, GATOR_TOP[jaw] + 1, "gg/__");
};

export const gator: CritterArt = {
  loop: 12,
  end: 10,
  rest: [6, 7, 9],
  reach: 3,
  draw(stage, { mode, t, gaze }) {
    stage.ground();
    if (mode === "look") {
      gatorBody(stage, 0);
      stage.put(34, 5, GATOR_FACE);
      stage.eye(35, 3, gaze);
      stage.eye(45, 3, gaze);
      return;
    }
    if (mode === "end") {
      gatorBody(stage, t < 5 ? 0 : 1);
      // One big swallow travels down the neck.
      if (t >= 2 && t < 5) stage.oval(36 - (t - 2) * 4, 7.5, 2.8, 2.6, "g");
      gatorHead(stage, t < 1 ? 1 : 0, t >= 5);
      if (t >= 7) stage.put(46, 2, ".y./yyy/.y.");
      if (t >= 8) stage.put(52, 5, "y");
      return;
    }
    const jaw = [2, 2, 2, 2, 2, 1, 0, 0, 1, 0, 1, 2][t];
    gatorBody(stage, 0);
    gatorHead(stage, jaw);
    // The next ticket is on its way while the last one is chewed.
    if (t >= 8 || t <= 4) {
      const p = ((t + 4) % 12) / 8;
      stage.put(Math.round(62 - p * 14), Math.round(2 + p * 4 + Math.sin(p * 6) * 1.2), PAPER);
    }
    if (t === 5) stage.put(47, 6, "ww/wS");
    if (t === 6) stage.put(54, 5, "w..w/..../w...");
  },
};

// ---- hamster: its wheel rolls back and forth ----------------------------------------------

const HAMSTER = "......nn.nn./.....tpttpt./..ttttttww_t/.tttttttwwtp/tttwwwwwttpt/.ttwwwwwwww.";
const HAMSTER_FEET = ["..n......n..", "....n...n..."];
const HAMSTER_FACE = "nnn.....nnn/npnttttttpn/.ttttttttt./.ttttttttt./ttttttttttt/wwwtpptwwww/.wwww_wwww./..pp...pp..";

function wheel(stage: Stage, cx: number, turn: number) {
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    stage.dot(Math.round(cx + Math.cos(a) * 6.4), Math.round(6.4 + Math.sin(a) * 6), "S");
  }
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    stage.line(cx, 6, Math.round(cx + Math.cos(a) * 5.4), Math.round(6.4 + Math.sin(a) * 5), "-");
  }
  stage.dot(cx, 6, "w");
}

const hamsterAt = (stage: Stage, x: number, y: number, left: boolean, step: number) => {
  stage.put(x, y, HAMSTER, left);
  stage.put(x, y + 6, HAMSTER_FEET[step], left);
};

function hamsterDraw(stage: Stage, { mode, t, gaze }: Pose) {
  stage.ground();
  if (mode === "look") {
    wheel(stage, 30, 0.6);
    stage.put(25, 4, HAMSTER_FACE);
    const pupil = (x: number, g: Gaze) => {
      stage.put(x, 6, "ww/ww");
      stage.dot(x + (g > 0 ? 1 : 0), 7, "_");
    };
    pupil(27, gaze);
    pupil(32, gaze);
    return;
  }
  if (mode === "end") {
    wheel(stage, 21, 0.4);
    const out = Math.min(1, t / 4);
    const wobble = t >= 4 ? [1, 0, -1, 0][t % 4] : 0;
    if (t < 4) {
      hamsterAt(stage, Math.round(16 + out * 18), t % 2 ? 4 : 5, false, t % 2);
    } else {
      // Dizzy: sat down facing you, crosses for eyes, stars going round its head.
      stage.put(34 + wobble, 5, HAMSTER_FACE);
      // Dizzy eyes: the two pupils chase each other.
      stage.put(36 + wobble, 7, t % 4 < 2 ? "ww/w_" : "_w/ww");
      stage.put(41 + wobble, 7, t % 4 < 2 ? "_w/ww" : "ww/w_");
      for (let i = 0; i < 3; i++) {
        const a = t * 0.7 + (i * Math.PI * 2) / 3;
        stage.put(Math.round(38 + Math.cos(a) * 8), Math.round(1.6 + Math.sin(a) * 1.4), i ? "y" : ".y./yyy/.y.");
      }
    }
    return;
  }
  const a = (t / 12) * Math.PI * 2;
  const cx = Math.round(30 + Math.sin(a) * 12);
  const left = Math.cos(a) < 0;
  wheel(stage, cx, cx / 3.2);
  hamsterAt(stage, cx - (left ? 5 : 6), 5, left, t % 2);
  // Wind behind the wheel.
  const back = left ? cx + 9 : cx - 14;
  stage.line(back, 3, back + 5, 3, "-");
  stage.line(back + (left ? 2 : -2), 7, back + (left ? 7 : 3), 7, "-");
  stage.line(back + 1, 10, back + 4, 10, "-");
}

export const hamster: CritterArt = { loop: 12, end: 12, rest: [0, 6], reach: 6, draw: hamsterDraw };

// ---- ram: runs at a wall until it gives ----------------------------------------------------

const WOOL = "..s.sss.sss.s/.sssssssssssss/ssssssssssssss/ssssssssssssss/.sssssssssssss/..sssssssssss";
const RAM_HEAD = "...ttttt.../..tttttttt./..ttttw_ttt/..tttttttttt/...ttttttppp/....tttttpp.";
const HORN = ".yyyy../yy..yy./y.yy.yy/y.y...y/yy...yy/.yyyyy.";
const RAM_LEGS = ["..SS.......SS../.SS.........SS.", "....SS...SS..../....SS...SS...."];
const BRICKS = "ooo_o/o_ooo";
const RAM_FACE = ".yyyy.....yyyy./yy..yy...yy..yy/y.yy.tttttt.yy.y/yyy.tttttttt.yyy/...tttttttttt/...tttttttttt/....ttttpttt/....ttp__ptt/.....tttttt";

function wall(stage: Stage, shake: number) {
  for (let y = 0; y < 12; y += 2) stage.put(49 + ((y >> 1) % 2 ? shake : 0), y + 1, BRICKS);
}

const ramAt = (stage: Stage, x: number, y: number, step: number) => {
  stage.put(x, y + 2, WOOL);
  stage.put(x + 11, y, RAM_HEAD);
  stage.put(x + 10, y - 2, HORN);
  stage.put(x + 1, y + 8, RAM_LEGS[step]);
};

export const ram: CritterArt = {
  loop: 12,
  end: 10,
  rest: [0, 1, 11],
  reach: 3,
  draw(stage, { mode, t, gaze }) {
    stage.ground();
    if (mode === "look") {
      wall(stage, 0);
      stage.put(12, 5, WOOL);
      stage.put(13, 11, RAM_LEGS[0]);
      stage.put(22, 2, RAM_FACE);
      stage.eye(25, 5, gaze);
      stage.eye(31, 5, gaze);
      return;
    }
    if (mode === "end") {
      if (t < 3) {
        wall(stage, 0);
        ramAt(stage, 16 + t * 5, 3, t % 2);
        return;
      }
      // The wall gives: bricks fly, the ram trots through.
      const p = Math.min(1, (t - 3) / 5);
      for (let k = 0; k < 18; k++) {
        const across = ((k * 7) % 13) - 4;
        const up = ((k * 5) % 11) - 2;
        const y = 1 + (k % 6) * 2 - up * p + p * p * 11;
        stage.put(Math.round(49 + (k % 3) * 2 + across * p), Math.round(Math.min(12, y)), k % 4 ? "oo" : "oo/oo");
      }
      ramAt(stage, Math.round(26 + p * 7), 3, p < 1 ? t % 2 : 0);
      if (t >= 7) stage.put(30, 0, ".y./yyy/.y.");
      return;
    }
    const x = [2, 6, 10, 15, 19, 23, 26, 23, 19, 14, 9, 5][t];
    wall(stage, t === 6 ? 2 : t === 7 ? -1 : 0);
    ramAt(stage, x, t === 7 || t === 8 ? 2 : 3, t % 2);
    if (t === 6) stage.put(45, 0, "y..y/.y../..../..../..y");
    if (t === 7) stage.put(43, 1, "w.../..w./..../w");
    // Dust behind the run.
    if (t >= 2 && t <= 5) stage.put(x - 4, 10, "S.S/.S");
  },
};

// ---- armadillo: rolls, bounces off, tries again -------------------------------------------

const ARMADILLO = ".......tNttNt......./.....ttNttNttN....n../....tttNttNttNt..nn./...ttttNttNttNtnnnnn/..tttttNttNttNtnnn_nn/.n.ttttNttNttNtnnnnnnp/nn..tttNttNttN..nnnn../....NN...NN...NN...";
const ARMADILLO_FACE = "n.........n/nn.......nn/nnnnnnnnnnn/nnnnnnnnnnn/nnnnnnnnnnn/.nnnnnnnnn./...nnpnn...";

function ball(stage: Stage, cx: number, turn: number, squash = 0) {
  const cy = 6.8 + squash * 0.4;
  const rx = 5.6 - squash;
  const ry = 5.4 + squash * 0.4;
  stage.oval(cx, cy, rx, ry, "n");
  // Armor plates: curved seams across the shell that turn as it rolls.
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (let y = Math.ceil(cy - ry + 1); y <= cy + ry - 1; y++) {
    for (let x = Math.ceil(cx - rx + 1); x <= cx + rx - 1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if ((dx / (rx - 0.9)) ** 2 + (dy / (ry - 0.9)) ** 2 > 1) continue;
      const u = dx * cos + dy * sin;
      const v = dy * cos - dx * sin;
      const band = (((u + v * v * 0.09) % 3) + 3) % 3;
      stage.dot(x, y, band < 1.1 ? "N" : "t");
    }
  }
  // Nose and tail tip peek out on opposite sides.
  stage.dot(cx + cos * 6.4, cy + sin * 5.8, "p");
  stage.dot(cx - cos * 6.4, cy - sin * 5.8, "n");
}

export const armadillo: CritterArt = {
  loop: 12,
  end: 10,
  rest: [3, 9],
  reach: 3,
  draw(stage, { mode, t, gaze }) {
    stage.ground(3, 56);
    for (let y = 1; y < 13; y++) {
      stage.dot(3, y, "-");
      stage.dot(56, y, "-");
    }
    if (mode === "look") {
      stage.put(16, 5, ARMADILLO);
      stage.put(31, 4, ARMADILLO_FACE);
      stage.eye(32, 6, gaze);
      stage.eye(38, 6, gaze);
      return;
    }
    if (mode === "end") {
      if (t < 3) ball(stage, 30, t * 0.4);
      else if (t === 3) {
        ball(stage, 27, 1.2, -0.6);
        stage.put(32, 6, "nn../nnn_/nnnnp/nn");
      } else {
        stage.put(19, 5, ARMADILLO);
        if (t >= 6) stage.put(44, 2, ".y./yyy/.y.");
        if (t >= 8) stage.put(38, 1, "y");
      }
      return;
    }
    const at = [9, 12, 20, 30, 40, 48, 50, 47, 39, 30, 20, 12];
    ball(stage, at[t], at[t] / 5, t === 0 || t === 6 ? 1.2 : 0);
    const right = t >= 1 && t <= 6;
    if (t !== 0 && t !== 6) {
      stage.line(right ? at[t] - 11 : at[t] + 8, 4, right ? at[t] - 8 : at[t] + 11, 4, "-");
      stage.line(right ? at[t] - 10 : at[t] + 8, 9, right ? at[t] - 7 : at[t] + 10, 9, "-");
    } else stage.put(t ? 54 : 4, 2, "y/./y");
  },
};

// ---- snail: slides along, trail behind, to the finish flag --------------------------------

const SNAIL_SHELL = ".....oooooo...../...ooooooooooo../..ooNNNNNNNNoo../.ooNooooooooNoo./.oNooNNNNNooNoo./.oNoNooooNooNoo./.oNoNooNooNoNoo./..oNooNNNooNoo../...ooooooooooo..";
const FLAG = "ww__ww/ww__ww/__ww__/__ww__";

function snailAt(stage: Stage, x: number, stretch: number) {
  stage.put(x, 2, SNAIL_SHELL);
  // The foot, then the neck rising into two stalks.
  stage.line(x - 2, 11, x + 20 + stretch, 11, "t");
  stage.line(x + 1, 12, x + 19 + stretch, 12, "t");
  stage.oval(x + 18 + stretch, 9, 2.4, 2.6, "t");
}

const stalks = (stage: Stage, x: number, sway: number) => {
  stage.line(x + 17, 6, x + 16 + sway, 4, "t");
  stage.line(x + 20, 6, x + 21 + sway, 4, "t");
  stage.put(x + 15 + sway, 2, "ww/w_");
  stage.put(x + 21 + sway, 2, "ww/w_");
};

export const snail: CritterArt = {
  loop: 12,
  end: 12,
  rest: [0, 6],
  reach: 3,
  draw(stage, { mode, t, gaze }) {
    stage.ground();
    // The trail drifts back while the snail holds its place.
    const drift = mode === "loop" ? t >> 1 : 0;
    const trail = (end: number) => {
      for (let x = 0; x < end; x++) if ((x + drift) % 6 < 3) stage.dot(x, 12, "c");
    };
    const stretch = mode === "loop" ? [0, 0, 1, 1, 2, 2, 2, 1, 1, 0, 0, 0][t] : 0;
    if (mode === "look") {
      trail(18);
      snailAt(stage, 20, 0);
      stage.line(37, 7, 35, 5, "t");
      stage.line(40, 7, 42, 5, "t");
      stage.eye(33, 2, gaze);
      stage.eye(41, 2, gaze);
      return;
    }
    const x = mode === "end" ? 12 + Math.min(8, t) * 2 : 18;
    if (mode === "end") {
      // The finish: a checked strip on the ground and a flag just past it.
      stage.put(42, 12, "w_/_w");
      stage.pinned(() => {
        stage.line(52, 2, 52, 12, "S");
        stage.put(53, 2, FLAG);
      });
    }
    trail(x - 2);
    snailAt(stage, x, stretch);
    stalks(stage, x + stretch, mode === "loop" && t % 6 > 2 ? 1 : 0);
    if (mode === "end" && t >= 8) {
      stage.put(9, 2, "y..r/..../.c../....y");
      stage.put(54, 8, "r../..y/c");
    }
  },
};
