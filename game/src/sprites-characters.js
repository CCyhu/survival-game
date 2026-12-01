// Character sprites: hand-authored pixel matrices for the hero, three wolf breeds and the bear (+ animation frames).
// Matrices hold interior colours only; pixelart.js adds the 1-cell dark outline.
// Light comes from the top-left: lighter tones on the upper/left planes, shade bottom/right.
import { makeSprite } from './pixelart.js';

// ---------------------------------------------------------------------------
// Hero — 24x30 interior (26x32 baked), facing right. Messy brown hair, ember
// scarf whose tail streams behind, green field jacket, canvas backpack.
// ---------------------------------------------------------------------------
const HERO_HEAD = [
  '........................',
  '.........yyhhh..........',
  '.......hhyyyhhhh........',
  '......hhyyhhhhhhhh......',
  '.....hhyhhhhhhhhhhh.....',
  '.....Hhhhhhhhhhhhhhh....',
  '.....HHhhhhzsssssshh....',
  '.....HHhhhSzsssswes.....',
  '.....HHHhSSssssseess....',
  '......HHhhSsssssssss....',
  '......HHHSSsssssSss.....',
  '.......HHHSSsssss.......',
];
const HERO_TORSO_ARM = [
  '..RRrr...rrrrfrrr.......',
  '...RRrkkkrrrrrrRR.......',
  '....kkkkkgllglllgG......',
  '....kkqqkgllgllgggG.....',
  '....kqqqkgllgGlgggG.....',
  '....kqqqkglggGggggG.....',
  '....kqqqtttttYtGggG.....',
  '....kqqqkgggggGgggG.....',
  '....qqqqqgggggGSssS.....',
  '.....qqq.gggggGSsss.....',
];
// Torso without the front arm (the arm is part of the swing overlays).
const HERO_TORSO_BARE = [
  '..RRrr...rrrrfrrr.......',
  '...RRrkkkrrrrrrRR.......',
  '....kkkkkgllglllgG......',
  '....kkqqkgllgllgggG.....',
  '....kqqqkgllglgggGG.....',
  '....kqqqkglgggggGG......',
  '....kqqqtttttYttG.......',
  '....kqqqkgggggggG.......',
  '....qqqqqggggggGG.......',
  '.....qqq.ggggggG........',
];
const LEGS_STAND = [
  '.........ppppppP........',
  '.........PPPpppp........',
  '.........PPP.ppp........',
  '.........PPP.ppp........',
  '.........PPP.ppP........',
  '.........PPP.ppP........',
  '.........BBB.bbb........',
  '........BBBB.bbbbb......',
  '........BBBB.bbbbb......',
];
const LEGS_WALK_A = [
  '.........ppppppP........',
  '........PPPPpppp........',
  '.......PPP....ppp.......',
  '......PPP.....ppp.......',
  '......PPP......ppP......',
  '.....PPP.......ppP......',
  '.....BBB.......bbb......',
  '....BBBB.......bbbbb....',
  '....BBB........bbbbb....',
];
const LEGS_WALK_B = [
  '.........ppppppP........',
  '.........pppPPPP........',
  '.........ppp.PPP........',
  '.........ppp..PPP.......',
  '.........ppP...PPP......',
  '.........ppP...BBB......',
  '.........bbb...BBBB.....',
  '.........bbbbb..........',
  '.........bbbbb..........',
];
const HURT_FACE = [
  '........................',
  '.........yyhhh..........',
  '.......hhyyyhhhh........',
  '......hhyyhhhhhhhh......',
  '.....hhyhhhhhhhhhhh.....',
  '.....Hhhhhhhhhhhhhhh....',
  '.....HHhhhhzsssssshh....',
  '.....HHhhhSzsssseess....',
  '.....HHHhSSssssssssss...',
  '......HHhhSsssssseSs....',
  '......HHHSSssssseSs.....',
  '.......HHHSSsssss.......',
];

