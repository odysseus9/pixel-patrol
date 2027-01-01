// Pixel Patrol radio calls: who talks, what they say, and how their mouths move.
// Voices are in the audio folder. They are computer-generated, then roughed up to sound like a radio.
"use strict";

// captions: [seconds into the recording, words]. mouth: 15 shapes a second, from 0 (closed) to 3 (wide),
// measured from how loud the voice is at that moment.
const RADIO_LINES = {
  intro: { who: "graves", seconds: 15.11,
    captions: [[0.28, "Scout Six, this is Graves. You're on your own, so listen close."], [4.11, "The city's AI woke up an hour ago, and it stopped taking orders."], [8.34, "The bots are on their own network now. Nobody is coming for you."], [12.33, "Fight your way out of the city. Move."]],
    mouth: "0000003320132002121112322110000123222222110111101101211000000011132212321022221113213122122221111111101022001101111110000000021333122322221222221011011111100001231221111112210011110000003322323333111112111100012221100000000" },
  again: { who: "graves", seconds: 5.64,
    captions: [[0.28, "Back in the fight, Six. Same city. Same machines."], [3.55, "Get out alive this time."]],
    mouth: "0000232223033200121000002221122211002222111111100000012333222222112101111100000000" },
  hind: { who: "graves", seconds: 6.46,
    captions: [[0.28, "Six, those Hinds have no pilots. The machine is flying them."], [4.18, "Lock on, and burn them down."]],
    mouth: "0000013111331132221221222012321100000022112222100222111110000002331133221121222221211100000000" },
  supply: { who: "graves", seconds: 5.06,
    captions: [[0.28, "Resistance left supply caches along the road."], [3.26, "If it glows, grab it."]],
    mouth: "0000121310321332000112210122111111121112211000000121133322101222110000000" },
  giant: { who: "graves", seconds: 5.23,
    captions: [[0.28, "Heavy contact ahead. You can't jump that one, Six."], [3.72, "Put it down."]],
    mouth: "000003231133213202222210001013211221022211111121000000000333113221111000000" },
  hurt: { who: "graves", seconds: 5.43,
    captions: [[0.28, "You're on fire, Six, and you just lost a wheel."], [3.22, "One more hit, and you're done."]],
    mouth: "000012332123332112210000122121012210111111100000023233312310011122122110000000" },
  coast: { who: "graves", seconds: 6.63,
    captions: [[0.28, "I've got survivors on the coast road. Real voices."], [3.86, "Keep moving, Six. That's your way out."]],
    mouth: "000012133013133212122211221002221100001222211221111000000002213332221132000023112222222110000000" },
  machine: { who: "machine", seconds: 8.17,
    captions: [[0.28, "Scout Six. You are the only one not connected."], [4.2, "You are tired. Stop the vehicle. Let us in."]],
    mouth: "00001113321112321111100000002322332223323333332222332012221000013321112222121100000113222222331222111112221132211210000" },
  warn: { who: "graves", seconds: 5.39,
    captions: [[0.28, "Six, was that it? Was it talking to you?"], [2.88, "Do not answer that thing. Drive."]],
    mouth: "000001321132133202200022210132121011110000012332221222200221110122211100000000" },
  over: { who: "graves", seconds: 4.0,
    captions: [[0.28, "Scout Six, come in. Six, respond."], [2.85, "Six!"]],
    mouth: "000000332023000222211002200011001111100000012321000000000" },
};

