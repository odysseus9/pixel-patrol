// Pixel Patrol rules. Sections: settings, font, sound, game rules, drawing, controls, main loop.
// The pictures themselves are in art.js.
"use strict";

// ---------- Settings: change these numbers to change how the game feels ----------
const SETTINGS = {
  startSpeed: 155,       // how fast the road scrolls (pixels per second)
  topSpeed: 290,
  speedGain: 2.2,        // extra speed gained every second
  jumpPower: 360,
  gravity: 840,
  hull: 3,               // hits you can take
  fireDelay: 0.2,        // seconds between shots
  safeTime: 1.6,         // seconds you can't be hurt after a hit
  scorpionHealth: 2, scorpionPoints: 50,
  giantHealth: 6, giantPoints: 150, giantsAppearAt: 500,
  chopperHealth: 10, chopperPoints: 200,
  firstChopper: 5,       // seconds before the first gunship
  chopperGap: [3.5, 6],  // shortest and longest quiet time between gunships
  burstRounds: 6,        // chain gun bullets per burst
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
};

// ---------- Sound: made from simple beeps and static, no audio files ----------
let audio = null, muted = false;
function wakeAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!audio && Ctx) audio = new Ctx();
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
  osc.connect(gain).connect(audio.destination);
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
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start(t);
  src.stop(t + seconds);
}
const SOUND = {
  jump: () => { hiss(0.35, 2600, 0.22); beep(70, 300, 0.18, "sawtooth", 0.05); },
  land: () => { hiss(0.15, 500, 0.2); beep(90, 45, 0.12, "triangle", 0.12); },
  fire: () => beep(900, 220, 0.08, "square", 0.03),
  clank: () => beep(420, 260, 0.05, "triangle", 0.09),
  boom: () => { hiss(0.4, 320, 0.4); beep(180, 35, 0.35, "sawtooth", 0.08); },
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

const held = { jump: false, fire: false };
let game = newGame("title");

function newGame(mode) {
  return {
    mode, // "title", "playing", "paused" or "over"
    time: 0, overFor: 0, speed: SETTINGS.startSpeed, distance: 0, bonus: 0, hull: SETTINGS.hull,
    y: 0, vy: 0, safe: 0, reload: 0, shake: 0, newBest: false,
    sinceJump: 9, jumpedAt: 0, squash: 0, gunAngle: -0.5,
    untilNext: 330, untilChopper: SETTINGS.firstChopper, chopper: null,
    holes: [], blocks: [], scorpions: [], shots: [], bullets: [], casings: [], bits: [],
  };
}
const score = () => Math.floor(game.distance / 15) + game.bonus;

function startGame() {
  game = newGame("playing");
  SOUND.start();
}

// ---- Particles: sparks, smoke, gas and dust ----
function puff(x, y, vx, vy, life, color, size = 2, fall = 0) {
  if (game.bits.length < 420) game.bits.push({ x, y, vx, vy, life, full: life, color, size, fall });
}
function explode(x, y, count) {
  for (let i = 0; i < count; i++) {
    puff(x + rand(-8, 8), y + rand(-6, 6), rand(-150, 150), rand(-210, 40), rand(0.3, 0.9), ["#fff0a8", "#ffb04a", "#ff5a2a", "#8f1622"][i % 4], i % 3 ? 2 : 4, 320);
    if (i % 2) puff(x + rand(-12, 12), y, rand(-40, 30), rand(-70, -15), rand(0.6, 1.3), i % 4 ? "#3a2233" : "#5a3344", 6);
  }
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
    extra = giant ? 0.5 : 0; // giants are too tall to jump, so they get extra room for shooting
    game.scorpions.push({
      x: W + 14, w: width, size, tall: giant ? 999 : 26, flash: 0, steps: Math.random() * 8,
      hp: giant ? SETTINGS.giantHealth : SETTINGS.scorpionHealth,
    });
  }
  // Gaps are measured in seconds, so there is always time to land and react as speed rises.
  const rush = (game.speed - SETTINGS.startSpeed) / (SETTINGS.topSpeed - SETTINGS.startSpeed);
  game.untilNext = width + game.speed * (1.1 + extra - rush * 0.1 + Math.random() * 0.75);
}

