// ALL GAME SETTINGS LIVE HERE. To add a country, add an entry to COUNTRIES.
(function (root) {
const C = {};
// Sine, cosine and angle, worked out from plain + - * / so that every phone and browser gets exactly the same answer.
// Online matches depend on this: both players run the same battle and only swap orders.
const wave = (x, q) => { const k = Math.round(x * .6366197723675814), r = x - k * 1.5707963267341256 - k * 6.077100506506192e-11, z = r * r, n = ((k + q) % 4 + 4) % 4; const v = n % 2 ? 1 + z * (-.5 + z * (.0416666666666666 + z * (-.00138888888888741 + z * (2.48015872894767e-5 + z * (-2.75573143513907e-7 + z * 2.08757232129818e-9))))) : r + r * z * (-.166666666666666 + z * (.00833333333332249 + z * (-.000198412698298579 + z * (2.75573137070701e-6 + z * (-2.50507602534069e-8 + z * 1.58969099521155e-10))))); return n > 1 ? -v : v; };
const atan = x => { const s = x < 0; if (s) x = -x; let o = 0; if (x > 2.414213562373095) { o = 1.5707963267948966; x = -1 / x; } else if (x > .4142135623730951) { o = .7853981633974483; x = (x - 1) / (x + 1); } const z = x * x; let p = 0; for (let i = 25; i > 0; i -= 2) p = 1 / i - z * p; const v = o + x * p; return s ? -v : v; };
C.sin = x => wave(x, 0); C.cos = x => wave(x, 1);
C.atan2 = (y, x) => x > 0 ? atan(y / x) : x < 0 ? (y >= 0 ? atan(y / x) + Math.PI : atan(y / x) - Math.PI) : y > 0 ? Math.PI / 2 : y < 0 ? -Math.PI / 2 : 0;
C.N = 96;           // map is N x N tiles
C.TPS = 10;         // game clock: steps per second
C.POP = [0, 100, 130, 160]; C.POP_UP = 10;   // army limit in each age, and what each camp adds
C.RES = ['food', 'steel', 'oil', 'tech'];

// ratings are 1-5. The totals differ a little because some points are worth more in a real match; tuned from full matches. gather = speed multiplier per resource.
C.COUNTRIES = {
  usa: { name: 'USA', power: 3, armour: 3, speed: 3, economy: 4,
    gather: { tech: 1.25, steel: 0.96 }, unique: 'bomber', building: 'drones', superp: 'airstrike',
    superName: 'Air strike', blurb: 'Rich and high-tech. Win from the sky.' },
  russia: { name: 'Russia', power: 4, armour: 4, speed: 1, economy: 3,
    gather: { oil: 1.25, steel: 1.03, tech: 0.88 }, unique: 'siege', building: 'repair', superp: 'barrage',
    superName: 'Missile barrage', blurb: 'Slow, heavy and hard to stop.' },
  china: { name: 'China', power: 2, armour: 3, speed: 2, economy: 5,
    gather: { steel: 1.08, oil: 0.86 }, unique: 'hacker', building: 'mega', superp: 'emp',
    superName: 'EMP blast', blurb: 'Out-build everyone, then switch them off.' },
};
// what one rating point above or below 3 is worth
C.PER_POINT = { power: 0.06, armour: 0.06, speed: 0.06, economy: 0.05 };

// damage multiplier: weapon type -> target class
C.VS = {
  bullet: { inf: 1.0, veh: 0.3, air: 0.5, bld: 0.25 },
  rocket: { inf: 0.25, veh: 2.5, air: 1.0, bld: 0.9 },
  shell:  { inf: 1.1, veh: 1.0, air: 0, bld: 0.8 },
  siege:  { inf: 1.0, veh: 0.7, air: 0, bld: 1.9 },
  flak:   { inf: 0.35, veh: 0.2, air: 2.2, bld: 0.1 },
  at:     { inf: 0.35, veh: 1.8, air: 0, bld: 0.3 },
  bomb:   { inf: 1.1, veh: 1.1, air: 0, bld: 1.3 },
  grenade: { inf: 1.0, veh: 0.45, air: 0, bld: 1.3 },
  smg:    { inf: 0.8, veh: 0.8, air: 0.3, bld: 0.4 },
  snipe:  { inf: 1.0, veh: 0.1, air: 0, bld: 0.05 },
  flame:  { inf: 1.2, veh: 0.25, air: 0, bld: 0.9 },
  heavy:  { inf: 1.0, veh: 0.5, air: 0.5, bld: 0.3 },
  rail:   { inf: 0.55, veh: 2, air: 0, bld: 0.5 },
  air:    { inf: 0, veh: 0, air: 1.7, bld: 0 },
};

// speed = tiles/second, cd = seconds between shots, time = seconds to train
C.UNITS = {
  worker:  { name: 'Worker', cls: 'inf', hp: 45, speed: 2.5, r: .3, sight: 6, range: 0, dmg: 0, cd: 1, cost: { food: 50 }, time: 7, age: 1, from: 'hq', pop: 1, tip: 'Gathers and builds' },
  rifle:   { name: 'Rifleman', cls: 'inf', hp: 75, speed: 2.1, r: .34, sight: 8, range: 4.6, dmg: 9, cd: .7, wt: 'bullet', cost: { food: 55, steel: 15 }, time: 7, age: 1, from: 'barracks', pop: 1, tip: 'Beats rocket soldiers' },
  rocket:  { name: 'Rocket soldier', cls: 'inf', hp: 85, speed: 1.9, r: .34, sight: 8, range: 6.6, dmg: 42, cd: 2, wt: 'rocket', shot: 11, cost: { food: 60, steel: 35 }, time: 9, age: 1, from: 'barracks', pop: 1, tip: 'Beats tanks and aircraft' },
  scout:   { name: 'Scout car', cls: 'veh', hp: 130, speed: 4.2, r: .62, sight: 11, range: 4.8, dmg: 9, cd: .5, wt: 'bullet', cost: { steel: 80, oil: 20 }, time: 9, age: 1, from: 'factory', pop: 1, turret: 1, tip: 'Fast, sees far' },
  tank:    { name: 'Tank', cls: 'veh', hp: 340, speed: 2.3, r: .78, sight: 8, range: 5.6, dmg: 38, cd: 1.6, wt: 'shell', shot: 18, splash: .5, cost: { steel: 130, oil: 60 }, time: 15, age: 2, from: 'factory', pop: 2, turret: 1, tip: 'Beats infantry' },
  artillery: { name: 'Artillery', cls: 'veh', hp: 140, speed: 1.7, r: .8, sight: 8, range: 11, min: 3, dmg: 60, cd: 4, wt: 'siege', shot: 9, arc: 1, splash: 1.5, cost: { steel: 140, oil: 50, tech: 40 }, time: 18, age: 2, from: 'factory', pop: 2, tip: 'Long range, wrecks buildings' },
  aa:      { name: 'Anti-air', cls: 'veh', hp: 190, speed: 2.6, r: .78, sight: 10, range: 8.5, dmg: 16, cd: .5, wt: 'flak', cost: { steel: 90, oil: 30 }, time: 11, age: 2, from: 'factory', pop: 1, turret: 1, tip: 'Beats aircraft' },
  heli:    { name: 'Helicopter', cls: 'air', hp: 190, speed: 3.8, r: .9, sight: 9, range: 5, dmg: 17, cd: .8, wt: 'rocket', shot: 13, cost: { steel: 110, oil: 90, tech: 30 }, time: 16, age: 2, from: 'airfield', pop: 2, tip: 'Hunts tanks, flies anywhere' },
  jet:     { name: 'Jet', cls: 'air', hp: 210, speed: 7, r: .8, sight: 9, range: 2, dmg: 120, cd: 5, wt: 'bomb', splash: 1.4, jet: 1, cost: { steel: 120, oil: 130, tech: 70 }, time: 20, age: 3, from: 'airfield', pop: 2, tip: 'Fast bombing runs' },
  bomber:  { name: 'Stealth bomber', cls: 'air', hp: 260, speed: 6, r: .9, sight: 9, range: 2, dmg: 190, cd: 6, wt: 'bomb', splash: 2, jet: 1, stealth: 1, cost: { steel: 180, oil: 160, tech: 160 }, time: 28, age: 3, from: 'airfield', pop: 3, only: 'usa', tip: 'Unseen until it is close to defences' },
  siege:   { name: 'Siege tank', cls: 'veh', hp: 950, speed: 1.5, r: 1.12, sight: 8, range: 7, dmg: 105, cd: 2.4, wt: 'shell', shot: 18, splash: 1.3, cost: { steel: 320, oil: 220, tech: 60 }, time: 32, age: 3, from: 'factory', pop: 4, only: 'russia', turret: 1, tip: 'Giant. Crushes everything on the ground' },
  grenadier: { name: 'Grenadier', cls: 'inf', hp: 80, speed: 2, r: .34, sight: 8, range: 5.6, dmg: 30, cd: 2.2, wt: 'grenade', shot: 8, arc: 1, splash: 1.5, cost: { food: 65, steel: 30 }, time: 9, age: 1, from: 'barracks', pop: 1, tip: 'Lobs grenades into groups' },
  shield:  { name: 'Shield trooper', cls: 'inf', hp: 170, speed: 1.9, r: .38, sight: 7, range: 3.4, dmg: 10, cd: .7, wt: 'bullet', resist: .42, cost: { food: 70, steel: 45 }, time: 10, age: 1, from: 'barracks', pop: 1, tip: 'Soaks up bullets for the others' },
  sniper:  { name: 'Sniper', cls: 'inf', hp: 50, speed: 1.9, r: .34, sight: 11, range: 10, dmg: 80, cd: 3, wt: 'snipe', cost: { food: 80, tech: 40 }, time: 13, age: 2, from: 'barracks', pop: 1, tip: 'Picks off soldiers from far away' },
  flamer:  { name: 'Flame trooper', cls: 'inf', hp: 120, speed: 2.2, r: .36, sight: 7, range: 3.2, dmg: 13, cd: .3, wt: 'flame', shot: 14, splash: .8, cost: { food: 80, oil: 40 }, time: 11, age: 2, from: 'barracks', pop: 1, tip: 'Ignores cover and burns down forest' },
  engineer: { name: 'Engineer', cls: 'inf', hp: 70, speed: 2.1, r: .34, sight: 8, range: 0, heal: 16, heals: 'veh', dmg: 0, cd: 1, cost: { food: 90, steel: 40 }, time: 13, age: 2, from: 'barracks', pop: 1, tip: 'Fixes vehicles, lays mines, captures buildings' },
  caller:  { name: 'Strike caller', cls: 'inf', hp: 65, speed: 2.1, r: .34, sight: 13, range: 10, min: 3, dmg: 150, cd: 15, wt: 'siege', shot: 7, arc: 1, splash: 1.8, cost: { food: 90, tech: 90 }, time: 16, age: 2, from: 'barracks', pop: 1, only: 'usa', tip: 'Marks a spot, then a missile drops on it' },
  gunner:  { name: 'Heavy gunner', cls: 'inf', hp: 150, speed: 1.6, r: .4, sight: 8, range: 6, dmg: 8, cd: .25, wt: 'heavy', slows: 1, cost: { food: 90, steel: 60 }, time: 12, age: 2, from: 'barracks', pop: 1, only: 'russia', tip: 'Pins enemies down so they move slowly' },
  jump:    { name: 'Jump trooper', cls: 'inf', hp: 140, speed: 3.8, r: .36, sight: 9, range: 4.6, dmg: 11, cd: .45, wt: 'smg', jump: 1, evade: .4, cost: { food: 90, oil: 45, tech: 30 }, time: 12, age: 3, from: 'barracks', pop: 1, tip: 'Leaps over rivers and rocks' },
  rail:    { name: 'Railgunner', cls: 'inf', hp: 75, speed: 1.8, r: .34, sight: 10, range: 9, dmg: 120, cd: 3.4, wt: 'rail', cost: { food: 90, tech: 100 }, time: 15, age: 3, from: 'barracks', pop: 1, tip: 'One shot goes through a whole line' },
  exo:     { name: 'Exo-suit', cls: 'veh', hp: 460, speed: 1.9, r: .6, sight: 8, range: 5.2, dmg: 9, cd: .2, wt: 'heavy', cost: { steel: 170, oil: 60, tech: 60 }, time: 18, age: 3, from: 'barracks', pop: 2, tip: 'Walking heavy gun. Shreds soldiers' },
  hound:   { name: 'Robot hound', cls: 'veh', hp: 160, speed: 4, r: .5, sight: 9, range: 3.8, dmg: 9, cd: .35, wt: 'smg', turret: 1, cost: { steel: 80, tech: 25 }, time: 10, age: 2, from: 'factory', pop: 1, tip: 'Fast four-legged robot. Runs down snipers and big guns' },
  strider: { name: 'Strider robot', cls: 'veh', hp: 620, speed: 1.75, r: .8, sight: 8, range: 6.2, dmg: 58, cd: 1.9, wt: 'shell', shot: 19, splash: .8, stomp: 14, turret: 1, max: 4, cost: { steel: 220, oil: 110, tech: 70 }, time: 24, age: 2, from: 'factory', pop: 3, tip: 'Big walking robot. Tramples soldiers. Four at most' },
  titan:   { name: 'Titan', cls: 'veh', hp: 1500, speed: 1.35, r: 1.15, sight: 9, range: 7.5, dmg: 125, cd: 2.5, wt: 'shell', shot: 20, splash: 1.4, stomp: 30, turret: 1, max: 2, cost: { steel: 420, oil: 260, tech: 180 }, time: 45, age: 3, from: 'factory', pop: 6, tip: 'Giant walking robot. Tramples soldiers. Two at most' },
  fighter: { name: 'Fighter', cls: 'air', hp: 200, speed: 7.2, r: .8, sight: 10, range: 5, dmg: 60, cd: 1.6, wt: 'air', shot: 18, jet: 1, cost: { steel: 90, oil: 80 }, time: 14, age: 2, from: 'airfield', pop: 1, tip: 'Rules the sky. Cannot hit the ground' },
  medic:   { name: 'Medic', cls: 'inf', hp: 70, speed: 2.2, r: .34, sight: 7, range: 0, heal: 8, dmg: 0, cd: 1, cost: { food: 80, tech: 15 }, time: 10, age: 1, from: 'barracks', pop: 1, tip: 'Heals soldiers and workers nearby' },
  hacker:  { name: 'Hacker', cls: 'inf', hp: 75, speed: 2.1, r: .34, sight: 9, range: 7.5, dmg: 45, cd: 4.4, wt: 'hack', cost: { food: 80, tech: 70 }, time: 12, age: 2, from: 'barracks', pop: 1, only: 'china', tip: 'Freezes vehicles for 5 seconds. Bring friends to finish them' },
  drone:   { name: 'Drone', cls: 'air', hp: 60, speed: 4.6, r: .35, sight: 9, range: 4, dmg: 9, cd: .7, wt: 'bullet', cost: {}, time: 15, age: 2, from: 'none', pop: 0, only: 'usa', tip: 'Free from Drone Command' },
};

// size = tiles, power: + makes, - uses, time = seconds for one worker
C.BLDS = {
  hq:       { name: 'Headquarters', size: 4, hp: 3600, power: 15, sight: 12, cost: { steel: 9999 }, time: 99, age: 1, tip: 'Lose it and you lose' },
  power:    { name: 'Power plant', size: 2, hp: 500, power: 40, sight: 6, cost: { steel: 100 }, time: 10, age: 1, tip: 'Without power everything slows' },
  depot:    { name: 'Depot', size: 2, hp: 600, power: 0, sight: 7, cost: { steel: 80 }, time: 9, age: 1, tip: 'Drop-off point. Build near resources' },
  camp:     { name: 'Camp', size: 2, hp: 650, power: 0, sight: 6, cost: { steel: 90, food: 60 }, time: 10, age: 1, needs: 'barracks', max: 4, tip: 'Room for 10 more in your army. Lose it and you lose the room' },
  barracks: { name: 'Barracks', size: 3, hp: 900, power: -10, sight: 7, cost: { steel: 130 }, time: 14, age: 1, needs: 'power', tip: 'Trains soldiers' },
  factory:  { name: 'Factory', size: 3, hp: 1200, power: -20, sight: 7, cost: { steel: 220, food: 60 }, time: 20, age: 1, needs: 'barracks', tip: 'Builds vehicles' },
  turret:   { name: 'Turret', size: 1, hp: 550, power: -5, sight: 9, range: 7.5, dmg: 24, cd: .9, wt: 'turret', cost: { steel: 120, oil: 20 }, time: 11, age: 1, needs: 'barracks', tip: 'Shoots ground and air' },
  wall:     { name: 'Wall', size: 1, hp: 450, power: 0, sight: 1, cost: { steel: 10 }, time: 2, age: 1, needs: 'barracks', tip: 'Your own units can pass through' },
  // --- defences. line = drawn as a line; dmg = it shoots
  sand:     { name: 'Sandbags', size: 1, hp: 220, power: 0, sight: 1, line: 1, cost: { steel: 8 }, time: 1.5, age: 1, needs: 'barracks', tip: 'Your soldiers standing on them take half damage' },
  wire:     { name: 'Barbed wire', size: 1, hp: 130, power: 0, sight: 1, line: 1, cost: { steel: 6 }, time: 1.2, age: 1, needs: 'barracks', tip: 'Slows and cuts enemy soldiers. Vehicles crush it' },
  trap:     { name: 'Tank traps', size: 1, hp: 420, power: 0, sight: 1, line: 1, cost: { steel: 14 }, time: 2, age: 1, needs: 'barracks', tip: 'Blocks enemy vehicles. Soldiers walk through' },
  minef:    { name: 'Minefield', size: 2, hp: 100, power: 0, sight: 1, mines: 4, cost: { steel: 80 }, time: 8, age: 1, needs: 'barracks', tip: 'Four hidden mines. Blows up enemy vehicles' },
  bunker:   { name: 'Bunker', size: 2, hp: 1500, power: 0, sight: 9, holds: 4, cost: { steel: 150 }, time: 14, age: 1, needs: 'barracks', tip: 'Four soldiers fire from inside, safe from harm' },
  tower:    { name: 'Watchtower', size: 1, hp: 380, power: 0, sight: 17, gun: { range: 7, dmg: 6, cd: .4, wt: 'heavy' }, cost: { steel: 70 }, time: 9, age: 1, needs: 'barracks', tip: 'Sees far. Spots mines and stealth bombers. It gets a machine gun at level 2' },
  mg:       { name: 'Machine gun nest', size: 1, hp: 520, power: 0, sight: 9, range: 7.2, dmg: 8, cd: .22, wt: 'heavy', slows: 1, cost: { steel: 110 }, time: 10, age: 1, needs: 'barracks', tip: 'Shreds and slows soldiers. Needs no power' },
  atgun:    { name: 'Anti-tank gun', size: 1, hp: 560, power: 0, sight: 9, range: 9, dmg: 80, cd: 2, wt: 'at', shot: 22, cost: { steel: 150, oil: 30 }, time: 13, age: 2, needs: 'factory', tip: 'Punches through tanks. Needs no power' },
  sam:      { name: 'Missile battery', size: 1, hp: 520, power: -8, sight: 12, range: 11.5, dmg: 60, cd: 1.3, wt: 'air', shot: 16, cost: { steel: 140, oil: 40, tech: 20 }, time: 13, age: 2, needs: 'factory', tip: 'Shoots down aircraft from far away' },
  railt:    { name: 'Rail tower', size: 1, hp: 800, power: -20, sight: 11, range: 10.5, dmg: 135, cd: 2.6, wt: 'rail', cost: { steel: 240, tech: 120 }, time: 18, age: 3, needs: 'lab', tip: 'One shot goes through a whole line' },
  dome:     { name: 'Shield generator', size: 2, hp: 700, power: -30, sight: 7, cost: { steel: 260, oil: 120, tech: 160 }, time: 24, age: 3, needs: 'lab', max: 2, tip: 'Buildings nearby take 40% less damage' },
  kit:      { name: 'Ready-made fort', size: 2, hp: 1, power: 0, sight: 1, kit: 1, cost: { steel: 345 }, time: 1, age: 1, needs: 'barracks', tip: 'Bunker, machine gun, sandbags and wire in one go' },
  lab:      { name: 'Lab', size: 3, hp: 800, power: -15, sight: 7, cost: { steel: 180, oil: 80 }, time: 20, age: 2, needs: 'barracks', tip: 'Upgrades, and the Future age' },
  airfield: { name: 'Airfield', size: 3, hp: 900, power: -20, sight: 8, cost: { steel: 220, oil: 80 }, time: 20, age: 2, needs: 'factory', tip: 'Builds aircraft' },
  drones:   { name: 'Drone Command', size: 3, hp: 800, power: -20, sight: 14, cost: { steel: 200, tech: 120 }, time: 22, age: 2, needs: 'factory', only: 'usa', max: 1, tip: 'Keeps 4 free drones in the air' },
  repair:   { name: 'Repair Works', size: 3, hp: 1100, power: -15, sight: 7, cost: { steel: 200, oil: 80 }, time: 22, age: 2, needs: 'factory', only: 'russia', max: 2, tip: 'Fixes vehicles and buildings nearby' },
  mega:     { name: 'Mega Factory', size: 4, hp: 1600, power: -30, sight: 7, cost: { steel: 380, oil: 100 }, time: 30, age: 2, needs: 'factory', only: 'china', max: 2, tip: 'Builds two vehicles at once' },
  silo:     { name: 'Super weapon', size: 3, hp: 1100, power: -40, sight: 7, cost: { steel: 500, oil: 400, tech: 400 }, time: 40, age: 3, needs: 'lab', max: 1, tip: 'Charges for 3 minutes. Everyone sees the timer' },
};
C.VS.turret = { inf: 1, veh: .9, air: 1.1, bld: .5 };
C.DEFENCE = [['Slow them down', ['wire', 'trap', 'sand', 'wall', 'minef']], ['Shoot them', ['turret', 'mg', 'atgun', 'sam', 'railt']], ['See, hold and protect', ['bunker', 'tower', 'dome', 'kit']]];
C.BUILD_ORDER = ['sand', 'wire', 'trap', 'minef', 'bunker', 'tower', 'mg', 'atgun', 'sam', 'railt', 'dome', 'power', 'depot', 'barracks', 'camp', 'factory', 'turret', 'wall', 'lab', 'airfield', 'drones', 'repair', 'mega', 'silo'];
C.TRAIN_ORDER = ['worker', 'rifle', 'rocket', 'grenadier', 'shield', 'medic', 'sniper', 'flamer', 'engineer', 'caller', 'gunner', 'hacker', 'jump', 'rail', 'exo', 'scout', 'tank', 'artillery', 'aa', 'hound', 'strider', 'siege', 'titan', 'heli', 'fighter', 'jet', 'bomber'];
// basic troops get better guns each age
C.AGE_GUN = { rifle: .15, rocket: .12, tank: .1, scout: .15 };
C.MINE = { cost: 25, max: 40, dmg: 210, r: 1.5 };
// shown on the cards. strong against / weak to
C.MATCH = {
  turret: [['rifle', 'scout'], ['artillery', 'jet', 'siege']], mg: [['rifle', 'grenadier', 'jump'], ['tank', 'artillery']], atgun: [['tank', 'exo', 'siege'], ['rifle', 'sniper', 'heli']], sam: [['heli', 'jet', 'bomber'], ['tank', 'artillery']], railt: [['tank', 'siege', 'exo'], ['artillery', 'jet']], bunker: [['rifle', 'grenadier'], ['artillery', 'flamer', 'jet']],
  worker: [[], ['rifle', 'scout', 'jet']], rifle: [['rocket', 'medic', 'jump'], ['tank', 'grenadier', 'exo']], rocket: [['tank', 'heli', 'exo'], ['rifle', 'sniper', 'flamer']], grenadier: [['rifle', 'shield'], ['sniper', 'tank', 'jet']], shield: [['rifle', 'turret'], ['flamer', 'grenadier', 'tank']], medic: [[], ['rifle', 'sniper']],
  sniper: [['rocket', 'rail', 'grenadier'], ['jump', 'scout', 'tank']], flamer: [['shield', 'rifle', 'rocket'], ['sniper', 'tank']], engineer: [['tank'], ['rifle', 'sniper']], caller: [['turret', 'barracks'], ['scout', 'rifle', 'heli']], gunner: [['rifle', 'jump'], ['sniper', 'tank', 'artillery']], hacker: [[], ['rifle', 'sniper']],
  jump: [['sniper', 'artillery', 'rail'], ['rifle', 'exo', 'tank']], rail: [['tank', 'siege', 'exo'], ['sniper', 'jump']], exo: [['rifle', 'grenadier', 'jump'], ['rocket', 'rail', 'tank']], scout: [['sniper', 'worker', 'caller'], ['tank', 'exo']], tank: [['rifle', 'scout', 'aa'], ['rocket', 'heli', 'rail']], artillery: [['turret', 'barracks'], ['jump', 'heli', 'jet']], aa: [['heli', 'fighter', 'jet'], ['tank', 'rocket']], siege: [['rifle', 'aa', 'turret'], ['rail', 'rocket', 'heli']],
  hound: [['sniper', 'caller', 'artillery'], ['tank', 'rocket', 'atgun']], titan: [['rifle', 'tank', 'exo'], ['jet', 'bomber', 'atgun']], strider: [['rifle', 'grenadier', 'scout'], ['rocket', 'heli', 'atgun']],
  heli: [['tank', 'artillery'], ['aa', 'fighter', 'rocket']], fighter: [['heli', 'jet', 'bomber'], ['aa', 'rocket']], jet: [['turret', 'tank', 'grenadier'], ['fighter', 'aa']], bomber: [['turret', 'factory'], ['fighter', 'aa']],
};
C.AGES = { 1: 'Industrial', 2: 'Modern', 3: 'Future' };
C.RESEARCH = {
  age2: { name: 'Modern age', at: 'hq', cost: { food: 350, steel: 250 }, time: 35, needs: 'barracks', tip: 'Unlocks Strider robots, tanks, aircraft and labs. Riflemen and tanks get stronger, and all your defences go up a level' },
  age3: { name: 'Future age', at: 'hq', cost: { food: 600, oil: 350, tech: 250 }, time: 50, needs: 'lab', tip: 'Unlocks the giant Titan robot, jets, your special unit and the superweapon. All your defences go up another level' },
  weapons: { name: 'Better weapons', at: 'lab', cost: { steel: 150, tech: 120 }, time: 35, max: 3, tip: 'Everything you own hits 10% harder each time' },
  armour:  { name: 'Better armour', at: 'lab', cost: { steel: 180, tech: 100 }, time: 35, max: 3, tip: 'Soldiers, vehicles and aircraft are 10% tougher each time' },
  gather:  { name: 'Better tools', at: 'depot', cost: { food: 150, steel: 120 }, time: 25, max: 3, tip: 'Workers gather 20% faster each time' },
  forts:   { name: 'Stronger defences', at: 'barracks', cost: { steel: 220, oil: 40 }, time: 30, max: 1, tip: 'All your defences go up one extra level right now. They also go up a level by themselves in every new age' },
  train:   { name: 'Faster training', at: 'barracks', cost: { food: 180, steel: 150 }, time: 30, max: 3, tip: 'Soldiers, vehicles and aircraft are ready 25% faster each time' },
};
C.START = { food: 350, steel: 350, oil: 100, tech: 50 };
C.CARRY = 10; C.GATHER_TIME = 6.5; C.SUPER_TIME = 180; C.PUSH = { small: 13, medium: 19, grow: .14 };  // minutes until the final push, then how much weaker buildings and guns get each minute
// strongholds: flags on the map worth holding. r = how close to stand, time = seconds to take one, give = what each earns every second
C.POST = { r: 4.2, time: 7, sight: 7, give: { food: .5, steel: .55, oil: .3, tech: .2 }, crumble: .003 };   // crumble: share of a headquarters lost each second of the final push to whoever holds more
C.RUSH = { cost: 1.5, speed: 2 };
C.TRADE = { give: 100, get: 60 };  // market: swap one resource for another
C.NODE = { food: 3500, steel: 5000, oil: 3000, tech: 2000 };
// fighting earns points; each rank adds damage and toughness, and the top rank heals itself
C.RANKS = { names: ['', 'Veteran', 'Elite', 'Hero'], points: [0, 2, 5, 10], bonus: .1, heal: .006 };
C.LEVELS = {
  easy:   { first: 8.5, hit: .65, workers: 11, think: 40, wave: 7, grow: 3, gap: 110, turrets: 1, idle: .5, maxQ: 1, cap: [4, 1.3] },
  medium: { first: 6, hit: .82, workers: 22, think: 20, wave: 11, grow: 5, gap: 60, turrets: 2, idle: .1, maxQ: 1, cap: [10, 3] },
  hard:   { first: 4, workers: 32, think: 10, wave: 14, grow: 7, gap: 25, turrets: 3, idle: 0, maxQ: 2 },
};
root.CFG = C;
if (typeof module !== 'undefined') module.exports = C;
})(typeof self !== 'undefined' ? self : globalThis);
