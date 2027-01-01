// Pixel Patrol. Sections: settings, art, sound, game rules, drawing, controls, main loop.
"use strict";

// ---------- Settings: change these numbers to change how the game feels ----------
const SETTINGS = {
  startSpeed: 95,      // how fast the desert scrolls (pixels per second)
  topSpeed: 190,
  speedGain: 1.4,      // extra speed gained every second
  jumpPower: 225,
  gravity: 560,
  hull: 3,             // hits you can take
  fireDelay: 0.24,     // seconds between shots
  safeTime: 1.6,       // seconds you can't be hurt after a hit
  scorpionPoints: 50,
  giantPoints: 150,
  giantsAppearAt: 400, // score when the giant scorpions arrive
};

const W = 320, H = 180, GROUND = 146, PLAYER_X = 44;
const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");

// ---------- Art: each letter is one pixel, colored by PALETTE ----------
const PALETTE = {
  d: "#26331f", g: "#6f8f3f", l: "#a9c25d", w: "#9fe8ff", k: "#17131f", s: "#8d8799",
  r: "#ff4d5e", p: "#2a0f26", o: "#ff8c42", y: "#ffe066",
};
const ART = {
  scout: [
    "...........ddddd..............",
    "..........dlllggd.............",
    "..........dgggggdddddddddddd..",
    "..........dgggggdsssssssssss..",
    "....ddddddddddddddddddd.......",
    "...dllllllllllllllllllldd.....",
    "..dgggggggggggggggggggggwwd...",
    "..dggdggdggggggggggggggggwwd..",
    "..dggggggggggggggggggggggggld.",
    "..dgggggggggggggggggggggggggd.",
    "...dggggggggggggggggggggggdd..",
    "....dddddddddddddddddddddd....",
  ],
  wheelA: [".kkkk.", "kksskk", "ksyssk", "ksssyk", "kksskk", ".kkkk."],
  wheelB: [".kkkk.", "kksskk", "kssysk", "kyyssk", "kksskk", ".kkkk."],
  scorpionA: [
    "......pppppp............",
    "....pprrrrrrpp..........",
    "...prrpppppprrp.........",
    "..yyrp......prrp........",
    "..oy.........prrp.......",
    "..o...........prp.......",
    "..............prrp......",
    "..pp...........prp......",
    ".prrp....pppppprrp......",
    "prppp..pprrrrrrrrrp.....",
    "prp...prrrrrrrrrrrrp....",
    "prrpppryyrrpprrpprrp....",
    ".prrrrryyrrrrrrrrrrp....",
    "..pppprrrrrrrrrrrpp.....",
    ".....p.pp..pp..pp.p.....",
    "....p..p..p..p..p..p....",
  ],
};
// Second walking frame: same scorpion, different feet.
ART.scorpionB = ART.scorpionA.slice(0, 14).concat([
  "......pp..pp..pp..p.....",
  "......p..p..p..p...p....",
]);

// 3x5 pixel font: five digits per letter, one per row, each digit a 3-bit pattern.
const FONT = {
  A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553",
  H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "65555",
  O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557",
  V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247",
  0: "75557", 1: "26227", 2: "71747", 3: "71317", 4: "55711", 5: "74717", 6: "74757",
  7: "71122", 8: "75757", 9: "75717", "!": "22202", ":": "02020", "-": "00700",
};

// ---------- Sound: made from simple beeps, no audio files ----------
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
const SOUND = {
  jump: () => beep(180, 520, 0.16),
  fire: () => beep(900, 220, 0.09, "square", 0.035),
  clank: () => beep(320, 240, 0.06, "triangle", 0.1),
  boom: () => beep(220, 40, 0.28, "sawtooth", 0.09),
  hurt: () => beep(300, 60, 0.4, "square", 0.08),
  start: () => [262, 330, 392, 523].forEach((n, i) => beep(n, n, 0.1, "square", 0.05, i * 0.09)),
  over: () => [392, 330, 262, 131].forEach((n, i) => beep(n, n, 0.18, "square", 0.05, i * 0.16)),
};

// ---------- Game rules ----------
// The high score lives in this browser only. Some browsers block storage, hence try/catch.
let best = 0;
try { best = Number(localStorage.getItem("pixel-patrol-best")) || 0; } catch {}

const held = { jump: false, fire: false };
let game = newGame("title");

function newGame(mode) {
  return {
    mode, // "title", "playing", "paused" or "over"
    time: 0, overFor: 0, speed: SETTINGS.startSpeed, distance: 0, bonus: 0, hull: SETTINGS.hull,
    y: 0, vy: 0, safe: 0, reload: 0, shake: 0, newBest: false,
    untilNext: 260, craters: [], scorpions: [], shots: [], bits: [],
  };
}
const score = () => Math.floor(game.distance / 10) + game.bonus;

