// Code-drawn pixel characters: survivor, three wolves, bear.
// Every sprite is a palette-index string matrix (game-assets + codeart2d rules:
// silhouette first, 1-cell dark outline, top-left light, eyes tell the story,
// walk cycles with planted feet and alternating legs, never rotated).
// All matrices face RIGHT; the renderer flips them for left-facing movement.
// '.' is transparent and is never painted (see pixelart.js).
import { bakeSprite, bakeFlash } from './pixelart.js';

// Replace rows [from, from+rows.length) of a matrix with new rows.
function replaceRows(base, from, rows) {
  const out = base.slice();
  rows.forEach((r, i) => { out[from + i] = r; });
  return out;
}

// ---------------------------------------------------------------- survivor
// 30 x 38 cells, 2 world px per cell -> 60 x 76 world px, ~152 px on screen.
// Backpack rides on the back (left, green with a bedroll), the axe is held
// in the front hand with its head forward of the chest — never a dark bar
// across the torso. All matrices face RIGHT; the renderer flips them.
export const SURVIVOR_IDLE = [
  '..........HHHHHHHH............',
  '.........HHHHHHHHHH...........',
  '.........HHHHHHHHHH...........',
  '.........HHhhhhHHHH...........',
  '.........HHSSSSSSHH...........',
  '.........HSSSSSSSSSH..........',
  '.........HSSKSSKSSSH..........',
  '.........HSSSSSSSSsH..........',
  '..........SSSSSSSSS...........',
  '..........SSSSSSSSS...........',
  '..........RRRRRRRR............',
  '......gGGGJJJJJJJJJJJ.........',
  '.....GGGGGJJJJJJJJJJJAA.......',
  '.....GGGGGJJJJJJJJJJJAAAA.....',
  '.....GGGGGJJLLJJJJJJJAAAa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '......GGGJJJJJJJJJJJ...aa.....',
  '.......JJJJJJJJJJJ...aa.......',
  '........JJJJJJJJJJJ...aa......',
  '........JJJJJJJJJJJ...aa......',
  '.........PPPPPPPPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '........BBBBB..BBBBB..........',
  '........BBBBB..BBBBB..........',
  '.......BBBBBB..BBBBBB.........',
  '.......BBBBBB..BBBBBB.........',
  '..............................',
];

// Walk cycle: same head/torso, alternating planted legs (codeart2d rule:
// near and far legs keep clear value contrast, arms stay visible).
// Legs live in rows 23..37 (15 rows).
const WALK_LEGS_A = [
  '.........PPPPPPPPPP...........',
  '.........PPPP..PPPP...........',
  '..........PPPP.PPPP...........',
  '..........PPPP.PPPP...........',
  '..........PPPP..PPPP..........',
  '.........PPPP....PPPP.........',
  '.........PPPP....PPPP.........',
  '........PPPP......PPPP........',
  '........PPPP......PPPP........',
  '........PPPP......PPPP........',
  '.......BBBBB......BBBBB.......',
  '.......BBBBB......BBBBB.......',
  '......BBBBBB......BBBBBB......',
  '......BBBBBB......BBBBBB......',
  '..............................',
];
const WALK_LEGS_B = [
  '.........PPPPPPPPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '..........PPPP.PPPP...........',
  '..........PPPP.PPPP...........',
  '..........PPPP..PPPP..........',
  '.........PPPP....PPPP.........',
  '.........PPPP....PPPP.........',
  '........PPPP......PPPP........',
  '........PPPP......PPPP........',
  '.......BBBBB......BBBBB.......',
  '.......BBBBB......BBBBB.......',
  '......BBBBBB......BBBBBB......',
  '......BBBBBB......BBBBBB......',
  '..............................',
];
export const SURVIVOR_WALK_A = replaceRows(SURVIVOR_IDLE, 23, WALK_LEGS_A);
export const SURVIVOR_WALK_B = replaceRows(SURVIVOR_IDLE, 23, WALK_LEGS_B);

// Attack: full frame, axe raised overhead (head above the hairline, handle
// running down the front hand) — never across the chest.
export const SURVIVOR_ATTACK = [
  '..........................AA..',
  '.........................AAAA.',
  '.........................AAAA.',
  '..........HHHHHHHH.......AA...',
  '.........HHHHHHHHHH......aa...',
  '.........HHHHHHHHHH.....aa....',
  '.........HHhhhhHHHH....aa.....',
  '.........HHSSSSSSHH....aa.....',
  '.........HSSSSSSSSSH...aa.....',
  '.........HSSKSSKSSSH...aa.....',
  '.........HSSSSSSSSsH...aa.....',
  '......gGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJJJaa.....',
  '.....GGGGGJJLLJJJJJJJJJaa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '.....GGGGGJJJJJJJJJJJ..aa.....',
  '......GGGJJJJJJJJJJJ...aa.....',
  '.......JJJJJJJJJJJ....aa......',
  '........JJJJJJJJJJJ....aa.....',
  '........JJJJJJJJJJJ....aa.....',
  '.........PPPPPPPPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '.........PPPP..PPPP...........',
  '........BBBBB..BBBBB..........',
  '........BBBBB..BBBBB..........',
  '.......BBBBBB..BBBBBB.........',
  '.......BBBBBB..BBBBBB.........',
  '..............................',
];

// Hurt: eyes squeezed shut, mouth open (render also flashes white + shakes).
const SURVIVOR_HURT = replaceRows(SURVIVOR_IDLE, 6, [
  '.........HSSKKKKSSSH........',
  '.........HSSSSSSSSsH........',
  '..........SSSSKKSSS.........',
]);

