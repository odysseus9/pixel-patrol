// Pixel Patrol sound. Everything here is made live by the browser's synthesizer: no music or effect files.
// (Only the radio voices are recordings; see radio.js.)
"use strict";

// ---------- Mixing desk: change these to rebalance the game ----------
const MIX = {
  music: 0.5,
  musicUnderRadio: 0.2, // music drops to this while someone is talking
  effects: 1,
  effectsUnderRadio: 0.4,
};

// ---------- Setup ----------
let audio = null, speaker = null, master = null, music = null, muted = false, musicOn = true;
try { musicOn = localStorage.getItem("pixel-patrol-music") !== "off"; } catch {}

function wireAudio(context) {
  audio = context;
  staticNoise = shots = null;
  master = audio.createDynamicsCompressor(); // stops loud moments from crackling
  master.threshold.value = -12; master.ratio.value = 6; master.attack.value = 0.003; master.release.value = 0.18;
  master.connect(audio.destination);
  speaker = audio.createGain();
  speaker.gain.value = MIX.effects;
  speaker.connect(master);
  music = makeMusic(audio, master);
}
function wakeAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!audio && Ctx) {
    wireAudio(new Ctx());
    setInterval(() => music.tick(), 50);
  }
  loadClips();
  if (audio && audio.state === "suspended") audio.resume();
}
// Called every frame: fades music and effects to suit what is happening.
function mixAudio(talking, playing) {
  if (!audio) return;
  const t = audio.currentTime;
  speaker.gain.setTargetAtTime(muted ? 0 : talking ? MIX.effectsUnderRadio : MIX.effects, t, 0.06);
  music.bus.gain.setTargetAtTime(muted || !musicOn || !playing ? 0 : talking ? MIX.musicUnderRadio : MIX.music, t, playing ? 0.15 : 0.08);
  music.running = playing && musicOn;
}

// ---------- Effects ----------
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

