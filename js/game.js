import { TEXT } from "./text.js";
import { startMusic, stopMusic, sfx, setRolling, toggleMute, muted } from "./sound.js";
import { createScene } from "./scene.js";
import { playStory } from "./story.js";
import { initFaces, stopCamera, render as renderFaces } from "./faces.js";

// ---------- World constants (game logic works in 960 × 540 "pixels") ----------
const W = 960;
const H = 540;
const FLOOR = 480;
const COL = 4;
const COLS = W / COL;
const MAX_SNOW = 60;
const TREE_EDGE = 135;      // mice that reach this x steal a sweet
const SPAWN_X = 990;
const BALL_MAX = 46;
const CROWN_SIZE = 22;      // ball radius needed to knock a crown off the Mouse King
const SHELL_SIZE = 20;      // ball radius needed to crack a walnut shell
const BITE_RANGE = 60;
const BITE_COOLDOWN = 0.6;
const THROW_COOLDOWN = 1.2;  // seconds after a throw before the next snowball can be started

// Each level is a list of waves; every wave is bigger and faster than the one before.
// mix: share of each mouse kind; general: the wave brings one Mouse General.
const LEVELS = [
  { snowRate: 70, wind: 0, startSnow: 18, tutorial: true,
    waves: [{ count: 8, interval: 4.2, speed: [38, 50], mix: { normal: 1 } }] },
  { snowRate: 110, wind: -60, startSnow: 10,
    waves: [
      { count: 8, interval: 2.4, speed: [45, 58], mix: { normal: 0.7, runner: 0.3 } },
      { count: 11, interval: 2.0, speed: [50, 64], mix: { normal: 0.5, runner: 0.3, nut: 0.2 } },
      { count: 14, interval: 1.7, speed: [55, 70], mix: { normal: 0.4, runner: 0.35, nut: 0.25 }, general: true },
    ] },
  { snowRate: 130, wind: 0, startSnow: 22, king: true,
    waves: [
      { count: 9, interval: 2.2, speed: [48, 62], mix: { normal: 0.5, runner: 0.3, nut: 0.2 } },
      { count: 12, interval: 2.0, speed: [52, 68], mix: { normal: 0.4, runner: 0.3, nut: 0.3 }, general: true, king: true },
    ] },
];
const SPEED_BY_KIND = { normal: 1, runner: 1.6, nut: 0.8, general: 0.7 };
const MOUSE_SPEED = 1.4;
const GAME_SPEEDS = [1, 1.5, 2];   // the speed button cycles through these    // every mouse (and the Mouse King) moves this much faster than the wave numbers say
const GENERAL_HP = 3;
const GENERAL_STEAL = 3;    // a general carries off three sweets at once
const BIG_HIT = 30;         // a ball this big deals two hits to a general

let lang = localStorage.getItem("nutcracker.lang") || "ru";
const t = () => TEXT[lang];

// ---------- Game state ----------
let gameSpeed = Number(localStorage.getItem("nutcracker.speed")) || 1;
if (!GAME_SPEEDS.includes(gameSpeed)) gameSpeed = 1;
let state = "menu";         // menu | play | pause | levelEnd | over
let level = 0;
let score = 0;
let sweets = 10;
let snow = new Float32Array(COLS);
let flakes = [];
let mice = [];
let balls = [];
let particles = [];
let player = null;
let king = null;
let slipper = null;
let slippersLeft = 1;
let spawned = 0;
let spawnTimer = 0;
let waveIndex = 0;
let waveSpawned = 0;
let kingDefeated = false;
let ult = 0;                // the Avalanche meter, 0..100
let levelTime = 0;
let tutorialStep = 0;
let launchedOnce = false;
let rolledOnce = false;
let bitOnce = false;
let shownHints = new Set();
let minerHelmet = false;
let result = null;
let needRelease = false;    // after a held ball breaks, Space must be released before a new one
let throwTimer = 0;         // > 0 while the next snowball is not ready
let biteTimer = 0;          // > 0 while the jaw is open or cooling down
let shake = 0;
let hitStop = 0;
let snowfallTimer = 0;      // > 0 during a heavy snowfall
let nextSnowfall = 18;

