// The 3D stage: a toy diorama on a winter night. The game logic lives in game.js and works in
// screen pixels (960 × 540, floor at y = 480); this file only turns that state into a 3D picture.
import * as THREE from "three";
import { RoomEnvironment } from "../vendor/RoomEnvironment.js";

const S = 1 / 60;              // world units per game pixel
const FLOOR = 480;
const COL = 4;
const COLS = 240;
const SNOW_DEPTH = 4.4;        // the snow strip runs from z = -2.6 to z = 1.8
const SNOW_VIS = 1.25;          // drifts are drawn taller than the game's snow columns, so they read in 3D
const BALL_VIS = 1.5;          // snowballs are drawn larger than their game radius
const toX = (px) => (px - 480) * S;
const toY = (py) => (FLOOR - py) * S;

const PALETTE = {
  lacquer: 0xb3122e, gold: 0xe2b04a, pine: 0x1d5a3c, night: 0x0e1230,
  moon: 0x9fb7ff, warm: 0xffb86b, snow: 0xf4f6fb, navy: 0x1d3f8f, skin: 0xf1c9a5,
};

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, ...extra });
const LACQUER = mat(PALETTE.lacquer, { roughness: 0.25 });
const GOLD = mat(PALETTE.gold, { metalness: 0.85, roughness: 0.25 });
const BLACK = mat(0x15151c, { roughness: 0.2 });
const WHITE_FUR = mat(0xf7f3ea, { roughness: 1 });
const SKIN = mat(PALETTE.skin, { roughness: 0.5 });

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function canvasTexture(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------- Player photos as faces ----------
// One shared material per role. Every character carries a face sprite; it stays
// invisible (opacity 0) until the player picks a photo for that role.
const FACE_RING = { nut: "#c9952f", mice: "#8d90a8", king: "#e0b04a" };
const FACE = {};
for (const role of Object.keys(FACE_RING)) {
  FACE[role] = new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
}
function addFace(parent, role, x, y, z, size) {
  const sprite = new THREE.Sprite(FACE[role]);
  sprite.position.set(x, y, z);
  sprite.scale.set(size, size, 1);
  sprite.renderOrder = 5;
  parent.add(sprite);
  return sprite;
}
// image: a loaded <img> (square photo) or null to remove the face.
function setFace(role, image) {
  const m = FACE[role];
  if (!m) return;
  if (m.map) m.map.dispose();
  if (!image) { m.map = null; m.opacity = 0; m.needsUpdate = true; return; }
  m.map = canvasTexture(256, 256, (g, w) => {
    g.save();
    g.beginPath();
    g.arc(w / 2, w / 2, w / 2 - 10, 0, Math.PI * 2);
    g.clip();
    g.drawImage(image, 0, 0, w, w);
    g.restore();
    g.lineWidth = 12;
    g.strokeStyle = FACE_RING[role];
    g.beginPath();
    g.arc(w / 2, w / 2, w / 2 - 8, 0, Math.PI * 2);
    g.stroke();
  });
  m.opacity = 1;
  m.needsUpdate = true;
}

// ---------- The room ----------
// Two curls growing from one stem: the ram's-horn motif of Kazakh ornament.
function ramHorn(g, cx, cy, s) {
  g.beginPath();
  g.moveTo(cx, cy + s * 0.9);
  g.lineTo(cx, cy);
  for (const side of [-1, 1]) {
    g.moveTo(cx, cy);
    g.bezierCurveTo(cx + side * s * 0.15, cy - s * 0.7, cx + side * s * 1.0, cy - s * 0.75, cx + side * s * 0.95, cy - s * 0.1);
    g.bezierCurveTo(cx + side * s * 0.9, cy + s * 0.3, cx + side * s * 0.45, cy + s * 0.2, cx + side * s * 0.5, cy - s * 0.15);
  }
  g.stroke();
}

function buildRoom(scene) {
  // Warm beige wallpaper with the Kazakh "koshkar muiiz" (ram's horn) ornament, like the room in the story.
  const wallpaper = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#cdb38d";
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 128) {      // soft vertical stripes
      g.fillStyle = "rgba(255,240,215,0.12)";
      g.fillRect(x + 54, 0, 20, h);
    }
    g.strokeStyle = "rgba(140,88,40,0.42)";
    g.lineWidth = 4;
    g.lineCap = "round";
    for (let y = 0; y <= h; y += 128) for (let x = 0; x <= w; x += 128) {
      ramHorn(g, x, y, 30);
      ramHorn(g, x + 64, y + 64, 16);
    }
  });
  wallpaper.wrapS = wallpaper.wrapT = THREE.RepeatWrapping;
  wallpaper.repeat.set(6, 3);
  add(scene, new THREE.PlaneGeometry(30, 12), new THREE.MeshStandardMaterial({ map: wallpaper, roughness: 0.9 }), 0, 6, -4);

  // Wooden wainscoting along the bottom of the wall.
  const wood = mat(0x6e4329, { roughness: 0.5 });
  add(scene, new THREE.BoxGeometry(30, 1.6, 0.2), wood, 0, 0.8, -3.9);
  add(scene, new THREE.BoxGeometry(30, 0.12, 0.32), mat(0x9a6a40, { roughness: 0.35 }), 0, 1.66, -3.84);
  for (let x = -14; x <= 14; x += 1.6) add(scene, new THREE.BoxGeometry(0.05, 1.2, 0.04), mat(0x5a3520, { roughness: 0.6 }), x, 0.8, -3.78);

  const planks = canvasTexture(1024, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const shade = 70 + ((i * 37) % 30);
      g.fillStyle = `rgb(${shade + 40},${shade},${shade - 30})`;
      g.fillRect(0, (i * h) / 8, w, h / 8);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(0, (i * h) / 8, w, 3);
      g.strokeStyle = "rgba(40,20,10,0.25)";
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        const y = (i * h) / 8 + 8 + k * 9;
        g.moveTo(0, y);
        for (let x = 0; x < w; x += 64) g.lineTo(x, y + Math.sin(x * 0.01 + i + k) * 3);
        g.stroke();
      }
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(3, 2);
  const floor = add(scene, new THREE.PlaneGeometry(30, 12), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.5 }), 0, 0, 2);
  floor.rotation.x = -Math.PI / 2;

  buildWindow(scene, 2.2, 4.4);
  buildCarpet(scene);
  buildPhotos(scene);
  buildLamp(scene, -1.6, 3.7);
  buildLamp(scene, 5.75, 3.7);
  const fire = buildFireplace(scene, 7.4);
  buildDombra(scene, 7.4, 4.1);
  return { fire };
}

