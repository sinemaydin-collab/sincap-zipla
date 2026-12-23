const VW = 960;
const VH = 540;
const GROUND = 430;
const GOAL = 1000;
const STEP = 100;
const GRAV = 1750;
const JUMP = -980;
const BASE_SPEED = 220;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const view = { dpr: 1, scale: 1 };

const squirrel = {
  x: 230,
  y: GROUND,
  vy: 0,
  onGround: true,
  coyote: 0.1,
  jumpBuf: 0,
  squash: 1,
  rot: 0,
};

const finale = {
  x: 1200,
  targetX: 600,
  branchY: 308,
  w: 112,
};

let trees = [];
let particles = [];
let floaters = [];
let clouds = [
  { x: 90, y: 78, s: 1 },
  { x: 340, y: 54, s: 0.72 },
  { x: 610, y: 96, s: 0.9 },
  { x: 820, y: 48, s: 0.64 },
];

const flowers = Array.from({ length: 16 }, (_, i) => ({
  x: 30 + i * 86,
  kind: i % 4,
  scale: 0.85 + (i % 3) * 0.12,
}));

const state = {
  mode: "play",
  phase: "arrive",
  score: 0,
  speed: BASE_SPEED,
  cam: 0,
  time: 0,
  spawnIn: 2.35,
  shake: 0,
  deadT: 0,
  endT: 0,
  feastT: 0,
  bite: 0,
  pop: 0,
};

let audioCtx = null;

function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function tone(freq, dur, type = "sine", gain = 0.04) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, audioCtx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
  osc.connect(amp);
  amp.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + dur);
}

function chime() {
  tone(523, 0.12, "sine", 0.05);
  setTimeout(() => tone(659, 0.12, "sine", 0.05), 90);
  setTimeout(() => tone(784, 0.18, "sine", 0.05), 180);
}

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
    e.preventDefault();
  }
  if (e.repeat || e.key !== "ArrowUp") return;
  unlockAudio();
  if (state.mode === "play") squirrel.jumpBuf = 0.13;
  if (state.mode === "ending" && state.phase === "eat" && state.feastT > 1.4) resetRun();
});

function resize() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.scale = Math.max(0.2, Math.min(window.innerWidth / VW, window.innerHeight / VH));
  canvas.width = Math.max(1, Math.floor(VW * view.scale * view.dpr));
  canvas.height = Math.max(1, Math.floor(VH * view.scale * view.dpr));
  canvas.style.width = `${Math.floor(VW * view.scale)}px`;
  canvas.style.height = `${Math.floor(VH * view.scale)}px`;
}

function resetRun() {
  state.mode = "play";
  state.phase = "arrive";
  state.score = 0;
  state.speed = BASE_SPEED;
  state.spawnIn = 2.35;
  state.shake = 0;
  state.deadT = 0;
  state.endT = 0;
  state.feastT = 0;
  state.bite = 0;
  state.pop = 0;
  squirrel.x = 230;
  squirrel.y = GROUND;
  squirrel.vy = 0;
  squirrel.onGround = true;
  squirrel.coyote = 0.1;
  squirrel.jumpBuf = 0;
  squirrel.squash = 1;
  squirrel.rot = 0;
  finale.x = 1200;
  trees = [];
  floaters = [];
}

function doJump() {
  squirrel.vy = JUMP;
  squirrel.onGround = false;
  squirrel.coyote = 0;
  squirrel.jumpBuf = 0;
  squirrel.squash = 1.18;
  tone(620, 0.07, "sine", 0.045);
  burst(squirrel.x, GROUND - 4, "#d5e7a8", 5, 70);
}

function die() {
  if (state.mode !== "play") return;
  state.mode = "dead";
  state.deadT = 0;
  state.shake = 12;
  squirrel.vy = -360;
  squirrel.onGround = false;
  tone(196, 0.18, "triangle", 0.05);
  tone(140, 0.28, "sine", 0.04);
  burst(squirrel.x, squirrel.y - 20, "#e07a32", 10, 140);
}

