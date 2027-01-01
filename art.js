// Pixel Patrol art. Everything is drawn by code, pixel by pixel; there are no image files.
// Each picture is painted once onto a hidden canvas at startup, then stamped on screen by game.js.
"use strict";

const W = 480, H = 270, GROUND = 214;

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

// ---------- Scout vehicle (faces right, 68 x 34, wheels drawn separately) ----------
const SCOUT = (() => {
  const p = makePic(72, 36);
  // Hull: faceted plates, light on top, dark underneath
  p.poly([[5, 17], [12, 11], [46, 11], [58, 17], [66, 22], [63, 27], [8, 27], [3, 23]], "#3a4a5c");
  p.poly([[5, 17], [12, 11], [46, 11], [58, 17]], "#6f8aa0");
  p.poly([[3, 23], [66, 22], [63, 27], [8, 27]], "#222c3a");
  p.line(13, 11, 45, 11, "#b9d3e0");
  p.line(22, 12, 19, 26, "#1a222e"); p.line(40, 12, 42, 26, "#1a222e");
  // Hazard stripes, vents, rivets
  for (let i = 0; i < 4; i++) p.line(24 + i * 4, 23, 26 + i * 4, 20, "#ffb52e", 2);
  for (let i = 0; i < 4; i++) p.box(8 + i * 3, 18, 2, 4, "#131a24");
  for (const x of [20, 30, 38, 46]) p.box(x, 14, 1, 1, "#d6e6ee");
  // Neon: cyan visor and trim, magenta rear thruster
  p.poly([[48, 13], [55, 16], [60, 19], [50, 19]], "#0f5a73");
  p.line(49, 15, 57, 18, "#3ff2ff", 2); p.box(50, 15, 2, 1, "#e2feff");
  p.line(7, 27, 62, 27, "#19c8e8"); p.box(44, 22, 16, 1, "#3ff2ff"); p.box(62, 23, 3, 2, "#fff6b0");
  p.box(2, 19, 3, 5, "#ff2e88"); p.box(1, 20, 2, 3, "#ffa3cf");
  // Main turret and cannon
  p.poly([[22, 11], [25, 5], [38, 5], [43, 11]], "#55697d"); p.line(26, 5, 37, 5, "#b9d3e0"); p.box(33, 8, 5, 1, "#ff2e88");
  p.box(40, 7, 25, 3, "#2a3442"); p.box(40, 7, 25, 1, "#8fa8ba"); p.box(50, 6, 8, 5, "#3a4a5c"); p.box(63, 6, 4, 5, "#1a222e"); p.box(53, 8, 3, 1, "#3ff2ff");
  // Antennas and back rack
  p.line(12, 11, 8, 1, "#8fa8ba"); p.box(7, 0, 2, 2, "#ff2e88"); p.box(13, 7, 7, 4, "#7a4a34"); p.box(13, 9, 7, 1, "#3c241d");
  return outlined(p);
})();
const WHEELS = [0, 1, 2].map((f) => {
  const p = makePic(15, 15);
  p.disc(7, 7, 6, "#1b1722"); p.disc(7, 7, 4, "#4a4658"); p.disc(7, 7, 2, "#19c8e8"); p.box(7, 7, 1, 1, "#e2feff");
  for (let k = 0; k < 8; k++) {
    const a = ((k + f / 3) / 8) * Math.PI * 2;
    p.box(7 + Math.cos(a) * 6, 7 + Math.sin(a) * 6, 2, 2, "#3a3446");
    if (k % 2) p.box(7 + Math.cos(a) * 3.4, 7 + Math.sin(a) * 3.4, 1, 1, "#a9a4bb");
  }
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

// ---------- Raider gunship (faces left) ----------
const CHOPPER = (() => {
  const p = makePic(112, 52);
  // Tail boom, fin and ragged banner
  p.poly([[62, 17], [104, 14], [106, 18], [64, 27]], "#5a4636"); p.line(64, 18, 104, 15, "#9a7a55");
  p.poly([[96, 15], [103, 3], [109, 2], [107, 17]], "#6e3a26"); p.line(103, 4, 98, 14, "#b5623a");
  p.poly([[94, 18], [106, 17], [108, 22], [99, 22]], "#3d3029");
  // Fuselage: heavy, patched and rusty
  p.poly([[14, 24], [22, 17], [34, 11], [60, 11], [70, 17], [70, 28], [58, 35], [26, 35], [13, 31]], "#6b5540");
  p.poly([[22, 17], [34, 11], [60, 11], [70, 17], [68, 20], [24, 20]], "#a08460");
  p.poly([[13, 30], [70, 27], [58, 35], [26, 35]], "#3d3029");
  p.poly([[44, 19], [56, 18], [57, 28], [45, 29]], "#8c4428"); p.poly([[60, 20], [67, 20], [67, 26], [60, 26]], "#7a6a58");
  for (const [x, y] of [[45, 20], [55, 19], [46, 28], [56, 27], [61, 21], [66, 25]]) p.box(x, y, 1, 1, "#e0b27a");
  for (const [x, y, h] of [[38, 21, 6], [50, 29, 4], [63, 27, 4]]) p.box(x, y, 1, h, "#8c4428");
  // Engine housing and exhaust
  p.poly([[36, 11], [40, 6], [58, 6], [64, 12]], "#4c3c31"); p.line(41, 6, 57, 6, "#9a7a55");
  for (let i = 0; i < 4; i++) p.box(43 + i * 4, 8, 2, 3, "#1c1414");
  p.box(62, 8, 7, 4, "#2a2020"); p.box(68, 9, 2, 2, "#ff8a2a");
  // Two stepped bubble canopies with war paint teeth under the nose
  p.disc(20, 22, 5, "#16323a"); p.disc(30, 16, 5, "#16323a"); p.box(17, 19, 4, 1, "#7fd8d0"); p.box(27, 13, 4, 1, "#7fd8d0"); p.line(16, 25, 34, 19, "#3d3029");
  p.poly([[13, 27], [28, 26], [26, 32], [15, 31]], "#8f1622");
  for (let i = 0; i < 4; i++) p.poly([[14 + i * 3.4, 27], [17 + i * 3.4, 27], [15.5 + i * 3.4, 31]], "#f3e2c0");
  // Stub wing with rocket pods, and welded spikes
  p.poly([[38, 24], [58, 23], [60, 27], [36, 28]], "#2f2622"); p.box(36, 28, 17, 6, "#55483c"); p.box(36, 28, 17, 1, "#a08460"); p.box(34, 29, 3, 4, "#1c1414");
  p.box(34, 30, 1, 2, "#ff8a2a");
  for (const x of [26, 32]) p.poly([[x, 35], [x + 4, 35], [x + 1, 40]], "#b9b2a6");
  for (const [x, y] of [[13, 29], [12, 25]]) p.line(x, y, x - 8, y + 1, "#cfc8bb", 2);
  // Skull on the nose armor, skids
  p.disc(64, 23, 3, "#f3e2c0"); p.box(62, 23, 2, 2, "#1c1414"); p.box(65, 23, 2, 2, "#1c1414"); p.box(63, 26, 3, 2, "#f3e2c0");
  p.line(30, 35, 27, 41, "#2f2622", 2); p.line(56, 35, 59, 41, "#2f2622", 2); p.line(19, 42, 66, 42, "#6b5540", 2); p.line(19, 42, 16, 39, "#6b5540", 2);
  // Chain gun turret
  p.disc(21, 35, 3, "#2f2622"); p.box(51, 2, 3, 5, "#2f2622");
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
