// Deterministic screenshot scene staging for ?shot=start|play|night|end.
// Every staged shot displays all six survival elements at once: hero in a
// day/night world, needs HUD, 7-slot inventory with gathered items, built
// structures, gatherable nodes, and on-screen threats.
// Camera window for all staged scenes: x = 880 .. 1520 (640 world units).
import { CONFIG } from './config.js';

function stockUp(world, amounts = {}) {
  world.inv.wood = amounts.wood ?? 14;
  world.inv.stone = amounts.stone ?? 8;
  world.inv.berries = amounts.berries ?? 6;
  world.inv.meat = amounts.meat ?? 2;
  world.inv.torch = amounts.torch ?? 1;
  world.inv.mushroom = amounts.mushroom ?? 3;
  world.inv.herb = amounts.herb ?? 2;
}

// Curate foreground gather nodes inside the staged viewport [880..1520].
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

function stageWolf(world, kind, x, state) {
  for (const w of world.wolves) {
    if (w.active) continue;
    w.active = true;
    w.kind = kind;
    w.x = x;
    w.vx = 0;
    w.hp = kind === 'alpha' ? 6 : kind === 'prowler' ? 1 : 2;
    w.maxHp = w.hp;
    w.state = state;
    w.t = 1.5;
    w.facing = -1;
    w.walkPhase = 0;
    w.flashT = 0;
    w.chewT = 0;
    w.fleeT = 0;
    return w;
  }
  return null;
}

// Staged shots freeze the world (shotFreeze), so updateWorld never spawns
// ambience: seed the rain and firefly pools directly, or the night scene
// would show a dry, empty sky despite "Rain Night".
function seedRain(world, count = 60) {
  let n = 0;
  for (const r of world.fx.rain) {
    if (n >= count) break;
    r.active = true;
    r.layer = n % 2;
    r.x = 880 + Math.random() * CONFIG.viewWidth;
    r.y = -10 + Math.random() * 370;
    r.vy = r.layer === 0 ? 260 : 380;
    n++;
  }
}