const keys = new Set();
// Test hooks for test/playthrough.py: jump to a level.
window.__debug = { startLevel(n) { level = n; score = 0; startLevel(); } };
window.__game = () => ({ state, level, score, sweets, mice: mice.length, king, balls, player, snow, spawned, wave: waveIndex, ult, kinds: mice.map((m) => m.kind) });

// ---------- Helpers ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const colAt = (x) => clamp(Math.floor(x / COL), 0, COLS - 1);
const snowAt = (x) => snow[colAt(x)];
const $ = (id) => document.getElementById(id);

const scene = createScene($("game"));

let hintTimer = null;
function say(text, seconds = 4) {
  const el = $("hint");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(hintTimer);
  if (seconds < 900) hintTimer = setTimeout(() => { el.hidden = true; }, seconds * 1000);
}

function sayOnce(key, text, seconds) {
  if (shownHints.has(key)) return;
  shownHints.add(key);
  say(text, seconds);
}

function floatText(x, y, text, kind = "") {
  const p = scene.project(x, y);
  const el = document.createElement("div");
  el.className = `pop ${kind}`;
  el.textContent = text;
  el.style.left = `${p.x * 100}%`;
  el.style.top = `${p.y * 100}%`;
  $("pops").append(el);
  setTimeout(() => el.remove(), 1100);
}

function puff(x, y, count) {
  for (let i = 0; i < count; i++) {
    particles.push({ x, y, vx: rand(-90, 90), vy: rand(-180, -30), life: rand(0.4, 0.9) });
  }
}

function jolt(amount, stop = 0) {
  shake = Math.max(shake, amount);
  hitStop = Math.max(hitStop, stop);
}

// ---------- Level setup ----------
function startGame() {
  level = 0;
  score = 0;
  ult = 0;
  minerHelmet = false;
  shownHints = new Set();
  startLevel();
}

function startLevel() {
  startMusic();
  updateSoundButton();
updateSpeedButton();
  const L = LEVELS[level];
  sweets = level === 0 ? 10 : Math.max(sweets, 5);
  snow = new Float32Array(COLS);
  for (let i = 0; i < COLS; i++) snow[i] = L.startSnow + Math.sin(i * 0.13) * 4 + Math.random() * 2;
  flakes = [];
  for (let i = 0; i < L.snowRate * 6; i++) flakes.push(newFlake(rand(-10, FLOOR)));
  mice = [];
  balls = [];
  particles = [];
  player = { x: 220, facing: 1, step: 0 };
  king = null;
  slipper = null;
  slippersLeft = 1;
  throwTimer = 0;
  spawned = 0;
  spawnTimer = L.tutorial ? 999 : 3;   // the tutorial waits for the first launch
  waveIndex = 0;
  waveSpawned = 0;
  kingDefeated = false;
  levelTime = 0;
  tutorialStep = 0;
  launchedOnce = false;
  rolledOnce = false;
  snowfallTimer = 0;
  nextSnowfall = 18;
  state = "play";
  showScreen(null);
  $("hud").hidden = false;
  if (L.tutorial) say(t().hints[0], 3.5);
  else announceWave();
}

function newFlake(y = -10) {
  return { x: rand(-60, W + 60), y, z: rand(-1.4, 1.6), vy: rand(45, 80), drift: rand(0, 6) };
}

// ---------- Snow ----------
function updateSnow(dt) {
  const L = LEVELS[level];
  if (state === "play") {
    nextSnowfall -= dt;
    if (nextSnowfall <= 0) {
      snowfallTimer = 5;
      nextSnowfall = rand(20, 28);
      say(t().snowfall, 3);
      sfx("snowfall");
    }
    snowfallTimer = Math.max(0, snowfallTimer - dt);
  }
  const rate = L.snowRate * (snowfallTimer > 0 ? 3 : 1);
  for (let i = 0; i < rate * dt; i++) flakes.push(newFlake());
  for (const f of flakes) {
    f.y += f.vy * dt;
    f.x += (L.wind + Math.sin(levelTime * 2 + f.drift) * 15) * dt;
    if (f.x >= 0 && f.x < W && f.y >= FLOOR - snowAt(f.x) && Math.abs(f.z) < 1.4) {
      const c = colAt(f.x);
      snow[c] = Math.min(MAX_SNOW, snow[c] + 2.2);
      f.dead = true;
    }
    if (f.y > FLOOR + 10) f.dead = true;
  }
  flakes = flakes.filter((f) => !f.dead);

  // A blizzard blows surface snow downwind, so drifts pile up against the tree.
  if (L.wind < 0) {
    for (let i = 1; i < COLS; i++) {
      const blown = snow[i] * 0.012 * dt * -L.wind / 10;
      snow[i] -= blown;
      snow[i - 1] = Math.min(MAX_SNOW, snow[i - 1] + blown);
    }
  }
  // Steep steps slide down, so drifts look like drifts and not columns.
  for (let i = 0; i < COLS - 1; i++) {
    const diff = snow[i] - snow[i + 1];
    if (Math.abs(diff) > 2) {
      const move = diff * 0.2;
      snow[i] -= move;
      snow[i + 1] += move;
    }
  }
}