function startGame() {
  game = newGame("playing");
  SOUND.start();
}

function spawn() {
  const roll = Math.random();
  if (roll < 0.4) {
    game.craters.push({ x: W + 10, w: 20 + Math.random() * 14 });
  } else {
    const giant = score() >= SETTINGS.giantsAppearAt && roll > 0.8;
    const size = giant ? 2 : 1;
    game.scorpions.push({ x: W + 10, w: 20 * size, h: 16 * size, size, hp: giant ? 4 : 1, flash: 0 });
  }
  // Gaps are measured in seconds, so there is always time to react as speed rises.
  // Giants are too tall to jump, so they get extra room for shooting.
  const last = game.scorpions[game.scorpions.length - 1];
  const extra = last && last.size === 2 && last.x > W ? 0.8 : 0;
  game.untilNext = game.speed * (1.2 + extra + Math.random() * 0.9);
}

function explode(x, y, count) {
  for (let i = 0; i < count; i++) {
    game.bits.push({
      x, y, vx: Math.random() * 160 - 80, vy: -Math.random() * 130,
      life: 0.3 + Math.random() * 0.5, color: ["#ffe066", "#ff8c42", "#c2334d"][i % 3],
    });
  }
}

function takeHit() {
  game.hull--;
  game.safe = SETTINGS.safeTime;
  game.shake = 0.3;
  explode(PLAYER_X + 14, GROUND - game.y - 8, 14);
  if (game.hull > 0) return SOUND.hurt();
  game.mode = "over";
  SOUND.over();
  if (score() > best) {
    best = score();
    game.newBest = true;
    try { localStorage.setItem("pixel-patrol-best", best); } catch {}
  }
}

function update(dt) {
  if (game.mode === "paused") return;
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt);
  for (const b of game.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 300 * dt; b.life -= dt; }
  game.bits = game.bits.filter((b) => b.life > 0);

  if (game.mode === "title") { game.distance += 40 * dt; return; }
  if (game.mode === "over") { game.overFor += dt; return; }

  const move = game.speed * dt;
  game.speed = Math.min(SETTINGS.topSpeed, game.speed + SETTINGS.speedGain * dt);
  game.distance += move;
  game.safe = Math.max(0, game.safe - dt);
  game.reload = Math.max(0, game.reload - dt);

  // Jumping
  if (held.jump && game.y === 0) { game.vy = SETTINGS.jumpPower; SOUND.jump(); }
  game.y += game.vy * dt;
  game.vy -= SETTINGS.gravity * dt;
  if (game.y <= 0) { game.y = 0; game.vy = 0; }

  // Firing
  if (held.fire && game.reload === 0) {
    game.shots.push({ x: PLAYER_X + 29, y: GROUND - game.y - 14 });
    game.reload = SETTINGS.fireDelay;
    SOUND.fire();
  }
  for (const s of game.shots) s.x += 300 * dt;

  // The world slides left; scorpions also walk toward you
  game.untilNext -= move;
  if (game.untilNext <= 0) spawn();
  for (const c of game.craters) c.x -= move;
  for (const e of game.scorpions) { e.x -= move + 18 * dt; e.flash = Math.max(0, e.flash - dt); }

  // Shots hitting scorpions
  for (const s of game.shots) {
    const e = game.scorpions.find((e) => e.hp > 0 && s.x + 5 > e.x && s.x < e.x + e.w && s.y > GROUND - e.h);
    if (!e) continue;
    s.x = W + 99;
    e.hp--;
    e.flash = 0.08;
    if (e.hp > 0) { SOUND.clank(); continue; }
    game.bonus += e.size === 2 ? SETTINGS.giantPoints : SETTINGS.scorpionPoints;
    explode(e.x + e.w / 2, GROUND - e.h / 2, 12 * e.size);
    SOUND.boom();
  }

  // Things hitting you (boxes are a little smaller than the art, in your favor)
  if (game.safe === 0) {
    const bitten = game.scorpions.some((e) =>
      e.hp > 0 && e.x + 3 < PLAYER_X + 26 && e.x + e.w - 3 > PLAYER_X + 4 && game.y < e.h - 4);
    const fell = game.y === 0 && game.craters.some((c) =>
      PLAYER_X + 15 > c.x + 2 && PLAYER_X + 15 < c.x + c.w - 2);
    if (fell) game.vy = SETTINGS.jumpPower * 0.8;
    if (bitten || fell) takeHit();
  }

  game.shots = game.shots.filter((s) => s.x < W);
  game.craters = game.craters.filter((c) => c.x + c.w > -10);
  game.scorpions = game.scorpions.filter((e) => e.hp > 0 && e.x + e.w > -20);
}

