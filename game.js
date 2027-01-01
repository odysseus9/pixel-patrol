// Pixel Patrol rules. Sections: settings, font, sound, game rules, drawing, controls, main loop.
// The pictures are in art.js. Radio calls and portraits are in radio.js.
"use strict";

// ---------- Settings: change these numbers to change how the game feels ----------
const SETTINGS = {
  startSpeed: 155,       // how fast the road scrolls (pixels per second)
  topSpeed: 290,
  speedGain: 2.2,        // extra speed gained every second
  jumpPower: 360,
  gravity: 840,
  hull: 3,               // hits you can take
  gunDelay: 0.1,         // machine gun: seconds between rounds, each does 1 damage
  missileDelay: 1.5,     // missile: seconds to reload
  missileDamage: 9,
  safeTime: 1.6,         // seconds you can't be hurt after a hit
  scorpionHealth: 4, scorpionPoints: 50,
  giantHealth: 12, giantPoints: 150, giantsAppearAt: 500,
  chopperHealth: 20, chopperPoints: 200,
  firstChopper: 9,       // seconds before the first gunship
  chopperGap: [3.5, 6],  // shortest and longest quiet time between gunships
  burstRounds: 6,        // chain gun bullets per burst
  radioAt: 6,            // seconds before the first radio call
  firstDrop: 9,          // seconds before the first supply drop
  dropGap: [6, 9],       // shortest and longest time between drops
  cachePoints: 250, ramPoints: 25,
  maxMultiplier: 5,
  powerSeconds: { multiplier: 14, camo: 9, invincible: 7, drone: 20 },
};

const PLAYER_X = 60;
const ctx = document.getElementById("screen").getContext("2d");
const view = pen(ctx, W, H), box = view.box;
const rand = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, t) => a + (b - a) * t;

// 3x5 pixel font: five digits per letter, one per row, each digit a 3-bit pattern.
const FONT = {
  A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553",
  H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "65555",
  O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557",
  V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247",
  0: "75557", 1: "26227", 2: "71747", 3: "71317", 4: "55711", 5: "74717", 6: "74757",
  7: "71122", 8: "75757", 9: "75717", "!": "22202", ":": "02020", "-": "00700",
  ".": "00002", ",": "00024", "'": "22000", "?": "61202", "+": "02720",
};

// ---------- Sound: made from simple beeps and static, no audio files ----------
let audio = null, speaker = null, muted = false;
function wakeAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!audio && Ctx) {
    audio = new Ctx();
    speaker = audio.createGain(); // one volume knob, turned down while the radio talks
    speaker.connect(audio.destination);
  }
  loadClips();
  if (audio && audio.state === "suspended") audio.resume();
}
function beep(from, to, seconds, type = "square", volume = 0.06, delay = 0) {
  if (!audio || muted) return;
  const t = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain).connect(speaker);
  osc.start(t);
  osc.stop(t + seconds);
}
let staticNoise = null;
function hiss(seconds, pitch, volume) {
  if (!audio || muted) return;
  if (!staticNoise) {
    staticNoise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = staticNoise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = audio.currentTime, src = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  src.buffer = staticNoise;
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  src.connect(filter).connect(gain).connect(speaker);
  src.start(t);
  src.stop(t + seconds);
}
const SOUND = {
  jump: () => { hiss(0.35, 2600, 0.22); beep(70, 300, 0.18, "sawtooth", 0.05); },
  land: () => { hiss(0.15, 500, 0.2); beep(90, 45, 0.12, "triangle", 0.12); },
  gun: () => { hiss(0.04, 1900, 0.12); beep(260, 110, 0.05, "square", 0.03); },
  missile: () => { hiss(0.6, 1100, 0.3); beep(140, 420, 0.3, "sawtooth", 0.04); },
  ring: () => { beep(1480, 1480, 0.07, "square", 0.05); beep(1110, 1110, 0.07, "square", 0.05, 0.08); beep(1480, 1480, 0.07, "square", 0.05, 0.16); beep(1110, 1110, 0.07, "square", 0.05, 0.24); },
  pickup: () => [523, 784, 1047, 1568].forEach((n, i) => beep(n, n, 0.08, "square", 0.045, i * 0.05)),
  shield: () => { hiss(0.3, 3200, 0.25); beep(1200, 300, 0.3, "triangle", 0.12); },
  drone: () => beep(1500, 700, 0.04, "square", 0.018),
  noLock: () => beep(160, 150, 0.1, "square", 0.03),
  clank: () => beep(420, 260, 0.05, "triangle", 0.09),
  boom: () => { hiss(0.12, 2200, 0.3); hiss(0.8, 240, 0.6); beep(150, 28, 0.55, "sawtooth", 0.1); beep(70, 30, 0.7, "triangle", 0.18); },
  hurt: () => beep(300, 60, 0.4, "square", 0.08),
  rotor: () => beep(75, 50, 0.06, "triangle", 0.1),
  chainGun: () => { hiss(0.05, 1500, 0.25); beep(190, 90, 0.05, "square", 0.05); },
  lockOn: () => beep(1250, 1250, 0.07, "square", 0.025),
  start: () => [262, 330, 392, 523].forEach((n, i) => beep(n, n, 0.1, "square", 0.05, i * 0.09)),
  over: () => [392, 330, 262, 131].forEach((n, i) => beep(n, n, 0.18, "square", 0.05, i * 0.16)),
};

// ---------- Game rules ----------
// The high score lives in this browser only. Some browsers block storage, hence try/catch.
const BEST_KEY = "pixel-patrol-best-v2";
let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}

const held = { jump: false, gun: false, missile: false };
const tapped = { ...held }; // remembers a press too quick to be caught by "held"
let game = newGame("title");

function newGame(mode) {
  return {
    mode, // "title", "playing", "paused" or "over"
    time: 0, overFor: 0, speed: SETTINGS.startSpeed, distance: 0, bonus: 0, hull: SETTINGS.hull,
    y: 0, vy: 0, safe: 0, reload: 0, shake: 0, newBest: false,
    sinceJump: 9, jumpedAt: 0, squash: 0, gunAngle: 0, gunKick: 0, rearm: 0, noLock: 0, freeze: 0,
    untilNext: 330, untilChopper: SETTINGS.firstChopper, chopper: null,
    holes: [], blocks: [], scorpions: [], shots: [], missiles: [], bullets: [], casings: [],
    bits: [], parts: [], fireballs: [], scorches: [],
    drops: [], popups: [], untilDrop: SETTINGS.firstDrop, dropBag: [],
    briefing: callsHeard ? "again" : "intro",
    multiplier: 1, shield: false, power: { multiplier: 0, camo: 0, invincible: 0, drone: 0 },
    drone: { x: -40, y: 90, reload: 0, kick: 0 },
    radio: { queue: [], call: null, said: new Set(), rest: 0 },
  };
}
const score = () => Math.floor(game.distance / 15) + game.bonus;

function startGame() {
  hangUp();
  game = newGame("playing");
  SOUND.start();
}

