// Pixel Patrol art. Everything is drawn by code, pixel by pixel; there are no image files.
// Each picture is painted once onto a hidden canvas at startup, then stamped on screen by game.js.
"use strict";

const W = 480, H = 300, GROUND = 214;

// ---------- Drawing tools (hard pixel edges, no smoothing) ----------
function makePic(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  return pen(canvas.getContext("2d"), w, h);
}
function pen(c, w, h) {
  const p = { c, w, h, canvas: c.canvas };
  p.box = (x, y, bw, bh, color) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(bw), Math.round(bh)); };
  p.disc = (cx, cy, r, color) => {
    c.fillStyle = color;
    for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
      const half = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
      const x0 = Math.round(cx - half);
      c.fillRect(x0, y, Math.max(1, Math.round(cx + half) - x0), 1);
    }
  };
  p.line = (x0, y0, x1, y1, color, t = 1) => {
    c.fillStyle = color;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), o = (t - 1) / 2;
    for (let i = 0; i <= n; i++) {
      c.fillRect(Math.round(x0 + ((x1 - x0) * i) / n - o), Math.round(y0 + ((y1 - y0) * i) / n - o), t, t);
    }
  };
  p.poly = (pts, color) => {
    c.fillStyle = color;
    const ys = pts.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const hits = [];
      pts.forEach(([ax, ay], i) => {
        const [bx, by] = pts[(i + 1) % pts.length], m = y + 0.5;
        if ((ay <= m) !== (by <= m)) hits.push(ax + ((m - ay) / (by - ay)) * (bx - ax));
      });
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const x0 = Math.round(hits[i]);
        c.fillRect(x0, y, Math.max(1, Math.round(hits[i + 1]) - x0), 1);
      }
    }
  };
  return p;
}
// Adds a one-pixel dark edge around a picture so it stands out from the background.
function outlined(pic, color = "#0d0812") {
  const out = makePic(pic.w, pic.h), tint = tinted(pic, color);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) out.c.drawImage(tint.canvas, dx, dy);
  out.c.drawImage(pic.canvas, 0, 0);
  return out;
}
function tinted(pic, color) {
  const out = makePic(pic.w, pic.h);
  out.c.drawImage(pic.canvas, 0, 0);
  out.c.globalCompositeOperation = "source-in";
  out.c.fillStyle = color;
  out.c.fillRect(0, 0, pic.w, pic.h);
  return out;
}
// Repeatable random numbers, so the scenery is the same every time you load the game.
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Blends a stack of colors top to bottom using a checker pattern, the way 8-bit artists did.
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function ditherFill(p, y0, y1, colors) {
  for (let y = y0; y < y1; y++) {
    const f = ((y - y0) / (y1 - y0)) * (colors.length - 1), i = Math.floor(f);
    for (let x = 0; x < p.w; x++) {
      const up = f - i > (DITHER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? 1 : 0;
      p.box(x, y, 1, 1, colors[Math.min(colors.length - 1, i + up)]);
    }
  }
}

// ---------- Backdrop ----------
const SKY = (() => {
  const p = makePic(W, H), r = dice(7);
  ditherFill(p, 0, GROUND, ["#160a2b", "#2c1046", "#571a57", "#8f2858", "#c83d4c", "#ee6a3a", "#ffa03c", "#ffd261"]);
  for (let i = 0; i < 70; i++) p.box(r() * W, 26 + r() * 46, 1, 1, r() < 0.3 ? "#ffe9c9" : "#9a6fb0");
  // Huge low sun, cut by bands of smog
  for (let y = -50; y <= 50; y++) {
    const half = Math.sqrt(2500 - y * y), t = (y + 50) / 100;
    if (y > -8 && (y + 8) % 9 < 1 + (y + 8) / 16) continue;
    p.box(322 - half, 142 + y, half * 2, 1, t < 0.3 ? "#fff0a8" : t < 0.55 ? "#ffd76a" : t < 0.8 ? "#ffb04a" : "#ff8440");
  }
  // Long torn smog clouds
  for (let i = 0; i < 26; i++) {
    const y = 52 + r() * 92, len = 40 + r() * 130, x = r() * W - 40;
    const color = y < 90 ? "#7a2459" : y < 120 ? "#b23a50" : "#e2663f";
    for (let k = 0; k < 4; k++) p.box(x + r() * 30, y + k, len * (1 - k * 0.2) * (0.6 + r() * 0.4), 1, color);
    p.box(x + len * 0.2, y - 1, len * 0.4, 1, y < 90 ? "#a83560" : "#ff9850");
  }
  return p;
})();

// A layer is a wide strip that repeats forever. Each thing is drawn twice so the seam never shows.
function layer(width, paint) {
  const p = makePic(width, H);
  for (const shift of [0, -width]) {
    p.c.setTransform(1, 0, 0, 1, shift, 0);
    paint(p);
  }
  p.c.setTransform(1, 0, 0, 1, 0, 0);
  return p;
}
function tower(p, r, x, w, h, body, side, lit, base) {
  const top = base - h, steps = 5, edge = [[x, base]];
  for (let i = 0; i <= steps; i++) edge.push([x + (w * i) / steps, top + r() * h * 0.22 * (r() < 0.6 ? 1 : 0.1)]);
  edge.push([x + w, base]);
  p.poly(edge, body);
  p.box(x + w - Math.max(2, w * 0.18), top + h * 0.24, Math.max(2, w * 0.18), h * 0.76, side);
  for (let y = top + h * 0.26; y < base - 3; y += 5) {
    for (let wx = x + 3; wx < x + w * 0.78; wx += 4) {
      const roll = r();
      if (roll < 0.45) p.box(wx, y, 2, 3, side);
      else if (roll < 0.48) p.box(wx, y, 2, 2, lit);
    }
  }
  for (let i = 0; i < 2; i++) { // blast holes that show the sunset behind
    if (r() < 0.55) {
      p.c.globalCompositeOperation = "destination-out";
      p.disc(x + w * (0.25 + r() * 0.5), top + h * (0.35 + r() * 0.3), 2 + r() * w * 0.13, "#000");
      p.c.globalCompositeOperation = "source-over";
    }
  }
  for (let i = 0; i < 3; i++) { // bent rebar at the broken top
    const rx = x + r() * w;
    p.line(rx, top + h * 0.2, rx + r() * 8 - 4, top - r() * 7, body);
  }
}
function palm(p, r, x, base, h, color, dead) {
  const lean = r() * 14 - 7;
  for (let i = 0; i <= h; i++) p.box(x + lean * (i / h) ** 2, base - i, i < h * 0.3 ? 3 : 2, 1, color);
  const tx = x + lean, ty = base - h;
  for (let k = 0; k < (dead ? 4 : 8); k++) {
    const a = (k / (dead ? 4 : 8)) * Math.PI * 1.25 - 0.4 + r() * 0.2, len = 10 + r() * 6;
    for (let i = 0; i < len; i++) {
      const fx = tx + Math.cos(a) * i, fy = ty - Math.sin(a) * i * 0.6 + (i * i) / 22;
      p.box(fx, fy, 2, 1, color);
      if (!dead && i > 3 && i % 2) p.box(fx, fy + 1, 1, 2 + r() * 2, color);
    }
  }
}
const SMOKE_X = [96, 388];
const FAR_CITY = layer(720, (p) => {
  const r = dice(21), base = GROUND;
  for (let x = -10; x < 720; ) {
    const mid = Math.exp(-(((x % 720) - 200) ** 2) / 9000) + Math.exp(-(((x % 720) - 560) ** 2) / 7000);
    const w = 16 + r() * 20;
    tower(p, r, x, w, 26 + r() * 26 + mid * 58, "#a33a55", "#8a2d53", "#ffd76a", base);
    x += w - 3 + (r() < 0.3 ? r() * 16 : 0);
  }
  for (const sx of SMOKE_X) { // distant columns of smoke
    for (let i = 0; i < 420; i++) { // loose clumps that spread and thin out as they rise
      const up = (i / 420) ** 0.8, drift = up * up * 70 + Math.sin(up * 9) * 5, spread = 3 + up * 20;
      const x = sx + drift + (r() - 0.5) * spread * 2, y = base - 44 - up * 104 + (r() - 0.5) * 8;
      if (r() > up * 0.9) p.disc(x, y, 1 + r() * (3.2 - up * 1.6), i % 3 ? "#6d2450" : "#8f3355");
    }
  }
});
const NEAR_CITY = layer(960, (p) => {
  const r = dice(5), base = GROUND, body = "#4a1942", side = "#36112f", lit = "#ff9d3c";
  for (const [x, w, h] of [[20, 34, 74], [60, 26, 46], [250, 40, 92], [296, 30, 58], [520, 28, 50], [552, 44, 82], [760, 36, 66], [802, 24, 98]]) {
    tower(p, r, x, w, h, body, side, lit, base);
  }
  // A tower leaning on its neighbor
  p.poly([[130, base], [154, base], [190, base - 66], [180, base - 74], [168, base - 70]], body);
  p.poly([[146, base], [154, base], [190, base - 66], [183, base - 70]], side);
  for (let i = 0; i < 9; i++) p.line(137 + i * 4.3, base - 8 - i * 7, 146 + i * 4, base - 5 - i * 7, side);
  // Collapsed freeway: pillars, a snapped deck and hanging rebar
  for (const x of [372, 420, 468, 640, 690]) { p.box(x, base - 34, 7, 34, side); p.box(x - 5, base - 36, 17, 4, body); }
  p.poly([[356, base - 42], [486, base - 42], [497, base - 36], [489, base - 35], [356, base - 35]], body);
  p.box(356, base - 45, 124, 1, body);
  for (let x = 356; x < 480; x += 7) p.box(x, base - 45, 1, 4, body);
  p.poly([[626, base - 35], [618, base - 42], [704, base - 42], [744, base], [732, base], [700, base - 35]], body);
  for (const [x, l] of [[490, 9], [494, 5], [619, 8], [623, 12]]) p.line(x, base - 36, x + 1, base - 36 + l, side);
  // Power poles with sagging, cut lines
  for (const x of [215, 345, 600, 890]) {
    p.box(x, base - 52, 2, 52, side); p.box(x - 8, base - 49, 18, 2, side); p.box(x - 6, base - 43, 14, 1, side);
  }
  for (let i = 0; i < 130; i++) p.box(215 + i, base - 48 + Math.sin((i / 130) * Math.PI) * 12, 1, 1, side);
  for (let i = 0; i < 40; i++) p.box(600 + i, base - 48 + (i * i) / 34, 1, 1, side);
});
const PALMS = layer(900, (p) => {
  const r = dice(11), dark = "#210b22";
  for (const [x, h, dead] of [[40, 78, 0], [58, 58, 1], [205, 92, 0], [330, 50, 1], [428, 84, 0], [446, 66, 0], [640, 74, 1], [700, 96, 0], [838, 62, 0]]) {
    palm(p, r, x, GROUND, h, dark, dead);
  }
  // Rubble line and dead cars along the roadside
  for (let x = 0; x < 900; x += 3) p.box(x, GROUND - 2 - r() * 5 * (0.5 + 0.5 * Math.sin(x / 31)), 3, 9, dark);
  for (const x of [120, 520, 770]) {
    p.poly([[x, GROUND], [x + 1, GROUND - 7], [x + 9, GROUND - 8], [x + 14, GROUND - 14], [x + 27, GROUND - 14], [x + 33, GROUND - 8], [x + 41, GROUND - 6], [x + 42, GROUND]], dark);
    p.box(x + 15, GROUND - 12, 5, 4, "#8f2858"); p.box(x + 22, GROUND - 12, 5, 4, "#8f2858");
  }
  // Road sign riddled with bullet holes
  p.box(250, GROUND - 46, 2, 46, dark); p.box(292, GROUND - 40, 2, 40, dark);
  p.poly([[244, GROUND - 62], [300, GROUND - 56], [299, GROUND - 36], [243, GROUND - 42]], "#1d3a3a");
  p.line(245, GROUND - 60, 298, GROUND - 54, "#3f7a72"); p.line(252, GROUND - 52, 280, GROUND - 49, "#7fb3a4", 2);
  for (const [x, y] of [[262, 55], [286, 45], [272, 43], [290, 50]]) p.box(x, GROUND - y, 2, 2, "#ee6a3a");
});
const ROAD = layer(960, (p) => {
  const r = dice(3);
  const sand = ["#d9793a", "#b85a32", "#8f3f30", "#63292d"];
  for (let y = GROUND; y < H; y++) {
    const f = ((y - GROUND) / (H - GROUND)) * 3, i = Math.floor(f);
    for (let x = 0; x < 960; x++) p.box(x, y, 1, 1, sand[Math.min(3, i + (f - i > (DITHER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? 1 : 0))]);
  }
  // Broken highway surface
  p.box(0, GROUND, 960, 15, "#4b3541"); p.box(0, GROUND, 960, 1, "#ffb469"); p.box(0, GROUND + 1, 960, 1, "#8a5a55"); p.box(0, GROUND + 14, 960, 1, "#2b1a28");
  for (let x = 0; x < 960; x += 40) if (r() < 0.8) p.box(x, GROUND + 7, 14 + r() * 8, 2, "#d8a24a");
  for (let i = 0; i < 46; i++) { // cracks
    let x = r() * 960, y = GROUND + 2;
    while (y < GROUND + 14) { p.box(x, y, 1, 1, "#231520"); x += r() * 3 - 1.3; y += r() < 0.7 ? 1 : 0; }
  }
  for (let i = 0; i < 24; i++) { // sand blown over the road edge
    const x = r() * 960, w = 14 + r() * 36;
    p.box(x, GROUND + 13, w, 2, "#d9793a"); p.box(x + 4, GROUND + 11, w - 10, 2, "#c4683a");
  }
  for (let i = 0; i < 150; i++) {
    const x = r() * 960, y = GROUND + 18 + r() * 34;
    p.box(x, y, 1 + r() * 4, 1, r() < 0.5 ? "#f0a050" : "#4d1f2a");
  }
  for (let i = 0; i < 7; i++) { // bones and scrap
    const x = 40 + i * 132 + r() * 50, y = GROUND + 24 + r() * 20;
    if (i % 2) { p.disc(x, y, 3, "#e8d3ae"); p.box(x - 2, y, 1, 1, "#3a1a22"); p.box(x + 1, y, 1, 1, "#3a1a22"); p.box(x + 5, y + 2, 9, 1, "#cbb18b"); for (let k = 0; k < 3; k++) p.box(x + 7 + k * 3, y - 1, 1, 6, "#cbb18b"); }
    else { p.disc(x, y, 5, "#241620"); p.disc(x, y, 2, "#8f3f30"); }
  }
});

// Paints only on top of what is already drawn: used for camouflage, shadow and grime.
function onTop(p, paint) {
  p.c.globalCompositeOperation = "source-atop";
  paint();
  p.c.globalCompositeOperation = "source-over";
  p.c.globalAlpha = 1;
}
function blotches(p, r, colors, count, size) {
  for (let i = 0; i < count; i++) {
    let x = r() * p.w, y = r() * p.h;
    const color = colors[i % colors.length];
    for (let k = 0; k < 5; k++) { p.box(x, y, size * (0.6 + r()), 2 + r() * 3, color); x += r() * size - size * 0.35; y += 2; }
  }
}

// ---------- Scout vehicle: eight-wheeled armored recon car (faces right). Wheels and weapons are separate. ----------
const SCOUT_FLOOR = 36; // the row of the picture where the hull bottom sits
const SCOUT = (() => {
  const p = makePic(84, 42), r = dice(44);
  // Boat-shaped hull with a long sloped nose, then the turret
  p.poly([[3, 20], [8, 15], [54, 15], [78, 25], [80, 28], [74, 36], [9, 36], [3, 29]], "#66704a");
  p.poly([[22, 15], [25, 8], [30, 6], [43, 6], [49, 10], [51, 15]], "#66704a");
  onTop(p, () => {
    blotches(p, r, ["#3d4a31", "#5b4630", "#23271f"], 17, 11); // woodland camouflage
    p.c.globalAlpha = 0.3; p.poly([[0, 26], [84, 27], [84, 42], [0, 42]], "#0b0d10"); // shaded lower hull
    p.c.globalAlpha = 0.22; p.poly([[3, 20], [8, 15], [54, 15], [78, 25], [60, 20], [8, 19]], "#fff0c0"); p.box(25, 6, 24, 2, "#fff0c0");
    p.c.globalAlpha = 0.5; for (let i = 0; i < 40; i++) p.box(r() * 84, 31 + r() * 6, 2 + r() * 3, 1, "#a8774a"); // dust
  });
  // Panel lines, hatches, bolts
  p.line(4, 26, 79, 27, "#1f241b"); p.line(20, 16, 18, 26, "#2a3024"); p.line(54, 16, 56, 26, "#2a3024"); p.line(54, 15, 78, 25, "#98a06c");
  p.box(31, 18, 12, 7, "#2a3024"); p.box(32, 19, 10, 5, "#56603e"); p.box(40, 21, 1, 1, "#c8c59a");
  for (const x of [7, 14, 24, 47, 52]) p.box(x, 24, 1, 1, "#a8ab7c");
  // Dark wheel arches
  for (const x of [13, 30, 50, 67]) p.disc(x, 37, 8.5, "#14150f");
  p.box(0, 37, 84, 5, "#14150f"); p.c.clearRect(0, 37, 84, 5);
  // Stowed gear: rucksacks, jerry can, tow cable, shovel
  p.box(2, 15, 6, 6, "#5b4f36"); p.box(2, 17, 6, 1, "#2e281c"); p.box(8, 10, 8, 5, "#6e6444"); p.box(8, 12, 8, 1, "#3c3625"); p.box(16, 11, 5, 4, "#4d4a33");
  p.box(22, 19, 6, 6, "#39452c"); p.line(22, 19, 27, 24, "#59683f"); p.line(58, 22, 70, 27, "#8d8a78"); p.box(70, 27, 2, 2, "#8d8a78");
  // Driver's periscopes, headlights behind a brush guard
  p.box(56, 15, 7, 2, "#2a3024"); p.box(57, 15, 2, 1, "#7fb8b4"); p.box(60, 16, 2, 1, "#7fb8b4");
  p.box(74, 27, 3, 3, "#ffe9a8"); p.line(73, 26, 79, 31, "#1f241b");
  // Turret: commander's hatch, smoke grenade tubes, sensor mast
  p.box(29, 4, 8, 2, "#39452c"); p.box(30, 3, 5, 1, "#56603e"); for (let i = 0; i < 3; i++) { p.box(41 + i * 3, 11, 2, 4, "#1b1e17"); p.box(41 + i * 3, 11, 2, 1, "#7c8062"); }
  p.line(12, 10, 8, 0, "#1b1e17"); p.line(24, 8, 21, 0, "#1b1e17");
  // The cyberpunk flair: a few thin lights and a scanning optic, nothing more
  p.box(39, 2, 5, 4, "#1b1e17"); p.box(42, 3, 2, 2, "#3ff2ff"); p.line(8, 29, 24, 29, "#1ba9b8"); p.box(58, 30, 9, 1, "#1ba9b8"); p.box(2, 24, 2, 3, "#ff2e88"); p.box(32, 22, 5, 1, "#3ff2ff");
  return outlined(p);
})();
const WHEEL_X = [13, 30, 50, 67];
const WHEELS = [0, 1, 2].map((f) => {
  const p = makePic(19, 19);
  p.disc(9, 9, 8, "#1c1b19"); p.disc(9, 9, 6, "#2b2a27"); p.disc(9, 9, 4, "#4d5439"); p.disc(9, 9, 1.5, "#23271f");
  for (let k = 0; k < 10; k++) {
    const a = ((k + f / 3) / 10) * Math.PI * 2;
    p.box(9 + Math.cos(a) * 7.4, 9 + Math.sin(a) * 7.4, 2, 2, "#3b3934");
    if (k % 2) p.box(9 + Math.cos(a) * 2.9, 9 + Math.sin(a) * 2.9, 1, 1, "#a8ab7c");
  }
  p.box(5, 4, 4, 1, "#6a6659");
  return outlined(p);
});

// ---------- Cyborg scorpions (face left). "size" scales the whole skeleton. ----------
const STRIDES = 8;
function makeScorpion(size, stride) {
  const p = makePic(Math.ceil(76 * size), Math.ceil(52 * size)), s = (n) => n * size;
  const floor = 50, turn = (stride / STRIDES) * Math.PI * 2;
  const L = (x0, y0, x1, y1, c, t) => p.line(s(x0), s(y0), s(x1), s(y1), c, Math.max(1, Math.round(s(t))));
  const D = (x, y, r, c) => p.disc(s(x), s(y), s(r), c);
  const P = (pts, c) => p.poly(pts.map(([x, y]) => [s(x), s(y)]), c);
  // Legs: hip, raised knee, foot. Neighbors step at opposite times, like a real scorpion.
  const leg = (i, far) => {
    const hip = [34 + i * 5, 35], a = turn + i * Math.PI + (far ? Math.PI / 2 : 0);
    const foot = [hip[0] + [-10, -5, 8, 17][i] + Math.cos(a) * 4 + (far ? 2 : 0), floor - Math.max(0, Math.sin(a)) * 6];
    const knee = [(hip[0] + foot[0]) / 2 + [-4, -4, 4, 6][i], 25 - Math.max(0, Math.sin(a)) * 3 + (far ? 1 : 0)];
    const [metal, shine] = far ? ["#3b2c3d", "#55405a"] : ["#8a93a6", "#d5dde8"];
    L(...hip, ...knee, metal, 2.6); L(...knee, ...foot, metal, 1.9);
    if (!far) L(hip[0], hip[1] - 1, knee[0], knee[1] - 1, shine, 0.8);
    D(...knee, 1.9, far ? "#55405a" : "#c41f3a");
    if (!far) D(...knee, 0.8, "#ffcf5a");
  };
  for (let i = 0; i < 4; i++) leg(i, true);
  // Tail: armored segments with glowing joints, arching forward to the stinger
  const sway = Math.sin(turn) * 1.3;
  const tail = [[52, 30, 5], [60, 25, 4.6], [65, 18, 4.2], [64, 10, 3.8], [57, 5, 3.5], [48, 4, 3.2]].map(([x, y, r], i) => [x + sway * i * 0.3, y + sway * i * 0.12, r]);
  tail.forEach(([x, y, r], i) => { if (i) L(tail[i - 1][0], tail[i - 1][1], x, y, "#ff8a2a", 2.4); });
  for (const [x, y, r] of tail) { D(x, y, r, "#6d1226"); D(x - 0.6, y - 0.8, r * 0.78, "#c41f3a"); D(x - 1.2, y - 1.8, r * 0.32, "#ff8c96"); }
  const [tx, ty] = tail[5];
  P([[tx - 2, ty - 3], [tx - 8, ty - 1], [tx - 13, ty + 10], [tx - 8, ty + 5], [tx - 2, ty + 3]], "#aeb8c8");
  P([[tx - 8, ty + 1], [tx - 11, ty + 4], [tx - 13, ty + 10], [tx - 9, ty + 5]], "#b6ff3c");
  D(tx - 6, ty + 1, 1.5, "#e9ffb0");
  // Body: overlapping plates, exposed machinery below
  P([[20, 34], [26, 29], [50, 27], [57, 31], [53, 39], [28, 40]], "#2c2433");
  for (let i = 0; i < 5; i++) L(29 + i * 5, 38, 31 + i * 5, 36, i % 2 ? "#19c8e8" : "#8a93a6", 1);
  for (let i = 3; i >= 0; i--) {
    const x = 29 + i * 7;
    P([[x - 2, 35], [x, 27.5], [x + 8, 26.5], [x + 11, 30], [x + 9, 36]], "#6d1226");
    P([[x - 1, 33], [x + 1, 28], [x + 7, 27], [x + 8, 32]], "#c41f3a");
    L(x + 1, 28, x + 6, 27.3, "#ff8c96", 0.9);
  }
  for (let i = 3; i >= 0; i--) leg(i, false);
  // Head with a single glowing sensor strip
  P([[16, 34], [21, 27.5], [30, 27], [32, 36], [22, 39]], "#8a93a6");
  P([[18, 32], [22, 28.3], [29, 28], [29, 31]], "#d5dde8");
  L(17, 33.5, 25, 32.5, "#14070d", 2.6); L(17.5, 33.3, 22, 32.8, "#ff2638", 1.5); D(18.5, 33, 0.8, "#fff0c0");
  L(18, 37, 15, 40, "#aeb8c8", 1); L(21, 38, 19, 41, "#aeb8c8", 1);
  // Hydraulic pincers that snap as it walks
  const gape = 2.4 + Math.sin(turn * 2) * 1.6;
  for (const [dx, dy, far] of [[5, -5, true], [0, 0, false]]) {
    const dark = far ? "#4b1020" : "#6d1226", mid = far ? "#7d1a30" : "#c41f3a";
    L(23 + dx, 35 + dy, 16 + dx, 41 + dy, far ? "#55405a" : "#8a93a6", 2.6); L(16 + dx, 41 + dy, 11 + dx, 36 + dy, far ? "#55405a" : "#8a93a6", 2.6);
    D(16 + dx, 41 + dy, 1.8, "#ffcf5a");
    D(10 + dx, 34 + dy, 4.2, dark); D(9.5 + dx, 33.3 + dy, 3.1, mid);
    P([[11 + dx, 31 + dy], [6 + dx, 28 + dy - gape], [0 + dx, 30 + dy - gape], [5 + dx, 31 + dy - gape * 0.6], [7 + dx, 34 + dy]], mid);
    P([[7 + dx, 35 + dy], [3 + dx, 34 + dy + gape * 0.5], [-1 + dx + 2, 34 + dy + gape * 0.3], [5 + dx, 38 + dy + gape * 0.5], [10 + dx, 38 + dy]], dark);
    if (!far) L(6, 28.5 - gape, 2, 29.8 - gape, "#ff8c96", 0.8);
  }
  return outlined(p);
}
const SCORPIONS = { 1: [], 1.7: [] };
for (const size of [1, 1.7]) for (let i = 0; i < STRIDES; i++) SCORPIONS[size].push(makeScorpion(size, i));
const SCORPIONS_HIT = { 1: SCORPIONS[1].map((p) => tinted(p, "#fff")), 1.7: SCORPIONS[1.7].map((p) => tinted(p, "#fff")) };

// ---------- Raider gunship: a worn-out Hind (faces left) ----------
const CHOPPER = (() => {
  const p = makePic(146, 54), r = dice(24);
  const body = [[6, 32], [10, 29], [30, 27], [50, 20], [56, 10], [80, 10], [94, 19], [134, 19], [135, 23], [96, 32], [84, 39], [72, 42], [34, 42], [16, 39], [8, 36]];
  // Swept tail fin, tailplane, fuselage and boom
  p.poly([[120, 20], [131, 2], [138, 2], [135, 22]], "#86794f");
  p.poly(body, "#86794f");
  onTop(p, () => {
    blotches(p, r, ["#4b573a", "#4b573a", "#6b5a3a"], 24, 15); // faded camouflage
    p.c.globalAlpha = 0.55; p.poly([[0, 36], [84, 35], [96, 29], [140, 21], [140, 54], [0, 54]], "#6f8286"); // pale belly
    p.c.globalAlpha = 0.28; p.poly([[0, 38], [90, 36], [140, 22], [140, 54], [0, 54]], "#0b0d10");
    p.c.globalAlpha = 0.25; p.poly([[50, 20], [56, 10], [80, 10], [94, 19], [134, 19], [134, 21], [90, 22], [56, 14]], "#fff0c0");
    p.c.globalAlpha = 0.6; for (let i = 0; i < 9; i++) p.box(84 + i * 5, 17 + r() * 4, 7, 2, "#1c1a18"); // exhaust soot down the boom
    p.c.globalAlpha = 1;
  });
  p.poly([[108, 24], [124, 21], [127, 25], [111, 28]], "#4b573a"); p.line(108, 24, 124, 21, "#a89a68");
  // Two stepped cockpits, gunner in front and pilot above and behind, with flat framed glass
  p.poly([[13, 29], [17, 22], [24, 19], [31, 20], [33, 28]], "#1d3538"); p.poly([[17, 23], [23, 20], [26, 20], [20, 26]], "#5f9692");
  p.poly([[33, 26], [36, 16], [43, 12], [51, 13], [52, 22]], "#1d3538"); p.poly([[37, 17], [43, 13], [46, 13], [40, 21]], "#5f9692");
  for (const q of [[13, 29, 17, 22], [17, 22, 24, 19], [24, 19, 31, 20], [25, 19, 26, 28], [13, 29, 33, 27], [33, 26, 36, 16], [36, 16, 43, 12], [43, 12, 51, 13], [44, 12, 45, 23], [33, 26, 52, 21]]) p.line(...q, "#3e4630");
  p.line(28, 21, 31, 25, "#d8e6e0"); p.line(31, 21, 28, 25, "#d8e6e0"); // cracked glass
  // Engine: round dust filter intake, oily cowling, exhaust
  p.poly([[54, 12], [58, 6], [76, 6], [86, 14], [80, 17], [56, 17]], "#5a5a3e"); p.line(58, 6, 76, 6, "#a89a68");
  p.disc(55, 12, 4.5, "#2a2a20"); p.disc(55, 12, 3, "#77704c"); p.disc(54, 11, 1, "#c4b884");
  for (let i = 0; i < 4; i++) p.box(63 + i * 4, 9, 2, 5, "#2f3024"); p.box(80, 12, 7, 5, "#1c1a18"); p.box(85, 13, 2, 3, "#c4592a");
  p.box(64, 2, 7, 5, "#2f3024");
  // Troop cabin windows and door
  for (const x of [59, 67, 75]) { p.box(x, 22, 5, 5, "#2a2a20"); p.box(x + 1, 23, 3, 3, "#1d3538"); p.box(x + 1, 23, 1, 1, "#5f9692"); }
  p.line(56, 20, 56, 38, "#3a3c2a"); p.line(83, 19, 83, 36, "#3a3c2a"); p.line(97, 20, 97, 30, "#3a3c2a"); p.line(112, 19, 112, 26, "#3a3c2a");
  // Battle damage: rust, a welded scrap plate, mismatched panels, bullet holes, faded red star
  p.poly([[36, 29], [48, 28], [49, 36], [37, 37]], "#8a4a2a"); p.line(36, 29, 48, 28, "#c07a48"); for (const [x, y] of [[37, 30], [47, 29], [38, 36], [47, 35]]) p.box(x, y, 1, 1, "#f0c890");
  p.poly([[100, 20], [110, 20], [110, 26], [100, 28]], "#7d3c26"); p.box(88, 23, 7, 5, "#8f8f88"); p.box(126, 8, 7, 5, "#a03026"); p.box(128, 6, 3, 9, "#a03026");
  for (const [x, y, h] of [[20, 33, 5], [61, 28, 7], [70, 28, 4], [92, 24, 6], [104, 24, 4], [116, 21, 4]]) p.box(x, y, 1, h, "#8a4a2a");
  for (const [x, y] of [[28, 33], [31, 36], [53, 31], [79, 31], [90, 21], [106, 22], [119, 22], [122, 17]]) { p.box(x - 1, y - 1, 3, 3, "#b0a070"); p.box(x, y, 1, 1, "#0b0d10"); }
  // Drooping stub wing with rocket pod and anti-tank tubes
  p.poly([[56, 27], [78, 26], [76, 34], [52, 35]], "#3e4630"); p.line(56, 27, 78, 26, "#8f8a5c");
  p.box(46, 35, 24, 7, "#5a5d48"); p.box(46, 35, 24, 2, "#8f8a5c"); p.box(44, 36, 3, 5, "#1c1a18"); p.box(44, 37, 1, 1, "#c4592a"); p.box(44, 39, 1, 1, "#c4592a");
  p.box(69, 37, 4, 3, "#3e4630"); p.box(74, 34, 3, 8, "#3e4630"); p.box(62, 43, 18, 2, "#77704c"); p.box(60, 43, 2, 2, "#c4b884");
  // Lowered landing gear, air-data probe, chin sensor
  p.line(26, 41, 24, 47, "#2a2a20", 2); p.disc(24, 48, 2.5, "#1c1a18"); p.box(24, 48, 1, 1, "#8f8f88"); p.line(80, 39, 86, 46, "#2a2a20", 2); p.disc(86, 48, 3.5, "#1c1a18"); p.disc(86, 48, 1, "#8f8f88");
  p.line(12, 27, 1, 25, "#2a2a20"); p.box(28, 41, 6, 3, "#2a2a20");
  p.disc(17, 39, 3, "#2a2a20");
  return outlined(p);
})();
const CHOPPER_HIT = tinted(CHOPPER, "#fff");
// Draws the gunship nose-down or nose-up by sliding each column of pixels.
function stampTilted(c, pic, x, y, tilt) {
  for (let i = 0; i < pic.w; i += 4) {
    c.drawImage(pic.canvas, i, 0, 4, pic.h, Math.round(x) + i, Math.round(y + (pic.w / 2 - i) * tilt), 4, pic.h);
  }
}

// ---------- Holes: each one is drawn fresh, so no two match ----------
// Kinds: "crater" (blast hole), "trench" (dug by soldiers), "fissure" (toxic crack), "collapse" (broken sewer)
function makeHole(kind, w) {
  const pad = 10, p = makePic(w + pad * 2, H - GROUND + 10), r = Math.random, top = 10, deep = p.h;
  const dark = "#12070f";
  const edgeL = [], edgeR = [];
  for (let y = top; y <= deep; y += 4) {
    const t = (y - top) / (deep - top);
    const inset = { crater: w * 0.42 * t * t + r() * 2, trench: t * 3, fissure: w * 0.38 * t + r() * 7 - 2, collapse: -3 * Math.sin(t * 3) + r() * 3 }[kind];
    edgeL.push([pad + inset, y]); edgeR.unshift([pad + w - inset, y]);
  }
  p.poly([...edgeL, ...edgeR], "#5d2a2c");
  p.poly([...edgeL.map(([x, y]) => [x + 4, y]), ...edgeR.map(([x, y]) => [x - 2, y])], "#331422");
  p.poly([...edgeL.map(([x, y]) => [x + 8 + r() * 2, y + 3]), ...edgeR.map(([x, y]) => [x - 5 - r() * 2, y + 3])], dark);
  const mid = pad + w / 2;
  if (kind === "crater") {
    for (let i = 0; i < 9; i++) { // thrown-up asphalt around the rim
      const left = i % 2, x = left ? pad - 8 + r() * 9 : pad + w - 1 + r() * 9, h = 2 + r() * 4;
      p.poly([[x - 3, top + 1], [x - 1, top - h], [x + 3, top - h * 0.5], [x + 4, top + 1]], i % 3 ? "#4b3541" : "#8a5a55");
    }
    for (let i = 0; i < 5; i++) p.box(mid - 8 + r() * 16, deep - 12 - r() * 12, 2, 1, "#ff6a2a");
    p.box(mid - 3, deep - 16, 6, 2, "#ffb04a");
  } else if (kind === "trench") {
    for (const x of [pad, pad + w - 3]) { p.box(x, top - 1, 3, deep, "#7a5233"); p.box(x, top - 1, 1, deep, "#b07c4a"); }
    for (let y = top + 7; y < deep; y += 9) { p.box(pad + 3, y, 5, 2, "#5a3a26"); p.box(pad + w - 8, y, 5, 2, "#5a3a26"); }
    for (const x of [pad - 9, pad + w]) for (const [dx, dy] of [[0, 0], [4, 0], [2, -3]]) { p.box(x + dx, top - 3 + dy, 6, 3, "#b99560"); p.box(x + dx, top - 1 + dy, 6, 1, "#7c5c3a"); }
    for (const dx of [0, 7]) p.box(mid - 4 + dx, top + 4, 1, deep, "#8c6a44");
    for (let y = top + 8; y < deep; y += 5) p.box(mid - 4, y, 8, 1, "#8c6a44");
  } else if (kind === "fissure") {
    for (let y = top + 16; y < deep; y += 1) { const g = (y - top - 16) / 24; p.box(mid - 3 - g * 5 + Math.sin(y) * 2, y, 6 + g * 8, 1, g < 0.35 ? "#1f5a2a" : g < 0.7 ? "#4fae2c" : "#b6ff3c"); }
    for (let i = 0; i < 5; i++) { const s = i % 2 ? -1 : 1, x0 = s < 0 ? pad : pad + w; p.line(x0, top + 1 + i * 2, x0 + s * (3 + r() * 6), top + i * 2, "#12070f"); }
  } else {
    p.box(pad - 2, top + 20, 10, 9, "#6b6472"); p.box(pad - 2, top + 20, 10, 2, "#a29bab"); p.box(pad + 6, top + 19, 3, 11, "#8a8294");
    p.box(pad + 8, top + 27, 2, deep, "#4fae2c"); p.box(pad + 9, top + 30, 1, deep, "#b6ff3c");
    for (const [x, s] of [[pad, 1], [pad + w, -1]]) for (let i = 0; i < 3; i++) p.line(x, top + 3 + i * 4, x + s * (5 + r() * 6), top + 5 + i * 4 + r() * 4, "#b5623a");
    p.poly([[mid - 6, deep], [mid, deep - 15], [mid + 9, deep - 10], [mid + 8, deep]], "#4b3541"); p.line(mid, deep - 15, mid + 9, deep - 10, "#8a5a55");
  }
  return p;
}

// ---------- Road blocks to jump over (drawn standing on the ground) ----------
const BLOCKS = {
  car: (() => {
    const p = makePic(62, 28);
    p.poly([[3, 23], [4, 14], [17, 12], [24, 4], [41, 4], [48, 12], [58, 15], [59, 23]], "#3a2a30");
    p.poly([[4, 14], [17, 12], [48, 12], [58, 15], [57, 17], [5, 17]], "#6b4a48");
    p.poly([[20, 12], [26, 6], [32, 6], [32, 12]], "#ff8a2a"); p.poly([[34, 12], [34, 6], [40, 6], [45, 12]], "#ffb04a");
    p.line(25, 4, 40, 4, "#8a6560"); p.line(33, 12, 33, 22, "#1c1216"); p.box(36, 15, 3, 1, "#a08080");
    p.poly([[8, 17], [18, 18], [14, 21], [7, 20]], "#8c4428"); p.poly([[44, 17], [55, 17], [52, 21]], "#8c4428");
    p.disc(14, 23, 4, "#120c12"); p.disc(14, 23, 2, "#5a5060"); p.disc(48, 24, 3, "#120c12"); p.disc(48, 24, 1, "#5a5060"); p.box(57, 17, 2, 2, "#2a1c20");
    return outlined(p);
  })(),
  barrier: (() => {
    const p = makePic(52, 26);
    p.poly([[3, 25], [6, 19], [11, 8], [40, 7], [45, 18], [49, 25]], "#8d8490");
    p.poly([[11, 8], [14, 5], [22, 7], [27, 4], [34, 6], [40, 7], [40, 9], [11, 10]], "#c3bac4");
    p.poly([[3, 25], [6, 19], [45, 18], [49, 25]], "#5f5765");
    for (let i = 0; i < 4; i++) p.poly([[12 + i * 7, 17], [15 + i * 7, 11], [18 + i * 7, 11], [15 + i * 7, 17]], "#ffb52e");
    for (const [x, d] of [[16, -4], [28, 3], [35, 5]]) p.line(x, 6, x + d, 0, "#b5623a");
    p.line(9, 21, 20, 21, "#ff2e88", 2); p.line(24, 20, 27, 23, "#19c8e8", 2); p.line(27, 23, 34, 20, "#19c8e8", 2);
    return outlined(p);
  })(),
  trap: (() => {
    const p = makePic(58, 26);
    for (const x of [4, 32]) {
      p.line(x + 1, 24, x + 19, 3, "#4f4a58", 4); p.line(x + 1, 23, x + 19, 2, "#a29bab"); p.line(x + 19, 24, x + 2, 3, "#6b6472", 4); p.line(x + 2, 3, x + 19, 23, "#b5623a");
      p.disc(x + 10, 13, 3, "#8c4428");
    }
    for (let x = 2; x < 56; x++) { p.box(x, 11 + Math.sin(x / 2.2) * 3, 1, 1, "#d6cfdb"); if (x % 6 === 0) p.box(x - 1, 9 + Math.sin(x / 2.2) * 3, 3, 1, "#d6cfdb"); }
    return outlined(p);
  })(),
};

// ---------- Wreckage: pieces that fly off when something is destroyed ----------
const part = (w, h, paint) => { const p = makePic(w, h); paint(p); return outlined(p); };
const PARTS = {
  claw: part(18, 14, (p) => { p.disc(12, 7, 4, "#6d1226"); p.disc(11, 6, 3, "#c41f3a"); p.poly([[10, 3], [3, 1], [1, 4], [8, 6]], "#c41f3a"); p.poly([[9, 8], [2, 9], [5, 12], [11, 11]], "#6d1226"); p.line(14, 8, 16, 11, "#8a93a6", 2); }),
  leg: part(20, 12, (p) => { p.line(2, 9, 9, 2, "#8a93a6", 2); p.line(9, 2, 17, 9, "#8a93a6", 2); p.disc(9, 3, 2, "#c41f3a"); p.box(9, 2, 1, 1, "#ffcf5a"); }),
  tail: part(20, 12, (p) => { for (const [x, y] of [[15, 7], [10, 5]]) { p.disc(x, y, 4, "#6d1226"); p.disc(x - 1, y - 1, 3, "#c41f3a"); } p.poly([[8, 2], [2, 4], [1, 10], [5, 6]], "#aeb8c8"); p.line(1, 9, 3, 6, "#b6ff3c"); }),
  shell: part(16, 12, (p) => { p.poly([[2, 9], [4, 3], [11, 2], [14, 8]], "#c41f3a"); p.poly([[2, 9], [14, 8], [12, 10], [4, 10]], "#2c2433"); p.line(4, 3, 10, 2, "#ff8c96"); }),
  head: part(16, 13, (p) => { p.poly([[1, 8], [5, 2], [13, 2], [14, 9], [6, 11]], "#8a93a6"); p.line(5, 3, 12, 3, "#d5dde8"); p.line(2, 7, 7, 6, "#ff2638", 2); p.line(12, 9, 14, 11, "#19c8e8"); }),
  gear: part(11, 11, (p) => { p.disc(5, 5, 4, "#5f5765"); p.disc(5, 5, 2, "#1c1216"); for (const [x, y] of [[4, 0], [4, 9], [0, 4], [9, 4]]) p.box(x, y, 2, 2, "#8a93a6"); }),
  blade: part(44, 6, (p) => { p.box(2, 2, 39, 2, "#3a3a33"); p.box(34, 2, 5, 2, "#c4b884"); }),
  fin: part(24, 20, (p) => { p.poly([[3, 17], [13, 2], [20, 2], [17, 17]], "#86794f"); p.box(8, 11, 8, 3, "#4b573a"); p.line(3, 17, 17, 17, "#8a4a2a"); }),
  pod: part(22, 10, (p) => { p.box(3, 2, 16, 6, "#5a5d48"); p.box(3, 2, 16, 1, "#8f8a5c"); p.box(1, 3, 2, 4, "#1c1a18"); }),
  tire: part(15, 15, (p) => { p.disc(7, 7, 6, "#1c1b19"); p.disc(7, 7, 3, "#4d5439"); p.box(7, 7, 1, 1, "#a8ab7c"); }),
  plate: part(18, 12, (p) => { p.poly([[2, 9], [4, 2], [15, 3], [13, 10]], "#66704a"); p.box(6, 4, 5, 3, "#3d4a31"); p.line(4, 2, 15, 3, "#98a06c"); }),
};

// ---------- Battle damage: the scout after one hit, then two ----------
const SCOUTS = [SCOUT, 1, 2].map((stage) => {
  if (stage === SCOUT) return SCOUT;
  const p = makePic(SCOUT.w, SCOUT.h), r = dice(stage * 31);
  p.c.drawImage(SCOUT.canvas, 0, 0);
  onTop(p, () => {
    p.c.globalAlpha = 0.5;
    for (let i = 0; i < stage * 26; i++) p.box(r() * (stage === 1 ? 34 : 80), 8 + r() * 24, 3 + r() * 7, 1 + r() * 3, "#0d0a0c"); // soot
    p.c.globalAlpha = 1;
    for (let i = 0; i < stage * 6; i++) { const x = 6 + r() * 66, y = 17 + r() * 13; p.box(x - 1, y - 1, 3, 3, "#a9a58c"); p.box(x, y, 1, 1, "#0d0a0c"); }
    p.poly([[9, 17], [17, 16], [19, 22], [13, 25], [8, 22]], "#0d0a0c"); p.box(11, 19, 5, 2, "#ff5a2a"); p.box(12, 19, 2, 1, "#ffe27a"); // blown-open engine bay
    if (stage === 2) {
      p.poly([[57, 21], [70, 24], [79, 29], [73, 36], [60, 35], [62, 29]], "#1a1514"); p.line(60, 24, 72, 30, "#8a4a2a"); p.line(64, 23, 62, 34, "#77785f"); p.box(65, 29, 5, 2, "#c4451c"); // crushed nose
      p.poly([[33, 17], [44, 18], [41, 25], [35, 24]], "#0d0a0c"); p.box(37, 20, 3, 2, "#ff8a2a");
    }
  });
  p.c.clearRect(18, 0, 6, stage === 2 ? 9 : 5); // snapped antennas
  if (stage === 2) p.c.clearRect(6, 0, 7, 8);
  return p;
});
const SCOUT_GOLD = tinted(SCOUT, "#ffe27a"), SCOUT_GHOST = tinted(SCOUT, "#7ff5e0");

// ---------- Supply drops ----------
const POWERS = {
  multiplier: { label: "MULTIPLIER", color: "#ffd75a" },
  cache: { label: "DATA CACHE", color: "#b6ff3c" },
  shield: { label: "FORCE FIELD", color: "#4fa8ff" },
  camo: { label: "ACTIVE CAMO", color: "#7ff5e0" },
  invincible: { label: "INVINCIBLE", color: "#ff6ad5" },
  drone: { label: "ATTACK DRONE", color: "#ff9d3c" },
};
const DRONE = (() => {
  const p = makePic(40, 20);
  p.line(4, 7, 15, 10, "#2a3024", 2); p.line(35, 7, 24, 10, "#2a3024", 2);
  p.box(3, 4, 3, 4, "#4b573a"); p.box(34, 4, 3, 4, "#4b573a");
  p.poly([[11, 9], [16, 5], [26, 5], [31, 10], [27, 14], [14, 14]], "#66704a"); p.poly([[14, 12], [29, 12], [27, 14], [14, 14]], "#2f3826"); p.line(16, 5, 26, 5, "#a8ab7c");
  p.box(20, 14, 3, 3, "#1b1e17"); p.box(22, 15, 9, 2, "#77785f"); p.box(26, 8, 4, 3, "#1b1e17"); p.box(28, 9, 2, 1, "#3ff2ff"); p.box(15, 8, 2, 2, "#ff9d3c");
  return outlined(p);
})();
const DROPS = {};
for (const kind in POWERS) {
  const p = makePic(30, 30), c = POWERS[kind].color;
  p.poly([[8, 2], [22, 2], [28, 8], [28, 22], [22, 28], [8, 28], [2, 22], [2, 8]], c); p.poly([[9, 4], [21, 4], [26, 9], [26, 21], [21, 26], [9, 26], [4, 21], [4, 9]], "#161021");
  for (const [x, y] of [[4, 8], [24, 8], [4, 19], [24, 19]]) p.box(x - 1, y, 4, 3, "#77785f");
  if (kind === "multiplier") { p.line(8, 11, 14, 19, c, 2); p.line(14, 11, 8, 19, c, 2); p.box(17, 10, 5, 2, c); p.box(20, 11, 2, 4, c); p.line(20, 15, 17, 18, c, 2); p.box(17, 18, 6, 2, c); }
  if (kind === "cache") { p.box(9, 9, 12, 12, "#3b5a1a"); p.box(11, 11, 8, 8, c); p.box(13, 13, 4, 4, "#f4ffd8"); for (let i = 0; i < 3; i++) { p.box(10 + i * 4, 6, 1, 3, c); p.box(10 + i * 4, 21, 1, 3, c); } }
  if (kind === "shield") { p.poly([[8, 8], [15, 6], [22, 8], [21, 17], [15, 24], [9, 17]], c); p.poly([[10, 10], [15, 8], [15, 21], [11, 16]], "#bfe0ff"); }
  if (kind === "camo") { p.disc(15, 10, 3, c); for (let y = 14; y < 24; y++) p.box(10 + (y % 2), y, 9, 1, y % 3 ? c : "#245a58"); p.box(6, 12, 2, 1, c); p.box(22, 16, 3, 1, c); }
  if (kind === "invincible") p.poly(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? 4 : 9; return [15 + Math.cos(a) * d, 15.5 + Math.sin(a) * d]; }), c);
  if (kind === "drone") { p.box(9, 13, 12, 5, c); p.box(6, 10, 6, 1, "#ffe9c9"); p.box(18, 10, 6, 1, "#ffe9c9"); p.line(9, 11, 11, 14, c); p.line(21, 11, 19, 14, c); p.box(14, 18, 2, 4, "#ffe9c9"); p.box(12, 15, 2, 1, "#161021"); }
  DROPS[kind] = outlined(p);
}