// ---------------------------------------------------------------- wolves
// 28 x 14 cells. Timber: warm grey. Prowler: same silhouette, charcoal-blue
// with red eyes (palette swap). Alpha: bigger, white mane, scar over the eye.
export const WOLF_TIMBER = [
  '......KK....................',
  '.....KKWK...................',
  '....KWWWWK..................',
  '...KWWWWWWK.................',
  '...KWWWEWWK.................',
  '..KWWWWWWWWK...........KK...',
  '.KNNKWWWWWWK...........KKK..',
  '.KWWWWWWWWWWWWWWWWWWWWK.KK..',
  'KWWWWWWWWWWWWWWWWWWWWWWK....',
  '.WWWWWWWWWWWWWWWWWWWWWWWK...',
  '.wwwwWWWWWWWWWWWWWWWWWWKK...',
  '...ww...ww......ww...ww.....',
  '...ww...ww......ww...ww.....',
  '...KK...KK......KK...KK.....',
];
export const WOLF_PROWLER = WOLF_TIMBER.map((row) => row.replaceAll('W', 'V').replaceAll('w', 'v').replaceAll('E', 'e'));
export const WOLF_ALPHA = [
  '........KK........................',
  '.......KKMK.......................',
  '......KMMMMK......................',
  '.....KMMMMMMK.....................',
  '....KMMMMMMMK.....................',
  '....KMMMEWMMK.....................',
  '...KMMMMMMMMMK....................',
  '..KMMMMMMMMMMMK..............KKK..',
  '.KNNKMMMMMMMMMMK............KKKK..',
  '.KMMMMMMMMMMMMMMMMMMMMMMMMMMK.KK..',
  'KMMMMMMMMMMMMMMMMMMMMMMMMMMMMK....',
  '.MMMMMMMMMMMMMMMMMMMMMMMMMMMMMK...',
  '.mmmmMMMMMMMMMMMMMMMMMMMMMMMMKK...',
  '...mm....mm........mm....mm......',
  '...mm....mm........mm....mm......',
  '...KK....KK........KK....KK......',
];

// ---------------------------------------------------------------- bear
// 44 x 26 cells, ~176 px wide on screen. A real quadruped, facing right:
// ears and snout on the head (right), shoulder hump over the front legs,
// four separate legs with gaps, red eye. Swipe frame raises the front paw.
export const BEAR_IDLE = [
  '............................................',
  '............................................',
  '............................................',
  '................................KK..KK......',
  '................................KDDKKDDK....',
  '..................KKKKK......KDDDDDDDDDK....',
  '................KDDDDDDDK...KDDDDDDDDDDDK...',
  '...............KDDDDDDDDDDK.KDDDDDDDDDDDDDK.',
  '......KKKKKKKKDDDDDDDDDDDDDKDDDDDDDDDDDDDDDK',
  '.....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK..',
  '....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDeDDDDDNK',
  '....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDNK',
  '....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK',
  '....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK..',
  '.....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK.',
  '.....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK...',
  '......KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK.....',
  '......KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK.......',
  '.......KdddK...KdddK....KdddK...KdddK.......',
  '.......KdddK...KdddK....KdddK...KdddK.......',
  '.......KdddK...KdddK....KdddK...KdddK.......',
  '.......KdddK...KdddK....KdddK...KdddK.......',
  '.......KdddK...KdddK....KdddK...KdddK.......',
  '.......KdddK...KdddK....KdddK...KdddK.......',
  '.......KKKKK...KKKKK....KKKKK...KKKKK.......',
  '............................................',

];
export const BEAR_SWIPE = replaceRows(BEAR_IDLE, 14, [
  '.....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK.',
  '.....KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK...',
  '......KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK.....',
  '......KDDDDDDDDDDDDDDDDDDDDDDDDDDDDDK.......',
  '.......KdddK...KdddK....KdddK...KDDDK.......',
  '.......KdddK...KdddK....KdddK...KDDDK.......',
  '.......KdddK...KdddK....KdddK...............',
  '.......KdddK...KdddK....KdddK...............',
  '.......KdddK...KdddK....KdddK...............',
  '.......KdddK...KdddK....KdddK...............',
  '.......KKKKK...KKKKK....KKKKK...............',
  '............................................',
]);

// Bake every character frame once; the renderer draws the baked canvases.
export function bakeCharacters() {
  return {
    survivor: {
      idle: bakeSprite(SURVIVOR_IDLE),
      walkA: bakeSprite(SURVIVOR_WALK_A),
      walkB: bakeSprite(SURVIVOR_WALK_B),
      attack: bakeSprite(SURVIVOR_ATTACK),
      hurt: bakeSprite(SURVIVOR_HURT),
      flash: bakeFlash(SURVIVOR_IDLE),
    },
    timber: {
      run: bakeSprite(WOLF_TIMBER),
      flash: bakeFlash(WOLF_TIMBER),
    },
    prowler: {
      run: bakeSprite(WOLF_PROWLER),
      flash: bakeFlash(WOLF_PROWLER),
    },
    alpha: {
      run: bakeSprite(WOLF_ALPHA),
      flash: bakeFlash(WOLF_ALPHA),
    },
    bear: {
      idle: bakeSprite(BEAR_IDLE),
      swipe: bakeSprite(BEAR_SWIPE),
      flash: bakeFlash(BEAR_IDLE),
    },
  };
}
