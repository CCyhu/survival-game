// Deterministic screenshot scene staging for ?shot=start|play|night|end&seed= tuned for the 2x zoomed crisp camera.
// Zero Math.random() or Date calls: every particle, tree, grass tuft and cloud uses seeded rng & fixed world.time.
import { CONFIG, DAY_GOALS } from './config.js';
import {
  spawnParticles,
  spawnGatherChips,
  spawnHitBurst,
  spawnParryBurst,
  spawnPickupPopup,
  spawnFloater,
  spawnSwingArc,
} from './effects.js';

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

function resetStage(world) {
  world.fires.length = 0;
  world.walls.length = 0;
  world.traps.length = 0;
  world.shelters.length = 0;
  for (const w of world.wolves) w.active = false;
  world.bear.active = false;
  for (const pr of world.projectiles) pr.active = false;
  for (const pt of world.particles) pt.active = false;
  for (const r of world.rings) r.active = false;
  for (const sl of world.slashes) sl.active = false;
  for (const fl of world.floaters) fl.active = false;
  for (const pk of world.pickups) pk.active = false;
  world.banner.t = 0;
  world.lightningT = 0;
  world.fogBoost = 0;
  world.transitionT = 0;
  world.parryCombo = 0;
  world.parryComboT = 0;
  world.time = 3.4;
}