// ---------- Drawing ----------
function box(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
function sprite(art, x, y, size = 1, tint) {
  x = Math.round(x); y = Math.round(y);
  art.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== ".") box(x + c * size, y + r * size, size, size, tint || PALETTE[row[c]]);
    }
  });
}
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
// A row of repeating mesas that scrolls slower than the ground, which gives depth.
function mesas(rate, spacing, height, color) {
  const shift = (game.distance * rate) % spacing;
  for (let i = -1; i <= W / spacing + 1; i++) {
    const x = i * spacing - shift;
    for (let step = 0; step < 4; step++) {
      box(x - step * 5, GROUND - height + step * step * 3, Math.round(spacing * 0.45) + step * 10, height, color);
    }
  }
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ["#2b1746", "#4d1f5c", "#7f2a62", "#b83f5b", "#e5654c", "#f79a4b"].forEach((c, i) => box(0, i * 25, W, 26, c));
  for (let i = 0; i < 28; i++) box((i * 83) % W, 24 + (i * 37) % 44, 1, 1, i % 3 ? "#b98fc4" : "#fff4d6");
  // Setting sun with stripes cut out of it
  for (let r = -24; r <= 24; r++) {
    if (r > 4 && r % 5 === 0) continue;
    const half = Math.floor(Math.sqrt(24 * 24 - r * r));
    box(232 - half, 100 + r, half * 2, 1, "#ffd166");
  }
  if (game.shake > 0) ctx.translate(Math.round(Math.random() * 4 - 2), Math.round(Math.random() * 4 - 2));

  mesas(0.12, 110, 40, "#8c2f5a");
  mesas(0.3, 74, 20, "#5c2149");
  box(-4, GROUND, W + 8, H - GROUND + 4, "#c8783c");
  box(-4, GROUND, W + 8, 2, "#f2b05e");
  for (let i = 0; i < 26; i++) {
    const x = W - ((game.distance + i * 61) % (W + 20));
    box(x, GROUND + 7 + (i * 11) % 26, 3 + (i % 3) * 2, 1, i % 2 ? "#a65a2e" : "#e09a52");
  }
  for (const c of game.craters) {
    for (let r = 0; r < 12; r++) box(c.x + r * 0.7, GROUND + r, Math.max(1, Math.round(c.w - r * 1.4)), 1, r < 2 ? "#6b2f2a" : "#2b1233");
  }
  for (const e of game.scorpions) {
    const frame = Math.floor(game.time * 8) % 2 ? ART.scorpionA : ART.scorpionB;
    sprite(frame, e.x, GROUND - e.h + 1, e.size, e.flash > 0 ? "#ffffff" : null);
  }
  for (const s of game.shots) { box(s.x, s.y, 6, 2, "#ffe066"); box(s.x - 3, s.y, 3, 2, "#ff8c42"); }

  const wrecked = game.mode === "over";
  const blink = game.safe > 0 && Math.floor(game.time * 14) % 2;
  if (!wrecked && !blink) {
    const y = GROUND - game.y, bump = game.y === 0 && Math.floor(game.distance / 9) % 4 === 0 ? 1 : 0;
    sprite(ART.scout, PLAYER_X, y - 15 - bump);
    const wheel = Math.floor(game.distance / 6) % 2 ? ART.wheelA : ART.wheelB;
    [3, 9, 16, 22].forEach((wx) => sprite(wheel, PLAYER_X + wx, y - 5));
  }
  for (const b of game.bits) box(b.x, b.y, 2, 2, b.color);

  if (game.mode !== "title") {
    text("SCORE " + String(score()).padStart(5, "0"), 8, 8, 2);
    text("BEST " + String(Math.max(best, score())).padStart(5, "0"), W - 8, 8, 1, "#ffd166", "right");
    for (let i = 0; i < SETTINGS.hull; i++) box(W - 15 - i * 10, 17, 7, 5, i < game.hull ? "#a9c25d" : "#4d1f5c");
    if (muted) text("MUTED", 8, 22, 1, "#ffd166");
  }
  const flash = Math.floor(game.time * 2.5) % 2 === 0;
  if (game.mode === "title") {
    title("PIXEL PATROL", 34, 5, "#ffd166");
    title("BEWARE THE ROBOT SCORPIONS", 70, 1, "#fff4d6");
    if (flash) title("PRESS SPACE OR TAP", 112, 2, "#fff4d6");
    if (best) title("BEST " + best, 130, 1, "#ffd166");
  } else if (game.mode === "paused") {
    title("PAUSED", 70, 4, "#ffd166");
  } else if (wrecked) {
    title("GAME OVER", 50, 5, "#ffd166");
    title(game.newBest ? "NEW BEST: " + score() + "!" : "SCORE " + score(), 84, 2, "#fff4d6");
    if (flash && game.overFor > 0.8) title("PRESS SPACE OR TAP", 108, 2, "#fff4d6");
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