// Take snow out of the columns under a ball and turn it into ball volume.
function scoopSnow(ball, distance, rate) {
  const reach = ball.r * 0.7;
  let taken = 0;
  for (let x = ball.x - reach; x <= ball.x + reach; x += COL) {
    if (x < 0 || x >= W) continue;
    const c = colAt(x);
    const take = Math.min(snow[c], distance * rate);
    snow[c] -= take;
    taken += take * COL;
  }
  const area = Math.PI * ball.r * ball.r + taken * 1.2;
  ball.r = Math.min(BALL_MAX, Math.sqrt(area / Math.PI));
}

// ---------- The Nutcracker ----------
function updatePlayer(dt) {
  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  const rolling = keys.has("Space");
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  const speed = rolling ? 120 : 190;
  const oldX = player.x;
  if (dir !== 0) player.facing = dir;
  player.x = clamp(player.x + dir * speed * dt, 150, 900);
  player.step += Math.abs(player.x - oldX) * 0.08;
  biteTimer = Math.max(0, biteTimer - dt);
  throwTimer = Math.max(0, throwTimer - dt);

  if (!rolling) needRelease = false;
  let held = balls.find((b) => b.held);
  if (rolling && !held && !needRelease && throwTimer === 0) {
    held = { x: player.x + player.facing * 26, r: 7, held: true, vx: 0, spin: 0, hits: 0 };
    balls.push(held);
  }
  if (held) {
    const target = player.x + player.facing * (18 + held.r);
    const moved = Math.abs(target - held.x);
    held.spin += (target - held.x) / Math.max(held.r, 1);
    held.x = target;
    if (moved > 0.1) {
      scoopSnow(held, moved, 0.3);
      setRolling(true);
      if (!rolledOnce && held.r > 12) rolledOnce = true;
    } else {
      setRolling(false);
    }
    if (!rolling) {
      held.held = false;
      held.vx = player.facing * 260;
      throwTimer = THROW_COOLDOWN;
      setRolling(false);
      sfx("launch");
      launchedOnce = true;
    }
  }
}

// "Crack": the Nutcracker snaps his jaw at the nearest mouse in front of him.
function bite() {
  if (state !== "play" || biteTimer > 0) return;
  biteTimer = BITE_COOLDOWN;
  bitOnce = true;
  sfx("bite");
  const target = mice
    .filter((m) => !m.knocked && (m.x - player.x) * player.facing > -10 && Math.abs(m.x - player.x) < BITE_RANGE)
    .sort((a, b) => Math.abs(a.x - player.x) - Math.abs(b.x - player.x))[0];
  if (!target) return;
  if (target.kind === "general" && !hurtGeneral(target, 1)) return;
  if (target.shell) {
    floatText(target.x, target.y - 50, t().crack, "gold");
    score += 15;
    sfx("crack");
  }
  knockMouse(target, { vx: player.facing, hits: 0, x: target.x, r: 99, bite: true });
  jolt(5, 0.06);
}