// One .50 caliber round: a sharp crack, a heavy chest thump, and a rolling tail.
// Four slightly different rounds are built once, then fired in random order so bursts don't sound copied.
let shots = null;
function buildShots() {
  const rate = audio.sampleRate;
  shots = [0, 1, 2, 3].map((v) => {
    const length = Math.floor(rate * 0.42), buffer = audio.createBuffer(1, length, rate), out = buffer.getChannelData(0);
    let phase = 0, body = 0, tail = 0, tail2 = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate, n = Math.random() * 2 - 1;
      phase += (2 * Math.PI * (52 + v * 2 + 125 * Math.exp(-t * 34))) / rate; // pitch drops fast, like a punch
      body += (n - body) * 0.16;                       // mid-range blast
      tail += (n - tail) * 0.035; tail2 += (tail - tail2) * 0.05; // low rumble
      const crack = n * Math.exp(-t * 260) * 1.3;
      const thump = Math.sin(phase) * Math.exp(-t * 17) * 1.5;
      const blast = body * Math.exp(-t * 26) * 4;
      const roll = tail2 * Math.exp(-t * 9) * 7;
      const bolt = t > 0.045 ? Math.sin(t * 2 * Math.PI * (610 + v * 30)) * Math.exp(-(t - 0.045) * 130) * 0.1 : 0; // the action cycling
      out[i] = Math.tanh((crack + thump + blast + roll + bolt) * 1.7) * 0.8 * Math.min(1, (length - i) / 900);
    }
    return buffer;
  });
}
function playShot(volume, pitch, delay = 0) {
  if (!audio || muted) return;
  if (!shots) buildShots();
  const src = audio.createBufferSource(), gain = audio.createGain();
  src.buffer = shots[Math.floor(Math.random() * shots.length)];
  src.playbackRate.value = pitch;
  gain.gain.value = volume;
  src.connect(gain).connect(speaker);
  src.start(audio.currentTime + delay);
}
// A handset being keyed: a soft click, a breath of static, a softer click.
function keyRadio() {
  if (!audio || muted) return;
  const rate = audio.sampleRate, length = Math.floor(rate * 0.34), buffer = audio.createBuffer(1, length, rate), out = buffer.getChannelData(0);
  let low = 0, lower = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate, n = Math.random() * 2 - 1;
    low += (n - low) * 0.2; lower += (low - lower) * 0.03;
    const breath = (low - lower) * 0.3 * Math.min(1, t / 0.03) * Math.exp(-Math.max(0, t - 0.12) * 16);
    const click = (at, size) => (t > at ? Math.sin((t - at) * 2 * Math.PI * 240) * Math.exp(-(t - at) * 210) * size : 0);
    out[i] = breath + click(0.004, 0.3) + click(0.2, 0.16);
  }
  const src = audio.createBufferSource(), gain = audio.createGain();
  src.buffer = buffer;
  gain.gain.value = 0.5;
  src.connect(gain).connect(speaker);
  src.start();
}
// Game over: a slow 8-bit dirge that sinks through a tritone onto a low, throbbing drone.
function gameOverDirge() {
  if (!audio || muted) return;
  const t0 = audio.currentTime + 0.35;
  const note = (freq, at, length, volume, type = "square", bend = 1) => {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0 + at);
    if (bend !== 1) for (let k = 1; k <= 12; k++) osc.frequency.setValueAtTime(freq * bend ** (k / 12), t0 + at + (length * k) / 13); // stepped, not smooth: that's the 8-bit part
    gain.gain.setValueAtTime(0, t0 + at);
    gain.gain.linearRampToValueAtTime(volume, t0 + at + 0.012);
    gain.gain.setValueAtTime(volume, t0 + at + length * 0.55);
    gain.gain.linearRampToValueAtTime(0, t0 + at + length);
    osc.connect(gain).connect(speaker);
    osc.start(t0 + at); osc.stop(t0 + at + length + 0.02);
  };
  [[146.8, 0], [138.6, 0.62], [110, 1.24], [103.8, 1.86]].forEach(([f, at]) => {
    note(f, at, 0.58, 0.085); note(f * 1.006, at, 0.58, 0.05); note(f / 2, at, 0.58, 0.16, "triangle");
  });
  note(73.4, 2.5, 3, 0.09, "square", 0.5); note(103.8, 2.5, 3, 0.05, "square", 0.5); note(36.7, 2.5, 3.2, 0.26, "triangle");
  for (let k = 0; k < 5; k++) note(55, 2.5 + k * 0.58, 0.2, 0.2 - k * 0.03, "triangle", 0.5); // a dying heartbeat
}
const SOUND = {
  jump: () => { hiss(0.35, 2600, 0.22); beep(70, 300, 0.18, "sawtooth", 0.05); },
  land: () => { hiss(0.15, 500, 0.2); beep(90, 45, 0.12, "triangle", 0.12); },
  gun: () => playShot(0.42, rand(0.96, 1.05)),
  missile: () => { hiss(0.6, 1100, 0.3); beep(140, 420, 0.3, "sawtooth", 0.04); },
  ring: () => keyRadio(),
  pickup: () => [523, 784, 1047, 1568].forEach((n, i) => beep(n, n, 0.08, "square", 0.045, i * 0.05)),
  shield: () => { hiss(0.3, 3200, 0.25); beep(1200, 300, 0.3, "triangle", 0.12); },
  drone: () => beep(1500, 700, 0.04, "square", 0.018),
  noLock: () => beep(160, 150, 0.1, "square", 0.03),
  clank: () => beep(300, 170, 0.05, "triangle", 0.035),
  boom: () => { hiss(0.12, 2200, 0.3); hiss(0.8, 240, 0.6); beep(150, 28, 0.55, "sawtooth", 0.1); beep(70, 30, 0.7, "triangle", 0.18); },
  hurt: () => beep(300, 60, 0.4, "square", 0.08),
  rotor: () => beep(75, 50, 0.06, "triangle", 0.1),
  chainGun: () => playShot(0.24, rand(1.3, 1.42)), // same weapon family, farther away
  lockOn: () => beep(1250, 1250, 0.07, "square", 0.025),
  start: () => { beep(73, 73, 0.9, "sawtooth", 0.07); beep(147, 147, 0.5, "square", 0.03); hiss(0.5, 300, 0.2); },
  over: () => gameOverDirge(),
};