// ---- Particles: sparks, smoke, gas and dust ----
function puff(x, y, vx, vy, life, color, size = 2, fall = 0) {
  if (game.bits.length < 420) game.bits.push({ x, y, vx, vy, life, full: life, color, size, fall });
}
function sparks(x, y, count) {
  for (let i = 0; i < count; i++) {
    puff(x + rand(-8, 8), y + rand(-6, 6), rand(-190, 190), rand(-260, 40), rand(0.3, 0.9), ["#fff0a8", "#ffb04a", "#ff5a2a"][i % 3], i % 3 ? 2 : 3, 360);
  }
}
// A fireball swells from white-hot to red, then breaks up into smoke. "wait" staggers a chain of them.
function fireball(x, y, r, wait = 0) {
  const lumps = [];
  for (let i = 0; i < 11; i++) { const a = rand(0, Math.PI * 2), d = rand(0.1, 0.75); lumps.push([Math.cos(a) * d, Math.sin(a) * d * 0.85 - 0.1, rand(0.32, 0.6), rand(0, 0.25)]); }
  game.fireballs.push({ x, y, r, t: -wait, life: 0.62 + r / 160, lumps });
}
// Throws wreckage: it tumbles, trails fire, bounces on the road and burns where it lands.
function wreck(x, y, names, power = 1) {
  for (const name of names) {
    game.parts.push({
      art: PARTS[name], x: x + rand(-14, 14), y: y + rand(-10, 8), vx: rand(-130, 210) * power, vy: rand(-330, -130) * power,
      angle: rand(0, 6), spin: rand(-16, 16), burn: rand(0.7, 2.2), down: false,
    });
  }
}
function explode(x, y, r, names, power) {
  fireball(x, y, r);
  for (let i = 0; i < 4; i++) fireball(x + rand(-r, r), y + rand(-r * 0.7, r * 0.3), r * rand(0.4, 0.65), 0.06 + i * 0.075);
  sparks(x, y, Math.round(r * 1.1));
  wreck(x, y, names, power);
  game.shake = Math.max(game.shake, r > 34 ? 0.45 : 0.22);
  game.freeze = r > 34 ? 0.07 : 0.035; // a split-second pause gives the blast its punch
  SOUND.boom();
}
function updateWreckage(dt, move) {
  for (const f of game.fireballs) {
    f.t += dt;
    f.x -= move;
    if (f.t > f.life * 0.55 && Math.random() < dt * 30) puff(f.x + rand(-f.r, f.r) * 0.6, f.y - f.r * 0.4, rand(-20, 20), rand(-60, -25), rand(0.5, 1.1), Math.random() < 0.5 ? "#2b1828" : "#4a2f3c", 7);
  }
  game.fireballs = game.fireballs.filter((f) => f.t < f.life);
  for (const q of game.parts) {
    q.burn -= dt;
    if (q.burn > 0 && Math.random() < dt * (q.down ? 16 : 38)) puff(q.x, q.y - 2, rand(-12, 12), rand(-50, -15), rand(0.2, 0.5), ["#ffe27a", "#ff8a2a", "#e0341c", "#3a2233"][Math.floor(Math.random() * 4)], 4);
    if (q.down) { q.x -= move; continue; }
    q.x += (q.vx - game.speed * 0.35) * dt; q.y += q.vy * dt; q.vy += 620 * dt; q.angle += q.spin * dt;
    if (q.y < GROUND + 1) continue;
    q.y = GROUND + 1;
    if (q.vy > 110) { q.vy *= -0.42; q.vx *= 0.6; q.spin *= 0.6; sparks(q.x, GROUND - 1, 2); } else q.down = true;
  }
  game.parts = game.parts.filter((q) => q.x > -40 && q.x < W + 120);
  for (const c of game.scorches) c.x -= move;
  game.scorches = game.scorches.filter((c) => c.x > -60);
}

// ---- Points: every award is multiplied, and shown where you earned it ----
function award(points, x, y) {
  points *= game.multiplier;
  game.bonus += points;
  game.popups.push({ x, y, t: 0, words: "+" + points, color: game.multiplier > 1 ? "#ffd75a" : "#fff4d6", size: 2 });
}

// ---- Supply drops ----
function spawnDrop(x) {
  if (!game.dropBag.length) { // deal all of them in random order before repeating any
    game.dropBag = ["multiplier", "multiplier", "cache", "cache", "shield", "camo", "invincible", "drone"].sort(() => Math.random() - 0.5);
  }
  game.drops.push({ x, high: Math.random() < 0.5 ? 22 : 66, kind: game.dropBag.pop() });
  game.untilDrop = rand(...SETTINGS.dropGap);
  say("supply", 25);
}
function collect(kind) {
  const look = POWERS[kind];
  let words = look.label;
  if (kind === "multiplier") {
    game.multiplier = Math.min(SETTINGS.maxMultiplier, game.multiplier + 1);
    words = "SCORE X" + game.multiplier;
  }
  if (kind === "cache") award(SETTINGS.cachePoints, PLAYER_X + 84, GROUND - game.y - 52);
  if (kind === "shield") game.shield = true;
  if (kind === "drone" && !game.power.drone) game.drone = { x: -40, y: 70, reload: 1, kick: 0 };
  if (kind in game.power) game.power[kind] = SETTINGS.powerSeconds[kind];
  game.popups.push({ x: PLAYER_X + 40, y: GROUND - game.y - 64, t: -0.3, words, color: look.color, size: 2 });
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; puff(PLAYER_X + 40 + Math.cos(a) * 30, GROUND - game.y - 20 + Math.sin(a) * 20, Math.cos(a) * 90, Math.sin(a) * 70, 0.4, i % 2 ? look.color : "#ffffff", 3); }
  SOUND.pickup();
}
function updatePowers(dt, move) {
  for (const k in game.power) game.power[k] = Math.max(0, game.power[k] - dt);
  if (!game.power.multiplier) game.multiplier = 1;
  game.untilDrop -= dt;
  const top = GROUND - game.y - 40, bottom = GROUND - game.y;
  for (const d of game.drops) {
    d.x -= move;
    const y = GROUND - d.high;
    if (d.x + 13 > PLAYER_X && d.x - 13 < PLAYER_X + 80 && y + 13 > top && y - 13 < bottom) { d.gone = true; collect(d.kind); }
  }
  game.drops = game.drops.filter((d) => !d.gone && d.x > -20);
  for (const p of game.popups) p.t += dt;
  game.popups = game.popups.filter((p) => p.t < 0.9);

  // The drone trails overhead, picks the closest enemy, and keeps shooting
  const d = game.drone, on = game.power.drone > 0;
  d.x = mix(d.x, on ? PLAYER_X + 22 + Math.sin(game.time * 1.3) * 8 : -60, Math.min(1, dt * 4));
  d.y = mix(d.y, GROUND - 88 - game.y * 0.45 + Math.sin(game.time * 3) * 3, Math.min(1, dt * 5));
  d.reload -= dt; d.kick = Math.max(0, d.kick - dt);
  if (!on || d.reload > 0) return;
  const foes = game.scorpions.filter((e) => e.hp > 0 && e.x < W - 20 && e.x > d.x).map((e) => [e.x + e.w * 0.45, GROUND - 20 * e.size]);
  const h = game.chopper;
  if (h && h.phase !== "fall" && h.x < W + 20 && h.x > d.x + 20) foes.push([h.x, h.y + 3]);
  if (!foes.length) return;
  const [fx, fy] = foes.sort((a, b) => a[0] - b[0])[0], a = Math.atan2(fy - d.y - 6, fx - d.x - 10);
  d.reload = 0.13; d.kick = 0.05; d.aim = a;
  game.shots.push({ x: d.x + 10 + Math.cos(a) * 12, y: d.y + 6 + Math.sin(a) * 12, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, drone: true });
  SOUND.drone();
}