// ---- The gunship: swoop in, spin up, fire two bursts, then roar off over your head ----
function updateChopper(dt, move) {
  const h = game.chopper;
  if (!h) {
    game.untilChopper -= dt;
    if (game.untilChopper > 0) return;
    const hp = SETTINGS.chopperHealth + Math.min(8, Math.floor(score() / 1500));
    game.chopper = { phase: "in", t: 0, x: W + 70, y: 40, tilt: 0, hp, flash: 0, fired: 0, beat: 0, aim: 0, recoil: 0, hoverX: rand(335, 375), hoverY: rand(84, 104) };
    return;
  }
  h.t += dt;
  h.flash = Math.max(0, h.flash - dt);
  h.recoil = Math.max(0, h.recoil - dt);
  h.beat += dt;
  if (h.beat > 0.11 && h.phase !== "fall") { h.beat = 0; SOUND.rotor(); }
  const aimX = PLAYER_X + 36, aimY = GROUND - 14, gunX = h.x - 35, gunY = h.y + 12;

  if (h.phase === "in") {
    const t = Math.min(1, h.t / 1.15), ease = 1 - (1 - t) ** 2;
    h.x = mix(W + 70, h.hoverX, ease);
    h.y = mix(30, h.hoverY, ease) + Math.sin(t * Math.PI) * 34;
    h.tilt = 0.28 * (1 - t) - Math.sin(t * Math.PI) * 0.08;
    if (t === 1) { h.phase = "hover"; h.t = 0; }
  } else if (h.phase === "hover") {
    h.x = h.hoverX + Math.sin(h.t * 2.2) * 9;
    h.y = h.hoverY + Math.sin(h.t * 3.4) * 5;
    h.tilt = mix(h.tilt, 0.1, dt * 5);
    // Each 1.45 second cycle: a red aiming beam for 0.6s, a burst, then a pause
    const cycle = Math.floor(h.t / 1.45), into = h.t % 1.45;
    h.aim = into < 0.6 ? into / 0.6 : 0;
    if (h.aim && Math.floor(into * 10) !== Math.floor((into - dt) * 10)) SOUND.lockOn();
    const due = cycle * SETTINGS.burstRounds + Math.min(SETTINGS.burstRounds, Math.max(0, Math.floor((into - 0.6) / 0.06)));
    if (h.fired < due) {
      h.fired++;
      h.recoil = 0.05;
      const a = Math.atan2(aimY - gunY, aimX - gunX) + rand(-0.05, 0.05);
      game.bullets.push({ x: gunX, y: gunY, vx: Math.cos(a) * 390, vy: Math.sin(a) * 390 });
      game.casings.push({ x: h.x - 27, y: h.y + 13, vx: rand(20, 90), vy: rand(-90, -20), spin: Math.random() * 4, landed: false });
      SOUND.chainGun();
    }
    if (h.t >= 2.9) { h.phase = "out"; h.t = 0; h.aim = 0; h.fromX = h.x; h.fromY = h.y; }
  } else if (h.phase === "out") {
    const t = h.t / 1.5;
    h.x = h.fromX - 480 * t * t;
    h.y = h.fromY + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 10 - 95 * t * t;
    h.tilt = mix(h.tilt, 0.24, dt * 4);
    if (h.x < -80) retireChopper();
  } else { // "fall": shot down, trailing smoke until it hits the road
    h.x -= move * 0.55;
    h.vy += 260 * dt;
    h.y += h.vy * dt;
    h.tilt += dt * 0.5;
    if (Math.random() < 0.5) puff(h.x + rand(-10, 10), h.y - 6, rand(-20, 20), -50, 0.9, "#3a2233", 7);
    if (Math.random() < 0.4) puff(h.x + rand(-14, 14), h.y, rand(-20, 20), -30, 0.4, "#ff8a2a", 4);
    if (h.y > GROUND - 14) { explode(h.x, GROUND - 14, 60); game.shake = 0.35; SOUND.boom(); retireChopper(); }
  }
}
function retireChopper() {
  game.chopper = null;
  game.untilChopper = rand(...SETTINGS.chopperGap);
}