function updateBalls(dt) {
  for (const b of balls) {
    // A held ball is pushed by the Nutcracker; it hits mice the same way as a launched one.
    if (!b.held) {
      const dx = b.vx * dt;
      b.x += dx;
      b.spin += dx / b.r;
      scoopSnow(b, Math.abs(dx), b.ult ? 0.4 : 0.06);   // a launched ball still picks up a little snow
      if (b.ult) b.r = BALL_MAX;
    }
    for (const m of mice) {
      if (m.knocked || Math.abs(m.x - b.x) > b.r + 10) continue;
      if (b.ult) { m.shell = false; knockMouse(m, b); continue; }
      if (m.kind === "general" && !hurtGeneral(m, b.r >= BIG_HIT ? 2 : 1)) { breakBall(b); break; }
      if (m.shell) crackShell(m, b);
      else knockMouse(m, b);
      if (b.dead) break;
    }
    if (!b.dead && king && Math.abs(king.x - b.x) < b.r + 30) hitKing(b);
    if (b.x < -60 || b.x > SPAWN_X + 120) b.dead = true;   // far enough to reach the king as he walks in
  }
  balls = balls.filter((b) => !b.dead);
}

function breakBall(ball) {
  ball.dead = true;
  if (ball.held) needRelease = true;
  puff(ball.x, FLOOR - snowAt(ball.x) - ball.r, 12);
}

// The Mouse General takes several hits. Returns true when he is knocked out.
function hurtGeneral(m, damage) {
  m.hp -= damage;
  if (m.hp <= 0) {
    score += 40;
    return true;
  }
  m.x += 50;
  m.stunned = 0.5;
  sfx("bounce");
  jolt(5, 0.05);
  floatText(m.x, m.y - 70, `${t().general} ${"♥".repeat(m.hp)}`, "red");
  return false;
}

// A walnut shell stops small snowballs; a big one cracks it.
function crackShell(m, ball) {
  breakBall(ball);
  if (ball.r >= SHELL_SIZE) {
    m.shell = false;
    score += 15;
    floatText(m.x, m.y - 50, t().crack, "gold");
    sfx("crack");
    jolt(4, 0.05);
  } else {
    m.x += 40;
    m.stunned = 0.6;
    sfx("bounce");
    floatText(m.x, m.y - 50, t().shellTooHard, "cold");
  }
}

function knockMouse(m, ball) {
  m.knocked = true;
  m.vx = Math.sign(ball.vx || 1) * rand(120, 200);
  m.vy = -rand(260, 360);
  ball.hits += 1;
  const points = 10 * ball.hits;
  score += points;
  floatText(m.x, m.y - 30, ball.hits > 1 ? `+${points} ${t().combo} ×${ball.hits}` : `+${points}`, ball.hits > 1 ? "combo" : "");
  if (ball.hits > 1) jolt(4 + ball.hits, 0.05);
  else jolt(2);
  if (m.carrying) {
    sweets += m.carrying;
    score += 15 * m.carrying;
    floatText(m.x, m.y - 60, `🍬 +${m.carrying}`, "pink");
    m.carrying = 0;
  }
  gainUlt(6 + 4 * (ball.hits - 1));
  sfx("hit");
  if (ball.bite || ball.ult) return;
  puff(ball.x, FLOOR - snowAt(ball.x) - ball.r, 10);
  // Every mouse costs the ball some snow; a small ball breaks apart.
  const area = Math.PI * ball.r * ball.r - 260;
  ball.r = area > 0 ? Math.sqrt(area / Math.PI) : 0;
  if (ball.r < 7) {
    ball.dead = true;
    if (ball.held) needRelease = true;
    puff(ball.x, FLOOR - snowAt(ball.x) - 8, 14);
  }
}

function hitKing(ball) {
  ball.dead = true;
  if (ball.held) needRelease = true;
  puff(ball.x, FLOOR - snowAt(ball.x) - ball.r, 22);
  if (ball.ult) {
    takeCrown();
    if (king.crowns > 0) takeCrown();
  } else if (ball.r >= CROWN_SIZE) {
    takeCrown();
  } else {
    sfx("bounce");
    floatText(king.x, king.y - 110, t().tooSmall, "cold");
  }
}

function takeCrown() {
  king.crowns -= 1;
  king.x += 90;
  king.hurt = 0.4;
  score += 50;
  sfx("crown");
  jolt(12, 0.12);
  floatText(king.x, king.y - 120, "👑 +50", "gold");
  gainUlt(15);
  if (king.crowns <= 0) {
    king.fleeing = true;
    kingDefeated = true;
    for (const m of mice) m.fleeing = true;
  }
}