// ---- Things in your path ----
function spawn() {
  const roll = Math.random();
  let width, extra = 0;
  if (roll < 0.34) {
    const kind = ["crater", "trench", "fissure", "collapse"][Math.floor(Math.random() * 4)];
    const [min, max] = { crater: [44, 70], trench: [54, 82], fissure: [38, 58], collapse: [54, 78] }[kind];
    width = Math.round(rand(min, max));
    game.holes.push({ x: W + 14, w: width, art: makeHole(kind, width) });
  } else if (roll < 0.6) {
    const kind = ["car", "car", "barrier", "trap"][Math.floor(Math.random() * 4)];
    width = BLOCKS[kind].w;
    game.blocks.push({ x: W + 14, w: width, h: BLOCKS[kind].h, kind });
  } else {
    const giant = score() >= SETTINGS.giantsAppearAt && roll > 0.87, size = giant ? 1.7 : 1;
    width = 76 * size;
    if (giant) say("giant", 2);
    extra = giant ? 0.5 : 0; // giants are too tall to jump, so they get extra room for shooting
    game.scorpions.push({
      x: W + 14, w: width, size, tall: giant ? 999 : 26, flash: 0, steps: Math.random() * 8,
      hp: giant ? SETTINGS.giantHealth : SETTINGS.scorpionHealth,
    });
  }
  // Gaps are measured in seconds, so there is always time to land and react as speed rises.
  const rush = (game.speed - SETTINGS.startSpeed) / (SETTINGS.topSpeed - SETTINGS.startSpeed);
  game.untilNext = width + game.speed * (1.1 + extra - rush * 0.1 + Math.random() * 0.75);
  if (game.untilDrop <= 0) spawnDrop(W + 14 + width + (game.untilNext - width) * 0.55); // always in the clear stretch between hazards
}

// ---- The gunship: swoop in, spin up, fire two bursts, then roar off over your head ----
function updateChopper(dt, move) {
  const h = game.chopper;
  if (!h) {
    game.untilChopper -= dt;
    if (game.untilChopper > 0) return;
    const hp = SETTINGS.chopperHealth + Math.min(8, Math.floor(score() / 1500));
    game.chopper = { phase: "in", t: 0, x: W + 90, y: 40, tilt: 0, hp, full: hp, flash: 0, fired: 0, beat: 0, aim: 0, recoil: 0, hoverX: rand(335, 375), hoverY: rand(84, 104) };
    say("hind", 5);
    return;
  }
  const hidden = game.power.camo > 0; // it cannot aim at what it cannot see
  h.t += dt;
  h.flash = Math.max(0, h.flash - dt);
  h.recoil = Math.max(0, h.recoil - dt);
  h.beat += dt;
  if (h.beat > 0.11 && h.phase !== "fall") { h.beat = 0; SOUND.rotor(); }
  if (h.hp < h.full / 2 && Math.random() < dt * 30) puff(h.x + 14, h.y - 14, rand(10, 50), rand(-40, -10), rand(0.4, 0.9), Math.random() < 0.25 ? "#ff8a2a" : "#2b1828", 5);
  const aimX = PLAYER_X + 40, aimY = GROUND - 14, gunX = h.x - 56, gunY = h.y + 14;

  if (h.phase === "in") {
    const t = Math.min(1, h.t / 1.15), ease = 1 - (1 - t) ** 2;
    h.x = mix(W + 90, h.hoverX, ease);
    h.y = mix(30, h.hoverY, ease) + Math.sin(t * Math.PI) * 34;
    h.tilt = 0.28 * (1 - t) - Math.sin(t * Math.PI) * 0.08;
    if (t === 1) { h.phase = "hover"; h.t = 0; }
  } else if (h.phase === "hover") {
    h.x = h.hoverX + Math.sin(h.t * 2.2) * 9;
    h.y = h.hoverY + Math.sin(h.t * 3.4) * 5;
    h.tilt = mix(h.tilt, 0.1, dt * 5);
    // Each 1.45 second cycle: a red aiming beam for 0.6s, a burst, then a pause
    const cycle = Math.floor(h.t / 1.45), into = h.t % 1.45;
    h.aim = into < 0.6 && !hidden ? into / 0.6 : 0;
    if (h.aim && Math.floor(into * 10) !== Math.floor((into - dt) * 10)) SOUND.lockOn();
    const due = cycle * SETTINGS.burstRounds + Math.min(SETTINGS.burstRounds, Math.max(0, Math.floor((into - 0.6) / 0.06)));
    if (hidden) h.fired = due;
    if (h.fired < due) {
      h.fired++;
      h.recoil = 0.05;
      const a = Math.atan2(aimY - gunY, aimX - gunX) + rand(-0.05, 0.05);
      game.bullets.push({ x: gunX, y: gunY, vx: Math.cos(a) * 390, vy: Math.sin(a) * 390 });
      game.casings.push({ x: h.x - 46, y: h.y + 15, vx: rand(20, 90), vy: rand(-90, -20), spin: Math.random() * 4, landed: false });
      SOUND.chainGun();
    }
    if (h.t >= 2.9) { h.phase = "out"; h.t = 0; h.aim = 0; h.fromX = h.x; h.fromY = h.y; }
  } else if (h.phase === "out") {
    const t = h.t / 1.5;
    h.x = h.fromX - 480 * t * t;
    h.y = h.fromY + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 10 - 95 * t * t;
    h.tilt = mix(h.tilt, 0.24, dt * 4);
    if (h.x < -95) retireChopper();
  } else { // "fall": shot down, trailing smoke until it hits the road
    h.x -= move * 0.55;
    h.vy += 260 * dt;
    h.y += h.vy * dt;
    h.tilt += dt * 0.5;
    if (Math.random() < 0.5) puff(h.x + rand(-10, 10), h.y - 6, rand(-20, 20), -50, 0.9, "#3a2233", 7);
    if (Math.random() < 0.4) puff(h.x + rand(-14, 14), h.y, rand(-20, 20), -30, 0.4, "#ff8a2a", 4);
    if (h.y > GROUND - 14) {
      explode(h.x, GROUND - 16, 46, ["blade", "blade", "fin", "pod", "tire", "tire", "gear", "gear"], 1.15);
      game.scorches.push({ x: h.x, w: 74 });
      retireChopper();
    }
  }
}
function retireChopper() {
  game.chopper = null;
  game.untilChopper = rand(...SETTINGS.chopperGap);
}

function takeHit() {
  if (game.power.invincible > 0) return;
  if (game.shield) { // the force field takes this one, then it's gone
    game.shield = false;
    game.safe = 1;
    game.shake = 0.15;
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; puff(PLAYER_X + 40 + Math.cos(a) * 52, GROUND - game.y - 18 + Math.sin(a) * 32, Math.cos(a) * 130, Math.sin(a) * 110, rand(0.3, 0.6), i % 2 ? "#4fa8ff" : "#dff0ff", 3); }
    return SOUND.shield();
  }
  game.hull--;
  game.safe = SETTINGS.safeTime;
  game.shake = 0.3;
  sparks(PLAYER_X + 40, GROUND - game.y - 14, 26);
  fireball(PLAYER_X + 44, GROUND - game.y - 16, 13);
  if (game.hull === 2) wreck(PLAYER_X + 14, GROUND - game.y - 24, ["plate", "plate"], 0.8);
  if (game.hull === 1) { wreck(PLAYER_X + 68, GROUND - game.y - 10, ["tire", "plate", "gear"], 1); say("hurt", 5); }
  if (game.hull > 0) return SOUND.hurt();
  hangUp();
  game.radio.queue = [];
  game.radio.rest = 0.9;
  say("over", 9);
  explode(PLAYER_X + 40, GROUND - game.y - 14, 38, ["tire", "tire", "tire", "plate", "plate", "plate", "gear"]);
  game.mode = "over";
  SOUND.over();
  if (score() > best) {
    best = score();
    game.newBest = true;
    try { localStorage.setItem(BEST_KEY, best); } catch {}
  }
}

function launch(power) {
  game.vy = power;
  game.sinceJump = 0;
  game.jumpedAt = game.distance;
  SOUND.jump();
  for (const px of PISTONS) { // burst of pressurized gas from each piston foot
    for (let i = 0; i < 9; i++) puff(PLAYER_X + px, GROUND - 2, rand(-130, 90), rand(-34, 0), rand(0.2, 0.5), ["#ffffff", "#bff8ff", "#3ff2ff"][i % 3], i % 2 ? 3 : 5);
  }
}

const gunMount = () => [PLAYER_X + 42, GROUND - game.y - 32];
const podMount = () => [PLAYER_X + 31, GROUND - game.y - 38];