// ---------- Portraits ----------
const PORTRAIT_W = 54, PORTRAIT_H = 50;
function gravesFace(mouth, blink) {
  const p = makePic(PORTRAIT_W, PORTRAIT_H), r = dice(9), drop = [0, 0, 1, 2][mouth];
  ditherFill(p, 0, PORTRAIT_H, ["#10262b", "#17393c", "#0c1a20"]);
  for (let x = 3; x < 54; x += 9) p.box(x, 0, 1, 50, "#1d4a4c");
  // Armored collar, webbing and neck
  p.poly([[0, 50], [3, 43], [16, 38], [38, 38], [51, 43], [54, 50]], "#39422f"); p.poly([[0, 50], [3, 43], [16, 38], [20, 41], [12, 50]], "#5a6646");
  p.poly([[18, 32], [37, 32], [39, 44], [27, 48], [15, 44]], "#7a4a36"); p.poly([[29, 34], [37, 32], [39, 44], [29, 47]], "#4b2a29");
  p.poly([[11, 40], [17, 38], [26, 47], [25, 50], [14, 50]], "#2a3024"); p.poly([[43, 40], [37, 38], [28, 47], [29, 50], [41, 50]], "#1b1f19"); p.line(12, 40, 24, 49, "#77835b");
  // Chin and jaw drop as he talks
  p.poly([[15, 28], [39, 28], [37, 35 + drop], [33, 40 + drop], [22, 40 + drop], [17, 35 + drop]], "#c08058");
  p.poly([[30, 28], [39, 28], [37, 35 + drop], [33, 40 + drop], [29, 40 + drop]], "#7d4a3a");
  p.box(24, 38 + drop, 6, 1, "#8f5a42"); p.box(27, 37 + drop, 1, 2, "#7d4a3a");
  // Skull, cheekbones, ear
  p.poly([[15, 12], [20, 6], [34, 6], [39, 12], [40, 24], [38, 30], [34, 32], [20, 32], [16, 30], [14, 24]], "#c98a5f");
  p.poly([[31, 6], [34, 6], [39, 12], [40, 24], [38, 30], [34, 32], [30, 32], [31, 20]], "#8a5440");
  p.poly([[15, 13], [19, 9], [20, 17], [16, 20]], "#e6b083"); p.line(17, 26, 21, 30, "#9a6246", 2); p.line(36, 25, 33, 30, "#5f3630", 2); p.line(17, 24, 20, 26, "#eab98c");
  p.box(13, 18, 2, 6, "#a86c4c"); p.box(40, 18, 2, 6, "#5f3630");
  // Cropped steel-gray hair, shaved at the sides
  p.poly([[16, 12], [17, 6], [22, 2], [33, 2], [38, 6], [39, 12], [36, 9], [31, 8], [24, 8], [19, 9]], "#8b9294"); p.poly([[30, 2], [33, 2], [38, 6], [39, 12], [36, 9], [31, 8]], "#50585c");
  for (let i = 0; i < 15; i++) p.box(18 + r() * 19, 3 + r() * 4, 1, 2, i % 2 ? "#c9d0cf" : "#3f474b");
  for (let y = 11; y < 18; y++) for (const x of [15, 16, 38, 39]) if ((x + y) % 2) p.box(x, y, 1, 1, "#5b5650");
  p.line(22, 12, 31, 12, "#a06a4c"); p.line(23, 14, 30, 14, "#a06a4c");
  // Heavy brow and his one good eye, permanently narrowed
  p.line(18, 17, 25, 18, "#4a3430", 2); p.box(19, 20, 6, 2, blink ? "#a86c4c" : "#e9dfcf"); if (!blink) p.box(21, 20, 2, 2, "#2c4a50"); p.line(18, 22, 25, 22, "#7d4a3a"); p.line(19, 24, 23, 24, "#a06a4c");
  // Cybernetic eye: bolted plate with a hot lens
  p.poly([[29, 15], [39, 14], [41, 22], [37, 26], [30, 24]], "#6f7c84"); p.line(29, 15, 38, 14, "#c3d0d4"); p.line(37, 26, 36, 31, "#6f7c84");
  p.disc(34, 20, 3, "#171c20"); p.disc(34, 20, 2, "#c4451c"); p.box(33, 19, 2, 2, blink ? "#ff8a2a" : "#ffe9a8"); for (const [x, y] of [[30, 16], [38, 16], [38, 23], [31, 23]]) p.box(x, y, 1, 1, "#20282c");
  // Broken nose, scar through brow and cheek
  p.poly([[26, 17], [28, 17], [30, 26], [25, 27]], "#d79a6e"); p.line(28, 18, 30, 26, "#7d4a3a"); p.line(25, 27, 30, 27, "#6b3d33"); p.box(26, 21, 2, 2, "#b0764f");
  p.line(23, 14, 20, 19, "#f0c4a0"); p.line(19, 23, 17, 29, "#f0c4a0"); p.line(18, 25, 20, 26, "#f0c4a0");
  // Stubble
  for (let y = 29; y < 40 + drop; y++) for (let x = 17; x < 38; x++) if ((x * 3 + y * 5) % 7 < 2 && r() < 0.75 && p.c.getImageData(x, y, 1, 1).data[0] > 90) p.box(x, y, 1, 1, x < 30 ? "#8f6550" : "#553531");
  // Mouth
  const gap = [0, 2, 3, 5][mouth], wide = [9, 9, 9, 8][mouth], mx = 27 - Math.floor(wide / 2);
  p.box(mx - 1, 32, wide + 2, 1, "#6b3330");
  if (gap) { p.box(mx, 33, wide, gap, "#2a0f14"); p.box(mx + 1, 33, wide - 2, 1, "#e9dfcf"); if (gap > 3) p.box(mx + 2, 33 + gap - 2, wide - 4, 1, "#8f3b3b"); }
  p.box(mx, 33 + gap, wide, 1, "#a8604c"); p.box(mx + 1, 35 + gap, wide - 2, 1, "#7d4a3a");
  // Headset and boom microphone
  p.box(11, 17, 4, 9, "#171c20"); p.box(11, 17, 1, 9, "#6f7c84"); p.box(12, 20, 2, 2, "#ff8a2a"); p.line(12, 26, 17, 34, "#171c20", 2); p.box(17, 33, 4, 3, "#171c20"); p.box(17, 33, 3, 1, "#6f7c84");
  return p;
}
function machineFace(mouth, flicker) {
  const p = makePic(PORTRAIT_W, PORTRAIT_H), red = flicker ? "#ff4d5e" : "#e0243c", r = dice(flicker ? 2 : 1);
  ditherFill(p, 0, PORTRAIT_H, ["#1a0610", "#2e0816", "#12040b"]);
  for (let i = 0; i < 40; i++) p.box(r() * 54, r() * 50, 1 + r() * 8, 1, i % 2 ? "#4b0f20" : "#260812");
  // A human face worn like a mask, with the wiring showing
  p.poly([[14, 14], [20, 6], [34, 6], [40, 14], [39, 30], [32, 43], [22, 43], [15, 30]], "#5c1426"); p.poly([[17, 15], [22, 9], [32, 9], [37, 15], [36, 29], [30, 40], [24, 40], [18, 29]], "#8c1d33");
  p.line(27, 6, 27, 31, "#2e0816"); p.line(14, 22, 20, 30, "#2e0816"); p.line(40, 22, 34, 30, "#2e0816"); p.line(20, 8, 24, 15, "#2e0816");
  for (const x of [20, 31]) { p.box(x - 1, 18, 5, 4, "#12040b"); p.box(x, 19, 3, 2, red); p.box(x + 1, 19, 1, 1, "#fff0e0"); p.line(x + 1, 22, x + 1, 27, "#4b0f20"); }
  const lift = [0, 2, 4, 6][mouth]; // its mouth is a sound wave
  for (let x = 19; x < 36; x++) { const h = 1 + Math.abs(Math.sin(x * 1.9)) * lift * (1 - Math.abs(x - 27) / 10); p.box(x, 34 - h / 2, 1, h, red); }
  for (const [x, y, x2, y2] of [[6, 50, 20, 40], [48, 50, 34, 40], [0, 30, 14, 26], [54, 32, 40, 26]]) p.line(x, y, x2, y2, "#4b0f20", 2);
  return p;
}
const FACES = {
  graves: [0, 1].map((blink) => [0, 1, 2, 3].map((m) => gravesFace(m, blink))),
  machine: [0, 1].map((f) => [0, 1, 2, 3].map((m) => machineFace(m, f))),
};
const CALLER = {
  graves: { name: "GRAVES", tag: "RESISTANCE NET", bright: "#ffc46b", dim: "#7a5a34", back: "#14100f" },
  machine: { name: "UNKNOWN", tag: "SIGNAL HIJACKED", bright: "#ff4d5e", dim: "#7a1f30", back: "#16060c" },
};