// ---------- Avalanche: the ultimate ----------
function gainUlt(amount) {
  if (ult >= 100) return;
  ult = Math.min(100, ult + amount);
  if (ult >= 100) { say(t().ultReady, 4); sfx("level"); }
}

function avalanche() {
  if (state !== "play" || ult < 100) return;
  ult = 0;
  balls.push({ x: 60, r: BALL_MAX, vx: 380, spin: 0, hits: 0, ult: true });
  say(t().avalanche, 2.5);
  sfx("avalanche");
  jolt(14, 0.1);
}

function throwSlipper() {
  if (state !== "play" || slippersLeft <= 0 || slipper) return;
  slippersLeft -= 1;
  slipper = { x: player.x, y: FLOOR - snowAt(player.x) - 60, vx: 520, spin: 0 };
  sfx("slipper");
}

function updateSlipper(dt) {
  if (!slipper) return;
  slipper.x += slipper.vx * dt;
  slipper.spin += dt * 14;
  const target = mice.find((m) => !m.knocked && Math.abs(m.x - slipper.x) < 18);
  if (target) {
    target.shell = false;
    if (target.kind === "general" && !hurtGeneral(target, 2)) { slipper = null; return; }
    knockMouse(target, { vx: 1, hits: 0, x: slipper.x, r: 99, bite: true });
    slipper = null;
  } else if (king && Math.abs(king.x - slipper.x) < 30) {
    takeCrown();
    slipper = null;
  } else if (slipper.x > W + 40) {
    slipper = null;
  }
}

// ---------- Mice and the Mouse King ----------
function slowdown(x, height) {
  const depth = snowAt(x);
  if (depth < height * 0.5) return 1;
  return clamp(1 - (depth - height * 0.5) / 45, 0.2, 1);
}

function pickKind(mix) {
  let roll = Math.random();
  for (const [kind, share] of Object.entries(mix)) {
    roll -= share;
    if (roll <= 0) return kind;
  }
  return "normal";
}

function spawnMouse(wave) {
  const isGeneral = wave.general && waveSpawned === Math.floor(wave.count / 2);
  const kind = isGeneral ? "general" : pickKind(wave.mix);
  mice.push({
    kind, x: SPAWN_X, y: FLOOR, step: rand(0, 6), shell: kind === "nut", stunned: 0, carrying: 0,
    hp: kind === "general" ? GENERAL_HP : 1,
    speed: rand(wave.speed[0], wave.speed[1]) * SPEED_BY_KIND[kind] * MOUSE_SPEED,
  });
  if (kind === "nut") sayOnce("nut", t().hintNut, 5);
  if (kind === "runner") sayOnce("runner", t().hintRunner, 4);
  if (kind === "general") sayOnce("general", t().hintGeneral, 5);
  spawned += 1;
  waveSpawned += 1;
}

function announceWave() {
  const L = LEVELS[level];
  if (L.waves.length < 2) return;
  say(`${t().wave} ${waveIndex + 1}/${L.waves.length}`, 2.5);
  sfx("level");
}

