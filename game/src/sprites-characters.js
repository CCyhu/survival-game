// Blocky pseudo-3D voxel character sprites (SPRITE_SCALE=1 → crisp 2x2 screen pixels at cam.zoom=2).
// Inspired by blocky cubic character part proportions & 3-face shading (lit top, mid front, darker side, 1-cell outline).
// Original Emberwood art: larger on-screen Hero (idle×2, walk×4, swing, hurt, downed fallen), 3 Wolf breeds & Boss Bear.
import { createGrid, setCell, fillRect, makeSpriteFromGrid } from './pixelart.js';

// Paint a crisp pseudo-3D voxel block with lit top face, mid front face, darker side face & bottom shadow lip.
function drawVoxelBox(g, x, y, w, h, ramp, opts = {}) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  if (iw <= 0 || ih <= 0) return;
  const [hi, base, shade, deep] = ramp;
  const topH = opts.topH ?? Math.min(3, Math.max(1, Math.floor(ih * 0.20)));
  const sideW = opts.sideW ?? Math.min(4, Math.max(1, Math.floor(iw * 0.24)));
  const sideOnLeft = Boolean(opts.sideOnLeft);
  const botH = opts.botH ?? (ih >= 8 ? 1 : 0);

  // Main front face
  fillRect(g, ix, iy, iw, ih, base);
  // Subtle voxel pixel grain on front face (optional)
  if (opts.grain) {
    for (let gy = iy + topH; gy < iy + ih - botH; gy += 2) {
      for (let gx = ix; gx < ix + iw; gx += 2) {
        if (((gx * 7 + gy * 13) & 15) === 0) fillRect(g, gx, gy, 1, 1, shade);
        else if (((gx * 11 + gy * 5) & 15) === 1) fillRect(g, gx, gy, 1, 1, hi);
      }
    }
  }
  // Darker side face (gives instant 3/4 cubic voxel volume!)
  if (sideOnLeft) {
    fillRect(g, ix, iy, sideW, ih, shade);
    if (deep) fillRect(g, ix, iy + topH, 1, Math.max(1, ih - topH), deep);
  } else {
    fillRect(g, ix + iw - sideW, iy, sideW, ih, shade);
    if (deep) fillRect(g, ix + iw - 1, iy + topH, 1, Math.max(1, ih - topH), deep);
  }
  // Lit top face (bright warm top plane across the block)
  if (topH > 0) {
    fillRect(g, ix, iy, iw, topH, hi);
    // Slightly muted top-side corner on the shaded side
    if (sideW >= 2) {
      if (sideOnLeft) fillRect(g, ix, iy, Math.max(1, sideW - 1), topH, base);
      else fillRect(g, ix + iw - Math.max(1, sideW - 1), iy, Math.max(1, sideW - 1), topH, base);
    }
  }
  // Bottom underside shadow rim
  if (botH > 0 && deep) {
    fillRect(g, ix, iy + ih - botH, iw, botH, deep);
  }
  // Crisp internal seam border if requested (separates limbs cleanly at thumbnail size)
  if (opts.seam) {
    const sc = opts.seam === true ? 'K' : opts.seam;
    fillRect(g, ix, iy, iw, 1, sc);
    fillRect(g, ix, iy + ih - 1, iw, 1, sc);
  }
}

// Draw a slanted blocky rectangular limb (arm or leg) with front mid face + darker trailing side face.
function drawBlockLimb(g, topX, topY, botX, botY, thick, ramp, bootRows = 0, bootRamp = null) {
  const steps = Math.max(1, Math.round(Math.abs(botY - topY)));
  const [hi, base, shade, deep] = ramp;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const x = Math.round(topX + (botX - topX) * f);
    const y = Math.round(topY + (botY - topY) * f);
    const inBoot = bootRows > 0 && i >= steps - bootRows;
    const r = inBoot && bootRamp ? bootRamp : ramp;
    fillRect(g, x, y, thick, 2, r[1]);
    fillRect(g, x, y, 2, 2, r[2]); // shaded back/left side edge
    fillRect(g, x + thick - 2, y, 1, 2, r[0]); // crisp front highlight strip
    if (inBoot && i === steps && r[3]) {
      fillRect(g, x - 1, y + 1, thick + 3, 2, r[3]); // chunky voxel boot sole!
      fillRect(g, x + thick - 1, y, 2, 1, r[0]); // boot toe highlight
    }
  }
  // Top cap highlight at joint
  fillRect(g, Math.round(topX), Math.round(topY), thick, 1, hi);
}