// X: machine gun. One gun, one target: the nearest ground enemy first, otherwise the gunship.
// Z: surface-to-air missile. Needs a gunship to lock on to, then steers itself.
function updateWeapons(dt) {
  const h = game.chopper, gunship = h && h.phase !== "fall" && h.x < W + 40 && h.x > PLAYER_X + 20 ? h : null;
  const [gx, gy] = gunMount();
  const ground = game.scorpions.filter((e) => e.hp > 0 && e.x < W - 10 && e.x + e.w * 0.3 > gx + 20).sort((a, b) => a.x - b.x)[0];
  let want = 0;
  if (ground) want = Math.atan2(GROUND - 20 * ground.size - gy, ground.x + ground.w * 0.4 - gx);
  else if (gunship) want = Math.atan2(gunship.y + 4 - gy, gunship.x - 8 - gx);
  game.gunAngle = mix(game.gunAngle, want, Math.min(1, dt * 16));
  game.reload = Math.max(0, game.reload - dt);
  if ((held.gun || tapped.gun) && game.reload === 0) {
    const a = game.gunAngle + rand(-0.02, 0.02), c = Math.cos(a), n = Math.sin(a);
    game.reload = SETTINGS.gunDelay;
    game.gunKick = 0.05;
    game.shots.push({ x: gx + c * 28, y: gy + n * 28, vx: c * 560, vy: n * 560 });
    game.casings.push({ x: gx - 2, y: gy, vx: rand(-90, -30), vy: rand(-130, -70), spin: Math.random() * 4, landed: false, small: true });
    SOUND.gun();
  }
  if ((held.missile || tapped.missile) && game.rearm === 0) {
    if (gunship) {
      const [px, py] = podMount();
      game.rearm = SETTINGS.missileDelay;
      game.missiles.push({ x: px + 8, y: py - 6, angle: -1.05, speed: 170, t: 0, target: gunship });
      for (let i = 0; i < 10; i++) puff(px - 8, py + 3, rand(-120, -30), rand(0, 50), rand(0.3, 0.7), i % 2 ? "#c9b8b0" : "#8d7a80", 5);
      SOUND.missile();
    } else {
      if (game.noLock === 0) SOUND.noLock();
      game.noLock = 0.7;
      held.missile = false;
    }
  }

  for (const s of game.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.y > GROUND) { s.gone = true; puff(s.x, GROUND, rand(-30, 30), rand(-80, -30), 0.25, "#d9a071", 2, 300); continue; }
    const e = game.scorpions.find((e) => e.hp > 0 && s.x + 6 > e.x + 6 * e.size && s.x < e.x + e.w - 8 && s.y > GROUND - 46 * e.size);
    if (e) {
      s.gone = true;
      e.hp--;
      e.flash = 0.04;
      for (let i = 0; i < 3; i++) puff(s.x + 4, s.y, rand(-90, 20), rand(-90, 40), 0.25, i % 2 ? "#3ff2ff" : "#ffb04a", 2, 200);
      if (e.hp > 0) { SOUND.clank(); continue; }
      killScorpion(e);
    } else if (gunship && Math.abs(s.x - gunship.x) < 52 && Math.abs(s.y - gunship.y - 2) < 15) {
      s.gone = true;
      for (let i = 0; i < 2; i++) puff(s.x, s.y, rand(-80, 40), rand(-60, 60), 0.25, "#ffb04a");
      hurtGunship(gunship, 1);
    }
  }

  for (const m of game.missiles) {
    m.t += dt;
    m.speed = Math.min(430, m.speed + 420 * dt);
    const alive = game.chopper === m.target && m.target.phase !== "fall";
    if (alive && m.t > 0.12) {
      const aim = Math.atan2(m.target.y - m.y, m.target.x - m.x);
      let turn = aim - m.angle;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way round
      m.angle += Math.max(-7 * dt, Math.min(7 * dt, turn));
    }
    m.x += Math.cos(m.angle) * m.speed * dt; m.y += Math.sin(m.angle) * m.speed * dt;
    puff(m.x - Math.cos(m.angle) * 9, m.y - Math.sin(m.angle) * 9, rand(-14, 14), rand(-10, 10), rand(0.35, 0.8), ["#e8dcd0", "#a8949a", "#ff8a2a"][Math.floor(Math.random() * 3)], 4);
    if (alive && Math.abs(m.x - m.target.x) < 48 && Math.abs(m.y - m.target.y) < 16) {
      m.gone = true;
      fireball(m.x, m.y, 17);
      sparks(m.x, m.y, 14);
      hurtGunship(m.target, SETTINGS.missileDamage);
      SOUND.clank();
    } else if (m.y > GROUND) { m.gone = true; fireball(m.x, GROUND - 4, 12); }
  }
  game.missiles = game.missiles.filter((m) => !m.gone && m.t < 3 && m.x < W + 60 && m.x > -60 && m.y > -60);
}
function killScorpion(e) {
  const giant = e.size > 1, limbs = ["claw", "claw", "leg", "leg", "leg", "tail", "shell", "head", "gear"];
  e.hp = 0;
  award(giant ? SETTINGS.giantPoints : SETTINGS.scorpionPoints, e.x + e.w / 2, GROUND - 50 * e.size);
  game.scorches.push({ x: e.x + e.w / 2, w: 44 * e.size });
  explode(e.x + e.w / 2, GROUND - 20 * e.size, giant ? 44 : 27, giant ? [...limbs, ...limbs] : limbs, giant ? 1.2 : 1);
}
function hurtGunship(h, damage) {
  if (h.phase === "fall") return;
  h.hp -= damage;
  h.flash = 0.05;
  if (h.hp > 0) return SOUND.clank();
  h.phase = "fall"; h.vy = -40; h.aim = 0;
  award(SETTINGS.chopperPoints, h.x, h.y - 30);
  explode(h.x, h.y, 30, ["blade", "pod", "gear"], 0.8);
}

