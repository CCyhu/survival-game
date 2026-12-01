// Deterministic screenshot scene staging for ?shot=start|play|night|end&seed= tuned for the 2x zoomed camera.
// Every staged shot displays all six survival elements at once: hero in day/night world, needs HUD,
// 7-slot inventory with gathered items, built structures, gatherable nodes, and on-screen threats.
import { CONFIG } from './config.js';
import { spawnParticles, spawnHitBurst, spawnPickupPopup, spawnFloater, spawnSwingArc } from './effects.js';

function stockUp(world, amounts = {}) {
  world.inv.wood = amounts.wood ?? 14;
  world.inv.stone = amounts.stone ?? 8;
  world.inv.berries = amounts.berries ?? 6;
  world.inv.meat = amounts.meat ?? 2;
  world.inv.torch = amounts.torch ?? 1;
  world.inv.mushroom = amounts.mushroom ?? 3;
  world.inv.herb = amounts.herb ?? 2;
}

// Curate foreground gather nodes inside the 640-world-unit viewport [camX..camX+640]
// so natural resources frame the camp clearly without blocking characters.
function arrangeClearingNodes(world, layout) {
  // Push existing nodes out of the staged viewport first.
  for (const n of world.nodes) {
    if (n.x > 840 && n.x < 1560) n.hp = 0;
  }
  for (let i = 0; i < layout.length && i < world.nodes.length; i++) {
    const [kind, x, variant = 0] = layout[i];
    const n = world.nodes[i];
    n.kind = kind;
    n.x = x;
    n.hp = n.maxHp = kind === 'rock' ? 3 : 2;
    n.variant = variant;
    n.shakeT = 0;
  }
}