// A Kazakh carpet in front of the snow: red field, beige borders, ram's-horn medallions.
function buildCarpet(scene) {
  const tex = canvasTexture(1024, 384, (g, w, h) => {
    g.fillStyle = "#8e1a22"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#e9d7b4"; g.fillRect(14, 14, w - 28, h - 28);
    g.fillStyle = "#1f2f5c"; g.fillRect(30, 30, w - 60, h - 60);
    g.fillStyle = "#a3222b"; g.fillRect(48, 48, w - 96, h - 96);
    g.strokeStyle = "#e9d7b4"; g.lineWidth = 7; g.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const cx = 170 + i * 228, cy = h / 2;
      g.save(); g.translate(cx, cy);
      g.fillStyle = "#6e1219";
      g.beginPath(); g.moveTo(0, -105); g.lineTo(100, 0); g.lineTo(0, 105); g.lineTo(-100, 0); g.closePath(); g.fill();
      g.restore();
      ramHorn(g, cx, cy - 10, 46);
      g.save(); g.translate(cx, cy + 10); g.scale(1, -1); ramHorn(g, 0, 0, 46); g.restore();
    }
    g.fillStyle = "#e9d7b4";
    for (let x = 60; x < w - 50; x += 36) {       // little diamonds along the border
      for (const y of [39, h - 39]) { g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.fill(); }
    }
  });
  const carpet = add(scene, new THREE.PlaneGeometry(10, 2.6), new THREE.MeshStandardMaterial({ map: tex, color: 0xb8aaa4, roughness: 0.95 }), 0.4, 0.012, 3.1);
  carpet.rotation.x = -Math.PI / 2;
  carpet.castShadow = false;
}

// Family photos on the wall: Marie and her father, painted in sepia.
function photoTexture(kind) {
  return canvasTexture(256, 320, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#e8d2a6"); bg.addColorStop(1, "#b98f5f");
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const person = (x, y, r, hair, body) => {
      g.fillStyle = body; g.beginPath(); g.ellipse(x, y + r * 2.6, r * 1.5, r * 1.6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f0cfa8"; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = hair; g.beginPath(); g.arc(x, y - r * 0.25, r * 1.05, Math.PI, 0); g.fill();
    };
    if (kind === 0) { person(90, 140, 34, "#4a3020", "#5b3b28"); person(170, 175, 26, "#e7b84a", "#c9b38a"); }
    else if (kind === 1) { person(128, 150, 40, "#e7b84a", "#a3222b"); }
    else { g.fillStyle = "#7c96c8"; g.fillRect(0, 0, w, h * 0.6); g.fillStyle = "#f4f6fb"; g.fillRect(0, h * 0.6, w, h);
      g.fillStyle = "#e2b04a"; g.fillRect(118, 70, 20, 140); g.beginPath(); g.arc(128, 70, 26, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "rgba(60,30,10,0.18)"; g.fillRect(0, 0, w, h);
  });
}
// Pictures for the frames: bg/photo-1.webp, bg/photo-2.webp, bg/photo-3.webp. Until a file exists,
// the frame shows a simple painted placeholder. Any picture is cropped to fill its frame.
function buildPhotos(scene) {
  const frameMat = mat(PALETTE.gold, { metalness: 0.6, roughness: 0.35 });
  const loader = new THREE.TextureLoader();
  const frames = [[-2.6, 4.35, 1.0, 1.25], [-3.85, 3.55, 0.75, 0.95], [-3.7, 4.95, 0.6, 0.6]];
  frames.forEach(([x, y, w, h], i) => {
    add(scene, new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), frameMat, x, y, -3.95);
    const material = new THREE.MeshStandardMaterial({ map: photoTexture(i), roughness: 0.8 });
    add(scene, new THREE.PlaneGeometry(w, h), material, x, y, -3.91);
    loader.load(`bg/photo-${i + 1}.webp`, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const img = tex.image;
      const frameRatio = w / h;
      const imgRatio = img.width / img.height;
      if (imgRatio > frameRatio) { tex.repeat.set(frameRatio / imgRatio, 1); tex.offset.set((1 - tex.repeat.x) / 2, 0); }
      else { tex.repeat.set(1, imgRatio / frameRatio); tex.offset.set(0, (1 - tex.repeat.y) / 2); }
      material.map.dispose();
      material.map = tex;
      material.needsUpdate = true;
    }, undefined, () => { /* no file yet: keep the placeholder */ });
  });
}

// A brass wall lamp with a warm light.
function buildLamp(scene, x, y) {
  add(scene, new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), GOLD, x, y, -3.95).rotation.x = Math.PI / 2;
  add(scene, new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), GOLD, x, y + 0.1, -3.8).rotation.x = Math.PI / 2.6;
  add(scene, new THREE.CylinderGeometry(0.12, 0.2, 0.28, 16, 1, true),
    mat(0xffe2b0, { emissive: 0xffc47a, emissiveIntensity: 1.2, side: THREE.DoubleSide, roughness: 0.8 }), x, y + 0.3, -3.65);
  const light = new THREE.PointLight(0xffc27a, 3.2, 6, 1.6);
  light.position.set(x, y + 0.2, -3.2);
  scene.add(light);
}