function update(dt) {
  if (game.mode === "paused") return;
  if (game.freeze > 0) { game.freeze -= dt; return; }
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt);
  if (speaker) speaker.gain.value = radioTalking() ? 0.4 : 1;
  for (const b of game.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.fall * dt; b.life -= dt; }
  game.bits = game.bits.filter((b) => b.life > 0);

  if (game.mode === "title") { game.distance += 70 * dt; return; }
  if (game.mode === "over") { game.overFor += dt; updateWreckage(dt, 0); updateRadio(dt); return; }

  const move = game.speed * dt;
  game.speed = Math.min(SETTINGS.topSpeed, game.speed + SETTINGS.speedGain * dt);
  game.distance += move;
  game.safe = Math.max(0, game.safe - dt);
  game.squash = Math.max(0, game.squash - dt);
  game.sinceJump += dt;
  game.rearm = Math.max(0, game.rearm - dt);
  game.noLock = Math.max(0, game.noLock - dt);
  game.gunKick = Math.max(0, game.gunKick - dt);
  updateWreckage(dt, move);
  updatePowers(dt, move);
  game.playTime = (game.playTime || 0) + dt;
  if (game.playTime > SETTINGS.radioAt) say(game.briefing, 9);
  if (game.playTime > 45) say("coast", 12);
  if (game.playTime > 70) say("machine", 12);
  updateRadio(dt);

  // Jumping
  if ((held.jump || tapped.jump) && game.y === 0) launch(SETTINGS.jumpPower);
  const wasUp = game.y > 0;
  game.y += game.vy * dt;
  game.vy -= SETTINGS.gravity * dt;
  if (game.y <= 0) {
    game.y = 0; game.vy = 0;
    if (wasUp) {
      game.squash = 0.16;
      SOUND.land();
      for (let i = 0; i < 12; i++) puff(PLAYER_X + rand(6, 74), GROUND, rand(-90, 50), rand(-45, -5), rand(0.2, 0.5), i % 2 ? "#d9a071" : "#8a5a55", 3);
    }
  }
  if (game.y > 34 && game.vy > 0 && Math.random() < 0.3) puff(PLAYER_X + PISTONS[Math.floor(Math.random() * 3)], GROUND - game.y - 4, rand(-40, 0), 60, 0.25, "#bff8ff", 2);

  // A damaged scout trails smoke, and the bare axle throws sparks off the road
  const hurt = SETTINGS.hull - game.hull;
  if (hurt > 0 && Math.random() < dt * 16 * hurt) puff(PLAYER_X + rand(4, 22), GROUND - game.y - 34, rand(-70, -30), rand(-60, -30), rand(0.5, 1.1), Math.random() < 0.3 ? "#5a3344" : "#1f1420", 6);
  if (hurt > 1 && game.y === 0 && Math.random() < dt * 60) puff(PLAYER_X + 67, GROUND - 1, rand(-170, -60), rand(-90, -10), rand(0.15, 0.4), Math.random() < 0.5 ? "#fff0a8" : "#ff8a2a", 2, 300);

  // The world slides left; scorpions also walk toward you
  game.untilNext -= move;
  if (game.untilNext <= 0) spawn();
  for (const t of [...game.holes, ...game.blocks]) t.x -= move;
  for (const e of game.scorpions) { e.x -= move + 26 * dt; e.steps += dt * (e.size > 1 ? 9 : 14); e.flash = Math.max(0, e.flash - dt); }
  for (const b of game.blocks) {
    if (b.kind === "car" && Math.random() < dt * 14) puff(b.x + rand(18, 46), GROUND - 34, rand(-14, 14), rand(-70, -40), rand(0.6, 1.3), "#2b1828", Math.random() < 0.5 ? 5 : 8);
  }
  updateChopper(dt, move);

  updateWeapons(dt);
  tapped.jump = tapped.gun = tapped.missile = false;

  // Chain gun rounds and their spent casings
  for (const b of game.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y < GROUND) continue;
    b.gone = true;
    for (let i = 0; i < 4; i++) puff(b.x, GROUND, rand(-50, 50), rand(-110, -30), 0.3, i % 2 ? "#ffd9a0" : "#8a5a55", 2, 300);
  }
  for (const c of game.casings) {
    if (c.landed) { c.x -= move; continue; }
    c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 520 * dt; c.spin += dt * 22;
    if (c.y < GROUND + 5) continue;
    c.y = GROUND + 5;
    if (c.vy > 70) { c.vy *= -0.4; c.vx = c.vx * 0.5 - 60; } else c.landed = true;
  }

  // Invincible: plow straight through anything standing on the road
  if (game.power.invincible > 0) {
    for (const e of game.scorpions) if (e.hp > 0 && e.x < PLAYER_X + 74 && e.x + e.w * 0.6 > PLAYER_X && game.y < 30 * e.size) killScorpion(e);
    for (const b of game.blocks) {
      if (b.gone || b.x > PLAYER_X + 74 || b.x + b.w < PLAYER_X || game.y > b.h) continue;
      b.gone = true;
      award(SETTINGS.ramPoints, b.x + b.w / 2, GROUND - 44);
      explode(b.x + b.w / 2, GROUND - 12, 28, b.kind === "car" ? ["tire", "tire", "plate", "gear", "gear"] : ["gear", "gear", "plate"], 1.1);
    }
  }

  // Things hitting you (boxes are smaller than the art, in your favor)
  if (game.safe === 0 && !game.power.invincible) {
    const left = PLAYER_X + 14, right = PLAYER_X + 62, top = GROUND - game.y - 30, bottom = GROUND - game.y - 3;
    const fell = game.y === 0 && game.holes.some((c) => PLAYER_X + 42 > c.x + 5 && PLAYER_X + 36 < c.x + c.w - 5);
    const crashed = game.blocks.some((b) => b.x + 9 < right && b.x + b.w - 9 > left && game.y < b.h - 9);
    const bitten = !game.power.camo && game.scorpions.some((e) => e.hp > 0 && e.x + 10 < right && e.x + e.w - 20 * e.size > left && game.y < e.tall);
    const round = game.bullets.find((b) => !b.gone && b.x > left && b.x < right && b.y > top && b.y < bottom);
    if (round) round.gone = true;
    if (fell) launch(SETTINGS.jumpPower * 0.85);
    if (fell || crashed || bitten || round) takeHit();
  }

  game.shots = game.shots.filter((s) => !s.gone && s.x < W + 10 && s.y > -10 && s.y < H);
  game.bullets = game.bullets.filter((b) => !b.gone && b.x > -10);
  game.casings = game.casings.filter((c) => c.x > -5);
  for (const list of ["holes", "blocks", "scorpions"]) game[list] = game[list].filter((t) => t.x + t.w > -20 && t.hp !== 0 && !t.gone);
}

// ---------- Drawing ----------
const stamp = (pic, x, y) => ctx.drawImage(pic.canvas, Math.round(x), Math.round(y));
function text(words, x, y, size = 1, color = "#fff4d6", align = "left") {
  const width = (words.length * 4 - 1) * size;
  if (align === "center") x -= width / 2;
  if (align === "right") x -= width;
  x = Math.round(x);
  [...words].forEach((ch, i) => {
    [...(FONT[ch] || "00000")].forEach((bits, r) => {
      for (let c = 0; c < 3; c++) if (bits & (4 >> c)) box(x + (i * 4 + c) * size, y + r * size, size, size, color);
    });
  });
}
function title(words, y, size, color) {
  text(words, W / 2 + size / 2, y + size / 2, size, "#2b1233", "center");
  text(words, W / 2, y, size, color, "center");
}
function scroll(pic, rate) {
  const x = -Math.floor((game.distance * rate) % pic.w);
  ctx.drawImage(pic.canvas, x, 0);
  if (x + pic.w < W) ctx.drawImage(pic.canvas, x + pic.w, 0);
}
function flames(x, y, w, h) {
  const tick = Math.floor(game.time * 14);
  for (let i = 0; i < w; i += 2) {
    const wave = Math.abs(Math.sin(i * 1.7 + tick * 2.1) * 0.6 + Math.sin(i * 0.6 - tick * 1.3) * 0.4);
    const tall = h * (0.35 + wave * 0.65) * Math.sin(((i + 1) / (w + 1)) * Math.PI) ** 0.5;
    box(x + i, y - tall, 2, tall, "#e0341c");
    box(x + i, y - tall * 0.7, 2, tall * 0.7, "#ff8a2a");
    box(x + i, y - tall * 0.38, 2, tall * 0.38, "#ffe27a");
  }
}