function beginEnding() {
  state.mode = "ending";
  state.phase = "arrive";
  state.score = GOAL;
  state.endT = 0;
  state.feastT = 0;
  state.bite = 0;
  finale.x = VW + 220;
  trees = [];
  chime();
  burst(squirrel.x, squirrel.y - 30, "#ffe08a", 12, 120);
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random());
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 30,
      life: 0.35 + Math.random() * 0.35,
      age: 0,
      color,
      s: 2 + Math.random() * 3,
      g: 420,
      kind: "dot",
    });
  }
}

function bodyBox() {
  return {
    l: squirrel.x - 16,
    r: squirrel.x + 16,
    t: squirrel.y - 42,
    b: squirrel.y - 3,
  };
}

function overlap(a, b) {
  return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
}

function treeParts(tree) {
  const top = GROUND - tree.h;
  return {
    top,
    canopy: {
      l: tree.x,
      r: tree.x + tree.w,
      t: top + 10,
      b: top + tree.w + 22,
    },
    trunk: {
      l: tree.x + tree.w / 2 - 10,
      r: tree.x + tree.w / 2 + 10,
      t: top + tree.h * 0.46,
      b: GROUND,
    },
  };
}

function hitsTree(tree) {
  const body = bodyBox();
  const parts = treeParts(tree);
  return overlap(body, parts.canopy) || overlap(body, parts.trunk);
}

function applyGravity(dt) {
  const wasGround = squirrel.onGround;
  squirrel.vy += GRAV * dt;
  squirrel.y += squirrel.vy * dt;
  if (squirrel.y >= GROUND) {
    if (!wasGround && squirrel.vy > 180) {
      squirrel.squash = 0.74;
      burst(squirrel.x, GROUND - 2, "#c9dd9a", 4, 50);
    }
    squirrel.y = GROUND;
    squirrel.vy = 0;
    squirrel.onGround = true;
  } else {
    squirrel.onGround = false;
  }
  squirrel.squash += (1 - squirrel.squash) * Math.min(1, dt * 10);
}

function updatePlay(dt) {
  state.cam += state.speed * dt;
  state.speed = Math.min(275, BASE_SPEED + (state.score / STEP) * 6);
  if (squirrel.onGround) squirrel.coyote = 0.1;
  else squirrel.coyote -= dt;

  if (squirrel.jumpBuf > 0) {
    squirrel.jumpBuf -= dt;
    if (squirrel.jumpBuf > 0 && (squirrel.onGround || squirrel.coyote > 0)) doJump();
  }

  applyGravity(dt);

  if (squirrel.onGround && Math.random() < dt * 10) {
    particles.push({
      x: squirrel.x - 14,
      y: GROUND - 2,
      vx: -30 - Math.random() * 40,
      vy: -10 - Math.random() * 20,
      life: 0.28,
      age: 0,
      color: "#d7e8b0",
      s: 2.5,
      g: 80,
      kind: "dot",
    });
  }

  state.spawnIn -= dt;
  if (state.spawnIn <= 0) {
    const n = state.score / STEP;
    const table = n < 2 ? [108, 122] : n < 5 ? [120, 138, 150] : [136, 154, 168];
    const h = table[(Math.random() * table.length) | 0];
    trees.push({ x: VW + 24, w: 54, h, scored: false });
    state.spawnIn = Math.max(1.28, 2.05 - n * 0.06);
  }

  for (const tree of trees) tree.x -= state.speed * dt;

  for (const tree of trees) {
    if (hitsTree(tree)) {
      die();
      return;
    }
  }

  for (const tree of trees) {
    if (!tree.scored && tree.x + tree.w < squirrel.x - 16) {
      tree.scored = true;
      state.score += STEP;
      state.pop = 1;
      floaters.push({
        x: squirrel.x,
        y: squirrel.y - 70,
        text: `+${STEP}`,
        life: 0.7,
        age: 0,
      });
      tone(740, 0.08, "sine", 0.05);
      burst(tree.x + tree.w, GROUND - tree.h + 20, "#8fd18a", 7, 80);
      if (state.score >= GOAL) {
        state.score = GOAL;
        beginEnding();
        return;
      }
    }
  }

  trees = trees.filter((tree) => tree.x + tree.w > -80);
}