// ---------- Placing and playing calls ----------
const RING_TIME = 1.5;
const clips = {};
let callsHeard = 0; // the full briefing plays once per visit; later runs get a short version
function loadClips() {
  if (clips.intro) return;
  for (const id in RADIO_LINES) { clips[id] = new Audio("audio/" + id + ".mp3"); clips[id].preload = "auto"; }
}
// Ask for a call. If the line is busy for longer than "patience" seconds, the moment has passed and it is dropped.
function say(id, patience = 4) {
  const radio = game.radio;
  if (radio.said.has(id) || radio.queue.some((q) => q.id === id)) return;
  radio.queue.push({ id, patience });
}
function hangUp() {
  const call = game.radio.call;
  if (call && call.clip) call.clip.pause();
  if (call && call.id === "intro" && call.t > 3) callsHeard++;
  game.radio.call = null;
}
function updateRadio(dt) {
  const radio = game.radio;
  for (const q of radio.queue) q.patience -= dt;
  radio.queue = radio.queue.filter((q) => q.patience > 0);
  if (!radio.call) {
    radio.rest -= dt;
    if (radio.rest > 0 || !radio.queue.length) return;
    const { id } = radio.queue.shift();
    radio.said.add(id);
    radio.call = { id, line: RADIO_LINES[id], t: -RING_TIME, clip: null, rings: 0 };
  }
  const call = radio.call;
  call.t += dt;
  if (call.t < 0) {
    if (call.t + RING_TIME > call.rings * 0.5) { call.rings++; SOUND.ring(); }
    return;
  }
  if (!call.clip && clips[call.id]) {
    call.clip = clips[call.id];
    call.clip.currentTime = 0;
    call.clip.muted = muted;
    call.clip.play().catch(() => {}); // if the browser blocks sound, the captions still run
  }
  if (call.clip) {
    call.clip.muted = muted;
    if (call.clip.currentTime > 0 && !call.clip.paused) call.t = Math.max(call.t, call.clip.currentTime); // keep lips in step
  }
  if (call.t < call.line.seconds + 0.5) return;
  hangUp();
  radio.rest = 1;
  if (call.id === "machine") say("warn", 9);
}
function pauseRadio(paused) {
  const call = game.radio.call;
  if (!call || !call.clip || call.t > call.line.seconds - 0.1) return;
  if (paused) call.clip.pause(); else call.clip.play().catch(() => {});
}
const radioTalking = () => Boolean(game.radio.call && game.radio.call.t > 0);