// Axe overlays (separate so the swing reads as a big arc). Origins are
// relative to the hero's top-left cell.
const AXE_IDLE = [ // hanging from the front hand, blade forward
  '...mm.',
  '..mmMm',
  'ddmmM.',
  'd.MM..',
  'd.....',
  'd.....',
  'D.....',
];
const ARM_AXE_UP = [ // wind-up: arm raised, axe high over the head
  '.....mmm..',
  '....mmmMm.',
  '....mmMMm.',
  '..dddMM...',
  '.dd.......',
  'dd........',
  'gg........',
  'gg........',
  'Gg........',
  'sG........',
];
const ARM_AXE_STRIKE = [ // follow-through: arm forward, bright steel blade biting down
  'gggGsddddddmm.',
  'GGGGSs....mmmm',
  '..........mmMm',
  '..........mMMm',
  '...........MM.',
];
// Axe II: broader steel blade with gold collar so the upgrade shows in-hand.
const AXE2_IDLE = [
  '..mmm.',
  '.mmmMm',
  'ddYmMM',
  'd.YMM.',
  'd.....',
  'd.....',
  'D.....',
];
const ARM_AXE2_UP = [
  '....mmmm..',
  '...mmmmMm.',
  '...mmYMMm.',
  '..dddYMM..',
  '.dd.......',
  'dd........',
  'gg........',
  'gg........',
  'Gg........',
  'sG........',
];
const ARM_AXE2_STRIKE = [
  'gggGsddddddYm.',
  'GGGGSs....mmmm',
  '..........mMMm',
  '..........mMMm',
  '...........MM.',
];
const SPEAR_HELD = [
  'dddddddddddddmm',
  'DDDDDDDDDDDDDmmm',
  '.............mm',
];
const SPEAR_FLY = [
  '.............mm.',
  'dddddddddddddmmm',
  'DDDDDDDDDDDDDmm.',
];

const rowsOf = (...parts) => parts.flat();

export function heroFrames() {
  return {
    idle: makeSprite(rowsOf(HERO_HEAD, HERO_TORSO_ARM, LEGS_STAND)),
    walkA: makeSprite(rowsOf(HERO_HEAD, HERO_TORSO_ARM, LEGS_WALK_A)),
    walkB: makeSprite(rowsOf(HERO_HEAD, HERO_TORSO_ARM, LEGS_WALK_B)),
    swing: makeSprite(rowsOf(HERO_HEAD, HERO_TORSO_BARE, LEGS_WALK_A)),
    hurt: makeSprite(rowsOf(HURT_FACE, HERO_TORSO_ARM, LEGS_STAND)),
    axeIdle: makeSprite(AXE_IDLE),
    armAxeUp: makeSprite(ARM_AXE_UP),
    armAxeStrike: makeSprite(ARM_AXE_STRIKE),
    axe2Idle: makeSprite(AXE2_IDLE),
    armAxe2Up: makeSprite(ARM_AXE2_UP),
    armAxe2Strike: makeSprite(ARM_AXE2_STRIKE),
    spearHeld: makeSprite(SPEAR_HELD),
    spearFly: makeSprite(SPEAR_FLY),
  };
}