// A cream stone fireplace. The mice pour out of it; its fire flickers in render().
function buildFireplace(scene, x) {
  const stone = mat(0xe4d3b6, { roughness: 0.85 });
  const z = -3.55;
  add(scene, new THREE.BoxGeometry(0.5, 2.2, 0.6), stone, x - 1.15, 1.1, z);
  add(scene, new THREE.BoxGeometry(0.5, 2.2, 0.6), stone, x + 1.15, 1.1, z);
  add(scene, new THREE.BoxGeometry(2.8, 0.7, 0.6), stone, x, 1.85, z);
  add(scene, new THREE.BoxGeometry(3.3, 0.18, 0.85), mat(0x7a4a2c, { roughness: 0.4 }), x, 2.29, z + 0.05);
  add(scene, new THREE.BoxGeometry(1.8, 1.5, 0.1), mat(0x140c08, { roughness: 1 }), x, 0.75, z - 0.2);
  const logs = mat(0x4a2c1a, { roughness: 0.9 });
  add(scene, new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8), logs, x, 0.15, z + 0.05).rotation.z = Math.PI / 2;
  add(scene, new THREE.CylinderGeometry(0.09, 0.09, 1.0, 8), logs, x + 0.1, 0.32, z).rotation.set(0.3, 0, Math.PI / 2.3);
  const flames = [];
  for (let i = 0; i < 5; i++) {
    const f = add(scene, new THREE.ConeGeometry(0.13 + (i % 2) * 0.05, 0.55 + (i % 3) * 0.15, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb347 : 0xff6a1f, transparent: true, opacity: 0.9 }), x - 0.4 + i * 0.2, 0.55, z + 0.08);
    f.castShadow = false;
    flames.push(f);
  }
  // Garland, candles and a small photo on the mantel.
  for (let i = 0; i < 14; i++) {
    add(scene, new THREE.SphereGeometry(0.11, 8, 6), mat(PALETTE.pine, { roughness: 0.8 }), x - 1.5 + i * 0.23, 2.42 + Math.sin(i) * 0.03, z + 0.35);
    if (i % 3 === 1) add(scene, new THREE.SphereGeometry(0.05, 8, 6), mat(0xc81d3a, { emissive: 0xc81d3a, emissiveIntensity: 0.6 }), x - 1.5 + i * 0.23, 2.45, z + 0.46);
  }
  for (const dx of [-1.35, 1.35]) {
    add(scene, new THREE.CylinderGeometry(0.07, 0.07, 0.38, 10), mat(0xfff3dc, { roughness: 0.6 }), x + dx, 2.57, z);
    add(scene, new THREE.ConeGeometry(0.04, 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a }), x + dx, 2.83, z).castShadow = false;
  }
  const light = new THREE.PointLight(0xff8a3a, 5, 8, 1.5);
  light.position.set(x, 0.9, z + 1.2);
  scene.add(light);
  return { light, flames };
}

// A dombra hanging on the wall above the fireplace.
function buildDombra(scene, x, y) {
  const d = new THREE.Group();
  d.position.set(x, y, -3.85);
  d.rotation.z = -0.55;
  scene.add(d);
  const woodMat = mat(0xb07a3c, { roughness: 0.4 });
  add(d, new THREE.SphereGeometry(0.42, 20, 14), woodMat, 0, -0.45, 0).scale.set(0.85, 1.15, 0.25);
  add(d, new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), mat(0x7a4a24, { roughness: 0.4 }), 0, 0.6, 0.04);
  add(d, new THREE.BoxGeometry(0.16, 0.22, 0.06), mat(0x5a3520), 0, 1.42, 0.04);
  for (const sx of [-0.025, 0.025]) add(d, new THREE.CylinderGeometry(0.006, 0.006, 2.0, 4), mat(0xf1e6c8), sx, 0.3, 0.1);
  d.traverse((o) => { if (o.isMesh) o.castShadow = false; });
}

// The window looks out on snowy Astana: a looping video (bg/window.webm or .mp4) of Baiterek in the blizzard.
// Until the video plays, or if it is missing, a painted view of Karaganda's snowy terrikons is shown.
// The Karaganda easter egg (K, or a click on the window) switches back to that painted view.
const windowView = { glass: null, painted: null, video: null, showingVideo: false };

function startWindowVideo() {
  const video = document.createElement("video");
  const webm = video.canPlayType('video/webm; codecs="vp9"');
  Object.assign(video, { src: webm ? "bg/window.webm" : "bg/window.mp4", muted: true, loop: true, playsInline: true, autoplay: true, preload: "auto" });
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.addEventListener("playing", () => {
    if (windowView.video) return;
    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    windowView.video = tex;
  });
  // Muted videos may autoplay; if the browser still blocks it, start on the first click or key.
  const kick = () => video.play().catch(() => {});
  video.play().catch(() => {
    window.addEventListener("pointerdown", kick, { once: true });
    window.addEventListener("keydown", kick, { once: true });
  });
}

function buildWindow(scene, x, y) {
  const view = canvasTexture(512, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#070a24");
    sky.addColorStop(1, "#2d3f80");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fdf6d8";
    g.beginPath(); g.arc(390, 110, 36, 0, 7); g.fill();
    g.fillStyle = "rgba(253,246,216,0.12)";
    g.beginPath(); g.arc(390, 110, 70, 0, 7); g.fill();
    for (let i = 0; i < 60; i++) { g.fillStyle = "rgba(255,255,255,0.7)"; g.fillRect((i * 97) % w, (i * 53) % 260, 2, 2); }
    for (const [cx, hw, hh] of [[110, 150, 170], [320, 190, 230], [470, 110, 120]]) {
      g.fillStyle = "#0d1028";
      g.beginPath(); g.moveTo(cx - hw, h); g.lineTo(cx, h - hh); g.lineTo(cx + hw, h); g.fill();
      g.fillStyle = "#dfe7fb";
      g.beginPath(); g.moveTo(cx - hw * 0.25, h - hh * 0.75); g.lineTo(cx, h - hh); g.lineTo(cx + hw * 0.25, h - hh * 0.75); g.fill();
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 3 ? "#ffd27a" : "#ff9f5a";
      g.fillRect(10 + ((i * 41) % 490), h - 20 - ((i * 7) % 26), 4, 4);
    }
  });
  const glass = add(scene, new THREE.PlaneGeometry(3.6, 3.2), new THREE.MeshBasicMaterial({ map: view }), x, y, -3.88);
  glass.castShadow = false;
  glass.userData.isWindow = true;
  windowView.glass = glass;
  windowView.painted = view;
  startWindowVideo();
  const frame = mat(0xe8dcc0, { roughness: 0.5 });
  for (const [w, h, dx, dy] of [[3.9, 0.18, 0, 1.65], [3.9, 0.18, 0, -1.65], [0.18, 3.5, -1.86, 0], [0.18, 3.5, 1.86, 0], [0.1, 3.2, 0, 0], [3.6, 0.1, 0, 0.2]]) {
    add(scene, new THREE.BoxGeometry(w, h, 0.16), frame, x + dx, y + dy, -3.8);
  }
  add(scene, new THREE.BoxGeometry(4.3, 0.16, 0.6), frame, x, y - 1.8, -3.62);
  // Warm fairy lights around the window frame.
  const bulbColors = [0xffd27a, 0xff8a5a, 0xfff1c0, 0xffb347];
  let n = 0;
  const bulb = (bx, by) => {
    const c = bulbColors[n++ % bulbColors.length];
    add(scene, new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: c }), bx, by, -3.66).castShadow = false;
  };
  for (let k = 0; k <= 14; k++) bulb(x - 2.05 + k * (4.1 / 14), y + 1.85 - Math.sin((k / 14) * Math.PI) * 0.2);
  for (let k = 1; k <= 8; k++) { bulb(x - 2.05, y + 1.85 - k * 0.42); bulb(x + 2.05, y + 1.85 - k * 0.42); }
  add(scene, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(PALETTE.snow, { roughness: 1 }), x, y - 1.72, -3.6)
    .scale.set(1.9, 0.14, 0.28);

  // Velvet curtains with folds.
  const velvet = mat(0x8a2230, { roughness: 0.85, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(1.4, 5.2, 24, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 9) * 0.09);
    geo.computeVertexNormals();
    add(scene, geo, velvet, x + side * 2.55, y - 0.3, -3.55);
  }
  add(scene, new THREE.CylinderGeometry(0.05, 0.05, 6.4, 8), GOLD, x, y + 2.25, -3.5).rotation.z = Math.PI / 2;
}

