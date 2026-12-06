// Music and sound effects are synthesized with the Web Audio API: no audio files needed.

let ctx = null;
let master = null;
let musicTimer = null;
let rollNode = null;
const MASTER_VOLUME = 0.65;
export let muted = false;

export function initAudio() {
  if (!ctx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended" || ctx.state === "interrupted") {
    ctx.resume().catch(() => {});
  }
}

export function toggleMute() {
  muted = !muted;
  if (!muted) initAudio();
  if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
  return muted;
}

// A short bell-like note, the timbre of a music box or celesta.
function bell(freq, start, length = 0.6, volume = 0.18) {
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  overtone.type = "sine";
  osc.frequency.value = freq;
  overtone.frequency.value = freq * 4;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  const overtoneGain = ctx.createGain();
  overtoneGain.gain.value = 0.15;
  osc.connect(gain);
  overtone.connect(overtoneGain).connect(gain);
  gain.connect(master);
  osc.start(start);
  overtone.start(start);
  osc.stop(start + length);
  overtone.stop(start + length);
}

const NOTE = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392.0, A4: 440.0, B4: 493.9,
  C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784.0, A5: 880.0, A3: 220.0, E3: 164.8, D3: 146.8, G3: 196.0, C3: 130.8 };

// An original waltz-like melody in A minor; each step is one beat.
const MELODY = [
  "E5", "A4", "C5", "E5", "D5", "C5", "B4", "-", "G4", "B4", "D5", "-",
  "C5", "A4", "E5", "-", "F5", "E5", "D5", "C5", "B4", "C5", "A4", "-",
];
const CHORDS = [
  ["A3", "C4", "E4"], ["A3", "C4", "E4"], ["G3", "B4", "D4"], ["G3", "B4", "D4"],
  ["A3", "C4", "E4"], ["D3", "F4", "A4"], ["E3", "E4", "B4"], ["A3", "C4", "E4"],
];

export function startMusic(beat = 0.48) {
  initAudio();
  if (!ctx || musicTimer !== null) return;
  let step = 0;
  let next = ctx.currentTime + 0.04;
  function schedule() {
    next = Math.max(next, ctx.currentTime + 0.015);
    while (next < ctx.currentTime + 0.24) {
      const note = MELODY[step % MELODY.length];
      const chord = CHORDS[Math.floor(step / 3) % CHORDS.length];
      if (note !== "-") bell(NOTE[note], next, 0.8, 0.23);
      if (step % 3 === 0) {
        bell(NOTE[chord[0]], next, 1.15, 0.14);
      } else {
        bell(NOTE[chord[1]], next, 0.5, 0.07);
        bell(NOTE[chord[2]], next + 0.03, 0.5, 0.06);
      }
      step += 1;
      next += beat;
    }
  }
  schedule();
  musicTimer = setInterval(schedule, 70);
}

export function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = null;
}

function noise(length, filterFreq, volume) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
  src.connect(filter).connect(gain).connect(master);
  return src;
}

export function sfx(name) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (name === "launch") noise(0.35, 900, 0.35).start();
  if (name === "hit") { bell(NOTE.E5, t, 0.25, 0.2); noise(0.12, 2500, 0.25).start(); }
  if (name === "crown") { bell(NOTE.A5, t, 0.5, 0.25); bell(NOTE.E5, t + 0.08, 0.5, 0.2); }
  if (name === "bounce") bell(NOTE.C4, t, 0.2, 0.15);
  if (name === "steal") { bell(NOTE.D4, t, 0.3, 0.2); bell(NOTE.C4, t + 0.15, 0.4, 0.2); }
  if (name === "slipper") noise(0.25, 1800, 0.3).start();
  if (name === "bite") { noise(0.06, 4000, 0.35).start(); bell(NOTE.G4, t, 0.12, 0.12); }
  if (name === "crack") { noise(0.09, 6000, 0.45).start(); bell(NOTE.C5, t, 0.3, 0.2); bell(NOTE.G5, t + 0.06, 0.3, 0.15); }
  if (name === "snowfall") noise(1.2, 700, 0.2).start();
  if (name === "avalanche") { noise(1.6, 400, 0.5).start(); ["A3", "E4", "A4"].forEach((n, i) => bell(NOTE[n], t + i * 0.1, 1.2, 0.2)); }
  if (name === "win") ["C5", "E5", "G5", "C5"].forEach((n, i) => bell(NOTE[n] * (i === 3 ? 2 : 1), t + i * 0.15, 0.8, 0.2));
  if (name === "lose") ["E4", "D4", "C4", "A3"].forEach((n, i) => bell(NOTE[n], t + i * 0.22, 0.8, 0.2));
  if (name === "level") ["A4", "C5", "E5"].forEach((n, i) => bell(NOTE[n], t + i * 0.12, 0.6, 0.2));
}

// A soft crunch that plays while the snowball is being rolled.
export function setRolling(on) {
  if (!ctx) return;
  if (on && !rollNode) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    rollNode = ctx.createBufferSource();
    rollNode.buffer = buffer;
    rollNode.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 450;
    const gain = ctx.createGain();
    gain.gain.value = 0.1;
    rollNode.connect(filter).connect(gain).connect(master);
    rollNode.start();
  } else if (!on && rollNode) {
    rollNode.stop();
    rollNode = null;
  }
}