function updateMice(dt) {
  const L = LEVELS[level];
  const wave = L.waves[waveIndex];
  spawnTimer -= dt;
  if (waveSpawned < wave.count && spawnTimer <= 0 && !(king && king.fleeing)) {
    spawnMouse(wave);
    spawnTimer = wave.interval * rand(0.7, 1.3);
  }
  // The next wave starts once this one is out and cleared.
  if (waveSpawned >= wave.count && mice.length === 0 && waveIndex < L.waves.length - 1) {
    waveIndex += 1;
    waveSpawned = 0;
    spawnTimer = 4;
    announceWave();
  }
  if (wave.king && !king && !kingDefeated) {
    king = { x: SPAWN_X + 20, y: FLOOR, crowns: 7, speed: 15 * MOUSE_SPEED, step: 0, hurt: 0 };
    say(`${t().hintKing} ${t().hintSlipper}`, 6);
  }

  for (const m of mice) {
    m.step += dt * 10;
    m.stunned = Math.max(0, m.stunned - dt);
    if (m.knocked) {
      m.x += m.vx * dt;
      m.vy += 900 * dt;
      m.y += m.vy * dt;
      if (m.y > H + 80) m.dead = true;
      continue;
    }
    if (m.stunned > 0) continue;
    const slow = slowdown(m.x, 14);
    if (m.carrying || m.fleeing) {
      m.x += m.speed * 1.6 * slow * dt;
      if (m.x > SPAWN_X + 20) m.dead = true;
    } else {
      m.x -= m.speed * slow * dt;
      if (m.x <= TREE_EDGE) {
        const taken = Math.min(sweets, m.kind === "general" ? GENERAL_STEAL : 1);
        sweets -= taken;
        m.carrying = Math.max(1, taken);
        sfx("steal");
        floatText(TREE_EDGE, FLOOR - 70, `🍬 −${taken}`, "red");
      }
    }
    m.y = FLOOR - snowAt(m.x) * 0.6;
  }
  mice = mice.filter((m) => !m.dead);

  if (king) {
    king.step += dt * 4;
    king.hurt = Math.max(0, king.hurt - dt);
    const slow = Math.max(0.45, slowdown(king.x, 40));   // the king wades through drifts
    king.x += (king.fleeing ? 90 : -king.speed) * slow * dt;
    king.y = FLOOR - snowAt(king.x) * 0.5;
    if (!king.fleeing && Math.abs(king.x - player.x) < 45) player.x = Math.max(150, king.x - 45);
    if (!king.fleeing && king.x <= TREE_EDGE + 10) return finish(false, "loseKing");
    if (king.fleeing && king.x > SPAWN_X + 40) king = null;
  }
}

// ---------- Tutorial ----------
function updateTutorial() {
  const hints = t().hints;
  if (tutorialStep === 0 && levelTime > 3.5) { tutorialStep = 1; say(hints[1], 999); }
  if (tutorialStep === 1 && rolledOnce) { tutorialStep = 2; say(hints[2], 999); }
  if (tutorialStep === 2 && launchedOnce) {
    tutorialStep = 3;
    say(hints[3], 5);
    spawnTimer = 1.5;
  }
  const near = mice.some((m) => !m.knocked && Math.abs(m.x - player.x) < 160);
  if (tutorialStep === 3 && near) { tutorialStep = 4; say(t().hintBite, 999); }
  if (tutorialStep === 4 && bitOnce) { tutorialStep = 5; say(hints[4], 6); }
}

// ---------- Level end ----------
function checkLevelEnd() {
  const L = LEVELS[level];
  const carrying = mice.some((m) => m.carrying);
  if (sweets <= 0 && !carrying) return finish(false, "lose");
  const lastWave = L.waves[L.waves.length - 1];
  const wavesDone = waveIndex === L.waves.length - 1 && waveSpawned >= lastWave.count && mice.length === 0;
  const done = wavesDone && (!L.king || (kingDefeated && king === null));
  if (!done) return;
  score += sweets * 10;
  if (level === LEVELS.length - 1) return finish(true, "win");
  state = "levelEnd";
  setRolling(false);
  sfx("level");
  showScreen("level");
}

function finish(win, reason) {
  state = "over";
  setRolling(false);
  sfx(win ? "win" : "lose");
  result = { win, reason, isRecord: saveRecord(score) };
  function showResult() {
    stopMusic();
    showScreen("over");
  }
  if (win) story("ending", showResult);
  else showResult();
}

// Plays a story cutscene over the game, then continues. Tests switch it off with window.__debug.noStory.
function story(name, then) {
  if (window.__debug.noStory) return then();
  startMusic();
  showScreen(null);
  $("hud").hidden = true;
  $("hint").hidden = true;
  playStory(name, lang, then);
}

function loadRecords() {
  try { return JSON.parse(localStorage.getItem("nutcracker.records")) || []; } catch { return []; }
}