function seedFireflies(world, count = 14) {
  let n = 0;
  for (const f of world.fx.fireflies) {
    if (n >= count) break;
    f.active = true;
    f.x = 880 + 60 + Math.random() * (CONFIG.viewWidth - 120);
    f.y = 120 + Math.random() * 140;
    f.phase = Math.random() * Math.PI * 2;
    f.speed = 0.6 + Math.random() * 0.8;
    n++;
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
  for (const pr of world.fx.spears) pr.active = false;
  world.banner.t = 0;
  world.lightningT = 0;
  world.time = 3.4;

  if (scene === 'start') {
    // Cover shot: golden sunset dusk, compact upper-left title card leaves
    // the camp, hero, fire and threats unobstructed.
    world.state = 'title';
    world.day = 1;
    world.dayTime = CONFIG.dayEnd + 3.2;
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
    world.fires.push({ x: 1258, seed: 1 });
    p.x = 1200;
    p.facing = 1;
    p.hp = 92;
    p.hunger = 84;
    p.warmth = 94;
    p.axe2 = true;
    p.spears = 1;
    p.torchLeft = 0;
    p.swingT = 0;
    stageWolf(world, 'timber', 1420, 'approach');
    stageWolf(world, 'prowler', 1490, 'pace');
    world.banner.title = 'Day 1 — Clear Dawn';
    world.banner.sub = 'Forecast: Clear skies · 3 wolves tonight';
    world.banner.t = 0;
  } else if (scene === 'play') {
    // Day scene: hero mid-swing at a tree, camp built, a wolf telegraphing.
    world.state = 'playing';
    world.day = 1;
    world.dayTime = 3.4;
    world.phase = 'day';
    world.weather = 'clear';
    stockUp(world);
    arrangeClearingNodes(world, [
      ['oak', 915, 0],
      ['rock', 1008, 0],
      ['bush', 962, 0],
      ['pine', 1300, 0],
      ['mushroom', 1326, 0],
      ['herb', 1345, 0],
    ]);
    world.traps.push({ x: 1052, armed: true });
    world.walls.push({ x: 1100, hp: 3 });
    world.shelters.push({ x: 1185 });
    world.fires.push({ x: 1258, seed: 2 });
    p.x = 1200;
    p.facing = 1;
    p.hp = 100;
    p.hunger = 96;
    p.warmth = 100;
    p.axe2 = true;
    p.spears = 1;
    p.torchLeft = 0;
    p.swingT = 0.22;
    world.score = 164;
    p.gatherNode = world.nodes[0];
    p.gatherT = 0.5;
    p.gatherNeedT = 0.9;
    stageWolf(world, 'timber', 1400, 'telegraph');
    stageWolf(world, 'prowler', 1500, 'approach');
    world.banner.title = 'Day 1 — Clear Dawn';
    world.banner.sub = 'Forecast: Clear skies · 3 wolves tonight';
    world.banner.t = 4;
  } else if (scene === 'night') {
    // Night scene: rain, lightning, bear with HP bar, alpha telegraphing.
    world.state = 'playing';
    world.day = 3;
    world.dayTime = 70;
    world.phase = 'night';
    world.weather = 'rain';
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 2, torch: 0, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 915, 0],
      ['oak', 1008, 0],
      ['rock', 962, 0],
      ['mushroom', 1300, 0],
      ['herb', 1326, 0],
      ['bush', 1345, 0],
    ]);
    world.walls.push({ x: 1100, hp: 3 });
    world.shelters.push({ x: 1185 });
    world.fires.push({ x: 1258, seed: 3 });
    p.x = 1200;
    p.facing = 1;
    p.hp = 82;
    p.hunger = 88;
    p.warmth = 76;
    p.axe2 = true;
    p.spears = 1;
    p.torchLeft = 14;
    p.swingT = 0;
    world.score = 486;
    seedRain(world, 70);
    seedFireflies(world, 14);
    world.bear.active = true;
    world.bear.x = 1350;
    world.bear.hp = 8;
    world.bear.maxHp = 12;
    world.bear.state = 'approach';
    world.bear.facing = -1;
    world.bear.swipeT = 0;
    stageWolf(world, 'alpha', 1450, 'telegraph');
    stageWolf(world, 'prowler', 1520, 'approach');
    world.wave = 1;
    world.waveTotal = 5;
    world.banner.title = 'Day 3 — Rain Night';
    world.banner.sub = 'Rain, lightning, and waves of wolves.';
    world.banner.t = 4;
  } else if (scene === 'end') {
    // End scene: taken by the bear on night 4, stats on the card.
    world.state = 'over';
    world.day = 4;
    world.dayTime = 70;
    world.phase = 'night';
    world.weather = 'rain';
    stockUp(world, { wood: 14, stone: 8, berries: 6, meat: 2, torch: 0, mushroom: 3, herb: 2 });
    arrangeClearingNodes(world, [
      ['pine', 915, 0],
      ['oak', 1008, 0],
      ['bush', 962, 0],
      ['mushroom', 1300, 0],
      ['herb', 1326, 0],
      ['rock', 1345, 0],
    ]);
    world.shelters.push({ x: 1185 });
    world.fires.push({ x: 1258, seed: 4 });
    p.x = 1200;
    p.facing = 1;
    p.hp = 0;
    p.hunger = 24;
    p.warmth = 43;
    p.axe2 = true;
    p.spears = 0;
    p.torchLeft = 0;
    world.cause = 'Mauled by a bear';
    world.score = 815;
    world.gathered = 48;
    world.repelled = 9;
    world.bearsRepelled = 0;
    seedRain(world, 60);
    world.bear.active = true;
    world.bear.x = 1300;
    world.bear.hp = 6;
    world.bear.maxHp = 12;
    world.bear.state = 'approach';
    world.bear.facing = -1;
    world.bear.swipeT = 0;
    stageWolf(world, 'timber', 1480, 'pace');
    world.banner.t = 0;
  }
  return 880;
}

// Read ?shot=start|play|night|end and ?seed=N from the URL.
export function shotFromUrl() {
  const m = /[?&]shot=(start|play|night|end)/.exec(window.location.search);
  const s = /[?&]seed=(\d+)/.exec(window.location.search);
  return { shot: m ? m[1] : null, seed: s ? parseInt(s[1], 10) : 1 };
}