// ---------------------------------------------------------------------------
// Wolves — facing right. Timber: warm grey, cream belly, 32x18.
// Prowler: lean charcoal-blue, low head, long legs, red eyes, 30x17.
// Alpha: big silver-white with a red scar, mane ridge, 38x22.
// Frames: runA (stretched), runB (gathered), lunge (airborne, jaws open).
// ---------------------------------------------------------------------------
// Shared wolf bodies (rows 0-13) + per-frame legs. Built from one template
// and recoloured per breed so the three read as one family, then the
// silhouettes are pushed apart: prowler lean and low, alpha big with a mane.
const TIMBER_BODY = [
  '..........................a..a....',
  '.........................aAaaAa...',
  '........................aaaaaaaa..',
  '.......................aaaaaaaaaa.',
  '......................aaaaaaQaaaaa',
  '............aaaaaaaaaaaaaaaaaaaaaK',
  'AA.......aaaaaaaaaaaaaaaaaaaaacccc',
  'AaA....aaaaaaaaaaaaaaaaaaaaacccc..',
  '.AaaA.aaaaaaaaaaaaaaaaaaaaacc.....',
  '..AaaaaaaaaaaaaaaaaaaaaaaaccA.....',
  '...AAaaaaaaaaaaaaaaaaaaaaccc......',
  '.....AaaaaaaaaaaaaaaaaaaccccA.....',
  '......AaaaaaaaaaaaaaaaacccccA.....',
  '.......aaaaAAAAAAAAcccccccA.......',
];
const TIMBER_LEGS_A = [
  '.......aaaA........Accaa..........',
  '......aaaA..........Aaaaa.........',
  '.....aaaA.............Aaaa........',
  '....aaaA...............Aaaa.......',
  '...aaaA.................Aaaa......',
  '..AAAA...................AAAA.....',
];
const TIMBER_LEGS_B = [
  '.......aaaA.......Aaaaa...........',
  '........aaaA.....aaaaA............',
  '.........aaaA...aaaA..............',
  '........aaaA....aaaA..............',
  '........aaaA....aaaA..............',
  '.......AAAA....AAAA...............',
];
const TIMBER_LUNGE = [
  '...........................a..a.....',
  '..........................aAaaAa....',
  '.........................aaaaaaaa...',
  'AA......................aaaaaaQaaaa.',
  'AaAA.........aaaaaaaaaaaaaaaaaaaaaaK',
  '.AaaaA...aaaaaaaaaaaaaaaaaaaaaaWWWW.',
  '..AAaaaaaaaaaaaaaaaaaaaaaaaaaaX.....',
  '....AAaaaaaaaaaaaaaaaaaaaaaaccWWWWK.',
  '......Aaaaaaaaaaaaaaaaaaaaacccccc...',
  '.......AaaaaaaaaaaaaaaaaaacccccA....',
  '......aaaaAAAAAAAAAccccccccAaaa.....',
  '....aaaaA.................AAaaaa....',
  '..aaaaA......................AAaaa..',
  'AAAAA..........................AAAA.',
];

const PROWLER_BODY = [
  '.............................n..n.',
  '............................nNnnNn',
  '...........................nnnnnnn',
  'NN..........nnnnnnnnnnnnnnnnnnXnnnn',
  '.NNn....nnnnnnnnnnnnnnnnnnnnnnnnnnK',
  '...NNnnnnnnnnnnnnnnnnnnnnnnnnvvvv..',
  '.....NnnnnnnnnnnnnnnnnnnnnnNvv.....',
  '......NnnnnnnnnnnnnnnnnnnnvvN......',
  '.......nnnNNNNNNNNvvvvvvvN.........',
];
const PROWLER_LEGS_A = [
  '......nnN.........Nvnn.............',
  '.....nnN...........Nnnn............',
  '....nnN.............Nnnn...........',
  '...nnN...............Nnnn..........',
  '..nnN.................Nnnn.........',
  '.nnN...................Nnnn........',
  'NNN.....................NNN........',
];
const PROWLER_LEGS_B = [
  '.......nnN.......Nnnn..............',
  '........nnN.....nnnN...............',
  '.........nnN...nnN.................',
  '.........nnN...nnN.................',
  '........nnN....nnN.................',
  '........nnN....nnN.................',
  '.......NNN....NNN..................',
];
const PROWLER_LUNGE = [
  '.............................n..n..',
  'NN..........................nNnnNn.',
  '.NNn.......................nnnnnnnn',
  '...NNnnnnnnnnnnnnnnnnnnnnnnnnnXnnnK',
  '.....NNnnnnnnnnnnnnnnnnnnnnnnnnWWW.',
  '.......NnnnnnnnnnnnnnnnnnnnnnX.....',
  '........NnnnnnnnnnnnnnnnnnnvvvWWWK.',
  '.....nnnnnNNNNNNNNvvvvvvvNnnn......',
  '...nnnN..................NNnnn.....',
  '.nnnN.......................NNnnn..',
  'NNN............................NNN.',
];