// Jump pistons: chrome rods that shove the scout off the road, then snap back into the hull.
const PISTONS = [22, 40, 58], PISTON_REACH = 36;
function drawPistons(bodyY) {
  const reached = game.sinceJump > 0.02 && game.y >= PISTON_REACH;
  if (reached && game.pistonPeak === undefined) game.pistonPeak = game.sinceJump;
  if (!reached && game.sinceJump < 0.05) game.pistonPeak = undefined;
  let reach = Math.min(game.y, PISTON_REACH);
  if (game.pistonPeak !== undefined) reach = PISTON_REACH * Math.max(0, 1 - (game.sinceJump - game.pistonPeak) / 0.14);
  if (game.y === 0 || game.vy < 0 || reach < 2) return;
  const drag = Math.min(14, (game.distance - game.jumpedAt) * 0.45);
  for (const px of PISTONS) {
    const x = PLAYER_X + px, footX = x - drag * (reach / PISTON_REACH), footY = bodyY + 7 + reach;
    view.line(x, bodyY - 2, footX, footY, "#0d0812", 5);
    view.line(x, bodyY - 2, footX, footY, "#c9d6e2", 3);
    view.line(x - 1, bodyY - 2, footX - 1, footY, "#ffffff", 1);
    const sleeveX = mix(x, footX, 0.45), sleeveY = mix(bodyY - 2, footY, 0.45);
    view.line(x, bodyY - 3, sleeveX, sleeveY, "#0d0812", 7);
    view.line(x, bodyY - 3, sleeveX, sleeveY, "#3a4a5c", 5);
    box(sleeveX - 3, sleeveY, 7, 2, "#3ff2ff");
    box(footX - 6, footY - 1, 13, 4, "#0d0812");
    box(footX - 5, footY, 11, 2, "#ff2e88");
  }
}
function drawScout() {
  const ghost = game.power.camo > 0 && !(game.power.camo < 2 && Math.floor(game.time * 8) % 2); // flickers before it runs out
  const gold = game.power.invincible > 0 && !(game.power.invincible < 2 && Math.floor(game.time * 8) % 2);
  const hurt = SETTINGS.hull - game.hull, art = SCOUTS[Math.min(2, Math.max(0, hurt))], lostWheel = hurt >= 2;
  if (ghost) ctx.globalAlpha = 0.22;
  const air = game.y > 0, y = GROUND - game.y;
  const squash = game.squash > 0 ? Math.round(Math.sin((game.squash / 0.16) * Math.PI) * 4) : 0;
  const bump = !air && Math.floor(game.distance / 14) % 5 === 0 ? 1 : 0;
  const bodyY = y - 8 + squash - bump, tilt = (air ? (game.vy > 0 ? 0.09 : -0.05) : 0) - (lostWheel ? 0.05 : 0);
  drawPistons(bodyY);
  // Missile launcher on the turret roof: two tubes that raise to fire
  const [px] = podMount(), py = bodyY - 31, up = game.chopper && game.chopper.phase !== "fall" ? -0.5 : -0.12, pc = Math.cos(up), pn = Math.sin(up);
  for (const dy of [3, -2]) {
    view.line(px - pc * 9, py + dy - pn * 9, px + pc * 9, py + dy + pn * 9, "#0d0812", 6);
    view.line(px - pc * 8, py + dy - pn * 8, px + pc * 8, py + dy + pn * 8, dy > 0 ? "#4b573a" : "#66704a", 4);
    if (game.rearm < (dy > 0 ? 0.1 : SETTINGS.missileDelay / 2)) box(px + pc * 9 - 1, py + dy + pn * 9 - 1, 3, 3, "#ffb52e");
  }
  // Machine gun with a slotted barrel jacket
  const mx = PLAYER_X + 44, my = bodyY - 24, a = game.gunAngle, c = Math.cos(a), n = Math.sin(a), k = game.gunKick > 0 ? 2 : 0;
  view.line(mx, my, mx + c * (26 - k), my + n * (26 - k), "#0d0812", 4);
  view.line(mx, my, mx + c * (25 - k), my + n * (25 - k), "#77785f", 2);
  view.line(mx + c * 4, my + n * 4, mx + c * 15, my + n * 15, "#2a3024", 4);
  for (let i = 6; i < 15; i += 3) box(mx + c * i, my + n * i - 1, 1, 2, "#77785f");
  if (game.gunKick > 0.02) { view.disc(mx + c * 30, my + n * 30, 4, "#ff8a2a"); view.line(mx + c * 27, my + n * 27, mx + c * 37, my + n * 37, "#fff6c8", 2); }
  const hullY = bodyY - SCOUT_FLOOR;
  if (gold) {
    const glow = Math.floor(game.time * 20) % 3;
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) stampTilted(ctx, SCOUT_GOLD, PLAYER_X + dx, hullY + dy, tilt);
    ctx.globalAlpha = 0.35;
    for (let i = 1; i < 4; i++) stampTilted(ctx, SCOUT_GOLD, PLAYER_X - i * 11 - glow, hullY, tilt);
    ctx.globalAlpha = 1;
  }
  if (tilt) stampTilted(ctx, art, PLAYER_X, hullY, tilt); else stamp(art, PLAYER_X, hullY);
  if (ghost) { // a shimmer of light bending round the hull
    ctx.globalAlpha = 0.5;
    for (let row = Math.floor(game.time * 24) % 4; row < SCOUT.h; row += 4) ctx.drawImage(SCOUT_GHOST.canvas, 0, row, SCOUT.w, 1, PLAYER_X + Math.round(Math.sin(row + game.time * 9) * 2), hullY + row, SCOUT.w, 1);
    ctx.globalAlpha = 0.22;
  }
  const turn = Math.floor(game.distance / 4) % 3;
  WHEEL_X.forEach((wx, i) => {
    if (lostWheel && i === 3) { // bare, glowing axle
      view.disc(PLAYER_X + wx, bodyY + 3, 3, "#0d0812"); view.disc(PLAYER_X + wx, bodyY + 3, 1.5, "#ff8a2a");
      return;
    }
    stamp(WHEELS[turn], PLAYER_X + wx - 9, y - 17 + (air ? 3 + (1.5 - i) * tilt * 17 : 0));
  });
  ctx.globalAlpha = 1;
  // Battle damage: engine fire after one hit, a second fire once the wheel is gone
  if (hurt >= 1) flames(PLAYER_X + 5, bodyY - 15, 18, lostWheel ? 26 : 18);
  if (hurt >= 2) { flames(PLAYER_X + 33, bodyY - 12, 12, 13); flames(PLAYER_X + 62, bodyY - 5, 12, 15); }
  if (game.shield) {
    const cx = PLAYER_X + 40, cy = y - 20, pulse = Math.sin(game.time * 6);
    ctx.globalAlpha = 0.16;
    for (let dy = -32; dy <= 32; dy++) { const half = Math.sqrt(1 - (dy / 33) ** 2) * 54; box(cx - half, cy + dy, half * 2, 1, "#4fa8ff"); }
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 150; i++) {
      const a = (i / 150) * Math.PI * 2, lit = Math.sin(a * 3 - game.time * 7) > 0.3;
      box(cx + Math.cos(a) * 54, cy + Math.sin(a) * 33, lit ? 2 : 1, lit ? 2 : 1, lit ? "#dff0ff" : "#4fa8ff");
    }
    ctx.globalAlpha = 0.25 + pulse * 0.1;
    for (let gy = -24; gy <= 24; gy += 8) for (let gx = -48; gx <= 48; gx += 10) { const ox = gx + ((gy / 8) % 2 ? 5 : 0); if ((ox / 50) ** 2 + (gy / 29) ** 2 < 1) box(cx + ox, cy + gy, 3, 1, "#bfe0ff"); }
    ctx.globalAlpha = 1;
  }
}
function drawChopper(h) {
  const gunX = h.x - 56, gunY = h.y + 14;
  if (h.aim > 0 && Math.floor(h.t * 24) % 2) {
    const tx = PLAYER_X + 40, ty = GROUND - 14;
    for (let i = 0; i < 1; i += 0.02) box(mix(gunX, tx, i), mix(gunY, ty, i), 1, 1, "#ff2638");
    box(tx - 4, ty, 9, 1, "#ff2638"); box(tx, ty - 4, 1, 9, "#ff2638");
  }
  // Chain gun: three spinning barrels slung under the nose
  const a = Math.atan2(GROUND - 14 - gunY, PLAYER_X + 40 - gunX), kick = h.recoil > 0 ? 2 : 0;
  const bx = h.x - 54 + kick, by = h.y + 14 + 54 * h.tilt, ex = bx + Math.cos(a) * 15, ey = by + Math.sin(a) * 15;
  view.line(bx, by, ex, ey, "#0d0812", 6);
  view.line(bx, by, ex, ey, Math.floor(game.time * 30) % 2 ? "#8d8799" : "#5f5765", 3);
  view.line(bx, by - 1, ex, ey - 1, "#d6cfdb", 1);
  if (h.recoil > 0) { view.disc(ex - 3, ey + 2, 6, "#ff8a2a"); view.disc(ex - 2, ey + 1, 3, "#fff6c8"); }
  stampTilted(ctx, CHOPPER, h.x - 73, h.y - 26, h.tilt);
  if (h.flash > 0) { ctx.globalAlpha = 0.3; stampTilted(ctx, CHOPPER_HIT, h.x - 73, h.y - 26, h.tilt); ctx.globalAlpha = 1; }
  // Rotors: blades sweep round, with a faint blur behind them
  const hubX = h.x - 6, hubY = h.y - 25, spin = game.time * (h.phase === "fall" ? 10 : 31), lean = -h.tilt;
  ctx.globalAlpha = 0.2; view.line(hubX - 66, hubY - 66 * lean, hubX + 66, hubY + 66 * lean, "#f3e2c0", 2); ctx.globalAlpha = 1;
  for (let k = 0; k < 5; k++) { // five drooping blades
    const r = Math.cos(spin + (k * Math.PI * 2) / 5) * 66;
    view.line(hubX, hubY, hubX + r, hubY + r * lean + Math.abs(r) * 0.04, "#1c1a18", 2);
    box(hubX + r - 1, hubY + r * lean + Math.abs(r) * 0.04, 3, 2, "#c4b884");
  }
  box(hubX - 5, hubY - 1, 11, 4, "#1c1a18");
  const tx = h.x + 62, ty = h.y - 18 - 62 * h.tilt, tr = 11;
  for (let k = 0; k < 3; k++) { const a = spin + (k * Math.PI * 2) / 3; view.line(tx, ty, tx + Math.cos(a) * tr, ty + Math.sin(a) * tr, "#1c1a18", 2); }
}
function drawDrone() {
  const d = game.drone;
  if (d.x < -30) return;
  const a = d.aim || 0, gx = d.x + 6, gy = d.y + 6;
  stamp(DRONE, d.x - 20, d.y - 10);
  view.line(gx, gy, gx + Math.cos(a) * 11, gy + Math.sin(a) * 11, "#0d0812", 3); view.line(gx, gy, gx + Math.cos(a) * 10, gy + Math.sin(a) * 10, "#a8ab7c", 1);
  if (d.kick > 0.02) view.disc(gx + Math.cos(a) * 13, gy + Math.sin(a) * 13, 3, "#9ff6ff");
  for (const rx of [-15, 16]) { const half = Math.abs(Math.cos(game.time * 40 + rx)) * 10; box(d.x + rx - half, d.y - 8, half * 2, 1, "#e8dcd0"); box(d.x + rx - 10, d.y - 8, 20, 1, "#e8dcd055"); }
  if (Math.floor(game.time * 4) % 2) box(d.x - 7, d.y - 2, 2, 2, "#ff2638");
}
function drawDrop(d) {
  const y = GROUND - d.high + Math.sin(game.time * 4 + d.high) * 3, color = POWERS[d.kind].color;
  ctx.globalAlpha = 0.18 + 0.08 * Math.sin(game.time * 8);
  view.disc(d.x, y, 21, color);
  box(d.x - 4, 0, 8, y - 15, color); // beacon, so it can be spotted from a distance
  ctx.globalAlpha = 1;
  stamp(DROPS[d.kind], d.x - 15, y - 15);
}
function drawFireball(f) {
  if (f.t < 0) return;
  const t = f.t / f.life, swell = f.r * (0.45 + 0.75 * Math.sqrt(t));
  if (t < 0.09) { // ignition: a jagged burst of white-hot spikes, different for every blast
    for (const [color, size] of [["#ff8a2a", 1.5], ["#ffe27a", 1.15], ["#ffffff", 0.7]]) {
      view.poly(f.lumps.flatMap(([, , lr], i) => [[lr * 2.1, i], [0.5, i + 0.5]]).map(([d, i]) => {
        const a = (i / f.lumps.length) * Math.PI * 2;
        return [f.x + Math.cos(a) * d * f.r * size, f.y + Math.sin(a) * d * f.r * size * 0.85];
      }), color);
    }
    return;
  }
  // Layers from the outside in; each fades away before the one behind it, leaving smoke
  for (const [color, size, until] of [["#3a2233", 1.12, 1], ["#a3241c", 1, 0.82], ["#ff5a2a", 0.84, 0.68], ["#ffa03c", 0.64, 0.52], ["#fff0a8", 0.4, 0.36]]) {
    if (t > until) continue;
    const shrink = 1 - Math.max(0, t / until - 0.55) * 1.6;
    for (const [lx, ly, lr, late] of f.lumps) {
      const r = swell * lr * size * Math.max(0, shrink - late * t);
      if (r >= 1) view.disc(f.x + lx * swell, f.y + ly * swell - t * f.r * 0.7, r, color);
    }
  }
  if (t < 0.4 && f.r > 20) { // shock wave racing along the road
    const reach = f.r * (0.8 + t * 5);
    ctx.globalAlpha = 0.6 - t * 1.4;
    for (const side of [-1, 1]) box(f.x + side * reach - 5, GROUND - 3, 10, 3, "#ffe9c9");
    ctx.globalAlpha = 1;
  }
}
function drawPart(q) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(q.x), Math.round(q.y - (q.down ? 3 : 0)));
  ctx.rotate((Math.round((q.angle / Math.PI) * 8) * Math.PI) / 8);
  ctx.drawImage(q.art.canvas, -Math.round(q.art.w / 2), -Math.round(q.art.h / 2));
  ctx.restore();
}
function drawMissile(m) {
  const c = Math.cos(m.angle), n = Math.sin(m.angle);
  view.line(m.x - c * 8, m.y - n * 8, m.x + c * 8, m.y + n * 8, "#0d0812", 5);
  view.line(m.x - c * 7, m.y - n * 7, m.x + c * 6, m.y + n * 6, "#d8d4c0", 3);
  box(m.x + c * 7 - 1, m.y + n * 7 - 1, 3, 3, "#ff2638");
  view.disc(m.x - c * 11, m.y - n * 11, 3, "#ff8a2a"); view.disc(m.x - c * 10, m.y - n * 10, 1.5, "#fff6c8");
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  stamp(SKY, 0, 0);
  if (game.shake > 0) ctx.translate(Math.round(rand(-3, 3)), Math.round(rand(-2, 2)));
  scroll(FAR_CITY, 0.05);
  scroll(NEAR_CITY, 0.14);
  // Fires burning in the city, and embers on the wind
  for (const fx of [100, 290, 530, 845]) {
    const x = ((((fx - game.distance * 0.14) % 960) + 960) % 960) - 20;
    if (x < W) flames(x, GROUND - 4, 20, 20);
  }
  scroll(PALMS, 0.36);
  for (let i = 0; i < 26; i++) {
    const x = W - ((game.distance * (0.3 + (i % 4) * 0.15) + game.time * (18 + i) + i * 97) % (W + 10));
    box(x, 60 + ((i * 53) % 140) + Math.sin(game.time * 2 + i) * 6, i % 5 ? 1 : 2, 1, i % 3 ? "#ff9d3c" : "#ffe27a");
  }
  ctx.drawImage(ROAD.canvas, 0, GROUND, 960, H - GROUND, -Math.floor(game.distance % 960), GROUND, 960, H - GROUND);
  ctx.drawImage(ROAD.canvas, 0, GROUND, 960, H - GROUND, 960 - Math.floor(game.distance % 960), GROUND, 960, H - GROUND);

  for (const c of game.scorches) {
    ctx.globalAlpha = 0.55; box(c.x - c.w / 2, GROUND + 2, c.w, 3, "#0d0812"); box(c.x - c.w * 0.35, GROUND + 5, c.w * 0.7, 3, "#0d0812"); ctx.globalAlpha = 1;
  }
  for (const c of game.holes) stamp(c.art, c.x - 10, GROUND - 10);
  for (const b of game.blocks) {
    if (b.kind === "car") flames(b.x + 14, GROUND - 12, 36, 34);
    stamp(BLOCKS[b.kind], b.x, GROUND - b.h + 2);
    if (b.kind === "car") { flames(b.x + 20, GROUND - 14, 12, 14); flames(b.x + 46, GROUND - 9, 10, 12); }
  }
  for (const e of game.scorpions) {
    const pose = Math.floor(e.steps) % STRIDES, pic = SCORPIONS[e.size][pose];
    stamp(pic, e.x, GROUND - pic.h + 2);
    if (e.flash > 0) { ctx.globalAlpha = 0.45; stamp(SCORPIONS_HIT[e.size][pose], e.x, GROUND - pic.h + 2); ctx.globalAlpha = 1; }
  }
  for (const c of game.casings) {
    const flat = Math.floor(c.spin) % 2;
    if (c.small) { box(c.x, c.y, flat ? 3 : 1, flat ? 1 : 3, "#ffd75a"); continue; }
    box(c.x, c.y, flat ? 4 : 2, flat ? 2 : 4, "#8a5a1c"); box(c.x, c.y, flat ? 3 : 1, flat ? 1 : 3, "#ffd75a");
  }
  for (const d of game.drops) drawDrop(d);
  if (game.chopper) drawChopper(game.chopper);
  for (const s of game.shots) {
    view.line(s.x - s.vx * 0.022, s.y - s.vy * 0.022, s.x, s.y, s.drone ? "#19a8c8" : "#ff8c42", 1);
    view.line(s.x - s.vx * 0.008, s.y - s.vy * 0.008, s.x, s.y, s.drone ? "#c8fbff" : "#fff0a8", 2);
  }
  for (const m of game.missiles) drawMissile(m);
  for (const b of game.bullets) { view.line(b.x - b.vx * 0.035, b.y - b.vy * 0.035, b.x, b.y, "#ff5a2a", 2); box(b.x - 1, b.y - 1, 3, 3, "#fff6c8"); }

  const wrecked = game.mode === "over";
  if (!wrecked && !(game.safe > 0 && Math.floor(game.time * 14) % 2)) drawScout();
  if (!wrecked) drawDrone();
  for (const q of game.parts) drawPart(q);
  for (const f of game.fireballs) drawFireball(f);
  for (const b of game.bits) {
    const size = Math.max(1, Math.round(b.size * (0.4 + 0.6 * (b.life / b.full))));
    box(b.x - size / 2, b.y - size / 2, size, size, b.color);
  }

  for (const p of game.popups) text(p.words, p.x + p.size, p.y - Math.max(0, p.t) * 26 + p.size, p.size, "#1a0f24", "center"), text(p.words, p.x, p.y - Math.max(0, p.t) * 26, p.size, p.color, "center");
  drawRadio();

  if (game.mode !== "title") {
    text("SCORE " + String(score()).padStart(5, "0"), 10, 9, 3);
    text("BEST " + String(Math.max(best, score())).padStart(5, "0"), W - 10, 9, 2, "#ffd166", "right");
    for (let i = 0; i < SETTINGS.hull; i++) box(W - 22 - i * 15, 23, 12, 6, i < game.hull ? "#3ff2ff" : "#4d1f5c");
    // Missile status: fills while reloading, turns red when there is nothing to lock on to
    const ready = game.rearm === 0, lock = game.chopper && game.chopper.phase !== "fall";
    text("SAM", 10, 30, 2, game.noLock > 0 ? "#ff4d5e" : "#fff4d6");
    box(38, 31, 46, 8, "#2b1233"); box(39, 32, 44 * (1 - game.rearm / SETTINGS.missileDelay), 6, ready ? (lock ? "#b6ff3c" : "#8a9a6a") : "#ff8a2a");
    if (game.noLock > 0) text("NO TARGET", 90, 30, 2, "#ff4d5e");
    else if (ready && lock && Math.floor(game.time * 6) % 2) text("LOCKED", 90, 30, 2, "#b6ff3c");
    let row = 46; // active power-ups and the time left on each
    for (const k in game.power) {
      if (!game.power[k]) continue;
      const words = k === "multiplier" ? "SCORE X" + game.multiplier : { camo: "CAMO", invincible: "INVINCIBLE", drone: "DRONE" }[k], full = SETTINGS.powerSeconds[k];
      text(words, 10, row, 2, POWERS[k].color);
      box(94, row + 2, 46, 6, "#2b1233"); box(95, row + 3, 44 * (game.power[k] / full), 4, POWERS[k].color);
      row += 14;
    }
    if (game.shield) text("FORCE FIELD", 10, row, 2, POWERS.shield.color);
    if (muted) text("MUTED", W - 10, 34, 2, "#ffd166", "right");
  }
  const flash = Math.floor(game.time * 2.5) % 2 === 0;
  if (game.mode === "title") {
    title("PIXEL PATROL", 28, 8, "#ffd166");
    title("THE MACHINES ARE OFF THE LEASH", 78, 2, "#fff4d6");
    if (flash) title("PRESS SPACE OR TAP", 132, 3, "#fff4d6");
    if (best) title("BEST " + best, 156, 2, "#ffd166");
  } else if (game.mode === "paused") {
    title("PAUSED", 100, 7, "#ffd166");
  } else if (wrecked) {
    title("GAME OVER", 70, 8, "#ffd166");
    title(game.newBest ? "NEW BEST: " + score() + "!" : "SCORE " + score(), 122, 3, "#fff4d6");
    if (flash && game.overFor > 0.8) title("PRESS SPACE OR TAP", 148, 3, "#fff4d6");
  }
}

