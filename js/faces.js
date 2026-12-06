// "Faces": players take selfies or upload photos, then pick which photo goes on
// the Nutcracker, on the mice and on the Mouse King.
// Photos never leave the browser: they are cropped to a small square and kept in localStorage.

const STORE = "nutcracker.faces";
const MAX_FACES = 12;
const SIZE = 256;            // stored photos are SIZE × SIZE JPEGs
const ROLES = ["nut", "mice", "king"];

let faces = [];              // [{ id, data }]
let assign = { nut: null, mice: null, king: null };
let stream = null;
let scene = null;
let text = null;
const images = new Map();    // id -> loaded <img>

const $ = (id) => document.getElementById(id);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved) { faces = saved.faces || []; assign = { ...assign, ...saved.assign }; }
  } catch { /* nothing saved yet */ }
}

function save() {
  // If storage is full, drop the oldest photos until it fits.
  for (;;) {
    try { localStorage.setItem(STORE, JSON.stringify({ faces, assign })); return; } catch {
      if (faces.length <= 1) return;
      removeFace(faces[0].id, false);
    }
  }
}

function imageFor(id) {
  return new Promise((resolve) => {
    if (!id) return resolve(null);
    if (images.has(id)) return resolve(images.get(id));
    const face = faces.find((f) => f.id === id);
    if (!face) return resolve(null);
    const img = new Image();
    img.onload = () => { images.set(id, img); resolve(img); };
    img.onerror = () => resolve(null);
    img.src = face.data;
  });
}

async function applyToScene() {
  for (const role of ROLES) {
    if (assign[role] && !faces.some((f) => f.id === assign[role])) assign[role] = null;
    scene.setFace(role, await imageFor(assign[role]));
  }
}

// Crops a square around the face area and shrinks it. mirror: flip like a selfie.
function cropSquare(source, w, h, { part = 0.9, centerY = 0.5, mirror = false } = {}) {
  const side = Math.min(w, h) * part;
  const sx = (w - side) / 2;
  const sy = Math.max(0, Math.min(h - side, h * centerY - side / 2));
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const g = c.getContext("2d");
  if (mirror) { g.translate(SIZE, 0); g.scale(-1, 1); }
  g.drawImage(source, sx, sy, side, side, 0, 0, SIZE, SIZE);
  return c.toDataURL("image/jpeg", 0.85);
}

function addFace(data) {
  const face = { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, data };
  faces.push(face);
  while (faces.length > MAX_FACES) removeFace(faces[0].id, false);
  // The first photo goes straight onto the Nutcracker, so players see it work at once.
  if (!assign.nut) assign.nut = face.id;
  save();
  applyToScene();
  render();
}

function removeFace(id, persist = true) {
  faces = faces.filter((f) => f.id !== id);
  images.delete(id);
  for (const role of ROLES) if (assign[role] === id) assign[role] = null;
  if (persist) { save(); applyToScene(); render(); }
}

// ---------- Camera ----------
async function startCamera() {
  const msg = $("cam-msg");
  msg.textContent = "";
  if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = text().camError; return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
    const video = $("cam-video");
    video.srcObject = stream;
    await video.play();
    $("cam-box").classList.add("live");
  } catch {
    stream = null;
    msg.textContent = text().camError;
  }
  render();
}

export function stopCamera() {
  if (stream) for (const track of stream.getTracks()) track.stop();
  stream = null;
  const video = $("cam-video");
  if (video) video.srcObject = null;
  $("cam-box")?.classList.remove("live");
}

function snap() {
  const video = $("cam-video");
  if (!video.videoWidth) return;
  // The round guide on screen covers 75% of the shorter side, so crop exactly that.
  addFace(cropSquare(video, video.videoWidth, video.videoHeight, { part: 0.75, mirror: true }));
  const box = $("cam-box");
  box.classList.remove("flash");
  void box.offsetWidth;
  box.classList.add("flash");
}

function upload(files) {
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // In a portrait photo the face is usually in the upper part.
      const portrait = img.height > img.width * 1.1;
      addFace(cropSquare(img, img.width, img.height, { part: 0.9, centerY: portrait ? 0.4 : 0.5 }));
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }
}

// ---------- Screen ----------
function chip(id, selected, onPick, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `face-chip${selected ? " picked" : ""}`;
  if (id) {
    b.style.backgroundImage = `url(${faces.find((f) => f.id === id).data})`;
  } else {
    b.classList.add("none");
    b.textContent = label;
  }
  b.onclick = onPick;
  return b;
}

export function render() {
  const t = text();
  $("btn-cam").textContent = stream ? t.snap : t.camOn;

  const gallery = $("face-gallery");
  gallery.innerHTML = "";
  if (faces.length === 0) {
    const empty = document.createElement("p");
    empty.className = "faces-empty";
    empty.textContent = t.facesEmpty;
    gallery.appendChild(empty);
  }
  for (const f of faces) {
    const wrap = document.createElement("div");
    wrap.className = "face-thumb";
    wrap.style.backgroundImage = `url(${f.data})`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "face-del";
    del.textContent = "×";
    del.title = t.facesDelete;
    del.onclick = () => removeFace(f.id);
    wrap.appendChild(del);
    gallery.appendChild(wrap);
  }

  const roles = $("face-roles");
  roles.innerHTML = "";
  for (const role of ROLES) {
    const row = document.createElement("div");
    row.className = "face-role";
    const name = document.createElement("span");
    name.className = "face-role-name";
    name.textContent = t.faceRoles[role];
    row.appendChild(name);
    const pick = (id) => () => { assign[role] = id; save(); applyToScene(); render(); };
    row.appendChild(chip(null, !assign[role], pick(null), t.noFace));
    for (const f of faces) row.appendChild(chip(f.id, assign[role] === f.id, pick(f.id)));
    roles.appendChild(row);
  }
}

export function initFaces(gameScene, getText) {
  scene = gameScene;
  text = getText;
  load();
  applyToScene();
  $("btn-cam").onclick = () => (stream ? snap() : startCamera());
  $("face-file").onchange = (e) => { upload([...e.target.files]); e.target.value = ""; };
  render();
}