// ---------------------------------------------------------------------------
// BLOCKY VOXEL HERO — 56x74 world px (= 112x148 screen px at zoom=2!), facing right.
// Cubic head (hair helmet + bangs + crisp 2-tone square face & eyes), blocky
// ember scarf + fluttering voxel tail, cubic ranger jacket torso + brass belt,
// rectangular canvas backpack + bedroll cube, articulated blocky arms & legs!
// ---------------------------------------------------------------------------
function paintVoxelHeroHead(g, hx, hy, mood = 'normal', hairBob = 0) {
  // 22x21 cubic head block: left 6px = shaded side face (hair/ear), right 16px = front face!
  // Skin base block
  drawVoxelBox(g, hx, hy, 22, 21, ['z', 's', 'S', 'S'], { topH: 2, sideW: 6, sideOnLeft: true, botH: 1 });
  // Hair cap block on top + thick back/side hair plane (pseudo-3D cubic helmet look!)
  drawVoxelBox(g, hx - 1, hy - 2 + hairBob, 23, 8, ['y', 'h', 'H', '~'], { topH: 3, sideW: 6, sideOnLeft: true, botH: 1, grain: true });
  // Side hair block wrapping down left side (side face of head)
  drawVoxelBox(g, hx - 1, hy + 4, 8, 13, ['h', 'H', '~', '~'], { topH: 1, sideW: 3, sideOnLeft: true, botH: 1 });
  // Iconic square sideburn + stepped front bangs pixels (classic voxel skin look!)
  fillRect(g, hx + 7, hy + 6, 3, 4, 'h');
  fillRect(g, hx + 10, hy + 6, 4, 2, 'h');
  fillRect(g, hx + 18, hy + 6, 4, 3, 'h');
  fillRect(g, hx + 19, hy + 5, 2, 1, 'y');
  // Ear square peeking on side face
  fillRect(g, hx + 5, hy + 11, 3, 4, 's');
  fillRect(g, hx + 5, hy + 14, 3, 1, 'S');
  // Rosy pixel cheek + subtle nose block
  fillRect(g, hx + 10, hy + 15, 3, 2, ';');
  fillRect(g, hx + 18, hy + 13, 3, 2, 'z');
  fillRect(g, hx + 18, hy + 15, 3, 1, 'S');

  // Crisp blocky eyes (2-tone white sclera + dark pupil — reads instantly at thumbnail size!)
  if (mood === 'hurt' || mood === 'fallen') {
    // Wincing >< voxel eyes
    fillRect(g, hx + 11, hy + 10, 4, 1, 'e');
    fillRect(g, hx + 13, hy + 11, 2, 1, 'e');
    fillRect(g, hx + 11, hy + 12, 4, 1, 'e');
    fillRect(g, hx + 18, hy + 10, 3, 1, 'e');
    fillRect(g, hx + 17, hy + 11, 2, 1, 'e');
    fillRect(g, hx + 18, hy + 12, 3, 1, 'e');
    fillRect(g, hx + 13, hy + 17, 5, 2, 'e');
  } else {
    // Crisp dark brows
    fillRect(g, hx + 10, hy + 8, 5, 1, 'H');
    fillRect(g, hx + 17, hy + 8, 4, 1, 'H');
    // Left eye (facing right: slightly recessed) + Right eye
    fillRect(g, hx + 10, hy + 10, 2, 4, 'w');
    fillRect(g, hx + 12, hy + 10, 3, 4, 'e');
    setCell(g, hx + 13, hy + 10, 'w'); // bright catchlight
    fillRect(g, hx + 17, hy + 10, 2, 4, 'w');
    fillRect(g, hx + 19, hy + 10, 2, 4, 'e');
    setCell(g, hx + 19, hy + 10, 'w');
    // Mouth
    if (mood === 'swing') {
      fillRect(g, hx + 14, hy + 17, 5, 2, 'e');
      fillRect(g, hx + 15, hy + 17, 3, 1, 'w');
    } else {
      fillRect(g, hx + 14, hy + 17, 4, 1, 'S');
    }
  }
  // Crisp chin underside outline separation from neck/scarf
  fillRect(g, hx, hy + 20, 22, 1, 'K');
}

function paintVoxelHeroScarf(g, tx, ty, wave = 0) {
  // Trailing blocky ember scarf cubes fluttering behind shoulder
  const dy = wave === 1 ? -2 : wave === 2 ? 2 : 0;
  drawVoxelBox(g, tx - 10, ty + 1 + Math.round(dy * 0.5), 8, 5, ['f', 'r', 'R', '['], { topH: 1, sideW: 2, sideOnLeft: true, botH: 1 });
  drawVoxelBox(g, tx - 16, ty + 3 + dy, 7, 4, ['f', 'r', 'R', '['], { topH: 1, sideW: 2, sideOnLeft: true, botH: 1 });
  // Wrapped chunky neck scarf block
  drawVoxelBox(g, tx - 2, ty - 1, 22, 5, ['f', 'r', 'R', '['], { topH: 2, sideW: 5, sideOnLeft: true, botH: 1 });
  fillRect(g, tx + 13, ty + 2, 4, 4, 'r');
  fillRect(g, tx + 13, ty + 2, 4, 1, 'f');
  fillRect(g, tx + 13, ty + 5, 4, 1, '[');
}