function takeHit() {
  game.hull--;
  game.safe = SETTINGS.safeTime;
  game.shake = 0.3;
  explode(PLAYER_X + 34, GROUND - game.y - 14, 22);
  if (game.hull > 0) return SOUND.hurt();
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

const gunMount = () => [PLAYER_X + 32, GROUND - game.y - 32];

function update(dt) {
  if (game.mode === "paused") return;
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt);
  for (const b of game.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.fall * dt; b.life -= dt; }
  game.bits = game.bits.filter((b) => b.life > 0);

  if (game.mode === "title") { game.distance += 70 * dt; return; }
  if (game.mode === "over") { game.overFor += dt; return; }

  const move = game.speed * dt;
  game.speed = Math.min(SETTINGS.topSpeed, game.speed + SETTINGS.speedGain * dt);
  game.distance += move;
  game.safe = Math.max(0, game.safe - dt);
  game.reload = Math.max(0, game.reload - dt);
  game.squash = Math.max(0, game.squash - dt);
  game.sinceJump += dt;

  // Jumping
  if (held.jump && game.y === 0) launch(SETTINGS.jumpPower);
  const wasUp = game.y > 0;
  game.y += game.vy * dt;
  game.vy -= SETTINGS.gravity * dt;
  if (game.y <= 0) {
    game.y = 0; game.vy = 0;
    if (wasUp) {
      game.squash = 0.16;
      SOUND.land();
      for (let i = 0; i < 12; i++) puff(PLAYER_X + rand(4, 62), GROUND, rand(-90, 50), rand(-45, -5), rand(0.2, 0.5), i % 2 ? "#d9a071" : "#8a5a55", 3);
    }
  }
  if (game.y > 34 && game.vy > 0 && Math.random() < 0.3) puff(PLAYER_X + PISTONS[Math.floor(Math.random() * 3)], GROUND - game.y - 4, rand(-40, 0), 60, 0.25, "#bff8ff", 2);

  // The world slides left; scorpions also walk toward you
  game.untilNext -= move;
  if (game.untilNext <= 0) spawn();
  for (const t of [...game.holes, ...game.blocks]) t.x -= move;
  for (const e of game.scorpions) { e.x -= move + 26 * dt; e.steps += dt * (e.size > 1 ? 9 : 14); e.flash = Math.max(0, e.flash - dt); }
  for (const b of game.blocks) {
    if (b.kind === "car" && Math.random() < dt * 14) puff(b.x + rand(18, 46), GROUND - 34, rand(-14, 14), rand(-70, -40), rand(0.6, 1.3), "#2b1828", Math.random() < 0.5 ? 5 : 8);
  }
  updateChopper(dt, move);

  // Firing: the cannon shoots ahead, and the roof gun tracks any gunship by itself
  const h = game.chopper, target = h && h.phase !== "fall" && h.x < W + 30 && h.x > PLAYER_X + 20 ? h : null;
  const [mx, my] = gunMount();
  const want = target ? Math.atan2(target.y - my, target.x - mx) : -0.5;
  game.gunAngle = mix(game.gunAngle, want, Math.min(1, dt * 14));
  if (held.fire && game.reload === 0) {
    game.reload = SETTINGS.fireDelay;
    game.shots.push({ x: PLAYER_X + 66, y: GROUND - game.y - 27, vx: 460, vy: 0 });
    puff(PLAYER_X + 70, GROUND - game.y - 26, 60, 0, 0.06, "#fff0a8", 6);
    if (target) {
      const a = game.gunAngle;
      game.shots.push({ x: mx + Math.cos(a) * 16, y: my + Math.sin(a) * 16, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, air: true });
    }
    SOUND.fire();
  }
  for (const s of game.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }

  // Your shots landing
  for (const s of game.shots) {
    if (s.air) {
      if (!target || Math.abs(s.x - target.x) > 34 || Math.abs(s.y - target.y) > 18) continue;
      s.gone = true;
      target.hp--;
      target.flash = 0.06;
      for (let i = 0; i < 3; i++) puff(s.x, s.y, rand(-80, 40), rand(-60, 60), 0.25, "#ffb04a");
      if (target.hp > 0) { SOUND.clank(); continue; }
      if (target.phase === "fall") continue;
      target.phase = "fall"; target.vy = -40; target.aim = 0;
      game.bonus += SETTINGS.chopperPoints;
      explode(target.x, target.y, 30);
      SOUND.boom();
      continue;
    }
    const e = game.scorpions.find((e) => e.hp > 0 && s.x + 6 > e.x + 6 * e.size && s.x < e.x + e.w - 8 && s.y > GROUND - 46 * e.size);
    if (!e) continue;
    s.gone = true;
    e.hp--;
    e.flash = 0.06;
    for (let i = 0; i < 4; i++) puff(s.x + 4, s.y, rand(-90, 20), rand(-90, 40), 0.25, i % 2 ? "#3ff2ff" : "#ffb04a", 2, 200);
    if (e.hp > 0) { SOUND.clank(); continue; }
    game.bonus += e.size > 1 ? SETTINGS.giantPoints : SETTINGS.scorpionPoints;
    explode(e.x + e.w / 2, GROUND - 20 * e.size, 24 * e.size);
    SOUND.boom();
  }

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

  // Things hitting you (boxes are smaller than the art, in your favor)
  if (game.safe === 0) {
    const left = PLAYER_X + 12, right = PLAYER_X + 56, top = GROUND - game.y - 29, bottom = GROUND - game.y - 3;
    const fell = game.y === 0 && game.holes.some((c) => PLAYER_X + 36 > c.x + 5 && PLAYER_X + 30 < c.x + c.w - 5);
    const crashed = game.blocks.some((b) => b.x + 9 < right && b.x + b.w - 9 > left && game.y < b.h - 9);
    const bitten = game.scorpions.some((e) => e.hp > 0 && e.x + 10 < right && e.x + e.w - 20 * e.size > left && game.y < e.tall);
    const round = game.bullets.find((b) => !b.gone && b.x > left && b.x < right && b.y > top && b.y < bottom);
    if (round) round.gone = true;
    if (fell) launch(SETTINGS.jumpPower * 0.85);
    if (fell || crashed || bitten || round) takeHit();
  }

  game.shots = game.shots.filter((s) => !s.gone && s.x < W + 10 && s.y > -10);
  game.bullets = game.bullets.filter((b) => !b.gone && b.x > -10);
  game.casings = game.casings.filter((c) => c.x > -5);
  for (const list of ["holes", "blocks", "scorpions"]) game[list] = game[list].filter((t) => t.x + t.w > -20 && t.hp !== 0);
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
const PISTONS = [18, 35, 51], PISTON_REACH = 36;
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
  const air = game.y > 0, y = GROUND - game.y;
  const squash = game.squash > 0 ? Math.round(Math.sin((game.squash / 0.16) * Math.PI) * 4) : 0;
  const bump = !air && Math.floor(game.distance / 14) % 5 === 0 ? 1 : 0;
  const bodyY = y - 8 + squash - bump, tilt = air ? (game.vy > 0 ? 0.1 : -0.05) : 0;
  drawPistons(bodyY);
  const turn = Math.floor(game.distance / 4) % 3;
  [3, 18, 37, 52].forEach((wx, i) => stamp(WHEELS[turn], PLAYER_X + wx, y - 14 + (air ? 3 : 0) + (air ? (1.5 - i) * tilt * 14 : 0)));
  if (tilt) stampTilted(ctx, SCOUT, PLAYER_X, bodyY - 28, tilt); else stamp(SCOUT, PLAYER_X, bodyY - 28);
  // Neon light spilling onto the road, and the exhaust glow
  if (!air) { ctx.globalAlpha = 0.35; box(PLAYER_X + 4, GROUND + 1, 60, 2, "#19c8e8"); ctx.globalAlpha = 1; }
  box(PLAYER_X - 3 - (Math.floor(game.time * 30) % 3) * 2, bodyY - 8, 5, 2, "#ff2e88");
  // Roof gun
  const mx = PLAYER_X + 32, my = bodyY - 24, a = game.gunAngle;
  view.line(mx, my, mx + Math.cos(a) * 16, my + Math.sin(a) * 16, "#0d0812", 4);
  view.line(mx, my, mx + Math.cos(a) * 15, my + Math.sin(a) * 15, "#8fa8ba", 2);
  view.disc(mx, my, 4, "#0d0812"); view.disc(mx, my, 3, "#55697d"); box(mx - 1, my - 1, 2, 2, "#3ff2ff");
}
function drawChopper(h) {
  const gunX = h.x - 35, gunY = h.y + 12;
  if (h.aim > 0 && Math.floor(h.t * 24) % 2) {
    const tx = PLAYER_X + 36, ty = GROUND - 14;
    for (let i = 0; i < 1; i += 0.02) box(mix(gunX, tx, i), mix(gunY, ty, i), 1, 1, "#ff2638");
    box(tx - 4, ty, 9, 1, "#ff2638"); box(tx, ty - 4, 1, 9, "#ff2638");
  }
  // Chain gun: three spinning barrels slung under the nose
  const a = Math.atan2(GROUND - 14 - gunY, PLAYER_X + 36 - gunX), kick = h.recoil > 0 ? 2 : 0;
  const bx = h.x - 33 + kick, by = h.y + 11, ex = bx + Math.cos(a) * 15, ey = by + Math.sin(a) * 15;
  view.line(bx, by, ex, ey, "#0d0812", 6);
  view.line(bx, by, ex, ey, Math.floor(game.time * 30) % 2 ? "#8d8799" : "#5f5765", 3);
  view.line(bx, by - 1, ex, ey - 1, "#d6cfdb", 1);
  if (h.recoil > 0) { view.disc(ex - 3, ey + 2, 6, "#ff8a2a"); view.disc(ex - 2, ey + 1, 3, "#fff6c8"); }
  stampTilted(ctx, h.flash > 0 ? CHOPPER_HIT : CHOPPER, h.x - 56, h.y - 24, h.tilt);
  // Rotors: blades sweep round, with a faint blur behind them
  const hubX = h.x - 3, hubY = h.y - 22, spin = game.time * (h.phase === "fall" ? 12 : 38), lean = -h.tilt;
  ctx.globalAlpha = 0.22; view.line(hubX - 54, hubY - 54 * lean, hubX + 54, hubY + 54 * lean, "#f3e2c0", 2); ctx.globalAlpha = 1;
  for (const k of [0, Math.PI / 2]) {
    const r = Math.cos(spin + k) * 54;
    view.line(hubX - r, hubY - r * lean, hubX + r, hubY + r * lean, "#1c1414", 2);
  }
  box(hubX - 4, hubY - 1, 9, 3, "#1c1414");
  const tx = h.x + 50, ty = h.y - 15 - 50 * h.tilt, tr = 9;
  view.line(tx - Math.cos(spin) * tr, ty - Math.sin(spin) * tr, tx + Math.cos(spin) * tr, ty + Math.sin(spin) * tr, "#1c1414", 2);
  view.line(tx + Math.sin(spin) * tr, ty - Math.cos(spin) * tr, tx - Math.sin(spin) * tr, ty + Math.cos(spin) * tr, "#1c1414", 2);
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

  for (const c of game.holes) stamp(c.art, c.x - 10, GROUND - 10);
  for (const b of game.blocks) {
    if (b.kind === "car") flames(b.x + 14, GROUND - 12, 36, 34);
    stamp(BLOCKS[b.kind], b.x, GROUND - b.h + 2);
    if (b.kind === "car") { flames(b.x + 20, GROUND - 14, 12, 14); flames(b.x + 46, GROUND - 9, 10, 12); }
  }
  for (const e of game.scorpions) {
    const set = e.flash > 0 ? SCORPIONS_HIT : SCORPIONS, pic = set[e.size][Math.floor(e.steps) % STRIDES];
    stamp(pic, e.x, GROUND - pic.h + 2);
  }
  for (const c of game.casings) {
    const flat = Math.floor(c.spin) % 2;
    box(c.x, c.y, flat ? 4 : 2, flat ? 2 : 4, "#8a5a1c"); box(c.x, c.y, flat ? 3 : 1, flat ? 1 : 3, "#ffd75a");
  }
  if (game.chopper) drawChopper(game.chopper);
  for (const s of game.shots) {
    const color = s.air ? "#3ff2ff" : "#ffe066", tail = s.air ? "#1785a8" : "#ff8c42";
    view.line(s.x - s.vx * 0.02, s.y - s.vy * 0.02, s.x, s.y, tail, 2);
    view.line(s.x, s.y, s.x + s.vx * 0.012, s.y + s.vy * 0.012, color, 2);
  }
  for (const b of game.bullets) { view.line(b.x - b.vx * 0.035, b.y - b.vy * 0.035, b.x, b.y, "#ff5a2a", 2); box(b.x - 1, b.y - 1, 3, 3, "#fff6c8"); }

  const wrecked = game.mode === "over";
  if (!wrecked && !(game.safe > 0 && Math.floor(game.time * 14) % 2)) drawScout();
  for (const b of game.bits) {
    const size = Math.max(1, Math.round(b.size * (0.4 + 0.6 * (b.life / b.full))));
    box(b.x - size / 2, b.y - size / 2, size, size, b.color);
  }

  if (game.mode !== "title") {
    text("SCORE " + String(score()).padStart(5, "0"), 10, 9, 3);
    text("BEST " + String(Math.max(best, score())).padStart(5, "0"), W - 10, 9, 2, "#ffd166", "right");
    for (let i = 0; i < SETTINGS.hull; i++) box(W - 22 - i * 15, 23, 12, 6, i < game.hull ? "#3ff2ff" : "#4d1f5c");
    if (muted) text("MUTED", 10, 30, 2, "#ffd166");
  }
  const flash = Math.floor(game.time * 2.5) % 2 === 0;
  if (game.mode === "title") {
    title("PIXEL PATROL", 28, 8, "#ffd166");
    title("THE WASTELAND HAS WINGS NOW", 78, 2, "#fff4d6");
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
const KEYS = { Space: "jump", ArrowUp: "jump", KeyW: "jump", KeyX: "fire", KeyF: "fire", ArrowRight: "fire" };

function press(action) {
  wakeAudio();
  if (game.mode === "title" || (game.mode === "over" && game.overFor > 0.8)) return startGame();
  if (game.mode === "paused") { game.mode = "playing"; return; }
  held[action] = true;
}
function pause() {
  held.jump = held.fire = false;
  if (game.mode === "playing") game.mode = "paused";
}

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (KEYS[e.code]) { e.preventDefault(); if (!e.repeat) press(KEYS[e.code]); }
  if (e.repeat) return;
  if (e.code === "KeyM") muted = !muted;
  if (e.code === "KeyP") game.mode === "paused" ? (game.mode = "playing") : pause();
});
addEventListener("keyup", (e) => { if (KEYS[e.code]) held[KEYS[e.code]] = false; });

// Touch or mouse: left half jumps, right half fires. Each finger is tracked separately.
const fingers = new Map();
addEventListener("pointerdown", (e) => {
  const action = e.clientX < innerWidth / 2 ? "jump" : "fire";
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