function saveRecord(value) {
  const records = loadRecords();
  const isRecord = records.length === 0 || value > records[0].score;
  records.push({ score: value, date: new Date().toLocaleDateString() });
  records.sort((a, b) => b.score - a.score);
  try { localStorage.setItem("nutcracker.records", JSON.stringify(records.slice(0, 5))); } catch { /* private mode */ }
  return isRecord && value > 0;
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  let dt = Math.min(window.__debug.maxStep || 0.033, (now - last) / 1000);
  last = now;
  if (hitStop > 0) { hitStop -= dt; dt = 0; }
  if (state === "play") {
    // A faster game runs the same small steps more often, so collisions stay exact.
    const steps = Math.ceil(gameSpeed);
    const step = (dt * gameSpeed) / steps;
    for (let i = 0; i < steps && state === "play"; i++) {
      levelTime += step;
      updateSnow(step);
      updatePlayer(step);
      updateBalls(step);
      updateSlipper(step);
      updateMice(step);
      if (LEVELS[level].tutorial) updateTutorial();
      if (state === "play") checkLevelEnd();
    }
    updateHud();
  } else if (state === "menu") {
    levelTime += dt;
    if (!player) startDecor();
    updateSnow(dt);
  }
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  shake = Math.max(0, shake - dt * 30);

  if (!window.__debug.noRender) scene.render({
    time: levelTime, snow, snowAt, flakes, particles, player, balls, mice, king, slipper, sweets,
    shake: shake / 60, minerHelmet, jawOpen: biteTimer > BITE_COOLDOWN - 0.25 || keys.has("Space") ? 1 : 0,
    rolling: keys.has("Space") && state === "play", crownSize: CROWN_SIZE, kingLevel: !!LEVELS[level].king,
    menu: state === "menu",
  });
  requestAnimationFrame(frame);
}

function startDecor() {
  level = 0;
  for (let i = 0; i < COLS; i++) snow[i] = 16 + Math.sin(i * 0.13) * 5;
  player = { x: 330, facing: 1, step: 0 };
}

// ---------- HUD and screens ----------
function updateHud() {
  $("hud-level").textContent = `${t().level} ${level + 1} · ${t().levelNames[level]}`;
  $("hud-sweets").textContent = sweets;
  $("hud-score").textContent = score;
  $("hud-slipper").textContent = slippersLeft;
  $("hud-crowns").hidden = !king;
  if (king) $("hud-crowns-n").textContent = `${king.crowns}/7`;
  $("hud-bite").style.setProperty("--ready", biteTimer > 0 ? 1 - biteTimer / BITE_COOLDOWN : 1);
  $("hud-ball").style.setProperty("--ready", throwTimer > 0 ? 1 - throwTimer / THROW_COOLDOWN : 1);
  $("hud-snowfall").hidden = snowfallTimer <= 0;
  const L = LEVELS[level];
  $("hud-wave").hidden = L.waves.length < 2;
  $("hud-wave").textContent = `${t().wave} ${waveIndex + 1}/${L.waves.length}`;
  $("hud-ult").style.setProperty("--fill", ult / 100);
  $("hud-ult").classList.toggle("ready", ult >= 100);
}

function cycleSpeed() {
  gameSpeed = GAME_SPEEDS[(GAME_SPEEDS.indexOf(gameSpeed) + 1) % GAME_SPEEDS.length];
  try { localStorage.setItem("nutcracker.speed", String(gameSpeed)); } catch { /* private mode */ }
  updateSpeedButton();
}

function updateSpeedButton() {
  const button = $("hud-speed");
  button.textContent = `⏩ ×${gameSpeed}`;
  button.classList.toggle("fast", gameSpeed > 1);
  button.title = t().speed;
}

function updateSoundButton() {
  const button = $("hud-sound");
  button.textContent = muted ? "🔇" : "🔊";
  button.setAttribute("aria-pressed", String(!muted));
}

function applyLanguage() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t()[el.dataset.t];
  for (const b of document.querySelectorAll("[data-lang]")) b.classList.toggle("active", b.dataset.lang === lang);
  $("hud-sound").setAttribute("aria-label", t().sound);
  if ($("hud-speed").textContent) updateSpeedButton();
  renderRecords();
}

function renderRecords() {
  const records = loadRecords();
  const html = records.length
    ? records.map((r, i) => `<li><span>${i + 1}</span> ${r.score} <small>${r.date}</small></li>`).join("")
    : `<li class="empty">${t().noRecords}</li>`;
  for (const list of document.querySelectorAll(".records")) list.innerHTML = html;
}