function paintVoxelHeroBody(g, tx, ty, withFrontArm = true, armSwing = 0) {
  // Back canvas backpack block + rolled tan bedroll cube on top!
  drawVoxelBox(g, tx - 10, ty + 2, 10, 6, ['<', 'k', 'q', 't'], { topH: 2, sideW: 3, sideOnLeft: true, botH: 1 }); // rolled bedroll
  fillRect(g, tx - 8, ty + 2, 2, 6, 't'); // bedroll strap
  fillRect(g, tx - 4, ty + 2, 2, 6, 't');
  drawVoxelBox(g, tx - 11, ty + 8, 11, 15, ['<', 'k', 'q', 't'], { topH: 2, sideW: 4, sideOnLeft: true, botH: 1, grain: true });
  fillRect(g, tx - 11, ty + 14, 11, 2, 't'); // pack flap strap
  fillRect(g, tx - 7, ty + 14, 3, 2, 'Y'); // gold clasp

  // Main rectangular Ranger Field Jacket torso (lit top shoulders, bright green front, cool dark-green left side face!)
  drawVoxelBox(g, tx, ty + 3, 19, 22, ['l', 'g', 'G', ']'], { topH: 3, sideW: 5, sideOnLeft: true, botH: 1, grain: true });
  // Jacket center lapel seam + breast pocket + collar pixels
  fillRect(g, tx + 11, ty + 5, 1, 18, 'G');
  fillRect(g, tx + 13, ty + 8, 4, 4, 'l');
  fillRect(g, tx + 13, ty + 11, 4, 1, 'G');
  // Chunky leather belt block + gleaming brass buckle
  drawVoxelBox(g, tx, ty + 17, 19, 4, ['d', 't', 't', 'K'], { topH: 1, sideW: 4, sideOnLeft: true, botH: 1 });
  fillRect(g, tx + 10, ty + 17, 4, 4, 'Y');
  fillRect(g, tx + 11, ty + 18, 2, 2, '{');
  // Hip pouch block on left side
  drawVoxelBox(g, tx + 1, ty + 18, 5, 5, [':', 'b', 'B', 'K'], { topH: 1, sideW: 2, sideOnLeft: true, botH: 1 });

  // Articulated rectangular front arm block (omitted during axe swing so arm+axe overlay draws cleanly!)
  if (withFrontArm) {
    const ax = tx + 6 + armSwing;
    const ay = ty + 6;
    // Blocky shoulder & sleeve
    drawVoxelBox(g, ax, ay, 8, 15, ['l', 'g', 'G', ']'], { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });
    fillRect(g, ax, ay + 13, 8, 2, 't'); // leather cuff
    // Blocky cubic hand
    drawVoxelBox(g, ax + 1, ay + 15, 7, 5, ['z', 's', 'S', 'S'], { topH: 1, sideW: 2, sideOnLeft: true, botH: 1 });
    // Subtle dark seam separating arm from jacket
    fillRect(g, ax - 1, ay + 1, 1, 18, 'K');
  }
}

function makeHeroPose({ bodyDy = 0, leanX = 0, mood = 'normal', scarfWave = 0, withArm = true, armSwing = 0, legs = 'stand' }) {
  const g = createGrid(56, 74);
  const tx = 19 + leanX;
  const ty = 24 + bodyDy;
  const hipY = ty + 24;
  const footY = 69;
  const legFront = ['}', 'p', 'P', 'K'];
  const legBack = ['p', 'P', 'P', 'K'];
  const bootFront = [':', 'b', 'B', 'K'];
  const bootBack = ['b', 'B', 'B', 'K'];

  // Back arm peeking forward slightly on opposite stride
  if (withArm && (legs === 'walk0' || legs === 'walk2')) {
    const bax = tx + 15 - armSwing;
    drawVoxelBox(g, bax, ty + 7, 6, 14, ['g', 'G', ']', ']'], { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });
    drawVoxelBox(g, bax + 1, ty + 20, 5, 4, ['s', 'S', 'S', 'K'], { topH: 1, sideW: 1, sideOnLeft: true, botH: 1 });
  }

  // Blocky articulated rectangular legs + chunky boots
  if (legs === 'stand') {
    drawBlockLimb(g, tx + 2, hipY, tx + 2, footY, 7, legBack, 6, bootBack);
    drawBlockLimb(g, tx + 10, hipY, tx + 10, footY, 8, legFront, 6, bootFront);
  } else if (legs === 'walk0') {
    drawBlockLimb(g, tx + 3, hipY, tx - 6, footY, 7, legBack, 6, bootBack);
    drawBlockLimb(g, tx + 10, hipY, tx + 18, footY, 8, legFront, 6, bootFront);
  } else if (legs === 'walk1') {
    drawBlockLimb(g, tx + 4, hipY, tx + 6, footY - 2, 7, legBack, 6, bootBack);
    drawBlockLimb(g, tx + 9, hipY, tx + 9, footY, 8, legFront, 6, bootFront);
  } else if (legs === 'walk2') {
    drawBlockLimb(g, tx + 9, hipY, tx + 17, footY, 7, legBack, 6, bootBack);
    drawBlockLimb(g, tx + 4, hipY, tx - 5, footY, 8, legFront, 6, bootFront);
  } else if (legs === 'walk3') {
    drawBlockLimb(g, tx + 8, hipY, tx + 9, footY, 7, legBack, 6, bootBack);
    drawBlockLimb(g, tx + 5, hipY, tx + 4, footY - 2, 8, legFront, 6, bootFront);
  } else if (legs === 'brace') {
    drawBlockLimb(g, tx + 2, hipY, tx - 5, footY, 7, legBack, 6, bootBack);
    drawBlockLimb(g, tx + 11, hipY, tx + 19, footY, 8, legFront, 6, bootFront);
  }

  paintVoxelHeroBody(g, tx, ty, withArm, armSwing);
  paintVoxelHeroScarf(g, tx, ty, scarfWave);
  paintVoxelHeroHead(g, tx - 1, ty - 20, mood, scarfWave === 1 ? -1 : 0);
  return makeSpriteFromGrid(g);
}