// ---------- Music: a dark synthwave loop, written for this game ----------
// 32 bars in D minor at 100 beats a minute, about 77 seconds, in four parts:
//   0 pulse (bass, drums, pads)   1 drive (adds the fast arpeggio)   2 theme (adds the lead)   3 breakdown (toms and metal)
const TEMPO = 100, STEP_TIME = 60 / TEMPO / 4; // a step is a sixteenth note; 16 to a bar
const CHORDS = { // bass note, then pad and arpeggio notes, as piano key numbers (60 is middle C)
  Dm: [38, 50, 53, 57], Bb: [34, 50, 53, 58], Gm: [31, 50, 55, 58], A: [33, 49, 52, 57], F: [29, 48, 53, 57], C: [36, 48, 52, 55], Eb: [39, 51, 55, 58],
};
const SONG = [
  ["Dm", "Dm", "Bb", "Bb", "Gm", "Gm", "A", "A"],
  ["Dm", "Bb", "F", "C", "Dm", "Bb", "Gm", "A"],
  ["Dm", "Bb", "Gm", "A", "Dm", "F", "Gm", "A"],
  ["Dm", "Dm", "Eb", "Eb", "Dm", "Dm", "Eb", "A"],
];
// The theme: [bar, beat, length in beats, key]
const THEME = [
  [0, 0, 3, 69], [0, 3, 1, 65], [1, 0, 2.5, 70], [1, 2.5, 0.5, 69], [1, 3, 1, 65], [2, 0, 2, 67], [2, 2, 1, 70], [2, 3, 1, 69], [3, 0, 4, 64],
  [4, 0, 3, 74], [4, 3, 1, 72], [5, 0, 2, 69], [5, 2, 2, 72], [6, 0, 2.5, 70], [6, 2.5, 1.5, 67], [7, 0, 2, 69], [7, 2, 2, 73],
];
function makeMusic(ac, output) {
  const hz = (key) => 440 * 2 ** ((key - 69) / 12);
  const bus = ac.createGain(); bus.gain.value = 0; bus.connect(output);
  // Echo and a dark hall, shared by the melodic parts
  const echo = ac.createDelay(1), feed = ac.createGain(), echoTone = ac.createBiquadFilter();
  echo.delayTime.value = STEP_TIME * 3; feed.gain.value = 0.42; echoTone.frequency.value = 2200;
  echo.connect(echoTone).connect(feed).connect(echo); echoTone.connect(bus);
  const hall = ac.createConvolver(), hallIn = ac.createGain(), wet = ac.createBuffer(2, ac.sampleRate * 2, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = wet.getChannelData(ch); let low = 0;
    for (let i = 0; i < d.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; d[i] = low * (1 - i / d.length) ** 3; }
  }
  hall.buffer = wet; hallIn.connect(hall).connect(bus);
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const pump = ac.createGain(); pump.connect(bus); // pads and bass dip on every kick, the synthwave "breathing"

  // One synth voice: several slightly out-of-tune oscillators through a closing filter
  function voice(key, t, length, o) {
    const filter = ac.createBiquadFilter(), gain = ac.createGain(), end = t + length + o.release;
    filter.type = "lowpass"; filter.Q.value = o.q || 1;
    filter.frequency.setValueAtTime(o.from, t);
    filter.frequency.exponentialRampToValueAtTime(o.to, t + (o.sweep || length));
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(o.volume, t + o.attack);
    gain.gain.setValueAtTime(o.volume, Math.max(t + o.attack, t + length));
    gain.gain.linearRampToValueAtTime(0, end);
    for (const [type, cents, octave, level] of o.oscs) {
      const osc = ac.createOscillator(), lv = ac.createGain();
      osc.type = type; osc.frequency.value = hz(key + octave * 12); osc.detune.value = cents; lv.gain.value = level;
      if (o.vibrato) { const lfo = ac.createOscillator(), depth = ac.createGain(); lfo.frequency.value = 5; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(o.vibrato, t + Math.min(length, 0.7)); lfo.connect(depth).connect(osc.detune); lfo.start(t); lfo.stop(end); }
      osc.connect(lv).connect(filter);
      osc.start(t); osc.stop(end);
    }
    filter.connect(gain).connect(o.pumped ? pump : bus);
    if (o.hall) { const g = ac.createGain(); g.gain.value = o.hall; gain.connect(g).connect(hallIn); }
    if (o.echo) { const g = ac.createGain(); g.gain.value = o.echo; gain.connect(g).connect(echo); }
  }
  function drum(from, to, drop, length, t, volume, type = "sine", send = 0) {
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + drop);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(bus);
    if (send) { const g = ac.createGain(); g.gain.value = send; gain.connect(g).connect(hallIn); }
    osc.start(t); osc.stop(t + length);
  }
  function burst(type, freq, length, t, volume, gated) {
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    src.buffer = noise; filter.type = type; filter.frequency.value = freq; filter.Q.value = 0.7;
    gain.gain.setValueAtTime(volume, t);
    if (gated) { gain.gain.linearRampToValueAtTime(volume * 0.45, t + length * 0.9); gain.gain.linearRampToValueAtTime(0, t + length); } // the huge 80s gated snare
    else gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(filter).connect(gain).connect(bus);
    src.start(t, Math.random() * 0.5, length + 0.02);
  }
  const kick = (t) => {
    drum(150, 44, 0.09, 0.28, t, 0.55);
    burst("highpass", 3000, 0.012, t, 0.2);
    pump.gain.setValueAtTime(0.4, t); pump.gain.linearRampToValueAtTime(1, t + STEP_TIME * 2.6);
  };
  const snare = (t) => { burst("bandpass", 1700, 0.24, t, 0.7, true); drum(220, 150, 0.08, 0.16, t, 0.3, "triangle", 0.3); };
  const anvil = (t) => [311, 457, 683, 1021].forEach((f, i) => drum(f, f * 0.995, 0.3, 0.55 - i * 0.09, t, 0.09, "square", 0.5));

  const BASS = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 7, 0, 12, 10]; // semitones above the root
  const ARP = [0, 1, 2, 3, 2, 1, 4, 2, 0, 2, 3, 4, 3, 2, 1, 2];
  function playStep(step, t) {
    const bar = Math.floor(step / 16) % 32, part = Math.floor(bar / 8), inPart = bar % 8, s = step % 16;
    const [root, ...keys] = CHORDS[SONG[part][inPart]], fill = inPart === 7 && s >= 8;
    // Bass: a relentless sixteenth-note pulse whose filter slowly opens over each part
    const open = 1 + inPart / 8, accent = s % 4 === 0 ? 1.25 : s % 2 ? 0.8 : 1;
    if (part !== 3 || s % 2 === 0) voice(root + BASS[s], t, STEP_TIME * 0.62, { oscs: [["sawtooth", -8, 0, 0.5], ["sawtooth", 8, 0, 0.5], ["square", 0, 0, 0.3], ["sine", 0, root > 35 ? -1 : 0, 0.35]], from: (part === 3 ? 600 : 1300) * open * accent, to: 130, q: 7, attack: 0.004, release: 0.04, volume: 0.15 * accent, pumped: true });
    // Pads
    if (s === 0) for (const key of keys) voice(key, t, STEP_TIME * 15, { oscs: [["sawtooth", -13, 0, 0.5], ["sawtooth", 11, 0, 0.5], ["sawtooth", 3, 1, 0.16]], from: part === 3 ? 400 : 700, to: part === 3 ? 1700 : 2300, sweep: STEP_TIME * 14, q: 1.5, attack: 0.25, release: 0.5, volume: 0.1, hall: 0.6, pumped: true });
    // Drums
    if (part === 3) {
      if (s === 0 || s === 10) kick(t);
      if (s === 8) snare(t);
      if (s === 4 || (inPart % 2 && s === 14)) anvil(t);
      if (inPart % 2 && s >= 11) drum(190 - (s - 11) * 22, 62, 0.2, 0.34, t, 0.42, "sine", 0.35);
    } else {
      if (s % 4 === 0) kick(t);
      if ((s === 4 || s === 12) && !(part === 0 && inPart < 4)) snare(t);
      if (s % 2 === 0) burst("highpass", 7500, s % 4 === 2 ? 0.09 : 0.03, t, s % 4 === 2 ? 0.2 : 0.1);
      if (fill && s % 2 === 0) drum(210 - (s - 8) * 15, 66, 0.2, 0.32, t, 0.45, "sine", 0.35);
      if (part === 0 && inPart % 4 === 0 && s === 0) anvil(t);
    }
    // Arpeggio
    if (part === 1 || part === 2) {
      const n = ARP[s], key = (n < 3 ? keys[n] : keys[n - 3] + 12) + 12;
      voice(key, t, STEP_TIME * 0.5, { oscs: [["square", 0, 0, 0.5], ["sawtooth", 7, 0, 0.4]], from: 2800 + inPart * 250, to: 900, q: 3, attack: 0.003, release: 0.06, volume: part === 2 ? 0.085 : 0.14, echo: 0.45 });
    }
    // Lead
    if (part === 2) for (const [b, beat, beats, key] of THEME) {
      if (b === inPart && beat * 4 === s) voice(key, t, STEP_TIME * 4 * beats * 0.92, { oscs: [["sawtooth", -9, 0, 0.5], ["sawtooth", 9, 0, 0.5], ["square", 0, -1, 0.35]], from: 1100, to: 3600, sweep: 0.35, q: 2, attack: 0.05, release: 0.22, volume: 0.2, vibrato: 12, hall: 0.6, echo: 0.3 });
    }
  }

  const self = {
    bus, running: false, step: 0, next: 0, playStep,
    restart() { self.step = 0; self.next = ac.currentTime + 0.08; },
    // Notes are booked a quarter second ahead, so the beat stays steady even if the picture stutters
    tick() {
      if (!self.running) return;
      if (self.next < ac.currentTime - 0.05) self.next = ac.currentTime + 0.05;
      while (self.next < ac.currentTime + 0.25) { playStep(self.step++, self.next); self.next += STEP_TIME; }
    },
  };
  return self;
}