function showScreen(name) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== `screen-${name}`;
  if (name) { $("hud").hidden = true; $("hint").hidden = true; }
  if (name === "level") {
    $("level-title").textContent = t().levelDone;
    $("level-score").textContent = `${t().score}: ${score} · 🍬 ${sweets}`;
    $("level-next").textContent = t().levelNames[level + 1];
  }
  if (name === "over") {
    $("over-title").textContent = result.win ? t().win : t()[result.reason];
    $("over-score").textContent = `${t().score}: ${score} · ${t().sweetsSaved}: ${sweets}`;
    $("over-record").textContent = result.isRecord ? t().newRecord : "";
    renderRecords();
  }
}

// ---------- Input ----------
window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && !e.repeat) {
    if (state === "play") pauseGame();
    else if (state === "pause") resumeGame();
    return;
  }
  if (e.target === $("hud-sound") && (e.code === "Space" || e.code === "Enter")) return;
  if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyE" || e.code === "ArrowUp") bite();
  if (e.code === "KeyQ") avalanche();
  if (e.code === "KeyS") throwSlipper();
  if (e.code === "KeyM") {
    toggleMute();
    updateSoundButton();
  }
  if (e.code === "KeyK") karaganda();
  if (e.code === "KeyF") cycleSpeed();
  keys.add(e.code);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
// Switching to another tab or app pauses the game, so nobody loses sweets while away.
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });

// ---------- Pause and back to menu ----------
function pauseGame() {
  if (state !== "play") return;
  state = "pause";
  keys.clear();
  setRolling(false);
  stopMusic();
  showScreen("pause");
}

function resumeGame() {
  if (state !== "pause") return;
  state = "play";
  showScreen(null);
  $("hud").hidden = false;
  startMusic();
}

function goMenu() {
  state = "menu";
  mice = [];
  balls = [];
  particles = [];
  king = null;
  slipper = null;
  player = null;          // the menu puts the Nutcracker back in his place
  keys.clear();
  setRolling(false);
  stopMusic();
  showScreen("menu");
}

function karaganda() {
  if (state !== "play" || minerHelmet) return;
  minerHelmet = true;
  say(t().easter, 5);
  sfx("crown");
}

// Clicking the window (the terrikons of Karaganda) is the easter egg.
$("game").addEventListener("pointerdown", (e) => {
  const rect = e.target.getBoundingClientRect();
  if (scene.hitsWindow((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)) karaganda();
});

for (const btn of document.querySelectorAll("[data-hold]")) {
  const code = btn.dataset.hold;
  const on = (e) => { e.preventDefault(); keys.add(code); };
  const off = (e) => { e.preventDefault(); keys.delete(code); };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointerleave", off);
  btn.addEventListener("pointercancel", off);
}
$("btn-slipper").addEventListener("pointerdown", (e) => { e.preventDefault(); throwSlipper(); });
$("btn-bite").addEventListener("pointerdown", (e) => { e.preventDefault(); bite(); });
$("btn-ult").addEventListener("pointerdown", (e) => { e.preventDefault(); avalanche(); });
$("hud-ult").addEventListener("pointerdown", avalanche);
$("hud-sound").onclick = () => {
  toggleMute();
  updateSoundButton();
};

$("btn-play").onclick = () => story("intro", startGame);
$("btn-faces").onclick = () => showScreen("faces");
$("btn-faces-done").onclick = () => { stopCamera(); showScreen("menu"); };
$("btn-next").onclick = () => { level += 1; story(level === 1 ? "stage2" : "stage3", startLevel); };
$("btn-restart").onclick = startGame;
$("btn-menu").onclick = goMenu;
$("hud-pause").onclick = pauseGame;
$("hud-speed").onclick = cycleSpeed;
$("btn-resume").onclick = resumeGame;
$("btn-pause-restart").onclick = startGame;
$("btn-pause-menu").onclick = goMenu;
for (const b of document.querySelectorAll("[data-lang]")) {
  b.onclick = () => {
    lang = b.dataset.lang;
    localStorage.setItem("nutcracker.lang", lang);
    applyLanguage();
    renderFaces();
  };
}

applyLanguage();
updateSoundButton();
initFaces(scene, t);
showScreen("menu");
requestAnimationFrame(frame);