// UNMISTAKABLY DOWNED / FALLEN HERO for Game Over (?shot=end):
// Lying collapsed flat horizontally on the forest floor with tilted square head, splayed arm & dropped blocky Axe II!
function makeHeroFallen() {
  const g = createGrid(80, 42);
  const gy = 36;
  // Stretched-out horizontal voxel legs & boots (right side)
  drawVoxelBox(g, 48, gy - 12, 16, 8, ['}', 'p', 'P', 'K'], { topH: 2, sideW: 3, botH: 1 });
  drawVoxelBox(g, 63, gy - 13, 8, 10, [':', 'b', 'B', 'K'], { topH: 2, sideW: 2, botH: 2 });
  // Back leg slightly bent beneath
  drawVoxelBox(g, 46, gy - 6, 15, 6, ['p', 'P', 'P', 'K'], { topH: 1, sideW: 2, botH: 1 });
  drawVoxelBox(g, 60, gy - 7, 7, 7, ['b', 'B', 'B', 'K'], { topH: 1, sideW: 2, botH: 1 });

  // Horizontal torso block collapsed on ground + backpack lying behind/above shoulder
  drawVoxelBox(g, 28, gy - 22, 15, 9, ['<', 'k', 'q', 't'], { topH: 2, sideW: 3, botH: 1 }); // backpack resting on back
  fillRect(g, 33, gy - 22, 2, 9, 't');
  drawVoxelBox(g, 26, gy - 15, 24, 13, ['l', 'g', 'G', ']'], { topH: 3, sideW: 4, botH: 2, grain: true });
  // Vertical belt across horizontal waist
  fillRect(g, 44, gy - 15, 4, 13, 't');
  fillRect(g, 45, gy - 11, 2, 4, 'Y');
  // Collapsed blocky arm draped over chest/ground
  drawVoxelBox(g, 29, gy - 9, 13, 6, ['l', 'g', 'G', ']'], { topH: 2, sideW: 2, botH: 1 });
  drawVoxelBox(g, 23, gy - 8, 6, 5, ['z', 's', 'S', 'K'], { topH: 1, sideW: 1, botH: 1 });

  // Ember scarf bunched at neck + tail trailing on ground
  drawVoxelBox(g, 22, gy - 17, 6, 13, ['f', 'r', 'R', '['], { topH: 2, sideW: 2, botH: 1 });
  drawVoxelBox(g, 19, gy - 22, 10, 5, ['f', 'r', 'R', '['], { topH: 1, sideW: 2, botH: 1 });

  // Square blocky head resting low on the dirt (eyes squeezed shut ><)
  drawVoxelBox(g, 5, gy - 21, 18, 18, ['z', 's', 'S', 'S'], { topH: 2, sideW: 4, sideOnLeft: true, botH: 1 });
  drawVoxelBox(g, 4, gy - 22, 19, 7, ['y', 'h', 'H', '~'], { topH: 2, sideW: 4, sideOnLeft: true, botH: 1 });
  drawVoxelBox(g, 4, gy - 16, 6, 11, ['h', 'H', '~', '~'], { topH: 1, sideW: 2, sideOnLeft: true, botH: 1 });
  // Closed X/wincing eye on resting face
  fillRect(g, 12, gy - 13, 5, 1, 'e');
  fillRect(g, 14, gy - 12, 2, 1, 'e');
  fillRect(g, 12, gy - 11, 5, 1, 'e');
  fillRect(g, 13, gy - 7, 4, 1, 'S');

  // Dropped blocky Axe II lying cleanly in the dirt in front of the downed hero!
  fillRect(g, 2, gy - 3, 16, 3, 'd');
  fillRect(g, 2, gy - 1, 16, 1, 'D');
  drawVoxelBox(g, 14, gy - 9, 8, 8, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
  fillRect(g, 13, gy - 6, 3, 4, 'Y');
  return makeSpriteFromGrid(g);
}

// Blocky voxel weapons & tools
function makeAxeSprite(tier2, pose) {
  if (pose === 'idle') {
    const g = createGrid(22, 26);
    drawVoxelBox(g, 6, 6, 4, 17, ['+', 'd', 'D', 't'], { topH: 1, sideW: 1, botH: 1 });
    fillRect(g, 6, 19, 4, 4, 't');
    if (tier2) {
      drawVoxelBox(g, 9, 2, 10, 11, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
      fillRect(g, 17, 2, 3, 11, '>');
      drawVoxelBox(g, 6, 5, 4, 5, ['Y', 'Y', '{', 't'], { topH: 1, sideW: 1, botH: 1 });
    } else {
      drawVoxelBox(g, 9, 3, 8, 9, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
      fillRect(g, 15, 3, 2, 9, '>');
    }
    return makeSpriteFromGrid(g);
  }
  if (pose === 'up') {
    const g = createGrid(30, 32);
    drawVoxelBox(g, 4, 14, 8, 14, ['l', 'g', 'G', ']'], { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });
    drawVoxelBox(g, 5, 10, 7, 5, ['z', 's', 'S', 'K'], { topH: 1, sideW: 2, sideOnLeft: true, botH: 1 });
    drawVoxelBox(g, 10, 3, 4, 14, ['+', 'd', 'D', 't'], { topH: 1, sideW: 1, botH: 1 });
    if (tier2) {
      drawVoxelBox(g, 13, 1, 12, 11, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
      fillRect(g, 22, 1, 3, 11, '>');
      drawVoxelBox(g, 10, 4, 4, 5, ['Y', 'Y', '{', 't'], { topH: 1, sideW: 1, botH: 1 });
    } else {
      drawVoxelBox(g, 13, 2, 10, 9, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
      fillRect(g, 21, 2, 2, 9, '>');
    }
    return makeSpriteFromGrid(g);
  }
  // Strike follow-through
  const g = createGrid(40, 22);
  drawVoxelBox(g, 2, 4, 13, 7, ['l', 'g', 'G', ']'], { topH: 2, sideW: 2, botH: 1 });
  drawVoxelBox(g, 14, 4, 6, 7, ['z', 's', 'S', 'K'], { topH: 1, sideW: 2, botH: 1 });
  drawVoxelBox(g, 19, 6, 14, 4, ['+', 'd', 'D', 't'], { topH: 1, sideW: 1, botH: 1 });
  if (tier2) {
    drawVoxelBox(g, 26, 4, 11, 13, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
    fillRect(g, 34, 4, 3, 13, '>');
    drawVoxelBox(g, 24, 5, 4, 5, ['Y', 'Y', '{', 't'], { topH: 1, sideW: 1, botH: 1 });
  } else {
    drawVoxelBox(g, 27, 5, 9, 10, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
    fillRect(g, 34, 5, 2, 10, '>');
  }
  return makeSpriteFromGrid(g);
}

function makeSpearSprite(flying) {
  const g = createGrid(42, 12);
  drawVoxelBox(g, 2, 4, 28, 4, ['+', 'd', 'D', 't'], { topH: 1, sideW: 1, botH: 1 });
  fillRect(g, 13, 4, 5, 4, 't');
  drawVoxelBox(g, 29, 3, 8, 6, ['>', 'm', 'M', '|'], { topH: 2, sideW: 2, botH: 1 });
  fillRect(g, 36, 4, 4, 4, '>');
  if (!flying) fillRect(g, 27, 3, 2, 6, 'r');
  return makeSpriteFromGrid(g);
}

function makeTorchHeld(frame) {
  const g = createGrid(14, 24);
  drawVoxelBox(g, 5, 10, 4, 12, ['+', 'd', 'D', 't'], { topH: 1, sideW: 1, botH: 1 });
  fillRect(g, 4, 9, 6, 3, 't');
  const sw = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  fillRect(g, 4 + sw, 4, 6, 6, '&');
  fillRect(g, 5 + sw, 3, 4, 6, '!');
  fillRect(g, 6, 5, 3, 4, '?');
  fillRect(g, 6, 6, 2, 2, '*');
  return makeSpriteFromGrid(g);
}

export function heroFrames() {
  return {
    idleA: makeHeroPose({ bodyDy: 0, scarfWave: 0, legs: 'stand' }),
    idleB: makeHeroPose({ bodyDy: 1, scarfWave: 1, legs: 'stand' }),
    walk0: makeHeroPose({ bodyDy: 0, scarfWave: 1, armSwing: 3, legs: 'walk0' }),
    walk1: makeHeroPose({ bodyDy: -1, scarfWave: 0, armSwing: 0, legs: 'walk1' }),
    walk2: makeHeroPose({ bodyDy: 0, scarfWave: 2, armSwing: -3, legs: 'walk2' }),
    walk3: makeHeroPose({ bodyDy: -1, scarfWave: 0, armSwing: 0, legs: 'walk3' }),
    swing: makeHeroPose({ bodyDy: 0, leanX: 2, mood: 'swing', scarfWave: 1, withArm: false, legs: 'brace' }),
    hurt: makeHeroPose({ bodyDy: 1, leanX: -2, mood: 'hurt', scarfWave: 2, legs: 'stand' }),
    fallen: makeHeroFallen(),
    axeIdle: makeAxeSprite(false, 'idle'),
    armAxeUp: makeAxeSprite(false, 'up'),
    armAxeStrike: makeAxeSprite(false, 'strike'),
    axe2Idle: makeAxeSprite(true, 'idle'),
    armAxe2Up: makeAxeSprite(true, 'up'),
    armAxe2Strike: makeAxeSprite(true, 'strike'),
    spearHeld: makeSpearSprite(false),
    spearFly: makeSpearSprite(true),
    torchHeld: [makeTorchHeld(0), makeTorchHeld(1), makeTorchHeld(2)],
  };
}

// ---------------------------------------------------------------------------
// BLOCKY VOXEL WOLVES — Timber (76x46), Prowler (72x40), Alpha (88x54).
// Chunky cubic head, rectangular muzzle block, blocky ears, boxy torso + ruff,
// articulated rectangular legs & blocky tail with 3-face voxel shading!
// ---------------------------------------------------------------------------
const WOLF_STYLES = {
  timber: {
    w: 76, h: 46, bodyW: 34, bodyH: 15, maneW: 14, maneH: 17, headW: 16, headH: 14, snoutW: 10,
    ramp: ['c', 'a', 'A', '_'], belly: 'c', eye: 'Q', mane: 0, scar: false, legW: 6,
  },
  prowler: {
    w: 72, h: 40, bodyW: 34, bodyH: 12, maneW: 12, maneH: 13, headW: 15, headH: 12, snoutW: 10,
    ramp: ['v', 'n', 'N', '-'], belly: 'v', eye: 'X', mane: 1, scar: false, legW: 5,
  },
  alpha: {
    w: 88, h: 54, bodyW: 38, bodyH: 18, maneW: 19, maneH: 22, headW: 18, headH: 16, snoutW: 11,
    ramp: ['j', 'i', 'I', '/'], belly: 'j', eye: 'X', mane: 2, scar: true, legW: 7,
  },
};

function makeWolfPose(styleKey, mode, phase = 0) {
  const st = WOLF_STYLES[styleKey];
  const g = createGrid(st.w, st.h);
  const [hi, base, shade, deep] = st.ramp;
  const crouchY = mode === 'crouch' ? 4 : mode === 'lunge' ? -4 : 0;
  const bodyX = 16;
  const bodyY = Math.round(st.h * 0.34) + crouchY;
  const groundY = st.h - 4;
  const hipY = bodyY + st.bodyH - 2;

  const legOffsets = {
    run0: [[-8, 0], [9, 0], [-4, -1], [5, -1]],
    run1: [[-2, -2], [3, -1], [4, 0], [-4, 0]],
    run2: [[8, 0], [-8, 0], [3, -2], [-3, -1]],
    run3: [[2, -1], [-2, -2], [-3, 0], [4, 0]],
    crouch: [[-6, 0], [6, 0], [-3, 0], [4, 0]],
    lunge: [[-13, -6], [14, -8], [-9, -4], [10, -6]],
  };
  const key = mode === 'run' ? `run${phase % 4}` : mode;
  const [bH, bF, fH, fF] = legOffsets[key];
  const backRamp = [base, shade, deep, deep];

  // Blocky voxel tail (2 stepped cubes flowing back)
  const tailDy = phase % 2 === 0 ? -1 : 2;
  drawVoxelBox(g, bodyX - 9, bodyY + 2, 10, 6, st.ramp, { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });
  drawVoxelBox(g, bodyX - 15, bodyY + 4 + tailDy, 8, 5, [hi, hi, base, shade], { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });

  // Back pair of rectangular voxel legs
  drawBlockLimb(g, bodyX + 2, hipY, bodyX + 2 + bH[0], groundY + bH[1], st.legW, backRamp);
  drawBlockLimb(g, bodyX + st.bodyW - st.legW - 2, hipY, bodyX + st.bodyW - st.legW - 2 + bF[0], groundY + bF[1], st.legW, backRamp);

  // Main rectangular voxel body block + pale belly strip
  drawVoxelBox(g, bodyX, bodyY, st.bodyW, st.bodyH, st.ramp, { topH: 3, sideW: 5, sideOnLeft: true, botH: 2, grain: true });
  fillRect(g, bodyX + 5, bodyY + st.bodyH - 3, st.bodyW - 8, 2, st.belly);

  // Chunky cubic chest/mane collar block (iconic Minecraft-wolf thick ruff!)
  const maneX = bodyX + st.bodyW - st.maneW + 4;
  const maneY = bodyY - Math.round((st.maneH - st.bodyH) * 0.65);
  drawVoxelBox(g, maneX, maneY, st.maneW, st.maneH, st.ramp, { topH: 3, sideW: 4, sideOnLeft: true, botH: 2, grain: true });
  if (st.mane === 2) {
    // Alpha towering silver-white cubic shoulder-mane crest blocks
    drawVoxelBox(g, maneX - 2, maneY - 4, 12, 6, [hi, hi, base, shade], { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });
    drawVoxelBox(g, maneX + 6, maneY - 2, 10, 5, [hi, base, shade, deep], { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });
  } else if (st.mane === 1) {
    // Prowler spiked dark cubic ridge
    fillRect(g, bodyX + 10, bodyY - 2, 4, 2, hi);
    fillRect(g, bodyX + 18, bodyY - 2, 4, 2, hi);
    fillRect(g, bodyX + 26, bodyY - 3, 4, 3, hi);
  }

  // Front pair of rectangular voxel legs + white claws
  drawBlockLimb(g, bodyX + 5, hipY + 1, bodyX + 5 + fH[0], groundY + fH[1], st.legW, st.ramp);
  drawBlockLimb(g, bodyX + st.bodyW - st.legW + 1, hipY + 1, bodyX + st.bodyW - st.legW + 1 + fF[0], groundY + fF[1], st.legW, st.ramp);

  // Cubic Wolf Head Block + Blocky Ears + Rectangular Muzzle Block!
  const hx = maneX + st.maneW - 4;
  const hy = maneY - 2 + (mode === 'crouch' ? 2 : 0);
  drawVoxelBox(g, hx, hy, st.headW, st.headH, st.ramp, { topH: 3, sideW: 4, sideOnLeft: true, botH: 1, grain: true });

  // Twin chunky blocky wolf ears
  const earShift = mode === 'crouch' || mode === 'lunge' ? -2 : 0;
  drawVoxelBox(g, hx + 2 + earShift, hy - 5, 5, 6, [base, shade, deep, deep], { topH: 1, sideW: 2, sideOnLeft: true, botH: 0 });
  drawVoxelBox(g, hx + 8 + earShift, hy - 6, 5, 7, st.ramp, { topH: 2, sideW: 2, sideOnLeft: true, botH: 0 });

  // Rectangular voxel snout & snarling blocky jaws!
  const sx = hx + st.headW - 1;
  const sy = hy + Math.round(st.headH * 0.42);
  if (mode === 'lunge' || mode === 'crouch') {
    drawVoxelBox(g, sx, sy - 2, st.snoutW, 5, st.ramp, { topH: 1, sideW: 1, botH: 0 });
    fillRect(g, sx + st.snoutW - 3, sy - 2, 3, 3, 'K'); // blocky dark nose
    // Open snarling mouth + bright white voxel fangs
    fillRect(g, sx, sy + 3, st.snoutW - 2, 4, 'x');
    fillRect(g, sx + 2, sy + 3, 2, 2, 'W');
    fillRect(g, sx + 6, sy + 3, 2, 2, 'W');
    fillRect(g, sx + 4, sy + 5, 2, 2, 'W');
    drawVoxelBox(g, sx - 1, sy + 6, st.snoutW - 1, 3, [st.belly, base, shade, deep], { topH: 1, sideW: 1, botH: 1 });
  } else {
    drawVoxelBox(g, sx, sy, st.snoutW, 7, st.ramp, { topH: 2, sideW: 1, botH: 1 });
    fillRect(g, sx, sy + 5, st.snoutW - 1, 2, st.belly);
    fillRect(g, sx + st.snoutW - 3, sy, 3, 3, 'K');
  }

  // Alpha jagged crimson war scar across blocky cheek/eye
  if (st.scar) {
    fillRect(g, hx + 8, hy + 2, 2, 3, 'x');
    fillRect(g, hx + 10, hy + 5, 2, 4, 'x');
    fillRect(g, hx + 12, hy + 8, 2, 3, 'R');
  }

  // Crisp glowing 3x3 emissive voxel eye + dark brow block
  fillRect(g, hx + st.headW - 6, hy + 3, 5, 1, deep);
  fillRect(g, hx + st.headW - 5, hy + 4, 4, 3, st.eye);
  fillRect(g, hx + st.headW - 4, hy + 4, 2, 1, '*');

  return makeSpriteFromGrid(g);
}

export function wolfFrames() {
  const out = {};
  for (const kind of ['timber', 'prowler', 'alpha']) {
    out[`${kind}Run0`] = makeWolfPose(kind, 'run', 0);
    out[`${kind}Run1`] = makeWolfPose(kind, 'run', 1);
    out[`${kind}Run2`] = makeWolfPose(kind, 'run', 2);
    out[`${kind}Run3`] = makeWolfPose(kind, 'run', 3);
    out[`${kind}Crouch`] = makeWolfPose(kind, 'crouch', 0);
    out[`${kind}Lunge`] = makeWolfPose(kind, 'lunge', 0);
  }
  return out;
}

// ---------------------------------------------------------------------------
// BLOCKY VOXEL DAY 3 BOSS BEAR — 104x66 world px (= 208x132 screen px at zoom=2!).
// Massive cubic grizzly shoulder hump, broad blocky torso, thick pillar legs with
// voxel ivory claws, cubic head with pale rectangular muzzle & roaring swipe!
// ---------------------------------------------------------------------------
function makeBearPose(mode, phase = 0) {
  const g = createGrid(104, 66);
  const ramp = ['o', 'u', 'U', '('];
  const backRamp = ['u', 'U', '(', '('];
  const attack = mode === 'attack';
  const bob = !attack && phase % 2 === 1 ? -1 : 0;
  const groundY = 61;

  const strides = [[-5, 5], [1, -1], [5, -5], [-1, 1]];
  const [bhOff, bfOff] = attack ? [-4, 2] : strides[phase % 4];

  // Back pillar legs
  drawBlockLimb(g, 18, 41 + bob, 16 + bhOff, groundY, 12, backRamp);
  if (!attack) drawBlockLimb(g, 56, 41 + bob, 58 + bfOff, groundY, 12, backRamp);

  // Stubby cube tail
  drawVoxelBox(g, 6, 29 + bob, 7, 7, ramp, { topH: 2, sideW: 2, sideOnLeft: true, botH: 1 });

  // Massive cubic grizzly rump + huge raised shoulder-hump block!
  drawVoxelBox(g, 12, 18 + bob, 36, 26, ramp, { topH: 4, sideW: 7, sideOnLeft: true, botH: 3, grain: true });
  drawVoxelBox(g, 42, 11 + bob - (attack ? 2 : 0), 30, 32, ramp, { topH: 5, sideW: 6, sideOnLeft: true, botH: 3, grain: true });

  // Front pillar legs with bold ivory voxel claws
  drawBlockLimb(g, 24, 42 + bob, 24 - bhOff, groundY, 13, ramp);
  fillRect(g, 36 - bhOff, groundY - 2, 3, 3, 'W');
  if (attack) {
    drawBlockLimb(g, 52, 42, 54, groundY, 12, backRamp);
    // Huge forward-sweeping blocky grizzly forepaw with 3 gleaming voxel claws!
    drawVoxelBox(g, 66, 28, 26, 12, ramp, { topH: 3, sideW: 4, sideOnLeft: true, botH: 2 });
    fillRect(g, 91, 29, 6, 3, 'W');
    fillRect(g, 92, 33, 7, 3, 'W');
    fillRect(g, 91, 37, 6, 3, 'W');
  } else {
    drawBlockLimb(g, 60, 42 + bob, 60 - bfOff, groundY, 13, ramp);
    fillRect(g, 72 - bfOff, groundY - 2, 3, 3, 'W');
  }

  // Huge cubic Bear Head Block + square rounded ears + pale rectangular muzzle!
  const hx = attack ? 68 : 67;
  const hy = (attack ? 12 : 16) + bob;
  // Twin blocky bear ears
  drawVoxelBox(g, hx + 1, hy - 5, 6, 6, ['u', 'U', '(', '('], { topH: 2, sideW: 2, sideOnLeft: true, botH: 0 });
  drawVoxelBox(g, hx + 13, hy - 5, 6, 6, ramp, { topH: 2, sideW: 2, sideOnLeft: true, botH: 0 });
  // Head cube
  drawVoxelBox(g, hx, hy, 22, 20, ramp, { topH: 3, sideW: 5, sideOnLeft: true, botH: 2, grain: true });

  // Pale rectangular muzzle & roaring jaws
  const mx = hx + 19;
  const my = hy + 6;
  if (attack) {
    drawVoxelBox(g, mx, my - 2, 13, 6, ['O', 'O', 'o', 'u'], { topH: 2, sideW: 2, botH: 0 });
    fillRect(g, mx + 9, my - 2, 4, 4, 'K');
    fillRect(g, mx - 1, my + 4, 12, 7, 'x');
    fillRect(g, mx + 2, my + 4, 3, 3, 'W');
    fillRect(g, mx + 8, my + 4, 3, 3, 'W');
    fillRect(g, mx + 3, my + 9, 3, 2, 'W');
    fillRect(g, mx + 8, my + 9, 3, 2, 'W');
    drawVoxelBox(g, mx - 1, my + 10, 12, 4, ['O', 'o', 'U', '('], { topH: 1, sideW: 2, botH: 1 });
  } else {
    drawVoxelBox(g, mx, my + 1, 12, 10, ['O', 'O', 'o', 'u'], { topH: 2, sideW: 2, botH: 2 });
    fillRect(g, mx + 8, my + 1, 4, 4, 'K');
    fillRect(g, mx + 2, my + 8, 8, 1, '(');
  }

  // Fierce glowing amber voxel eyes + dark heavy brow
  fillRect(g, hx + 12, hy + 4, 7, 2, '(');
  fillRect(g, hx + 14, hy + 6, 4, 3, 'Z');
  fillRect(g, hx + 15, hy + 6, 2, 1, '*');

  return makeSpriteFromGrid(g);
}

export function bearFrames() {
  return {
    bearWalk0: makeBearPose('walk', 0),
    bearWalk1: makeBearPose('walk', 1),
    bearWalk2: makeBearPose('walk', 2),
    bearWalk3: makeBearPose('walk', 3),
    bearAttack: makeBearPose('attack', 0),
  };
}