// ---------- The Christmas tree ----------
function buildTree(scene) {
  const tree = new THREE.Group();
  tree.position.set(-7.1, 0, -1.3);
  scene.add(tree);
  add(tree, new THREE.CylinderGeometry(0.22, 0.3, 0.7, 10), mat(0x5a3720, { roughness: 0.8 }), 0, 0.35, 0);
  add(tree, new THREE.CylinderGeometry(0.75, 0.6, 0.45, 16), LACQUER, 0, 0.22, 0);

  const needles = mat(PALETTE.pine, { roughness: 0.75, flatShading: true });
  const tiers = [[2.0, 1.9, 1.1], [1.65, 1.7, 2.0], [1.3, 1.5, 2.85], [0.95, 1.3, 3.6], [0.6, 1.1, 4.3]];
  for (const [r, h, y] of tiers) {
    const geo = new THREE.ConeGeometry(r, h, 18, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const jitter = 1 + Math.sin(i * 12.9898) * 0.07;
      pos.setX(i, pos.getX(i) * jitter);
      pos.setZ(i, pos.getZ(i) * jitter);
    }
    geo.computeVertexNormals();
    add(tree, geo, needles, 0, y, 0);
    // A soft line of snow on the lower edge of each tier.
    const rim = add(tree, new THREE.TorusGeometry(r * 0.92, 0.07, 6, 24), WHITE_FUR, 0, y - h / 2 + 0.06, 0);
    rim.rotation.x = Math.PI / 2;
  }

  // Gold tinsel spiralling around the tree.
  const points = [];
  for (let t = 0; t <= 1; t += 0.01) {
    const y = 0.7 + t * 3.9;
    const r = 2.0 * (1 - t) + 0.25;
    points.push(new THREE.Vector3(Math.cos(t * 22) * r, y, Math.sin(t * 22) * r));
  }
  add(tree, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 300, 0.03, 6), GOLD);

  const glassColors = [0xc81d3a, 0xe2b04a, 0x8fc7ff, 0xf4f6fb, 0x7b3fa0];
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.5) / 26;
    const y = 0.8 + t * 3.7;
    const r = (2.05 * (1 - t) + 0.2) * 0.92;
    const a = i * 2.4;
    add(tree, new THREE.SphereGeometry(0.13 - t * 0.04, 16, 12),
      mat(glassColors[i % glassColors.length], { metalness: 0.6, roughness: 0.12 }), Math.cos(a) * r, y, Math.sin(a) * r);
  }

  const bulbs = [];
  const bulbColors = [0xffc46b, 0xff6b6b, 0x8fd3ff, 0xfff1b0];
  for (let i = 0; i < 44; i++) {
    const t = i / 44;
    const y = 0.75 + t * 3.8;
    const r = 2.0 * (1 - t) + 0.28;
    const a = t * 22 + 0.4;
    const bulb = add(tree, new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshStandardMaterial({ color: bulbColors[i % 4], emissive: bulbColors[i % 4], emissiveIntensity: 2 }),
      Math.cos(a) * r, y, Math.sin(a) * r);
    bulb.castShadow = false;
    bulbs.push(bulb);
  }

  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? 0.14 : 0.34;
    if (i === 0) starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const star = add(tree, new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }),
    mat(PALETTE.gold, { metalness: 0.7, roughness: 0.2, emissive: 0xffb84a, emissiveIntensity: 0.9 }), 0, 4.95, 0);

  const glow = new THREE.PointLight(PALETTE.warm, 6, 9, 1.6);
  glow.position.set(0.6, 2.4, 1.8);
  tree.add(glow);

  // Presents under the tree.
  const presents = [[0.9, 0.6, 0.7, 0x203a7a, 0xe2b04a, 1.4, 0.4], [0.7, 0.5, 0.6, 0xf4f0e6, 0xb3122e, 0.5, 1.2], [0.6, 0.75, 0.6, 0x1d5a3c, 0xe2b04a, -1.0, 1.0]];
  for (const [w, h, d, color, ribbon, x, z] of presents) {
    const box = new THREE.Group();
    box.position.set(x, h / 2, z);
    box.rotation.y = x * 0.4;
    tree.add(box);
    add(box, new THREE.BoxGeometry(w, h, d), mat(color, { roughness: 0.5 }));
    add(box, new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.1), mat(ribbon, { metalness: 0.4, roughness: 0.3 }));
    add(box, new THREE.BoxGeometry(0.1, h + 0.02, d + 0.02), mat(ribbon, { metalness: 0.4, roughness: 0.3 }));
    add(box, new THREE.TorusGeometry(0.1, 0.03, 6, 12), mat(ribbon, { metalness: 0.4, roughness: 0.3 }), 0, h / 2 + 0.08, 0);
  }
  return { bulbs, glow, star };
}