export function applyShot(scene, world) {
  const p = world.player;
  world.fires.length = 0;
  world.walls.length = 0;
  world.traps.length = 0;
  world.shelters.length = 0;
  for (const w of world.wolves) w.active = false;
  world.bear.active = false;
  for (const pr of world.projectiles) pr.active = false;
  world.banner.t = 0;
  world.lightningT = 0;
  world.time = 3.4;

  // Camera window for all staged scenes: x = 880 .. 1520 (640 world units = 1280 screen px at zoom 2).
  const camX = 880;

  if (scene === 'start') {
    // Cover shot: golden sunset dusk, compact upper-left title card leaves camp, hero, fire & threats unobstructed.
    world.state = 'title';
    world.day = 1;
    world.dayTime = CONFIG.daySeconds + 3.2; // vibrant sunset dusk
    world.phase = 'dusk';
    world.weather = 'clear';
    stockUp(world, { wood: 12, stone: 6, berries: 5, meat: 2, torch: 1, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 915, 0],
      ['bush', 962, 0],
      ['rock', 1008, 0],
      ['mushroom', 1300, 0],
      ['herb', 1326, 0],
      ['oak', 1345, 0],
    ]);
    world.traps.push({ x: 1052, armed: true });
    world.walls.push({ x: 1100, hp: 3 });
    world.shelters.push({ x: 1185 });
    world.fires.push({ x: 1258 });

    p.x = 1200;
    p.facing = 1;
    p.hp = 92;
    p.hunger = 84;
    p.warmth = 94;
    p.axe2 = true;
    p.spears = 1;
    p.torchLeft = 0;
    p.swingT = 0;
    world.score = 215;

    // Two distinct wolf threats advancing from the right into the dusk firelight.
    const w0 = world.wolves[0];
    w0.active = true; w0.kind = 'timber'; w0.x = 1388; w0.hp = w0.maxHp = 2;
    w0.state = 'pace'; w0.facing = -1; w0.walkPhase = 0.2;
    const w1 = world.wolves[1];
    w1.active = true; w1.kind = 'alpha'; w1.x = 1468; w1.hp = w1.maxHp = 6;
    w1.state = 'telegraph'; w1.facing = -1; w1.walkPhase = 1.2;

    // Warm rising fire embers.
    spawnParticles(world, 1258, CONFIG.groundY - 22, '#ffd23e', 8, 40, 2, -20);
    return camX;
  }

  if (scene === 'play') {
    // Active daytime gathering & camp defense: crisp autumn sun, axe swing, "+2 WOOD" popup & approaching wolf threats.
    world.state = 'playing';
    world.started = true;
    world.day = 1;
    world.dayTime = 18;
    world.phase = 'day';
    world.weather = 'clear';
    stockUp(world);
    arrangeClearingNodes(world, [
      ['pine', 912, 1],
      ['rock', 948, 0],
      ['herb', 1068, 0],
      ['bush', 1142, 0],
      ['oak', 1286, 0],
      ['mushroom', 1340, 0],
      ['oak', 1492, 2],
    ]);
    world.walls.push({ x: 992, hp: 3 });
    world.traps.push({ x: 1038, armed: true });
    world.shelters.push({ x: 1106 });
    world.fires.push({ x: 1184 });

    p.x = 1244;
    p.facing = 1;
    p.hp = 96;
    p.hunger = 86;
    p.warmth = 95;
    p.axe2 = false;
    p.spears = 0;
    p.torchLeft = 0;
    p.gatherNode = world.nodes[4]; // oak at 1286
    p.gatherT = 0.58;
    p.swingT = 0.11; // crisp follow-through strike frame
    world.score = 164;

    // Active chop juice: slash arc, wood chips, flying "+2 WOOD" popup, bumped Wood slot.
    spawnSwingArc(world, p.x, CONFIG.groundY - 34, 1, false, false);
    spawnParticles(world, 1278, CONFIG.groundY - 28, '#c08a50', 14, 95, 3, 200);
    spawnPickupPopup(world, 1282, CONFIG.groundY - 56, 'wood', 2, 'WOOD');
    world.pickups[0].t = 0.24; // cleanly popped above the oak
    world.uiFx.slotBump.wood = 0.72;

    // On-screen threat: prowling timber wolf & dark prowler encroaching from the right.
    const w0 = world.wolves[0];
    w0.active = true; w0.kind = 'timber'; w0.x = 1408; w0.hp = w0.maxHp = 2;
    w0.state = 'telegraph'; w0.facing = -1; w0.walkPhase = 0.4;
    const w1 = world.wolves[1];
    w1.active = true; w1.kind = 'prowler'; w1.x = 1482; w1.hp = w1.maxHp = 1;
    w1.state = 'approach'; w1.facing = -1; w1.walkPhase = 1.4;
    return camX;
  }

  if (scene === 'night') {
    // Peak drama Day 3 Rain Night: moon, stars, lightning, rain splashes, darkness + glowing fire holes,
    // massive Bear on left, hero + camp center, all 3 wolf breeds on right + flying spear & parry "!".
    world.state = 'playing';
    world.started = true;
    world.day = 3;
    world.dayTime = CONFIG.daySeconds + CONFIG.duskSeconds + 11;
    world.phase = 'night';
    world.weather = 'rain';
    world.lightningT = 0.16; // subtle stormy lightning bolt in sky
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 3, torch: 2, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 902, 2],
      ['rock', 1068, 0],
      ['bush', 1272, 0],
      ['mushroom', 1358, 0],
      ['oak', 1502, 1],
    ]);
    world.traps.push({ x: 1002, armed: true });
    world.walls.push({ x: 1044, hp: 2 });
    world.shelters.push({ x: 1146 });
    world.fires.push({ x: 1228 });

    p.x = 1166;
    p.facing = 1;
    p.hp = 82;
    p.hunger = 88;
    p.warmth = 76;
    p.torchLeft = 14;
    p.spears = 1;
    p.axe2 = true;
    p.swingT = 0.12;
    world.score = 486;
    world.wave.index = 1;
    world.wave.total = 2;

    // Massive Day 3 Bear advancing from the left toward the palisade wall.
    const b = world.bear;
    b.active = true;
    b.x = 948;
    b.hp = 9;
    b.maxHp = 12;
    b.state = 'lunge'; // roaring clawed attack silhouette
    b.facing = 1;
    b.walkPhase = 0;

    // Three distinct wolf breeds cleanly spaced on the right: Timber (hit by spear!), silver-white Alpha ("!"), dark Prowler lunging.
    const specs = [
      ['timber', 1318, 1, 2, 'pace', 0.2],
      ['alpha', 1412, 4, 6, 'telegraph', 1.1],
      ['prowler', 1488, 1, 1, 'lunge', 0.4],
    ];
    for (let i = 0; i < specs.length; i++) {
      const [kind, x, hp, maxHp, st, wp] = specs[i];
      const w = world.wolves[i];
      w.active = true;
      w.kind = kind;
      w.x = x;
      w.hp = hp;
      w.maxHp = maxHp;
      w.state = st;
      w.facing = -1;
      w.walkPhase = wp;
      w.flashT = i === 0 ? 0.035 : 0;
    }

    // Flying spear striking the Timber wolf + crisp hit sparks & damage number (clear of Alpha's "!" badge!).
    const pr = world.projectiles[0];
    pr.active = true; pr.x = 1272; pr.y = CONFIG.groundY - 28; pr.vx = 520; pr.dmg = 2; pr.life = 0.3;
    spawnSwingArc(world, p.x, CONFIG.groundY - 34, 1, false, true);
    spawnHitBurst(world, 1314, CONFIG.groundY - 26, 1, '#fff8dc');
    spawnFloater(world, 1318, CONFIG.groundY - 62, '-3', '#ff5a4e', 30);
    world.banner = { title: 'DAY 3 — RAIN NIGHT', sub: 'Lightning storm · Wolves & Bear approaching!', t: 4 };
    return camX;
  }

  if (scene === 'end') {
    // Game Over: compact upper-center pixel panel with stormy battlefield, bear, wolf, structures & fallen hero visible below.
    world.state = 'over';
    world.started = true;
    world.day = 4;
    world.dayTime = CONFIG.daySeconds + CONFIG.duskSeconds + 9;
    world.phase = 'night';
    world.weather = 'rain';
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 2, torch: 1, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 908, 0],
      ['rock', 1295, 0],
      ['bush', 1352, 0],
      ['oak', 1478, 2],
    ]);
    world.traps.push({ x: 1030, armed: true });
    world.walls.push({ x: 1085, hp: 1 });
    world.shelters.push({ x: 1172 });
    world.fires.push({ x: 1246 });

    p.x = 1192;
    p.facing = -1;
    p.hp = 0;
    p.hunger = 64;
    p.warmth = 42;
    p.spears = 1;
    p.axe2 = true;
    world.score = 815;
    world.gathered = 48;
    world.repelled = 9;
    world.bearsRepelled = 1;
    world.cause = 'Taken by the bear';
    world.wave.index = 1;
    world.wave.total = 1;

    const b = world.bear;
    b.active = true;
    b.x = 978;
    b.hp = 7;
    b.maxHp = 12;
    b.state = 'lunge';
    b.facing = 1;

    const w0 = world.wolves[0];
    w0.active = true; w0.kind = 'alpha'; w0.x = 1412; w0.hp = 5; w0.maxHp = 6;
    w0.state = 'pace'; w0.facing = -1; w0.walkPhase = 0.2;
    return camX;
  }

  return null;
}

export function shotFromUrl() {
  const m = /[?&]shot=(start|play|night|end)/.exec(window.location.search);
  const s = /[?&]seed=(\d+)/.exec(window.location.search);
  return { shot: m ? m[1] : null, seed: s ? parseInt(s[1], 10) : 1 };
}