const ALPHA_BODY = [
  '..............................I...I.....',
  '...........................I.IiI.IiI....',
  '.....................I.I.IiIiiiiiiii....',
  '...................IiIiIiiiiiiiiiiiii...',
  '.................Iiiiiiiiiiiiiixxiiiii..',
  '...............iiiiiiiiiiiiiiiiXxiiiiii.',
  '.............iiiiiiiiiiiiiiiiiiiixiiiiiK',
  'II.........iiiiiiiiiiiiiiiiiiiiiiiijjjj.',
  'IiI......iiiiiiiiiiiiiiiiiiiiiiiijjjj...',
  'IiiiI..iiiiiiiiiiiiiiiiiiiiiiiijjj......',
  '.IiiiiiiiiiiiiiiiiiiiiiiiiiiiijjjI......',
  '..IIiiiiiiiiiiiiiiiiiiiiiiiiijjjj.......',
  '....IiiiiiiiiiiiiiiiiiiiiiiijjjjjI......',
  '......IiiiiiiiiiiiiiiiiiiiijjjjjjI......',
  '.......IiiiiiiiiiiiiiiiiijjjjjjjI.......',
  '........iiiiIIIIIIIIIIjjjjjjjjI.........',
];
const ALPHA_LEGS_A = [
  '........iiiiI..........Ijjjii...........',
  '.......iiiiI............Iiiiii..........',
  '......iiiiI..............Iiiiii.........',
  '.....iiiiI................Iiiiii........',
  '....iiiiI..................Iiiiii.......',
  '...IIIII....................IIIIII......',
];
const ALPHA_LEGS_B = [
  '........iiiiI.........Iiiiii............',
  '.........iiiiI.......iiiiiI.............',
  '..........iiiiI....iiiiiI...............',
  '.........iiiiI.....iiiiI................',
  '.........iiiiI.....iiiiI................',
  '........IIIII.....IIIIII................',
];
const ALPHA_LUNGE = [
  '................................I...I....',
  '.............................I.IiI.IiI...',
  '.......................I.I.IiIiiiiiiii...',
  'II...................IiIiIiiiiiiiiiiiiii.',
  'IiII...............Iiiiiiiiiiiiiixxiiiii.',
  '.IiiiI.........iiiiiiiiiiiiiiiiiiXxiiiiiK',
  '..IIiiiI...iiiiiiiiiiiiiiiiiiiiiiixiiWWW.',
  '....IIiiiiiiiiiiiiiiiiiiiiiiiiiiiiiX.....',
  '......IIiiiiiiiiiiiiiiiiiiiiiiiiijjjWWWK.',
  '........Iiiiiiiiiiiiiiiiiiiiiiijjjjjjj...',
  '.........IiiiiiiiiiiiiiiiiiiijjjjjjjI....',
  '........iiiiIIIIIIIIIIIjjjjjjjjjIiiii....',
  '......iiiiI...................IIiiiii....',
  '....iiiiI.......................IIiiiii..',
  '..iiiiI............................IIiii.',
  'IIIII..................................II',
];

export function wolfFrames() {
  return {
    timberRunA: makeSprite(rowsOf(TIMBER_BODY, TIMBER_LEGS_A)),
    timberRunB: makeSprite(rowsOf(TIMBER_BODY, TIMBER_LEGS_B)),
    timberLunge: makeSprite(TIMBER_LUNGE),
    prowlerRunA: makeSprite(rowsOf(PROWLER_BODY, PROWLER_LEGS_A)),
    prowlerRunB: makeSprite(rowsOf(PROWLER_BODY, PROWLER_LEGS_B)),
    prowlerLunge: makeSprite(PROWLER_LUNGE),
    alphaRunA: makeSprite(rowsOf(ALPHA_BODY, ALPHA_LEGS_A)),
    alphaRunB: makeSprite(rowsOf(ALPHA_BODY, ALPHA_LEGS_B)),
    alphaLunge: makeSprite(ALPHA_LUNGE),
  };
}

