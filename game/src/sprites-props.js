// Prop & icon sprites: procedural pixel trees, gather nodes, campfire, structures and HUD/inventory icons.
// Same pixel density and outline as the characters, so world, props and HUD read as one art style.
import { createGrid, fillEllipse, fillRect, setCell, cellAt, makeSprite, makeSpriteFromGrid } from './pixelart.js';
import { mulberry32 } from './rng.js';

// Paint a canopy blob lit from the top-left: light/base/shade by position.
function canopyCluster(g, cx, cy, r, tones, rng) {
  const [light, base, shade] = tones;
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const d = dx * dx + dy * dy;
      if (d > 1 + (rng() - 0.5) * 0.2) continue;
      const v = -dx * 0.7 - dy * 0.9 + (rng() - 0.5) * 0.12;
      setCell(g, x, y, v > 0.5 ? light : v < -0.3 ? shade : base);
    }
  }
}

function trunk(g, cx, top, bottom, width) {
  for (let y = top; y <= bottom; y++) {
    const flare = y > bottom - 3 ? bottom - y < 1 ? 2 : 1 : 0;
    for (let x = cx - Math.floor(width / 2) - flare; x < cx + Math.ceil(width / 2) + flare; x++) {
      const rel = x - (cx - width / 2);
      setCell(g, x, y, rel < 1 ? 'd' : rel > width - 1.5 ? 'C' : (y * 7 + x * 3) % 9 === 0 ? 'C' : 'D');
    }
  }
}

// Autumn oak: lumpy shaded canopy over a flared trunk with two branches.
export function makeOak(seed, w = 46, h = 58) {
  const rng = mulberry32(seed);
  const g = createGrid(w, h);
  const cx = w / 2;
  trunk(g, Math.round(cx), Math.floor(h * 0.45), h - 2, 6);
  for (let i = 0; i < 5; i++) setCell(g, Math.round(cx) - 3 - i, Math.floor(h * 0.55) - i, 'D');
  for (let i = 0; i < 4; i++) setCell(g, Math.round(cx) + 3 + i, Math.floor(h * 0.58) - i, 'D');
  const tones = ['L', 'F', 'E'];
  const clusters = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    clusters.push([cx + Math.cos(a) * w * 0.2 + (rng() - 0.5) * 2, h * 0.34 + Math.sin(a) * h * 0.11 + (rng() - 0.5) * 2, 8 + rng() * 3]);
  }
  clusters.push([cx - 1, h * 0.3, 10]);
  clusters.sort((p, q) => (q[0] + q[1]) - (p[0] + p[1])); // back-to-front: shaded side first
  for (const [x, y, r] of clusters) canopyCluster(g, x, y, r, tones, rng);
  // A few falling-leaf gaps and bright leaf flecks for texture.
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rng() * w);
    const y = Math.floor(rng() * h * 0.6);
    if (cellAt(g, x, y) === 'F') setCell(g, x, y, rng() < 0.5 ? 'L' : 'E');
  }
  return makeSpriteFromGrid(g);
}

// Pine: stacked shaded tiers, dark under each tier edge.
export function makePine(seed, w = 34, h = 66) {
  const rng = mulberry32(seed);
  const g = createGrid(w, h);
  const cx = Math.floor(w / 2);
  trunk(g, cx, h - 12, h - 2, 4);
  const tiers = 5;
  for (let t = 0; t < tiers; t++) {
    const top = 2 + t * ((h - 16) / tiers) * 0.95;
    const bot = top + (h - 16) / tiers + 6;
    const half = 4 + t * ((w / 2 - 3) / tiers) + 2;
    for (let y = Math.floor(top); y <= bot; y++) {
      const f = (y - top) / (bot - top);
      const hw = Math.round(1 + f * half + (rng() - 0.5) * 1.2);
      for (let x = cx - hw; x <= cx + hw; x++) {
        const rel = (x - (cx - hw)) / (2 * hw + 1);
        let ch = rel < 0.38 ? 'V' : rel > 0.72 ? 'J' : 'T';
        if (y > bot - 1.5) ch = 'J';
        setCell(g, x, y, ch);
      }
    }
  }
  return makeSpriteFromGrid(g);
}