function wrapWords(words, width) {
  const lines = [""];
  for (const word of words.split(" ")) {
    if ((lines[lines.length - 1] + " " + word).length > width) lines.push(word);
    else lines[lines.length - 1] = (lines[lines.length - 1] + " " + word).trim();
  }
  return lines;
}
function drawRadio() {
  const call = game.radio.call;
  if (!call) return;
  const look = CALLER[call.line.who], tick = Math.floor(game.time * 15);
  const slide = Math.min(1, (call.t + RING_TIME) / 0.18, Math.max(0, (call.line.seconds + 0.5 - call.t) / 0.2));
  const y = Math.round(H - 54 * slide), x = 4;
  ctx.globalAlpha = 0.93; box(x, y, W - 8, 52, look.back); ctx.globalAlpha = 1;
  box(x, y, W - 8, 1, look.bright); box(x, y + 51, W - 8, 1, look.dim); box(x, y, 1, 52, look.dim); box(W - 5, y, 1, 52, look.dim);
  for (const cx of [x, W - 12]) box(cx, y - 1, 8, 3, look.bright);
  const fx = x + 1, fy = y + 1, tx = x + PORTRAIT_W + 10;

  if (call.t < 0) { // ringing
    for (let i = 0; i < 90; i++) box(fx + Math.random() * PORTRAIT_W, fy + Math.random() * PORTRAIT_H, 1 + Math.random() * 6, 1, i % 3 ? look.dim : "#3a3a3a");
    if (tick % 6 < 4) text("INCOMING TRANSMISSION", tx, y + 15, 3, look.bright);
    for (let i = 0; i < 40; i++) box(tx + i * 7, y + 40, 4, 3, i < ((call.t + RING_TIME) / RING_TIME) * 40 ? look.bright : look.dim);
    return;
  }
  const mouth = Number(call.line.mouth[Math.floor(call.t * 15)] || 0);
  const face = FACES[call.line.who][call.line.who === "machine" ? tick % 2 : Math.floor(call.t * 10) % 31 === 0 ? 1 : 0][mouth];
  stamp(face, fx, fy);
  // Video noise: scan lines, a rolling bar, and the odd torn strip
  ctx.globalAlpha = 0.16; for (let i = 0; i < PORTRAIT_H; i += 2) box(fx, fy + i, PORTRAIT_W, 1, "#000");
  ctx.globalAlpha = 0.14; box(fx, fy + ((game.time * 26) % (PORTRAIT_H - 5)), PORTRAIT_W, 5, look.bright); ctx.globalAlpha = 1;
  if (tick % 17 < (call.line.who === "machine" ? 6 : 1)) { const ty = (tick * 13) % 40; ctx.drawImage(face.canvas, 0, ty, PORTRAIT_W, 6, fx + 4, fy + ty, PORTRAIT_W - 4, 6); }
  box(fx + PORTRAIT_W, y + 1, 1, 50, look.dim);

  text(look.name, tx, y + 6, 2, look.bright);
  text(look.tag, tx + look.name.length * 8 + 10, y + 9, 1, look.dim);
  for (let i = 0; i < 26; i++) { // voice meter
    const h = 1 + mouth * 2.6 * Math.abs(Math.sin(i * 2.3 + tick * 1.7));
    box(W - 92 + i * 3, y + 11 - h / 2, 2, h, look.bright);
  }
  let caption = call.line.captions[0];
  for (const c of call.line.captions) if (c[0] <= call.t) caption = c;
  const shown = caption[1].toUpperCase().slice(0, Math.max(0, Math.floor((call.t - caption[0]) * 34)));
  wrapWords(caption[1].toUpperCase(), 49).reduce((start, row, i) => {
    text(shown.slice(start, start + row.length), tx, y + 20 + i * 14, 2, "#fff4d6");
    return start + row.length + 1;
  }, 0);
}