function updateDead(dt) {
  state.deadT += dt;
  squirrel.rot += dt * 8;
  applyGravity(dt);
  for (const tree of trees) tree.x -= state.speed * 0.25 * dt;
  if (state.deadT > 1.12) resetRun();
}

function updateEnding(dt) {
  state.endT += dt;
  finale.x += (finale.targetX - finale.x) * Math.min(1, dt * 2.4);

  if (state.phase === "arrive") {
    if (squirrel.onGround) squirrel.coyote = 0.1;
    applyGravity(dt);
    if (Math.abs(finale.x - finale.targetX) < 10 && squirrel.onGround && state.endT > 0.35) {
      state.phase = "run";
    }
  } else if (state.phase === "run") {
    squirrel.y = GROUND;
    squirrel.vy = 0;
    squirrel.onGround = true;
    squirrel.x += 240 * dt;
    const seat = finale.x - 6;
    if (squirrel.x >= seat) {
      squirrel.x = seat;
      state.phase = "climb";
      state.climbT = 0;
      state.climbFromX = squirrel.x;
      state.climbFromY = squirrel.y;
    }
  } else if (state.phase === "climb") {
    state.climbT += dt;
    const k = Math.min(1, state.climbT / 1.05);
    const ease = k * k * (3 - 2 * k);
    const seatX = finale.x + finale.w - 8;
    squirrel.x = state.climbFromX + (seatX - state.climbFromX) * ease;
    squirrel.y = state.climbFromY + (finale.branchY - state.climbFromY) * ease;
    if (k >= 1) {
      state.phase = "eat";
      state.feastT = 0;
      tone(880, 0.12, "sine", 0.04);
    }
  } else {
    state.feastT += dt;
    squirrel.x = finale.x + finale.w - 8;
    squirrel.y = finale.branchY;
    state.bite = Math.min(0.78, state.bite + dt * 0.18);
    if (Math.floor(state.feastT * 2.2) !== Math.floor((state.feastT - dt) * 2.2)) {
      burst(squirrel.x + 24, squirrel.y - 34, "#e7c98a", 2, 36);
    }
  }
}

function updateParticles(dt) {
  if (Math.random() < dt * 0.55) {
    particles.push({
      x: Math.random() * VW,
      y: -8,
      vx: -18,
      vy: 22 + Math.random() * 16,
      life: 7,
      age: 0,
      color: Math.random() > 0.5 ? "#7dba55" : "#e0b15a",
      s: 3.5,
      g: 8,
      kind: "leaf",
      rot: Math.random() * 6,
    });
  }
  for (const p of particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.g ?? 0) * dt;
    p.rot = (p.rot || 0) + dt * 3;
  }
  particles = particles.filter((p) => p.age < p.life && p.y < VH + 20);
  for (const f of floaters) {
    f.age += dt;
    f.y -= 28 * dt;
  }
  floaters = floaters.filter((f) => f.age < f.life);
  state.pop = Math.max(0, state.pop - dt * 2.4);
  state.shake = Math.max(0, state.shake - dt * 26);
  for (const cloud of clouds) {
    cloud.x -= dt * 8;
    if (cloud.x < -120) cloud.x = VW + 80;
  }
}

function update(dt) {
  state.time += dt;
  if (state.mode === "play") updatePlay(dt);
  else if (state.mode === "dead") updateDead(dt);
  else updateEnding(dt);
  updateParticles(dt);
}