// ---------------------------------------------------------------------------
// Bear — 44x28 interior (46x30 baked), facing right. Massive shoulder hump,
// round ears, pale snout, amber eye, deep barrel chest, clawed paws.
// Frames: walkA, walkB, attack (roaring jaws + forward-sweeping clawed paw).
// ---------------------------------------------------------------------------
const BEAR_BODY = [
  '.............oooooooo.......................',
  '.........ooooouuuuuuuuooo.........oo..oo....',
  '......ooouuuuuuuuuuuuuuuuuoo.....ouUoouUo...',
  '....oouuuuuuuuuuuuuuuuuuuuuuoo..ouuuuuuuuo..',
  '...ouuuuuuuuuuuuuuuuuuuuuuuuuuoouuuuuuZuuu..',
  '..ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuOOO.',
  '.ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuOOOOOK',
  '.ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUOOOO.',
  'ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUUUU...',
  'UouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUU.....',
  'UUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUU......',
  'UUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuU.......',
  '.UUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuU........',
  '.UUUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUU........',
  '..UUUuuuuuuuuuuuuuuuuuuuuuuuuuuuuUU.........',
  '...UUUuuuuuuuuUUUUUUUUUUuuuuuuuuUU..........',
  '....UUUuuuuuuuUUUUUUUUUUuuuuuuuUU...........',
];
const BEAR_LEGS_A = [
  '....UUuuuuUU..........UuuuuuuU..............',
  '....UUuuuuU............Uuuuuuu..............',
  '...UUuuuuU.............Uuuuuuuu.............',
  '...UUuuuuU..............Uuuuuuu.............',
  '..UUuuuuU...............Uuuuuuuu............',
  '..UUuuuuU................Uuuuuuu............',
  '..UUuuuuU................Uuuuuuuu...........',
  '..UUuuuuuU...............UuuuuuuuU..........',
  '..UUUUWUWU...............UUUUUWUWU..........',
];
const BEAR_LEGS_B = [
  '.....UUuuuuU........UuuuuuuU................',
  '......UuuuuU........UuuuuuU.................',
  '......UuuuuU.......UuuuuuuU.................',
  '.......UuuuuU......UuuuuuU..................',
  '.......UuuuuU.....UuuuuuuU..................',
  '.......UuuuuU.....UuuuuuU...................',
  '.......UuuuuU.....UuuuuuU...................',
  '.......UuuuuuuU...UuuuuuuuU.................',
  '.......UUUUWUWU...UUUUUWUWU.................',
];
const BEAR_ATTACK = [
  '.............oooooooo.......................',
  '.........ooooouuuuuuuuooo........oo..oo.....',
  '......ooouuuuuuuuuuuuuuuuuoo....ouUoouUo....',
  '....oouuuuuuuuuuuuuuuuuuuuuuoo.ouuuuuuuuo...',
  '...ouuuuuuuuuuuuuuuuuuuuuuuuuuoouuuuuZuuuu..',
  '..ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuOOOO.',
  '.ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuOOOOOK',
  '.ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuWWxx..',
  'ouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUxxx...',
  'UouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUWWOOO.',
  'UUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuUU......',
  'UUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuU.......',
  '.UUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuooo....',
  '.UUUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuW.',
  '..UUUuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuWW.',
  '...UUUuuuuuuuuUUUUUUUUUUuuuuuuuuuuUUUUUUUUW.',
  '....UUUuuuuuuuUUUUUUUUUUuuuuuuuUU...........',
  '....UUuuuuUU..........UuuuuuuU..............',
  '....UUuuuuU............Uuuuuuu..............',
  '...UUuuuuU.............Uuuuuuuu.............',
  '...UUuuuuU..............Uuuuuuu.............',
  '..UUuuuuU...............Uuuuuuuu............',
  '..UUuuuuU................Uuuuuuu............',
  '..UUuuuuU................Uuuuuuuu...........',
  '..UUuuuuuU...............UuuuuuuuU..........',
  '..UUUUWUWU...............UUUUUWUWU..........',
];

export function bearFrames() {
  return {
    bearWalkA: makeSprite(rowsOf(BEAR_BODY, BEAR_LEGS_A)),
    bearWalkB: makeSprite(rowsOf(BEAR_BODY, BEAR_LEGS_B)),
    bearAttack: makeSprite(BEAR_ATTACK),
  };
}