const ROCK = [
  '.....33311.....',
  '...3331111112..',
  '..331111111122.',
  '.3311111211112.',
  '.311111122111222',
  '3111121111111122',
  '3111111111112222',
  '1111111111122222',
  '.22222222222222.',
];
const BUSH = [
  '.....886.66......',
  '...8866666666....',
  '..88664666666....',
  '.886666665466667.',
  '.8665466666666677',
  '86666666666466677',
  '8666646666666677.',
  '.66666666656667..',
  '..6766666666777..',
  '...77777777777...',
];
const MUSHROOM = [
  '...9999...',
  '..9909999.',
  '.99999909.',
  '9909999999',
  '9999999099',
  '...0000...',
  '...0000...',
  '..000000..',
];
const HERB = [
  '.8....8...',
  '.88..88.8.',
  '..8868.88.',
  '8..886688.',
  '88.6866...',
  '.88866....',
  '...66.....',
  '...66.....',
];
const FIRE_BASE = [
  '.d+d...............D%D.',
  '..d+dd...........DD%D..',
  '....dd+dd.....DD%DD....',
  '..33..dd+dD.D%DD...33..',
  '.3113...dd%%%DD...3113.',
  '31111331131111331311112',
  '.222222222222222222222.',
];
const FLAMES = [
  [
    '.......&.........',
    '......&!&...&....',
    '.....&!?!&.&!&...',
    '....&!??!&&!?!&..',
    '...&!?**?!!??!&..',
    '...&!?***??*?!&..',
    '..&!??****??!!&..',
    '..&!??*****?!&...',
    '...&!??***?!&....',
  ],
  [
    '..........&......',
    '...&.....&!&.....',
    '..&!&...&!?!&....',
    '..&!?&.&!??!&....',
    '..&!??&!?**?!&...',
    '...&!??**?*?!&...',
    '..&!??****??!&...',
    '..&!??*****?!!&..',
    '...&!??***??!&...',
  ],
  [
    '.....&...........',
    '....&!&....&.....',
    '...&!?!&..&!&....',
    '...&!??!&&!?!&...',
    '..&!?**?!!??!&...',
    '..&!?***???*!&...',
    '..&!??****??!!&..',
    '...&!?*****?!&...',
    '...&!??***?!&....',
  ],
];
const WALL = [
  '..+.....+.....+.....+..',
  '.+#%...+#%...+#%...+#%.',
  '.+#%...+#%...+#%...+#%.',
  '.+##%..+##%..+##%..+##%',
  '.+##%..+##%..+##%..+##%',
  '+###%.+###%.+###%.+###%',
  '+###%.+###%.+###%.+###%',
  '+#t#%t+#t#%t+#t#%t+#t#%',
  '+tttttttttttttttttttt#%',
  '+###%.+###%.+###%.+###%',
  '+###%.+#%#%.+###%.+###%',
  '+###%.+###%.+###%.+#%#%',
  '+#%#%.+###%.+#%#%.+###%',
  '+###%.+###%.+###%.+###%',
  '+#t#%t+#t#%t+#t#%t+#t#%',
  '+tttttttttttttttttttt#%',
  '+###%.+###%.+###%.+###%',
  '+###%.+###%.+###%.+###%',
  '+###%.+###%.+###%.+###%',
  '%%%%%%%%%%%%%%%%%%%%%%%',
];
const TRAP = [
  '.=...=...=...=...=.',
  '.=...=...=...=...=.',
  '=M=.=M=.=M=.=M=.=M=',
  '=M=.=M=.=M=.=M=.=M=',
  '+##################%',
  '%%%%%%%%%%%%%%%%%%%%',
];
const SHELTER = [
  '.................................@@.......',
  '..............................@@@@$@......',
  '...........................@@@@$@@@@$.....',
  '........................@@@@$@@@@$@@@@....',
  '.....................@@@@$@@@@$@@@@$@@@...',
  '..................@@@@$@@@@$@@@@$@@@@$@@..',
  '...............@@@@$@@@@$@@@@$@@@@$@@@@$@.',
  '............@@@@$@@@@$@@@@$@@@@$@@@@$@@@@$',
  '.........@@@@$@@@@$@@@@$@@@@$@@@@$@@@@$@@@',
  '......@@@@$@@@@$@@@@$@@@@$@@@@$@@@@$@@@$$.',
  '...@@@@$@@@@$@@@@$@@@@$@@@@$@@@@$@@@$$$...',
  '.@@$@@@@$@@@@$@@@@$@@@@$@@@@$@@@$$$$......',
  '$$$$$$$$$$$$$$$$$$$$$$$$$$$$$$$$..........',
  '..+%+.......................+%+...........',
  '..+#%++...................+++#%...........',
  '..+#%..+%...............%+..+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '..+#%.......................+#%...........',
  '.%%%%%.....................%%%%%..........',
];
const TORCH_HELD = [
  '.&.',
  '&?&',
  '!*!',
  '&!&',
  '.d.',
  '.d.',
  '.D.',
  '.D.',
];