// ---------- Characters ----------
function buildNutcracker() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  for (const side of [-1, 1]) {
    add(body, new THREE.CylinderGeometry(0.12, 0.14, 0.26, 14), BLACK, side * 0.13, 0.13, 0.02);
    add(body, new THREE.CylinderGeometry(0.1, 0.11, 0.42, 14), mat(PALETTE.navy, { roughness: 0.3 }), side * 0.13, 0.46, 0);
    add(body, new THREE.BoxGeometry(0.025, 0.42, 0.21), GOLD, side * 0.235, 0.46, 0);
  }
  add(body, new THREE.CylinderGeometry(0.36, 0.42, 0.2, 24), LACQUER, 0, 0.66, 0);
  add(body, new THREE.CylinderGeometry(0.3, 0.36, 0.62, 24), LACQUER, 0, 1.0, 0);
  add(body, new THREE.CylinderGeometry(0.345, 0.345, 0.08, 24), mat(0xf4f0e6, { roughness: 0.4 }), 0, 0.76, 0);
  add(body, new THREE.BoxGeometry(0.12, 0.1, 0.06), GOLD, 0, 0.76, 0.35);
  for (let i = 0; i < 3; i++) {
    add(body, new THREE.BoxGeometry(0.34, 0.025, 0.04), GOLD, 0, 0.92 + i * 0.12, 0.31);
    add(body, new THREE.SphereGeometry(0.035, 10, 8), GOLD, 0, 0.92 + i * 0.12, 0.33);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    add(body, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16), GOLD, side * 0.33, 1.31, 0);
    for (let k = 0; k < 6; k++) add(body, new THREE.CylinderGeometry(0.012, 0.012, 0.1, 4), GOLD, side * 0.33 + Math.cos(k) * 0.11, 1.25, Math.sin(k) * 0.11);
    const arm = new THREE.Group();
    arm.position.set(side * 0.4, 1.26, 0);
    body.add(arm);
    add(arm, new THREE.CylinderGeometry(0.085, 0.08, 0.5, 12), LACQUER, 0, -0.25, 0);
    add(arm, new THREE.CylinderGeometry(0.09, 0.09, 0.07, 12), mat(0xf4f0e6), 0, -0.48, 0);
    add(arm, new THREE.SphereGeometry(0.085, 12, 10), mat(0xf7f3ea, { roughness: 0.6 }), 0, -0.58, 0);
    arms.push(arm);
  }
  const head = new THREE.Group();
  head.position.set(0, 1.55, 0);
  body.add(head);
  add(head, new THREE.CylinderGeometry(0.25, 0.25, 0.42, 24), SKIN, 0, 0, 0);
  for (const side of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.045, 10, 8), BLACK, side * 0.09, 0.07, 0.235);
    add(head, new THREE.SphereGeometry(0.014, 6, 4), mat(0xffffff), side * 0.09 + 0.015, 0.085, 0.275);
    add(head, new THREE.BoxGeometry(0.12, 0.03, 0.03), BLACK, side * 0.09, 0.14, 0.24).rotation.z = -side * 0.25;
    add(head, new THREE.SphereGeometry(0.06, 10, 8), mat(0xf08c8c, { roughness: 0.7 }), side * 0.15, -0.02, 0.2).scale.set(1, 0.6, 0.4);
    add(head, new THREE.SphereGeometry(0.12, 12, 10), WHITE_FUR, side * 0.26, 0.02, -0.02).scale.set(0.6, 1.3, 1);
    add(head, new THREE.SphereGeometry(0.07, 10, 8), WHITE_FUR, side * 0.07, -0.06, 0.25).scale.set(1.3, 0.55, 0.6);
  }
  add(head, new THREE.SphereGeometry(0.055, 12, 10), mat(0xe8a888, { roughness: 0.5 }), 0, 0.0, 0.27);
  // A player photo sits over the painted face; the hat stays above it and the beard below.
  addFace(head, "nut", 0, 0.03, 0.12, 0.5);
  // The jaw: a hinged block with a beard, opened by the "crack" action.
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.18, 0.05);
  head.add(jaw);
  add(jaw, new THREE.BoxGeometry(0.36, 0.14, 0.24), mat(0x2a0c10), 0, -0.02, 0.06);
  add(jaw, new THREE.SphereGeometry(0.22, 16, 12), WHITE_FUR, 0, -0.12, 0.08).scale.set(1, 0.85, 0.75);
  add(jaw, new THREE.BoxGeometry(0.3, 0.04, 0.02), mat(0xffffff), 0, 0.04, 0.19);

  const hat = new THREE.Group();
  head.add(hat);
  add(hat, new THREE.CylinderGeometry(0.255, 0.27, 0.62, 24), BLACK, 0, 0.52, 0);
  add(hat, new THREE.CylinderGeometry(0.275, 0.275, 0.07, 24), GOLD, 0, 0.27, 0);
  add(hat, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 6), GOLD, 0, 0.52, 0.26).rotation.x = Math.PI / 2;
  add(hat, new THREE.SphereGeometry(0.09, 10, 10), mat(0xd92b3a, { roughness: 0.8 }), 0.05, 0.98, 0).scale.set(0.8, 2.6, 0.8);

  // Karaganda easter egg: a miner's helmet with a lamp.
  const helmet = new THREE.Group();
  helmet.visible = false;
  head.add(helmet);
  add(helmet, new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf2c230, { roughness: 0.3 }), 0, 0.2, 0);
  add(helmet, new THREE.CylinderGeometry(0.36, 0.36, 0.04, 24), mat(0xf2c230, { roughness: 0.3 }), 0, 0.21, 0);
  add(helmet, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), mat(0xfffbe0, { emissive: 0xfff3b0, emissiveIntensity: 3 }), 0, 0.33, 0.27).rotation.x = Math.PI / 2;
  const lamp = new THREE.SpotLight(0xfff3c0, 25, 8, 0.45, 0.5);
  lamp.position.set(0, 0.33, 0.3);
  lamp.target.position.set(0, -1.5, 4);
  helmet.add(lamp, lamp.target);

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, body, arms, jaw, hat, helmet };
}