function roundRect(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawSky() {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, "#8ecae6");
  sky.addColorStop(0.55, "#d7f0c8");
  sky.addColorStop(1, "#e9f8cf");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VW, VH);

  const sun = ctx.createRadialGradient(780, 78, 8, 780, 78, 70);
  sun.addColorStop(0, "#fff4c2");
  sun.addColorStop(1, "rgba(255, 214, 120, 0)");
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(780, 78, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe08a";
  ctx.beginPath();
  ctx.arc(780, 78, 28, 0, Math.PI * 2);
  ctx.fill();

  for (const cloud of clouds) drawCloud(cloud.x, cloud.y, cloud.s);
}

function drawCloud(x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 36, 18, 0, 0, Math.PI * 2);
  ctx.ellipse(-26, 6, 22, 14, 0, 0, Math.PI * 2);
  ctx.ellipse(28, 8, 24, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHills() {
  drawHill("#9ccc7a", 418, 26, 0.0009, 0.15);
  drawHill("#78b15d", 448, 34, 0.0016, 0.35);
}

function drawHill(color, base, amp, freq, parallax) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VH);
  for (let x = 0; x <= VW; x += 10) {
    const wx = x + state.cam * parallax;
    ctx.lineTo(x, base + Math.sin(wx * freq) * amp + Math.sin(wx * 0.01) * 8);
  }
  ctx.lineTo(VW, VH);
  ctx.closePath();
  ctx.fill();
}

function drawGround() {
  ctx.fillStyle = "#6d4c32";
  ctx.fillRect(0, GROUND + 18, VW, VH - GROUND);
  const grass = ctx.createLinearGradient(0, GROUND - 8, 0, GROUND + 28);
  grass.addColorStop(0, "#8fd15f");
  grass.addColorStop(1, "#67a844");
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, GROUND + 24);
  for (let x = 0; x <= VW; x += 12) {
    const y = GROUND + Math.sin(x * 0.05 + state.time) * 2;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VW, VH);
  ctx.lineTo(0, VH);
  ctx.fill();

  ctx.strokeStyle = "#5f9a3e";
  ctx.lineWidth = 2;
  const span = 1400;
  const shift = state.cam % span;
  for (let x = -shift; x < VW + 20; x += 18) {
    const h = 8 + ((Math.abs(Math.floor(x + state.cam)) * 17) % 8);
    ctx.beginPath();
    ctx.moveTo(x, GROUND + 2);
    ctx.quadraticCurveTo(x + 3, GROUND - h, x + 1, GROUND - h - 4);
    ctx.stroke();
  }
}

function drawFlowers() {
  const span = 1400;
  const base = Math.floor(state.cam / span) * span;
  for (let tile = 0; tile < 2; tile += 1) {
    for (const flower of flowers) {
      const x = flower.x + base + tile * span - state.cam;
      if (x < -20 || x > VW + 20) continue;
      drawFlower(x, GROUND, flower);
    }
  }
}