// ---------- Controls ----------
const KEYS = { Space: "jump", ArrowUp: "jump", KeyW: "jump", KeyX: "gun", ArrowRight: "gun", KeyZ: "missile" };

function press(action) {
  wakeAudio();
  if (game.mode === "title" || (game.mode === "over" && game.overFor > 0.8)) return startGame();
  if (game.mode === "paused") return resume();
  held[action] = tapped[action] = true;
}
function pause() {
  held.jump = held.gun = held.missile = false;
  if (game.mode !== "playing") return;
  game.mode = "paused";
  pauseRadio(true);
}
function resume() {
  game.mode = "playing";
  pauseRadio(false);
}

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (KEYS[e.code]) { e.preventDefault(); if (!e.repeat) press(KEYS[e.code]); }
  if (e.repeat) return;
  if (e.code === "KeyM") { muted = !muted; if (game.radio.call && game.radio.call.clip) game.radio.call.clip.muted = muted; }
  if (e.code === "KeyP") game.mode === "paused" ? resume() : pause();
  if (e.code === "KeyC") hangUp();
});
addEventListener("keyup", (e) => { if (KEYS[e.code]) held[KEYS[e.code]] = false; });

// Touch or mouse: left half jumps, lower right fires the gun, upper right fires a missile. Each finger is tracked separately.
const fingers = new Map();
addEventListener("pointerdown", (e) => {
  const action = e.clientX < innerWidth / 2 ? "jump" : e.clientY < innerHeight / 2 ? "missile" : "gun";
  fingers.set(e.pointerId, action);
  press(action);
});
for (const type of ["pointerup", "pointercancel"]) {
  addEventListener(type, (e) => {
    const action = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (action && ![...fingers.values()].includes(action)) held[action] = false;
  });
}
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("blur", pause);

// ---------- Main loop: rules run in fixed steps so the game plays the same on every screen ----------
const STEP = 1 / 120;
let previous = 0, owed = 0;
function loop(now) {
  owed += Math.min(0.1, (now - previous) / 1000);
  previous = now;
  while (owed >= STEP) { update(STEP); owed -= STEP; }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame((now) => { previous = now; loop(now); });