export function applyShot(scene, world) {
  const p = world.player;
  resetStage(world);

  // Camera window for all staged scenes: x = 880 .. 1520 (640 world units = 1280 screen px at zoom 2).
  const camX = 880;

  if (scene === 'start') {
    // COVER SHOT: Dramatic twilight dusk (purple-crimson-gold sunset, crescent moon & stars, blazing campfire glow,
    // Tier-2 Stone Wall, Shelter with glowing lantern, hero with Axe II/Spear, Timber + snarling Alpha wolves).
    world.state = 'title';
    world.day = 1;
    world.dayTime = CONFIG.daySeconds + 5.6; // peak twilight dusk transitioning toward starlit night
    world.phase = 'dusk';
    world.weather = 'clear';
    stockUp(world, { wood: 12, stone: 6, berries: 5, meat: 2, torch: 1, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 914, 0],
      ['bush', 960, 0],
      ['rock', 1006, 0],
      ['mushroom', 1300, 0],
      ['herb', 1326, 0],
      ['oak', 1348, 0],
    ]);
    world.traps.push({ x: 1048, armed: true });
    world.walls.push({ x: 1098, hp: 7, maxHp: 7, tier: 2 }); // Tier-2 Stone Wall showcased on cover!
    world.shelters.push({ x: 1184 });
    world.fires.push({ x: 1258, fuel: 86, maxFuel: CONFIG.fireMaxFuel });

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

    const w0 = world.wolves[0];
    w0.active = true; w0.kind = 'timber'; w0.x = 1392; w0.hp = w0.maxHp = 2;
    w0.state = 'pace'; w0.facing = -1; w0.walkPhase = 0.2;
    const w1 = world.wolves[1];
    w1.active = true; w1.kind = 'alpha'; w1.x = 1470; w1.hp = w1.maxHp = 6;
    w1.state = 'telegraph'; w1.facing = -1; w1.walkPhase = 1.2;

    // Warm rising golden embers & soft smoke wisps from the cover campfire.
    spawnParticles(world, 1258, CONFIG.groundY - 22, '#ffd845', 10, 42, 2, -20, 'add');
    spawnParticles(world, 1254, CONFIG.groundY - 36, 'rgba(190, 192, 212, 0.34)', 4, 18, 4, -8, 'normal');
    return camX;
  }

  if (scene === 'play') {
    // DAYTIME ACTION: Bright sunlit autumn morning with golden sunbeams, wood-chopping chips & falling oak leaves,
    // "+2 WOOD" eased pickup badge, campfire fuel bar, daily objective pill, and approaching Timber + Prowler wolves.
    world.state = 'playing';
    world.started = true;
    world.day = 2;
    world.dayTime = 16;
    world.phase = 'day';
    world.weather = 'clear';
    world.goal = { ...DAY_GOALS[1], progress: 0, done: false };
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 2, torch: 1, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 912, 1],
      ['rock', 948, 1],
      ['herb', 1068, 0],
      ['bush', 1142, 0],
      ['oak', 1280, 0],
      ['mushroom', 1340, 0],
      ['oak', 1492, 2],
    ]);
    world.walls.push({ x: 992, hp: 3, maxHp: 3, tier: 1 });
    world.traps.push({ x: 1038, armed: true });
    world.shelters.push({ x: 1106 });
    world.fires.push({ x: 1184, fuel: 64, maxFuel: CONFIG.fireMaxFuel });

    p.x = 1244;
    p.facing = 1;
    p.hp = 96;
    p.hunger = 86;
    p.warmth = 95;
    p.axe2 = false;
    p.spears = 0;
    p.torchLeft = 0;
    p.gatherNode = world.nodes[4]; // oak at 1280
    p.gatherT = 0.60;
    p.swingT = 0.10;
    world.score = 240;

    spawnSwingArc(world, p.x, CONFIG.groundY - 34, 1, false, false);
    spawnGatherChips(world, 1274, CONFIG.groundY - 28, 'oak', '#c08a50');
    spawnPickupPopup(world, 1280, CONFIG.groundY - 56, 'wood', 2, 'WOOD');
    world.pickups[0].t = 0.24;
    world.uiFx.slotBump.wood = 0.72;

    const w0 = world.wolves[0];
    w0.active = true; w0.kind = 'timber'; w0.x = 1408; w0.hp = w0.maxHp = 2;
    w0.state = 'telegraph'; w0.facing = -1; w0.walkPhase = 0.4;
    const w1 = world.wolves[1];
    w1.active = true; w1.kind = 'prowler'; w1.x = 1482; w1.hp = w1.maxHp = 1;
    w1.state = 'approach'; w1.facing = -1; w1.walkPhase = 1.4;
    return camX;
  }

  if (scene === 'night') {
    // PEAK DRAMA DAY 3 RAIN STORM NIGHT: Forked lightning, cratered moon, rain splashes & glowing puddles,
    // colossal roaring Bear smashing a Tier-2 Stone Wall, hero in parry shockwave burst + flying spear, all 3 wolf breeds!
    world.state = 'playing';
    world.started = true;
    world.day = 3;
    world.dayTime = CONFIG.daySeconds + CONFIG.duskSeconds + 11;
    world.phase = 'night';
    world.weather = 'rain';
    world.lightningT = 0.20;
    world.goal = { ...DAY_GOALS[2], progress: 2, done: false };
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 3, torch: 2, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 900, 2],
      ['rock', 1074, 2],
      ['bush', 1272, 0],
      ['mushroom', 1358, 0],
      ['oak', 1502, 1],
    ]);
    world.traps.push({ x: 1000, armed: true });
    world.walls.push({ x: 1044, hp: 5, maxHp: 7, tier: 2 }); // Tier-2 Stone Wall holding off the Bear!
    world.shelters.push({ x: 1146 });
    world.fires.push({ x: 1228, fuel: 74, maxFuel: CONFIG.fireMaxFuel });

    p.x = 1166;
    p.facing = 1;
    p.hp = 82;
    p.hunger = 88;
    p.warmth = 76;
    p.torchLeft = 14;
    p.spears = 1;
    p.axe2 = true;
    p.swingT = 0.11;
    world.score = 540;
    world.parryCombo = 2;
    world.parryComboT = 10;
    world.wave.index = 1;
    world.wave.total = 2;

    const b = world.bear;
    b.active = true;
    b.x = 946;
    b.hp = 9;
    b.maxHp = 12;
    b.state = 'lunge';
    b.facing = 1;
    b.walkPhase = 0;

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

    const pr = world.projectiles[0];
    pr.active = true; pr.x = 1272; pr.y = CONFIG.groundY - 28; pr.vx = 520; pr.dmg = 2; pr.life = 0.3;
    spawnSwingArc(world, p.x, CONFIG.groundY - 34, 1, false, true);
    spawnParryBurst(world, 1310, CONFIG.groundY - 26, 1);
    world.rings[0].r1 = 42;
    world.rings[0].width = 2;
    world.rings[0].t = 0.13;
    world.rings[1].r1 = 26;
    world.rings[1].t = 0.10;
    spawnFloater(world, 1318, CONFIG.groundY - 62, '-3', '#ff5a4e', 30);
    world.banner = { title: 'DAY 3 — RAIN NIGHT', sub: 'Lightning storm · Wolves & Bear approaching!', t: 4 };
    return camX;
  }

  if (scene === 'end') {
    // MISTY PRE-DAWN AFTERMATH (distinct clear foggy twilight, dying low-fuel campfire, battered Stone Wall,
    // dramatic kneeling fallen hero + dropped Axe II, looming Bear + stalking Alpha Wolf, crisp 6-stat Game Over card!).
    world.state = 'over';
    world.started = true;
    world.day = 4;
    world.dayTime = CONFIG.daySeconds + CONFIG.duskSeconds + 26.8;
    world.phase = 'night';
    world.weather = 'clear';
    world.fogBoost = 0.34;
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 2, torch: 1, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 908, 0],
      ['rock', 1296, 1],
      ['bush', 1352, 0],
      ['oak', 1478, 2],
    ]);
    world.traps.push({ x: 1030, armed: true });
    world.walls.push({ x: 1086, hp: 2, maxHp: 7, tier: 2 });
    world.shelters.push({ x: 1172 });
    world.fires.push({ x: 1246, fuel: 14, maxFuel: CONFIG.fireMaxFuel });

    p.x = 1176;
    p.facing = -1;
    p.hp = 0;
    p.hunger = 64;
    p.warmth = 36;
    p.spears = 1;
    p.axe2 = true;
    world.score = 815;
    world.gathered = 48;
    world.repelled = 9;
    world.bearsRepelled = 1;
    world.parries = 4;
    world.crafted = 11;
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

    spawnParticles(world, 1246, CONFIG.groundY - 14, '#ff7a1a', 7, 28, 2, -16, 'add');
    spawnParticles(world, 1244, CONFIG.groundY - 26, 'rgba(182, 192, 214, 0.42)', 5, 16, 4, -8, 'normal');
    return camX;
  }

  return null;
}

export function shotFromUrl() {
  const m = /[?&]shot=(start|play|night|end)/.exec(window.location.search);
  const s = /[?&]seed=(\d+)/.exec(window.location.search);
  return { shot: m ? m[1] : null, seed: s ? parseInt(s[1], 10) : 1 };
}