const MOUSE_COLORS = { normal: 0x8d90a8, runner: 0xa07c5a, nut: 0x7f8296, general: 0x5d5f74 };
function buildMouse(kind) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const fur = mat(MOUSE_COLORS[kind], { roughness: 0.75 });
  const pink = mat(0xf2a7b4, { roughness: 0.6 });
  add(body, new THREE.SphereGeometry(0.2, 16, 12), fur, 0, 0.2, 0).scale.set(1.45, 0.95, 0.95);
  add(body, new THREE.SphereGeometry(0.13, 14, 10), fur, 0.3, 0.27, 0).scale.set(1.35, 1, 1);
  add(body, new THREE.SphereGeometry(0.035, 8, 6), pink, 0.47, 0.27, 0);
  for (const side of [-1, 1]) {
    const ear = add(body, new THREE.SphereGeometry(0.09, 12, 8), pink, 0.25, 0.4, side * 0.09);
    ear.scale.set(0.35, 1, 1);
    add(body, new THREE.SphereGeometry(0.025, 8, 6), mat(0xff2b3c, { emissive: 0xff2b3c, emissiveIntensity: 0.6 }), 0.4, 0.31, side * 0.065);
  }
  addFace(body, "mice", 0.34, 0.29, 0, 0.36);
  const tailPts = [new THREE.Vector3(-0.27, 0.16, 0), new THREE.Vector3(-0.45, 0.12, 0), new THREE.Vector3(-0.58, 0.3, 0), new THREE.Vector3(-0.62, 0.45, 0)];
  const tail = add(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 16, 0.02, 6), pink);
  let shell = null;
  if (kind === "nut") {
    const geo = new THREE.IcosahedronGeometry(0.27, 1);
    shell = add(body, geo, mat(0x8a5a2b, { roughness: 0.6, flatShading: true }), -0.02, 0.27, 0);
    shell.scale.set(1.25, 0.85, 1.05);
  }
  if (kind === "runner") {
    add(body, new THREE.TorusGeometry(0.1, 0.03, 6, 12), mat(0x2f6fd0), 0.2, 0.24, 0).rotation.y = Math.PI / 2;
  }
  // The Mouse General: a red shako with a gold band, epaulettes and a sabre.
  if (kind === "general") {
    add(body, new THREE.CylinderGeometry(0.1, 0.12, 0.18, 14), LACQUER, 0.28, 0.45, 0);
    add(body, new THREE.CylinderGeometry(0.125, 0.125, 0.04, 14), GOLD, 0.28, 0.38, 0);
    for (const side of [-1, 1]) add(body, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10), GOLD, 0.05, 0.36, side * 0.17);
    add(body, new THREE.BoxGeometry(0.42, 0.03, 0.015), mat(0xd8dde8, { metalness: 0.9, roughness: 0.2 }), 0.12, 0.18, 0.22).rotation.z = -0.5;
  }
  const hp = new THREE.Group();
  hp.position.set(0.1, 0.72, 0);
  body.add(hp);
  if (kind === "general") {
    for (let i = 0; i < 3; i++) add(hp, new THREE.SphereGeometry(0.035, 8, 6), mat(0xff3b4e, { emissive: 0xff3b4e, emissiveIntensity: 1 }), (i - 1) * 0.1, 0, 0);
  }
  const candy = new THREE.Group();
  candy.position.set(0.32, 0.48, 0);
  candy.visible = false;
  body.add(candy);
  addCandy(candy, 0xe2b04a);
  return { root, body, tail, shell, candy, hp };
}

function addCandy(parent, color) {
  const m = mat(color, { roughness: 0.25, metalness: 0.1 });
  add(parent, new THREE.SphereGeometry(0.1, 12, 10), m).scale.set(1.3, 0.85, 0.85);
  for (const side of [-1, 1]) add(parent, new THREE.ConeGeometry(0.07, 0.1, 8), m, side * 0.17, 0, 0).rotation.z = side * Math.PI / 2;
}

// Hoffmann's Mouse King: seven heads, seven crowns, a royal mantle.
function buildKing() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const fur = mat(0x6f6f86, { roughness: 0.75 });
  add(body, new THREE.SphereGeometry(0.55, 20, 16), fur, 0, 0.6, 0).scale.set(1.3, 1, 1);
  const mantle = add(body, new THREE.CylinderGeometry(0.5, 0.85, 0.9, 24, 1, true), mat(0x8e1530, { roughness: 0.8, side: THREE.DoubleSide }), -0.1, 0.55, 0);
  mantle.scale.set(1, 1, 0.9);
  add(body, new THREE.TorusGeometry(0.85, 0.08, 8, 28), WHITE_FUR, -0.1, 0.12, 0).rotation.x = Math.PI / 2;
  add(body, new THREE.TorusGeometry(0.5, 0.07, 8, 24), WHITE_FUR, -0.1, 1.0, 0).rotation.x = Math.PI / 2;
  const heads = [];
  const crowns = [];
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.1 + (i / 6) * 0.8);
    const hx = Math.cos(a) * 0.55;
    const hy = 1.15 + Math.sin(a) * 0.35;
    const head = new THREE.Group();
    head.position.set(hx, hy, (i % 2 ? 0.12 : -0.12));
    body.add(head);
    add(head, new THREE.SphereGeometry(0.17, 14, 10), fur).scale.set(1.3, 1, 1);
    add(head, new THREE.SphereGeometry(0.03, 8, 6), mat(0xff2b3c, { emissive: 0xff2b3c, emissiveIntensity: 0.8 }), 0.15, 0.05, 0.08);
    add(head, new THREE.SphereGeometry(0.06, 8, 6), mat(0xf2a7b4), 0.05, 0.17, 0.1).scale.set(0.4, 1, 1);
    addFace(head, "king", 0.04, -0.02, 0, 0.36);
    const crown = new THREE.Group();
    crown.position.set(0, 0.2, 0);
    head.add(crown);
    add(crown, new THREE.CylinderGeometry(0.11, 0.1, 0.1, 6, 1, true), mat(PALETTE.gold, { metalness: 0.85, roughness: 0.2, side: THREE.DoubleSide }));
    for (let k = 0; k < 6; k++) add(crown, new THREE.SphereGeometry(0.025, 6, 4), mat(k % 2 ? 0xc81d3a : 0x8fc7ff, { roughness: 0.2 }), Math.cos(k) * 0.11, 0.07, Math.sin(k) * 0.11);
    heads.push(head);
    crowns.push(crown);
  }
  const tailPts = [new THREE.Vector3(-0.7, 0.3, 0), new THREE.Vector3(-1.1, 0.25, 0), new THREE.Vector3(-1.35, 0.6, 0), new THREE.Vector3(-1.3, 0.9, 0)];
  add(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 20, 0.05, 6), mat(0xf2a7b4));
  add(body, new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), GOLD, 0.75, 0.8, 0.3).rotation.z = -0.4;
  return { root, body, heads, crowns };
}