// Ground tiles (16x16 cells at SPRITE_SCALE=2 → 32x32 world px). Top band has
// sunlit autumn grass blades + fallen leaves; below sits layered soil/pebbles.
export function buildGroundTile(seed, isTop = true) {
  const rng = mulberry32(seed);
  const g = createGrid(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (isTop && y === 0) {
        setCell(g, x, y, (x + seed) % 3 === 0 ? '8' : '6');
      } else if (isTop && y < 4) {
        const edge = y === 3 && ((x * 5 + seed) % 4 === 0);
        setCell(g, x, y, edge ? '7' : rng() < 0.14 ? 'F' : rng() < 0.25 ? '7' : '6');
      } else if (isTop && y === 4) {
        setCell(g, x, y, (x * 3 + seed) % 2 === 0 ? '7' : 'C');
      } else {
        const r = rng();
        setCell(g, x, y, r < 0.08 ? '2' : r < 0.16 ? 'd' : r < 0.45 ? 'C' : 'D');
      }
    }
  }
  return makeSpriteFromGrid(g, { outline: false });
}

export function propFrames() {
  const fireBase = makeSprite(FIRE_BASE);
  return {
    oaks: [makeOak(11), makeOak(23, 42, 54), makeOak(37, 48, 60)],
    pines: [makePine(5), makePine(9, 30, 60), makePine(17, 36, 70)],
    rock: makeSprite(ROCK),
    bush: makeSprite(BUSH),
    mushroom: makeSprite(MUSHROOM),
    herb: makeSprite(HERB),
    fireBase,
    flames: FLAMES.map((f) => makeSprite(f)),
    wall: makeSprite(WALL),
    trap: makeSprite(TRAP),
    shelter: makeSprite(SHELTER),
    torchHeld: makeSprite(TORCH_HELD),
    groundTop: [buildGroundTile(101, true), buildGroundTile(202, true), buildGroundTile(303, true)],
    groundSub: [buildGroundTile(404, false), buildGroundTile(505, false)],
  };
}

