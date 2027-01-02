import type { CritterArt, Gaze, Stage } from "@/lib/critters/stage";

// ---- owl: reads it through, then nods -------------------------------------------------------

const OWL_HEAD = "N.............N/NNn.........nNN/.nnnnnnnnnnnnn./nnwwwnnnnnwwwnn/nwwwwwnnnwwwwwn/nwwwwwnnnwwwwwn/nnwwwnyyynwwwnn/nnnnnnnynnnnnnn";
const OWL_BODY = "nnttttttttttnn/.nttNttNttNtn./.ntttttttttn../..nttttttttn";
const WING_DOWN = ".nnt/nnnt/nnnt/nnt./nt../n";
const WING_UP = "tttt....../nttttttt../.nnnttttt./....nnnttt";

function owlHead(stage: Stage, y: number, look: Gaze, shut: boolean) {
  stage.put(23, y, OWL_HEAD);
  if (shut) {
    stage.put(24, y + 4, ".___./_..._");
    stage.put(32, y + 4, ".___./_..._");
    return;
  }
  stage.put(25 + look, y + 4, "__/__");
  stage.put(33 + look, y + 4, "__/__");
}

export const owl: CritterArt = {
  loop: 12,
  end: 10,
  rest: [3, 9],
  reach: 10,
  draw(stage, { mode, t, gaze }) {
    stage.ground(8, 51);
    const wing = mode === "loop" ? [0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 1][t] : 0;
    stage.put(23, 8, OWL_BODY);
    stage.put(26, 12, "yy....yy");
    if (wing) {
      stage.put(14, 5, WING_UP);
      stage.put(37, 5, WING_UP, true);
    } else {
      stage.put(20, 6, WING_DOWN);
      stage.put(37, 6, WING_DOWN, true);
    }
    // Reading: eyes sweep the line. Done: two nods and a contented blink.
    const look: Gaze = mode === "look" ? gaze : mode === "loop" ? ([-1, -1, -1, 0, 0, 1, 1, 1, 1, 0, -1, -1][t] as Gaze) : 0;
    const nod = mode === "end" ? [0, 1, 2, 1, 0, 1, 2, 1, 0, 0][t] : 0;
    owlHead(stage, nod, look, mode === "end" && (nod > 0 || t >= 8));
  },
};

// ---- salamander: warms up, then one puff of smoke ------------------------------------------

const HEAD = "....rrr......./..rrwwwrr...../.rrrww_rrrr.../rrrrrrrrrrrrr./rrrrrrrrrrrrrr/rrrr__________/.rrrrrrrrrr...";
const LEG = "rr../.rr./r.rr";
const FRONT = "..rrr.......rrr../.rwwwr.....rwwwr./.rwwwrrrrrrrwwwr./.rrrrrrrrrrrrrrr./rrr_rrrrrrrrr_rrr/rrr___________rrr/.rrryyyyyyyyyrrr.";

function lizard(stage: Stage, sway: number) {
  // A tail that curls up, then the long low body.
  stage.put(3, 4, sway ? "..rr/.r..r/.r/..r" : "rr/..r/..r/..rr");
  for (let x = 6; x <= 26; x++) {
    const p = (x - 6) / 20;
    const y = 9 - Math.sin(p * Math.PI) * 1.4 + (p < 0.3 ? -0.5 : 0);
    stage.line(x, Math.round(y - p * 1.8), x, Math.round(y + 0.6 + p * 1.2), "r");
    if (x % 4 === 1) stage.dot(x, Math.round(y - p * 0.6), "y");
  }
  stage.line(12, 11, 28, 11, "o");
  stage.put(9, 10, LEG);
  stage.put(23, 10, LEG);
}

export const salamander: CritterArt = {
  loop: 12,
  end: 10,
  rest: [0, 1, 11],
  reach: 3,
  draw(stage, { mode, t, gaze }) {
    stage.ground();
    lizard(stage, mode === "loop" && t % 6 > 2 ? 1 : 0);
    if (mode === "look") {
      stage.put(24, 4, FRONT);
      stage.eye(26, 5, gaze);
      stage.eye(36, 5, gaze);
      return;
    }
    stage.put(26, 4, HEAD);
    if (mode === "end") {
      // One round puff that drifts up and breaks apart.
      stage.put(31, 5, "www/_r_");
      const puffs = [".S./SSS/.S.", ".ss./ssss/ssss/.ss.", "..ss.s./.sssss./sssssss/.sssss./..sss..", ".s...s./...ss../s.ssss./..ss..s/.s", "..S...S/....../S...S..", "S....S"];
      if (t >= 2) stage.put(40 + t, Math.max(0, 8 - t), puffs[Math.min(5, t - 2)]);
      return;
    }
    const reach = [0, 0, 5, 9, 13, 16, 17, 16, 17, 12, 6, 0][t];
    for (let i = 0; i < reach; i++) {
      const half = Math.min(3.4, 0.4 + i * 0.32) * (i > reach - 3 ? 0.5 : 1);
      for (let y = -Math.round(half); y <= Math.round(half); y++) {
        // Ragged edges that flicker.
        if (Math.abs(y) > half - 1 && (i * 7 + y * 3 + t * 5) % 4 === 0) continue;
        const far = i / 17 + Math.abs(y) / 9;
        stage.dot(40 + i, 9 + y - Math.round(i / 7), far < 0.45 ? "y" : far < 0.85 ? "o" : "r");
      }
    }
    if (reach === 0 && t === 0) stage.put(42, 7, "S/./.S");
  },
};