function drawFlower(x, y, flower) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flower.scale, flower.scale);
  ctx.strokeStyle = "#3e8f32";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -16);
  ctx.stroke();
  const colors = ["#fff7e8", "#ffd45a", "#f7a1c4", "#ffffff"];
  ctx.fillStyle = colors[flower.kind];
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + flower.kind;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 5, -16 + Math.sin(a) * 5, 3.2, 2.2, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#f2b133";
  ctx.beginPath();
  ctx.arc(0, -16, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawJumpTree(tree) {
  const { x, w, h } = tree;
  const top = GROUND - h;
  const cx = x + w / 2;
  ctx.fillStyle = "rgba(40, 70, 20, 0.13)";
  ctx.beginPath();
  ctx.ellipse(cx, GROUND + 2, w * 0.34, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#6d4830";
  roundRect(cx - 8, top + h * 0.46, 16, h * 0.54, 5);
  ctx.fill();
  ctx.fillStyle = "#855838";
  roundRect(cx - 5, top + h * 0.52, 4, h * 0.36, 2);
  ctx.fill();

  ctx.fillStyle = "#1e7a34";
  ctx.beginPath();
  ctx.arc(cx, top + 30, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#17662c";
  ctx.beginPath();
  ctx.arc(cx + 16, top + 40, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2f9d46";
  ctx.beginPath();
  ctx.arc(cx - 16, top + 42, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#39a84d";
  ctx.beginPath();
  ctx.arc(cx, top + 50, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.beginPath();
  ctx.arc(cx - 8, top + 24, 8, 0, Math.PI * 2);
  ctx.fill();
}

function drawHomeTree() {
  const x = finale.x;
  const w = finale.w;
  ctx.fillStyle = "rgba(40, 50, 20, 0.16)";
  ctx.beginPath();
  ctx.ellipse(x + w / 2, GROUND + 4, 70, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#5c3d26";
  roundRect(x, 168, w, GROUND - 168, 20);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  roundRect(x + 14, 186, 18, 180, 9);
  ctx.fill();

  ctx.strokeStyle = "rgba(50, 24, 10, 0.28)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + 24 + i * 16, 200);
    ctx.quadraticCurveTo(x + 30 + i * 14, 300, x + 20 + i * 16, GROUND - 16);
    ctx.stroke();
  }

  ctx.fillStyle = "#6b442c";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.55, 236, 14, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2c1810";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.55, 236, 7, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#6e4b2e";
  roundRect(x + w - 42, finale.branchY - 8, 64, 16, 7);
  ctx.fill();
  ctx.fillStyle = "#3e8c45";
  ctx.beginPath();
  ctx.ellipse(x + w + 8, finale.branchY - 8, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const cx = x + w / 2;
  const blobs = [
    [0, 36, 108, "#1b7030"],
    [-78, 78, 74, "#145c28"],
    [84, 70, 78, "#207a38"],
    [-24, 18, 62, "#2f9a46"],
    [36, 12, 66, "#18642c"],
    [8, 88, 58, "#39a64e"],
  ];
  for (const blob of blobs) {
    ctx.fillStyle = blob[3];
    ctx.beginPath();
    ctx.arc(cx + blob[0], blob[1], blob[2], 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSquirrel(pose) {
  const t = state.time;
  ctx.save();
  ctx.translate(squirrel.x, squirrel.y);
  if (pose === "tumble") {
    ctx.translate(0, -22);
    ctx.rotate(squirrel.rot);
    ctx.translate(0, 22);
  }
  const squash = squirrel.squash;
  ctx.scale(2 - squash, squash);
  if (pose === "run") ctx.translate(0, -Math.abs(Math.sin(t * 16)) * 2);

  const wag = Math.sin(t * (pose === "sit" || pose === "idle" ? 3.2 : 12));
  ctx.save();
  if (pose === "climb") {
    ctx.translate(8, -24);
    ctx.rotate(0.5 + wag * 0.05);
  } else if (pose === "sit") {
    ctx.translate(-4, -16);
    ctx.rotate(-2.15 + wag * 0.06);
  } else {
    ctx.translate(-18, -22);
    ctx.rotate(-1.05 + wag * 0.16 + (pose === "jump" ? -0.35 : 0));
  }
  ctx.fillStyle = "#c65312";
  ctx.beginPath();
  ctx.ellipse(0, -16, 14, 22, 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e67a2e";
  ctx.beginPath();
  ctx.ellipse(-1, -24, 10, 13, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c09a";
  ctx.beginPath();
  ctx.ellipse(-1, -30, 5, 7, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(120, 48, 12, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-1, -14, 11, 0.4, 1.5);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = "#b84e12";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (pose === "climb") {
    const g = Math.sin(t * 11);
    ctx.moveTo(-4, -30);
    ctx.lineTo(-8, -44 + g * 5);
    ctx.moveTo(6, -30);
    ctx.lineTo(11, -40 - g * 5);
    ctx.moveTo(-2, -10);
    ctx.lineTo(-7, 0);
    ctx.moveTo(5, -10);
    ctx.lineTo(9, -1);
  } else if (pose === "sit") {
    ctx.moveTo(-8, -8);
    ctx.lineTo(-16, -2);
    ctx.lineTo(-12, 2);
    ctx.moveTo(6, -8);
    ctx.lineTo(14, -2);
    ctx.lineTo(10, 2);
  } else if (pose === "jump") {
    ctx.moveTo(-2, -14);
    ctx.lineTo(-16, -24);
    ctx.moveTo(10, -16);
    ctx.lineTo(20, -8);
  } else if (pose === "idle") {
    ctx.moveTo(-6, -12);
    ctx.lineTo(-8, 0);
    ctx.moveTo(8, -12);
    ctx.lineTo(10, 0);
  } else {
    const s = Math.sin(t * 16);
    ctx.moveTo(-6, -12);
    ctx.lineTo(-6 + s * 10, 0);
    ctx.moveTo(8, -12);
    ctx.lineTo(8 - s * 10, 0);
  }
  ctx.stroke();

  ctx.fillStyle = "#e06a1e";
  ctx.beginPath();
  if (pose === "climb") ctx.ellipse(1, -24, 13, 18, 0, 0, Math.PI * 2);
  else if (pose === "sit") ctx.ellipse(2, -20, 16, 14, -0.05, 0, Math.PI * 2);
  else ctx.ellipse(2, -24, 20, 13, pose === "jump" ? -0.45 : -0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f8d7b8";
  ctx.beginPath();
  if (pose === "climb") ctx.ellipse(5, -22, 6, 11, 0, 0, Math.PI * 2);
  else if (pose === "sit") ctx.ellipse(6, -18, 9, 8, 0, 0, Math.PI * 2);
  else ctx.ellipse(8, -22, 11, 7, pose === "jump" ? -0.4 : -0.15, 0, Math.PI * 2);
  ctx.fill();

  const hx = pose === "climb" ? 2 : pose === "sit" ? 14 : 20;
  const hy = pose === "climb" ? -46 : pose === "sit" ? -36 : pose === "jump" ? -40 : -36;
  ctx.fillStyle = "#e06a1e";
  ctx.beginPath();
  ctx.ellipse(hx, hy, 13, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 8);
  ctx.lineTo(hx - 5, hy - 22);
  ctx.lineTo(hx, hy - 8);
  ctx.moveTo(hx + 2, hy - 9);
  ctx.lineTo(hx + 7, hy - 22);
  ctx.lineTo(hx + 11, hy - 7);
  ctx.fill();
  ctx.fillStyle = "#f3b183";
  ctx.beginPath();
  ctx.ellipse(hx - 5, hy - 12, 2, 4, -0.2, 0, Math.PI * 2);
  ctx.ellipse(hx + 6, hy - 12, 2, 4, 0.2, 0, Math.PI * 2);
  ctx.fill();

  const blink = Math.sin(t * 0.8) > 0.97;
  if (blink) {
    ctx.strokeStyle = "#2a160d";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx + 4, hy - 1);
    ctx.lineTo(hx + 10, hy - 1);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#2a160d";
    ctx.beginPath();
    ctx.arc(hx + 7, hy - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(hx + 6.2, hy - 2, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#5a2d16";
  ctx.beginPath();
  ctx.arc(hx + 12, hy + 3, 1.8, 0, Math.PI * 2);
  ctx.fill();

  const chew = pose === "sit" ? (Math.sin(t * 9) + 1) / 2 : 0;
  ctx.fillStyle = "rgba(214, 96, 96, 0.35)";
  ctx.beginPath();
  ctx.ellipse(hx + 3, hy + 5, 3.2 + chew, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (pose === "sit") {
    ctx.strokeStyle = "#5a2d16";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(hx + 10, hy + 6, 2.1 + chew * 1.6, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.fillStyle = "#e08a4a";
    ctx.beginPath();
    ctx.ellipse(hx + 10, hy + 10 + chew * 2, 5, 3.4, 0.5, 0, Math.PI * 2);
    ctx.ellipse(hx + 3, hy + 11 + chew * 2, 5, 3.4, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHazelnut(x, y, scale, bite) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#d4a04a";
  ctx.beginPath();
  ctx.ellipse(0, 2, 11, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e8c16a";
  ctx.beginPath();
  ctx.ellipse(-3, 1, 6, 9, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6a3b22";
  ctx.beginPath();
  ctx.ellipse(0, -8, 10, 6, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8a5333";
  ctx.beginPath();
  ctx.arc(0, -10, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a6230";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(2, 4, 0, 14);
  ctx.stroke();
  if (bite > 0.04) {
    ctx.fillStyle = "#f6e7c3";
    ctx.beginPath();
    ctx.arc(7, 5, 10 * bite, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d4a04a";
    ctx.beginPath();
    ctx.arc(8, 6, 5 * bite, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMiniNut(x, y, filled, pop) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 + pop * 0.45, 1 + pop * 0.45);
  ctx.fillStyle = filled ? "#d4a04a" : "rgba(255,255,255,0.38)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 7, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = filled ? "#6b3e22" : "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(0, -5, 6, 3.2, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (!filled) {
    ctx.strokeStyle = "rgba(50, 80, 30, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function label(str, x, y, size, color, align = "left", weight = "700") {
  ctx.save();
  ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = "rgba(255,255,255,0.82)";
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function drawHint(str) {
  ctx.save();
  ctx.font = '600 18px "Segoe UI", sans-serif';
  const w = ctx.measureText(str).width + 36;
  const x = (VW - w) / 2;
  const y = VH - 56;
  ctx.fillStyle = "rgba(255,252,245,0.78)";
  roundRect(x, y, w, 36, 18);
  ctx.fill();
  ctx.fillStyle = "#2f4d22";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(str, VW / 2, y + 18);
  ctx.restore();
}

function squirrelPose() {
  if (state.mode === "dead") return "tumble";
  if (state.mode === "ending") {
    if (state.phase === "climb") return "climb";
    if (state.phase === "eat") return "sit";
    if (state.phase === "run") return "run";
    return squirrel.onGround ? "idle" : "jump";
  }
  if (!squirrel.onGround) return squirrel.vy < 80 ? "jump" : "jump";
  return "run";
}

function nearestTree() {
  let best = null;
  for (const tree of trees) {
    if (tree.x + tree.w < squirrel.x) continue;
    if (!best || tree.x < best.x) best = tree;
  }
  return best;
}

function drawHud() {
  label("Sincap Zıpla", 36, 46, 22, "#24501c", "left", "800");
  label(String(state.score), 36, 86, 40, "#1e3d16");
  label("/ 1000", 36 + String(state.score).length * 24 + 18, 86, 20, "#3e5c32", "left", "700");

  const filled = state.score / STEP;
  for (let i = 0; i < 10; i += 1) {
    const pop = i === filled - 1 ? state.pop : 0;
    drawMiniNut(48 + i * 30, 112, i < filled, pop);
  }

  for (const floater of floaters) {
    const a = 1 - floater.age / floater.life;
    ctx.globalAlpha = Math.max(0, a);
    label(floater.text, floater.x, floater.y, 22, "#2f7d32", "center");
    ctx.globalAlpha = 1;
  }

  if (state.mode === "play") {
    drawHint("Ağaç gelince ↑ ile üzerinden zıpla  ·  çarpınca başa sarılır");
    const tree = nearestTree();
    if (tree && squirrel.onGround) {
      const dx = tree.x - squirrel.x;
      if (dx > 48 && dx < 168) {
        const bob = Math.sin(state.time * 10) * 7;
        label("↑", squirrel.x, squirrel.y - 86 + bob, 32, "#2f6d22", "center");
      }
    }
  } else if (state.mode === "dead") {
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = "rgba(255,250,242,0.95)";
    roundRect(VW / 2 - 230, VH / 2 - 78, 460, 150, 26);
    ctx.fill();
    label("Başa sarılıyor", VW / 2, VH / 2 - 8, 36, "#8a3e12", "center");
    label("Ağacı geçemedin", VW / 2, VH / 2 + 32, 18, "#5c4630", "center", "600");
  } else if (state.phase === "eat") {
    const fade = Math.min(1, state.feastT / 0.6);
    ctx.globalAlpha = fade;
    ctx.fillStyle = "rgba(255,250,242,0.92)";
    roundRect(VW / 2 - 250, 24, 500, 78, 20);
    ctx.fill();
    label("Fındık zamanı", VW / 2, 56, 28, "#6a3b16", "center");
    label("1000 skor tamam — gövdede mola", VW / 2, 84, 16, "#5c4630", "center", "600");
    ctx.globalAlpha = 1;
    if (state.feastT > 1.4) {
      drawHint("Yeniden oynamak için ↑");
    }
  }
}

function drawButterfly() {
  const x = 180 + Math.sin(state.time * 0.6) * 70;
  const y = 150 + Math.sin(state.time * 1.3) * 16;
  const flap = Math.sin(state.time * 14);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#f4a3c2";
  ctx.beginPath();
  ctx.ellipse(-7, 0, 8, 4 + flap * 2, -0.4, 0, Math.PI * 2);
  ctx.ellipse(7, 0, 8, 4 + flap * 2, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5a3a2a";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, 4);
  ctx.stroke();
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const a = 1 - p.age / p.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot || 0);
    ctx.fillStyle = p.color;
    if (p.kind === "leaf") {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.s + 1.5, p.s * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function draw() {
  ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  if (state.shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }

  drawSky();
  drawHills();
  drawButterfly();
  drawFlowers();
  drawGround();
  for (const tree of trees) drawJumpTree(tree);
  if (state.mode === "ending") drawHomeTree();

  const lift = Math.min(1, (GROUND - squirrel.y) / 180);
  ctx.fillStyle = `rgba(30, 50, 20, ${0.2 * (1 - lift)})`;
  ctx.beginPath();
  ctx.ellipse(squirrel.x, GROUND + 3, 18 + lift * 6, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  drawSquirrel(squirrelPose());

  if (state.mode === "ending" && state.phase === "eat") {
    const chew = (Math.sin(state.time * 9) + 1) / 2;
    drawHazelnut(squirrel.x + 30, squirrel.y - 30 + chew * 2, 1.15, state.bite);
  }

  drawParticles();

  if (state.mode === "ending" && state.phase === "eat") {
    const shade = ctx.createRadialGradient(VW / 2, VH / 2, 160, VW / 2, VH / 2, 640);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(48, 36, 16, 0.28)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, VW, VH);
  }

  drawHud();
}

let last = 0;
function frame(now) {
  if (!last) last = now;
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

window.__game = {
  get mode() { return state.mode; },
  get phase() { return state.phase; },
  get score() { return state.score; },
  get feastT() { return state.feastT; },
  squirrel: () => ({ x: squirrel.x, y: squirrel.y, vy: squirrel.vy, onGround: squirrel.onGround }),
  trees: () => trees.map((tree) => ({ ...tree })),
  jump() { squirrel.jumpBuf = 0.13; },
};

window.addEventListener("resize", resize);
resize();
resetRun();
requestAnimationFrame(frame);