// ---------------------------------------------------------------------------
// 12x12 icons for inventory, needs bars and the craft bar.
// ---------------------------------------------------------------------------
const ICONS = {
  wood: [
    '............',
    '...+++++++d.',
    '..+#######dd',
    '.+#######d+d',
    '.d%%%%%%%d%d',
    '+++++++d+d..',
    '#######dd...',
    '#######d+d..',
    '%%%%%%%d%d..',
  ],
  stone: ROCK,
  berries: [
    '......66....',
    '.....6.6....',
    '....6...6...',
    '..454..454..',
    '.44444.4444.',
    '.44444.4444.',
    '..444.454...',
    '....44444...',
    '....44444...',
    '.....444....',
  ],
  meat: [
    '........000.',
    '.......00000',
    '..^^^^.00000',
    '.^5^^^^.000.',
    '^5^^^^^^0...',
    '^^^^^^^^^...',
    '^^^^^^^^^...',
    '.^^^^^^^....',
    '..^^^^^.....',
  ],
  torch: [
    '...&....',
    '..&?&...',
    '.&!*!&..',
    '.&!?!&..',
    '..&!&...',
    '..ddd...',
    '...d....',
    '...d....',
    '...D....',
    '...D....',
  ],
  mushroom: MUSHROOM,
  herb: HERB,
  heart: [
    '.444..444.',
    '4554444544',
    '4554444444',
    '4444444444',
    '.44444444.',
    '..444444..',
    '...4444...',
    '....44....',
  ],
  drumstick: [
    '......000',
    '.....0000',
    '..ddd.00.',
    '.d+dddD..',
    'd+dddddD.',
    'dddddddD.',
    'dddddDD..',
    '.dDDDD...',
  ],
  flame: FLAMES[0].slice(1),
  fire: [
    '....&.....',
    '...&!&.&..',
    '..&!?!&!&.',
    '..&!**?!&.',
    '.&!?**?!&.',
    '..&!??!&..',
    '13dD#dD31.',
    '1%%%%%%%21',
  ],
  wall: [
    '+..+..+..+',
    '#%.#%.#%.#%',
    '#%.#%.#%.#%',
    'tttttttttt',
    '#%.#%.#%.#%',
    '#%.#%.#%.#%',
    'tttttttttt',
    '#%.#%.#%.#%',
  ],
  trap: [
    '=..=..=..=',
    '=..=..=..=',
    'M=.M=.M=.M=',
    '+#########',
    '%%%%%%%%%%',
  ],
  shelter: [
    '......@@..',
    '....@@$@@.',
    '..@@$@@$@@',
    '@@$@@$@@$@',
    '$$$$$$$$$$',
    '.#%....#%.',
    '.#%....#%.',
    '.#%....#%.',
  ],
  axe: [
    '....mmm.',
    '...mmmMm',
    '..ddmMM.',
    '..d.MM..',
    '.d......',
    '.d......',
    'd.......',
    'D.......',
  ],
  spear: [
    '.......mm',
    '......mMm',
    '.....dmm.',
    '....d....',
    '...d.....',
    '..d......',
    '.d.......',
    'D........',
  ],
  bandage: [
    '..$$$$$$..',
    '.$@@@@@@$.',
    '$@@@99@@@$',
    '$@@9999@@$',
    '$@@@99@@@$',
    '.$@@@@@@$.',
    '..$$$$$$..',
  ],
  sun: [
    '...?..?...',
    '.?.????.?.',
    '..??**??..',
    '?????*????',
    '.??????**.',
    '..??????..',
    '.?.????.?.',
    '...?..?...',
  ],
  moon: [
    '...iii...',
    '..iiI....',
    '.iiI.....',
    '.iiI.....',
    '.iiiI....',
    '..iiiiI..',
    '...iiii..',
  ],
  rain: [
    '...333....',
    '.3333333..',
    '333333333.',
    '.2222222..',
    '.v..v..v..',
    'v..v..v...',
  ],
  star: [
    '....?....',
    '...???...',
    '???????**',
    '.???????.',
    '..?????..',
    '.???.???.',
    '.??...??.',
  ],
  wolf: [
    '.a......a.',
    '.aa....aa.',
    '.aaaaaaaa.',
    'aaQaaaaQaa',
    'aaaaaaaaaa',
    '.aaacccaa.',
    '..accKca..',
    '...cccc...',
  ],
  paw: [
    '.u..u..u.',
    'uu.uu.uu.',
    '.........',
    '..uuuuu..',
    '.uuuuuuu.',
    '.uuuuuuu.',
    '..uuuuu..',
  ],
};

export function iconFrames() {
  const out = {};
  for (const [k, rows] of Object.entries(ICONS)) out[k] = makeSprite(rows, { scale: 1 });
  return out;
}