function buildSlipper() {
  const g = new THREE.Group();
  const pink = mat(0xe86aa6, { roughness: 0.35 });
  add(g, new THREE.SphereGeometry(0.16, 14, 10), pink).scale.set(1.6, 0.5, 0.8);
  add(g, new THREE.SphereGeometry(0.06, 10, 8), mat(0xffffff), 0.12, 0.08, 0);
  return g;
}

function softDot() {
  return canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.4, "rgba(255,255,255,0.8)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

function pointCloud(max, size, color) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(max * 3), 3));
  geo.setDrawRange(0, 0);
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: softDot(), transparent: true, depthWrite: false, color }));
  points.frustumCulled = false;
  return points;
}

// ---------- Public API ----------
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  let pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.Fog(PALETTE.night, 18, 34);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 80);
  let follow = 0;

  scene.add(new THREE.HemisphereLight(0x8c8fd0, 0x4a2c16, 0.8));
  const key = new THREE.DirectionalLight(0xffd9b0, 1.7);
  key.position.set(-4, 9, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -3, near: 1, far: 30 });
  key.shadow.bias = -0.0005;
  key.shadow.radius = 4;
  scene.add(key);
  const moon = new THREE.DirectionalLight(PALETTE.moon, 1.1);
  moon.position.set(3, 6, -6);
  scene.add(moon);

  const room = buildRoom(scene);
  const tree = buildTree(scene);

  // Snow: one strip of geometry whose height follows the game's snow columns.
  const snowGeo = new THREE.PlaneGeometry(COLS * COL * S, SNOW_DEPTH, COLS - 1, 18);
  snowGeo.rotateX(-Math.PI / 2);
  const snowMesh = new THREE.Mesh(snowGeo, new THREE.MeshStandardMaterial({ color: 0xdfe6f4, roughness: 0.85, emissive: 0x4a5fa8, emissiveIntensity: 0.06 }));
  snowMesh.position.z = -0.4;
  snowMesh.receiveShadow = true;
  snowMesh.castShadow = true;
  scene.add(snowMesh);
  const snowPos = snowGeo.attributes.position;
  const rowProfile = [];
  for (let i = 0; i < snowPos.count; i++) {
    // Rounded across the strip, with a ragged front edge instead of a straight line.
    const col = i % COLS;
    const edge = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(col * 0.37) * Math.cos(col * 0.11));
    const z = Math.abs(snowPos.getZ(i) / (SNOW_DEPTH / 2)) / edge;
    rowProfile.push(z >= 1 ? 0 : Math.pow(1 - z * z, 0.6) * (1 + Math.sin(col * 0.21 + z * 3) * 0.04));
  }

  const nut = buildNutcracker();
  scene.add(nut.root);

  // Marie's sweets sit on a lacquered tin by the tree, above the snow.
  const tin = new THREE.Group();
  tin.position.set(-5.85, 0, 0.75);
  scene.add(tin);
  add(tin, new THREE.CylinderGeometry(0.62, 0.62, 0.62, 28), LACQUER, 0, 0.31, 0);
  add(tin, new THREE.CylinderGeometry(0.66, 0.66, 0.06, 28), GOLD, 0, 0.62, 0);
  add(tin, new THREE.CylinderGeometry(0.635, 0.635, 0.05, 28), GOLD, 0, 0.12, 0);
  const sweetsGroup = new THREE.Group();
  sweetsGroup.position.set(-5.85, 0.62, 0.75);
  scene.add(sweetsGroup);
  const candyColors = [0xc81d3a, 0xe2b04a, 0x5fbf8a, 0x8fc7ff, 0xc79bff];
  const candies = [];
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    c.position.set(((i % 4) - 1.5) * 0.24, 0.1 + Math.floor(i / 4) * 0.13, ((i * 7) % 3 - 1) * 0.16);
    c.rotation.y = i * 0.7;
    addCandy(c, candyColors[i % candyColors.length]);
    sweetsGroup.add(c);
    candies.push(c);
  }

  const flakes = pointCloud(2500, 0.09, 0xffffff);
  const puffs = pointCloud(600, 0.12, 0xffffff);
  scene.add(flakes, puffs);

  const ballGeo = new THREE.SphereGeometry(1, 28, 20);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, emissive: 0x9fb7ff, emissiveIntensity: 0.08 });
  const crownMarkGeo = new THREE.TorusGeometry(1.15, 0.04, 6, 32);
  const crownMarkMat = new THREE.MeshBasicMaterial({ color: PALETTE.gold });
  const ballMeshes = new Map();
  const mouseMeshes = new Map();
  let kingMesh = null;
  const slipperMesh = buildSlipper();
  scene.add(slipperMesh);

  function sync(map, items, make) {
    for (const [item, obj] of map) if (!items.includes(item)) { scene.remove(obj.root || obj); map.delete(item); }
    for (const item of items) if (!map.has(item)) { const obj = make(item); scene.add(obj.root || obj); map.set(item, obj); }
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  // If frames are slow (a weak laptop), render fewer pixels.
  let slowFrames = 0;
  let lastFrame = performance.now();
  function adaptQuality() {
    const now = performance.now();
    slowFrames = now - lastFrame > 28 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    lastFrame = now;
    if (slowFrames > 90 && pixelRatio > 1) {
      pixelRatio = 1;
      renderer.setPixelRatio(1);
      canvas.width = 0;
      slowFrames = 0;
    }
  }

  function render(v) {
    adaptQuality();
    resize();
    const t = v.time;

    // Snow surface follows the snow columns.
    for (let i = 0; i < snowPos.count; i++) {
      const col = i % COLS;
      snowPos.setY(i, Math.max(0.01, v.snow[col] * S * SNOW_VIS * rowProfile[i]));
    }
    snowPos.needsUpdate = true;
    snowGeo.computeVertexNormals();

    for (let i = 0; i < tree.bulbs.length; i++) tree.bulbs[i].material.emissiveIntensity = 1.2 + Math.sin(t * 3 + i * 1.7) * 0.9;
    tree.glow.intensity = 5.5 + Math.sin(t * 2.1) * 0.8;
    room.fire.light.intensity = 4.5 + Math.sin(t * 9) * 0.8 + Math.sin(t * 23) * 0.5;
    room.fire.flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * (7 + i) + i) * 0.18; });
    tree.star.rotation.y = Math.sin(t * 0.8) * 0.4;

    for (let i = 0; i < candies.length; i++) candies[i].visible = i < v.sweets;

    // Window: Astana video, or the painted Karaganda view for the miner's-helmet easter egg.
    const wantVideo = !!windowView.video && !v.minerHelmet;
    if (wantVideo !== windowView.showingVideo) {
      windowView.showingVideo = wantVideo;
      windowView.glass.material.map = wantVideo ? windowView.video : windowView.painted;
      windowView.glass.material.needsUpdate = true;
    }

    // The Nutcracker waddles like a wooden toy: no knees, just a rock and a bob.
    const p = v.player;
    if (p) {
      const ground = v.snowAt(p.x) * S * SNOW_VIS * 0.6;
      nut.root.position.set(toX(p.x), ground, 0.2);
      nut.root.rotation.y = p.facing > 0 ? 0.95 : -0.95;
      nut.body.rotation.z = Math.sin(p.step) * 0.08;
      nut.body.position.y = Math.abs(Math.sin(p.step)) * 0.06;
      nut.arms[0].rotation.x = Math.sin(p.step) * 0.5 - (v.rolling ? 0.9 : 0);
      nut.arms[1].rotation.x = -Math.sin(p.step) * 0.5 - (v.rolling ? 0.9 : 0);
      nut.jaw.rotation.x = v.jawOpen * 0.55;
      nut.hat.visible = !v.minerHelmet;
      nut.helmet.visible = v.minerHelmet;
    }

    sync(ballMeshes, v.balls, () => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(ballGeo, ballMat);
      m.castShadow = true;
      g.add(m);
      const mark = new THREE.Mesh(crownMarkGeo, crownMarkMat);
      mark.visible = false;
      g.add(mark);
      return g;
    });
    for (const b of v.balls) {
      const g = ballMeshes.get(b);
      const r = b.r * S * BALL_VIS;
      g.scale.setScalar(r);
      g.position.set(toX(b.x), v.snowAt(b.x) * S * SNOW_VIS * 0.8 + r * 0.92, 0.35);
      g.children[0].rotation.z = -b.spin;
      g.children[1].visible = b.ult || (b.r >= v.crownSize && v.kingLevel);
      g.children[1].rotation.y = t * 2;
    }

    sync(mouseMeshes, v.mice, (m) => buildMouse(m.kind));
    for (const m of v.mice) {
      const o = mouseMeshes.get(m);
      const goingRight = m.carrying || m.fleeing || m.knocked;
      const groundY = v.snowAt(m.x) * S * SNOW_VIS * 0.8;
      o.root.position.set(toX(m.x), m.knocked ? groundY + (FLOOR - v.snowAt(m.x) * 0.6 - m.y) * S : groundY, 0.45);
      o.root.rotation.y = goingRight ? -0.35 : Math.PI + 0.35;
      o.body.position.y = Math.abs(Math.sin(m.step)) * 0.05;
      o.root.rotation.z = m.knocked ? m.vy * 0.004 : 0;
      o.tail.rotation.y = Math.sin(m.step) * 0.3;
      o.candy.visible = !!m.carrying;
      if (o.shell) o.shell.visible = !!m.shell;
      o.hp.children.forEach((pip, i) => { pip.visible = i < m.hp; });
      const scale = m.kind === "runner" ? 1.15 : m.kind === "general" ? 2.1 : 1.35;
      o.root.scale.setScalar(m.stunned > 0 ? scale * (1 + Math.sin(t * 40) * 0.05) : scale);
    }

    if (v.king && !kingMesh) { kingMesh = buildKing(); kingMesh.root.scale.setScalar(1.55); scene.add(kingMesh.root); }
    if (!v.king && kingMesh) { scene.remove(kingMesh.root); kingMesh = null; }
    if (kingMesh) {
      const k = v.king;
      kingMesh.root.position.set(toX(k.x) + (k.hurt > 0 ? Math.sin(t * 60) * 0.05 : 0), (FLOOR - k.y) * S * SNOW_VIS, -0.5);
      kingMesh.root.rotation.y = k.fleeing ? -0.3 : Math.PI + 0.3;
      kingMesh.body.position.y = Math.abs(Math.sin(k.step)) * 0.08;
      kingMesh.crowns.forEach((c, i) => { c.visible = i < k.crowns; });
      kingMesh.heads.forEach((h, i) => { h.rotation.z = Math.sin(t * 3 + i) * 0.15; });
    }

    slipperMesh.visible = !!v.slipper;
    if (v.slipper) {
      slipperMesh.position.set(toX(v.slipper.x), toY(v.slipper.y), 0.4);
      slipperMesh.rotation.z = -v.slipper.spin;
    }

    fillPoints(flakes, v.flakes, (f) => [toX(f.x), toY(f.y), f.z]);
    fillPoints(puffs, v.particles, (q) => [toX(q.x), toY(q.y), 0.4]);

    // The camera drifts after the Nutcracker a little and shakes on big hits.
    const target = p ? Math.max(-3.2, Math.min(3.2, toX(p.x) * 0.5)) : 0;
    follow += (target - follow) * 0.06;
    const shake = v.shake;
    camera.position.set(follow + (Math.random() - 0.5) * shake, 2.75 + (Math.random() - 0.5) * shake, v.menu ? 12 : 13);
    camera.lookAt(follow * 0.92, 1.75, 0);
    renderer.render(scene, camera);
  }

  function fillPoints(points, items, toXYZ) {
    const arr = points.geometry.attributes.position.array;
    const n = Math.min(items.length, arr.length / 3);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = toXYZ(items[i]);
      arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    }
    points.geometry.setDrawRange(0, n);
    points.geometry.attributes.position.needsUpdate = true;
  }

  // Screen position (0..1) of a game point, for floating text in HTML.
  const tmp = new THREE.Vector3();
  function project(xPx, yPx) {
    tmp.set(toX(xPx), toY(yPx), 0.4).project(camera);
    return { x: (tmp.x + 1) / 2, y: (1 - tmp.y) / 2 };
  }

  // Was a click on the window (the Karaganda view)?
  const ray = new THREE.Raycaster();
  function hitsWindow(nx, ny) {
    ray.setFromCamera(new THREE.Vector2(nx * 2 - 1, -(ny * 2 - 1)), camera);
    return ray.intersectObjects(scene.children, false).some((h) => h.object.userData.isWindow);
  }

  return { render, project, hitsWindow, setFace };
}
