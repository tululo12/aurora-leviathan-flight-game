// AURORA LEVIATHAN — Skywhale Rider
// You are the rider of a giant aurora-lit skywhale. Thread twelve golden
// dawn-rings over floating island villages, sing the storm-shards apart in
// the violet tempest, and carry the first light home before your hull-song
// fades. Every pixel is a canvas path: no images, no libraries.
//
// Controls: WASD / arrows / mouse steer · Shift surge · Space whale-song
// pulse (shatters shards) · P pause · M mute · Enter start / restart.
"use strict";

const W = 1280, H = 720;
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot") || "";
const SEED = parseInt(params.get("seed") || "7", 10) || 7;

// Deterministic RNG so screenshots and replays are stable.
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry(SEED * 7919 + 13);
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- state
const G = {
  mode: "cover",           // cover | play | victory | gameover
  t: 0, worldX: 0, shake: 0, flash: 0, paused: false, muted: false,
  score: 0, rings: 0, ringGoal: 12, hull: 100, song: 100,
  whale: { x: 470, y: 400, vx: 0, vy: 0, tilt: 0, flap: 0 },
  ringsList: [], shards: [], particles: [], floaters: [],
  storm: 0,                // 0 calm .. 1 full tempest (rings 7-9 zone)
  dawn: 0,                 // 0 night .. 1 victory dawn
  msg: "", msgT: 0, pulse: -1, combo: 0, best: 0,
};
const keys = {};
let mouse = null;

function buildCourse() {
  const r = mulberry(SEED * 104729 + 5);
  G.ringsList = [];
  for (let i = 0; i < G.ringGoal; i++) {
    G.ringsList.push({
      i, x: 1500 + i * 980 + r() * 220,
      y: 210 + r() * 300, r: 96 - Math.min(26, i * 2),
      taken: false, missed: false,
    });
  }
  G.shards = [];
  for (let i = 0; i < 46; i++) {
    const zone = i < 30 ? 6 : 0; // most shards guard the storm rings
    G.shards.push({
      x: 1500 + (zone + r() * 6) * 980 + r() * 700,
      y: 120 + r() * 460, s: 20 + r() * 30, rot: r() * TAU,
      spin: (r() - 0.5) * 1.6, dead: false,
    });
  }
}
buildCourse();

function resetRun() {
  G.mode = "play"; G.t = 0; G.worldX = 0; G.score = 0; G.rings = 0;
  G.hull = 100; G.song = 100; G.storm = 0; G.dawn = 0; G.combo = 0;
  G.whale = { x: 470, y: 400, vx: 0, vy: 0, tilt: 0, flap: 0 };
  G.particles = []; G.floaters = []; G.pulse = -1;
  buildCourse();
  say("THREAD THE TWELVE DAWN-RINGS!", 2.6);
}
function say(text, secs) { G.msg = text; G.msgT = secs; }
function floater(x, y, text, color) {
  G.floaters.push({ x, y, text, color: color || "#ffd94d", t: 0 });
}
function burst(x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, s = (0.3 + rng()) * (speed || 220);
    G.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
      t: 0, life: 0.7 + rng() * 0.9, r: 2 + rng() * 5, color,
    });
  }
}

// ---------------------------------------------------------------- audio
let AC = null;
function tone(freq, dur, type, gain, slide) {
  if (G.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, AC.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio is decoration */ }
}
const sfx = {
  ring: (n) => { tone(660 + n * 55, 0.35, "sine", 0.1); tone(990 + n * 55, 0.5, "triangle", 0.06); },
  song: () => tone(196, 0.9, "sine", 0.14, 392),
  hurt: () => tone(140, 0.3, "sawtooth", 0.07, 70),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.6, "triangle", 0.1), i * 160)),
};

// ---------------------------------------------------------------- input
addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key === "Enter") {
    if (G.mode === "cover" || G.mode === "victory" || G.mode === "gameover") resetRun();
  }
  if (e.key.toLowerCase() === "p") G.paused = !G.paused;
  if (e.key.toLowerCase() === "m") G.muted = !G.muted;
  if (e.key === " ") singPulse();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener("pointermove", (e) => {
  const b = cv.getBoundingClientRect();
  mouse = { x: (e.clientX - b.left) / b.width * W, y: (e.clientY - b.top) / b.height * H };
});
cv.addEventListener("pointerdown", () => {
  if (G.mode === "cover" || G.mode === "victory" || G.mode === "gameover") resetRun();
  else singPulse();
});

function singPulse() {
  if (G.mode !== "play" || G.song < 30 || G.pulse >= 0) return;
  G.song -= 30; G.pulse = 0; sfx.song();
}

// ---------------------------------------------------------------- update
function nextRing() { return G.ringsList.find((r) => !r.taken && !r.missed); }

function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  G.shake = Math.max(0, G.shake - dt * 26);
  G.flash = Math.max(0, G.flash - dt * 2.2);
  for (const p of G.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.vx *= 0.985;
  }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const f of G.floaters) { f.t += dt; f.y -= 46 * dt; }
  G.floaters = G.floaters.filter((f) => f.t < 1.5);
  if (G.mode !== "play") {
    G.whale.flap += dt * 2.2;
    G.whale.y = 400 + Math.sin(G.t * 0.9) * 16;
    G.whale.tilt = Math.sin(G.t * 0.9 + 0.6) * 0.045;
    if (G.mode === "victory") G.dawn = Math.min(1, G.dawn + dt * 0.35);
    return;
  }

  const w = G.whale;
  const boost = keys["shift"] ? 1.55 : 1;
  const speed = 330 * boost;
  G.worldX += speed * dt;
  G.score += Math.round(speed * dt * 0.06);
  G.song = Math.min(100, G.song + dt * 7);

  // Steering: keys push, mouse attracts, the whale always porpoises gently.
  let ax = 0, ay = Math.sin(G.t * 2.1) * 60;
  if (keys["a"] || keys["arrowleft"]) ax -= 1500;
  if (keys["d"] || keys["arrowright"]) ax += 1500;
  if (keys["w"] || keys["arrowup"]) ay -= 1750;
  if (keys["s"] || keys["arrowdown"]) ay += 1750;
  if (mouse && !ax && Math.abs(keys["w"] ? 1 : 0) === 0) {
    ay += clamp((mouse.y - w.y) * 7, -1500, 1500);
    ax += clamp((mouse.x - w.x) * 4, -900, 900);
  }
  w.vx = clamp(w.vx + ax * dt, -360, 360) * 0.92;
  w.vy = clamp(w.vy + ay * dt, -430, 430) * 0.94;
  w.x = clamp(w.x + w.vx * dt, 300, 760);
  w.y = clamp(w.y + w.vy * dt, 130, 590);
  w.tilt = lerp(w.tilt, clamp(w.vy * 0.00055, -0.24, 0.24), 0.08);
  w.flap += dt * (boost > 1 ? 5.2 : 3.4);

  // Storm zone wraps rings 7..9; dawn breaks after the last ring.
  const nr = nextRing();
  const inStorm = nr && nr.i >= 6 && nr.i <= 8;
  G.storm = clamp(G.storm + (inStorm ? dt * 0.5 : -dt * 0.4), 0, 1);
  if (G.storm > 0.55 && rng() < dt * 0.7) { G.flash = 0.75; tone(90, 0.4, "sawtooth", 0.03, 45); }

  // Whale-song pulse expands and shatters shards it touches.
  if (G.pulse >= 0) {
    G.pulse += dt * 620;
    for (const s of G.shards) {
      if (s.dead) continue;
      const sx = s.x - G.worldX, d = Math.hypot(sx - w.x, s.y - w.y);
      if (Math.abs(d - G.pulse) < 46) {
        s.dead = true; G.score += 150;
        burst(sx, s.y, 16, "#ff5d8f", 260);
        floater(sx, s.y - 30, "+150 SHATTERED", "#ff9ec4");
      }
    }
    if (G.pulse > 560) G.pulse = -1;
  }

  // Rings: collect by threading the hoop, miss by sailing past it.
  for (const r of G.ringsList) {
    if (r.taken || r.missed) continue;
    const rx = r.x - G.worldX;
    if (Math.abs(rx - (w.x + 250)) < 34 && Math.abs(r.y - w.y) < r.r * 0.82) {
      r.taken = true; G.rings++; G.combo++;
      const pts = 500 + G.combo * 100;
      G.score += pts; G.hull = Math.min(100, G.hull + 6);
      burst(rx, r.y, 42, "#ffd94d", 330);
      burst(rx, r.y, 18, "#7dffcb", 210);
      floater(rx, r.y - r.r - 16, "+" + pts + "  RING " + G.rings + "/12", "#ffd94d");
      sfx.ring(G.rings);
      if (G.rings === 6) say("VIOLET TEMPEST — SING! [SPACE]", 3);
      if (G.rings >= G.ringGoal) {
        G.mode = "victory"; G.best = Math.max(G.best, G.score);
        G.score += Math.round(G.hull) * 20; sfx.win();
        burst(w.x + 260, w.y - 80, 90, "#ffd94d", 420);
      }
    } else if (rx < w.x - 330) {
      r.missed = true; G.combo = 0; G.hull -= 8;
      floater(240, 150, "RING MISSED — HULL-SONG FADES", "#ff8fa3");
      say("A RING SLIPS BEHIND YOU…", 2);
    }
  }

  // Shard collisions bite the hull.
  for (const s of G.shards) {
    if (s.dead) continue;
    const sx = s.x - G.worldX;
    if (sx < -80 || sx > W + 80) continue;
    s.rot += s.spin * dt;
    if (Math.hypot(sx - (w.x + 90), s.y - w.y) < s.s + 62) {
      s.dead = true; G.hull -= 13; G.shake = 13; G.combo = 0;
      burst(sx, s.y, 24, "#ff5d8f", 300);
      floater(sx, s.y - 44, "HULL -13", "#ff8fa3");
      sfx.hurt();
    }
  }
  if (G.hull <= 0) {
    G.hull = 0; G.mode = "gameover"; G.best = Math.max(G.best, G.score);
    burst(w.x + 120, w.y, 70, "#9ad1ff", 360);
  }
}

// ---------------------------------------------------------------- scenery
function skyGradient() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const d = G.dawn, s = G.storm;
  // Night teal -> storm violet -> victory gold, always saturated.
  const top = s > 0.4 ? "#1b0f3d" : (d > 0.4 ? "#274b8f" : "#062a4a");
  const mid = s > 0.4 ? "#3d1663" : (d > 0.4 ? "#c94f2e" : "#0b5e6b");
  const low = s > 0.4 ? "#5b1a5e" : (d > 0.4 ? "#ffb03a" : "#12a594");
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, low);
  return g;
}

const stars = [];
{ const r = mulberry(SEED * 31 + 7);
  for (let i = 0; i < 190; i++) stars.push({ x: r() * W, y: r() * 430, r: 0.8 + r() * 2.1, tw: r() * TAU }); }
const islands = [];
{ const r = mulberry(SEED * 57 + 3);
  for (let i = 0; i < 14; i++) islands.push({
    x: i * 620 + r() * 260, y: 300 + r() * 250, s: 0.55 + r() * 0.95,
    houses: 3 + Math.floor(r() * 5), hue: r(),
  }); }
const birds = [];
{ const r = mulberry(SEED * 91 + 1);
  for (let i = 0; i < 26; i++) birds.push({ x: r() * 1600, y: 90 + r() * 260, s: 0.6 + r(), ph: r() * TAU }); }

function drawSky() {
  ctx.fillStyle = skyGradient();
  ctx.fillRect(0, 0, W, H);

  // Stars fade as dawn breaks.
  ctx.save();
  ctx.globalAlpha = (1 - G.dawn * 0.85) * (1 - G.storm * 0.55);
  for (const st of stars) {
    const tw = 0.55 + 0.45 * Math.sin(G.t * 2 + st.tw);
    ctx.fillStyle = "rgba(255,255,240," + (0.85 * tw).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // The great moon / rising sun: one huge readable disc.
  const mx = 1052, my = lerp(150, 470, G.dawn), mr = lerp(86, 128, G.dawn);
  const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.1);
  halo.addColorStop(0, G.dawn > 0.4 ? "rgba(255,190,70,0.55)" : "rgba(190,240,255,0.42)");
  halo.addColorStop(1, "rgba(255,190,70,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(mx, my, mr * 3.1, 0, TAU); ctx.fill();
  ctx.fillStyle = G.dawn > 0.4 ? "#ffd94d" : "#f4fbff";
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
  if (G.dawn <= 0.4) { // moon craters + terminator shade
    ctx.fillStyle = "rgba(150,190,220,0.5)";
    for (const [cx, cy, cr] of [[-26, -18, 15], [30, 22, 11], [8, -42, 8], [-44, 30, 9]]) {
      ctx.beginPath(); ctx.arc(mx + cx, my + cy, cr, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = "rgba(6,42,74,0.28)";
    ctx.beginPath(); ctx.arc(mx - mr * 0.42, my - 8, mr * 0.92, 0, TAU); ctx.fill();
  }

  drawAurora();
}

function drawAurora() {
  if (G.dawn > 0.75) return;
  const bands = [
    { y: 58, amp: 44, col: "rgba(64,255,170,", w: 74, ph: 0 },
    { y: 116, amp: 58, col: "rgba(64,220,255,", w: 58, ph: 1.7 },
    { y: 168, amp: 40, col: "rgba(255,93,200,", w: 42, ph: 3.4 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const fade = (1 - G.dawn) * (1 - G.storm * 0.45);
  for (const b of bands) {
    for (let layer = 3; layer >= 1; layer--) {
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 32) {
        const y = b.y + Math.sin(x * 0.0042 + G.t * 0.55 + b.ph) * b.amp
                + Math.sin(x * 0.011 - G.t * 0.8 + b.ph) * 16;
        if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = W + 40; x >= -40; x -= 32) {
        const y = b.y + b.w * layer * 0.42
                + Math.sin(x * 0.0042 + G.t * 0.55 + b.ph) * b.amp
                + Math.sin(x * 0.011 - G.t * 0.8 + b.ph) * 16;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = b.col + (0.10 * fade).toFixed(3) + ")";
      ctx.fill();
    }
    // Bright curtain rays hanging from the band.
    ctx.strokeStyle = b.col + (0.20 * fade).toFixed(3) + ")";
    ctx.lineWidth = 3;
    for (let x = 30; x < W; x += 54) {
      const y = b.y + Math.sin(x * 0.0042 + G.t * 0.55 + b.ph) * b.amp;
      ctx.beginPath(); ctx.moveTo(x, y + 6);
      ctx.lineTo(x + Math.sin(G.t + x) * 7, y + b.w + 26); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawIsland(isl, par) {
  const span = 14 * 620;
  let x = ((isl.x - G.worldX * par) % span + span) % span - 320;
  const y = isl.y + Math.sin(G.t * 0.5 + isl.x) * 7, s = isl.s;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // Rocky keel tapering to a glowing crystal point.
  const rock = ctx.createLinearGradient(0, 0, 0, 190);
  rock.addColorStop(0, "#5a3d7a"); rock.addColorStop(1, "#241239");
  ctx.fillStyle = rock;
  ctx.beginPath();
  ctx.moveTo(-150, 0); ctx.quadraticCurveTo(-70, 96, -14, 168);
  ctx.quadraticCurveTo(0, 186, 14, 168);
  ctx.quadraticCurveTo(76, 92, 150, 0);
  ctx.quadraticCurveTo(0, 30, -150, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(10,6,28,0.85)"; ctx.lineWidth = 5; ctx.stroke();
  // Crystal heart.
  ctx.fillStyle = "#57f7ff";
  ctx.shadowColor = "#57f7ff"; ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.moveTo(0, 128); ctx.lineTo(15, 158); ctx.lineTo(0, 196); ctx.lineTo(-15, 158);
  ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  // Grassy crown.
  ctx.fillStyle = G.dawn > 0.4 ? "#2fae5f" : "#12805f";
  ctx.beginPath(); ctx.ellipse(0, -2, 152, 30, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = G.dawn > 0.4 ? "#46c873" : "#17a374";
  ctx.beginPath(); ctx.ellipse(-18, -10, 118, 22, 0, 0, TAU); ctx.fill();
  // Village: chunky houses with lit windows and saturated roofs.
  const r = mulberry(Math.floor(isl.x));
  const roofs = ["#e83e5a", "#ff8a2a", "#7a3ff2", "#ffb03a", "#e83e9a"];
  for (let i = 0; i < isl.houses; i++) {
    const hx = -104 + i * (208 / Math.max(1, isl.houses - 1)) + (r() - 0.5) * 16;
    const hw = 30 + r() * 18, hh = 30 + r() * 34, hy = -16 - hh * 0.32;
    ctx.fillStyle = "#f6e3c2";
    ctx.fillRect(hx - hw / 2, hy, hw, hh);
    ctx.strokeStyle = "rgba(40,18,60,0.8)"; ctx.lineWidth = 3;
    ctx.strokeRect(hx - hw / 2, hy, hw, hh);
    ctx.fillStyle = roofs[Math.floor(r() * roofs.length)];
    ctx.beginPath();
    ctx.moveTo(hx - hw / 2 - 7, hy + 2); ctx.lineTo(hx, hy - 22 - r() * 8);
    ctx.lineTo(hx + hw / 2 + 7, hy + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffd94d";
    ctx.shadowColor = "#ffb03a"; ctx.shadowBlur = 12;
    ctx.fillRect(hx - 6, hy + hh * 0.34, 12, 14);
    ctx.shadowBlur = 0;
  }
  // Lantern tree.
  ctx.strokeStyle = "#3a2150"; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(118, -12);
  ctx.quadraticCurveTo(128, -58, 112, -88); ctx.stroke();
  ctx.fillStyle = G.dawn > 0.4 ? "#ff9ec4" : "#ff5da2";
  for (const [lx, ly, lr] of [[112, -98, 30], [86, -80, 21], [138, -78, 22]]) {
    ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = "#ffe9a8";
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(88 + r() * 52, -112 + r() * 46, 3.4, 0, TAU); ctx.fill();
  }
  // Waterfall spilling off the edge into cloud.
  ctx.fillStyle = "rgba(140,235,255,0.55)";
  ctx.fillRect(-146, 6, 13, 118 + Math.sin(G.t * 3 + isl.x) * 8);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillRect(-142, 6, 4, 118);
  ctx.restore();
}

function drawSeaAndClouds() {
  // Cloud sea at the bottom: layered saturated puffs, never a white wash.
  const rows = [
    { y: 648, par: 0.35, col: G.storm > 0.4 ? "#2c1450" : "#0d4a63", r: 92 },
    { y: 692, par: 0.6, col: G.storm > 0.4 ? "#3d1a66" : "#0f637c", r: 108 },
    { y: 736, par: 0.95, col: G.dawn > 0.4 ? "#7a3b63" : "#083a52", r: 124 },
  ];
  for (const row of rows) {
    ctx.fillStyle = row.col;
    const off = (G.worldX * row.par) % 210;
    for (let x = -240; x < W + 240; x += 150) {
      const cx = x - off + Math.sin(x * 0.7) * 22;
      ctx.beginPath();
      ctx.ellipse(cx, row.y + Math.sin(G.t * 0.7 + x) * 5, row.r, row.r * 0.42, 0, 0, TAU);
      ctx.fill();
    }
  }
  // Glitter path under the moon/sun.
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const r = mulberry(99);
  for (let i = 0; i < 70; i++) {
    const gx = 1052 + (r() - 0.5) * (90 + r() * 260);
    const gy = 600 + r() * 112;
    ctx.fillStyle = G.dawn > 0.4 ? "rgba(255,205,80,0.5)" : "rgba(170,240,255,0.42)";
    ctx.fillRect(gx, gy, 14 + r() * 30, 3);
  }
  ctx.restore();
}

function drawBirds() {
  ctx.strokeStyle = "rgba(8,20,38,0.9)";
  ctx.lineCap = "round";
  for (const b of birds) {
    const span = 1700;
    const x = ((b.x - G.worldX * 0.45 - G.t * 26 * b.s) % span + span) % span - 120;
    const y = b.y + Math.sin(G.t * 1.4 + b.ph) * 12;
    const flap = Math.sin(G.t * 7 + b.ph) * 8 * b.s;
    ctx.lineWidth = 3.4 * b.s;
    ctx.beginPath();
    ctx.moveTo(x - 15 * b.s, y - flap);
    ctx.quadraticCurveTo(x - 5 * b.s, y + 3, x, y);
    ctx.quadraticCurveTo(x + 5 * b.s, y + 3, x + 15 * b.s, y - flap);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- the whale
// One giant actor, diagonal across the frame: deep teal back with aurora
// runes, glowing cream belly, huge eye, flukes and fins mid-stroke, and the
// rider with a red scarf and lantern standing in the saddle.
function drawWhale() {
  const w = G.whale;
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.rotate(w.tilt);
  const flap = Math.sin(w.flap);
  const outline = "#07263d";

  // Aurora wake streaming from the tail.
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i++) {
    const cols = ["rgba(64,255,170,", "rgba(64,220,255,", "rgba(255,93,200,"];
    ctx.beginPath();
    ctx.moveTo(-330, 6 + i * 16);
    for (let x = -330; x >= -760; x -= 40) {
      ctx.lineTo(x, 6 + i * 16 + Math.sin(x * 0.02 + G.t * 4 + i * 1.6) * (10 + (-x - 330) * 0.05));
    }
    ctx.strokeStyle = cols[i] + "0.34)";
    ctx.lineWidth = 15 - i * 3.4; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();

  // Far fin (behind body).
  ctx.fillStyle = "#0a5e7d";
  ctx.beginPath();
  ctx.moveTo(40, 58);
  ctx.quadraticCurveTo(-30, 150 + flap * 34, -138, 168 + flap * 44);
  ctx.quadraticCurveTo(-60, 92, -16, 44);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = outline; ctx.lineWidth = 6; ctx.stroke();

  // Tail flukes.
  ctx.fillStyle = "#0d7ea3";
  ctx.beginPath();
  ctx.moveTo(-292, -6);
  ctx.quadraticCurveTo(-392, -96 - flap * 30, -478, -118 - flap * 40);
  ctx.quadraticCurveTo(-428, -34 - flap * 18, -404, 4);
  ctx.quadraticCurveTo(-432, 52 + flap * 16, -470, 116 + flap * 38);
  ctx.quadraticCurveTo(-382, 88 + flap * 26, -292, 34);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "rgba(125,255,203,0.8)"; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-404, 4); ctx.quadraticCurveTo(-438, -52 - flap * 22, -466, -104 - flap * 36);
  ctx.moveTo(-404, 4); ctx.quadraticCurveTo(-430, 58 + flap * 18, -458, 104 + flap * 34);
  ctx.stroke();

  // Body: one huge teardrop, head to the right.
  const body = ctx.createLinearGradient(0, -150, 0, 140);
  body.addColorStop(0, "#17b6c9");
  body.addColorStop(0.42, "#0d7ea3");
  body.addColorStop(0.72, "#0a5e7d");
  body.addColorStop(1, "#083f63");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(348, 6);                                        // nose
  ctx.quadraticCurveTo(336, -84, 226, -122);                 // brow
  ctx.quadraticCurveTo(60, -166, -150, -108);                // back
  ctx.quadraticCurveTo(-300, -62, -330, -8);                 // to tail stock
  ctx.quadraticCurveTo(-300, 52, -160, 96);                  // underside rear
  ctx.quadraticCurveTo(40, 148, 220, 108);                   // belly
  ctx.quadraticCurveTo(330, 76, 348, 6);                     // chin to nose
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = outline; ctx.lineWidth = 8; ctx.stroke();

  // Glowing cream belly with throat grooves.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(344, 16);
  ctx.quadraticCurveTo(320, 82, 214, 110);
  ctx.quadraticCurveTo(30, 150, -158, 98);
  ctx.quadraticCurveTo(-240, 66, -286, 26);
  ctx.quadraticCurveTo(-120, 66, 60, 62);
  ctx.quadraticCurveTo(240, 58, 344, 16);
  ctx.closePath(); ctx.clip();
  const belly = ctx.createLinearGradient(0, 20, 0, 150);
  belly.addColorStop(0, "#fff3cf"); belly.addColorStop(1, "#ffc46b");
  ctx.fillStyle = belly; ctx.fillRect(-340, 0, 700, 170);
  ctx.strokeStyle = "rgba(190,120,40,0.55)"; ctx.lineWidth = 4;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(-250 + i * 78, 44);
    ctx.quadraticCurveTo(-216 + i * 78, 104, -196 + i * 78, 138);
    ctx.stroke();
  }
  ctx.restore();

  // Aurora runes glowing along the back.
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const runeCols = ["#40ffaa", "#40dcff", "#ff5dc8", "#ffd94d"];
  for (let i = 0; i < 9; i++) {
    const rx = -238 + i * 56, ry = -96 + Math.sin(i * 0.9) * 20 + i * i * 0.55;
    ctx.fillStyle = runeCols[i % 4];
    ctx.shadowColor = runeCols[i % 4]; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(rx, ry, 7.5 - Math.abs(i - 4) * 0.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // Dorsal finlets.
  ctx.fillStyle = "#0a5e7d"; ctx.strokeStyle = outline; ctx.lineWidth = 5;
  for (const [fx, fy, fs] of [[-196, -104, 1], [-96, -132, 1.25], [16, -146, 1.1]]) {
    ctx.beginPath();
    ctx.moveTo(fx - 30 * fs, fy + 12);
    ctx.quadraticCurveTo(fx + 4 * fs, fy - 52 * fs, fx + 40 * fs, fy - 30 * fs);
    ctx.quadraticCurveTo(fx + 26 * fs, fy + 4, fx + 34 * fs, fy + 16);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // The great eye: big, kind, readable at thumbnail size.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.ellipse(252, -34, 34, 38, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = outline; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = "#123a6e";
  ctx.beginPath(); ctx.arc(260, -32, 19, 0, TAU); ctx.fill();
  ctx.fillStyle = "#06182e";
  ctx.beginPath(); ctx.arc(262, -32, 10.5, 0, TAU); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(268, -40, 5.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(254, -22, 3, 0, TAU); ctx.fill();
  // Brow ridge + cheek blush + smiling mouth line.
  ctx.strokeStyle = outline; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(214, -76); ctx.quadraticCurveTo(254, -92, 292, -70); ctx.stroke();
  ctx.fillStyle = "rgba(255,110,160,0.55)";
  ctx.beginPath(); ctx.ellipse(206, 22, 26, 15, -0.2, 0, TAU); ctx.fill();
  ctx.strokeStyle = outline; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(344, 22); ctx.quadraticCurveTo(292, 52, 226, 46); ctx.stroke();
  // Blowhole star-sparkle spray.
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 16; i++) {
    const ph = (G.t * 0.9 + i / 16) % 1;
    const sx = 196 + Math.sin(i * 2.4) * 46 * ph, sy = -128 - ph * 96;
    ctx.fillStyle = "rgba(160,255,230," + (0.85 * (1 - ph)).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(sx, sy, 3.6 * (1 - ph) + 1, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // Near fin sweeping in front of the belly.
  ctx.fillStyle = "#12a5c4";
  ctx.beginPath();
  ctx.moveTo(96, 66);
  ctx.quadraticCurveTo(6, 178 - flap * 30, -128, 196 - flap * 40);
  ctx.quadraticCurveTo(-34, 108, 34, 48);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = outline; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = "rgba(125,255,203,0.85)"; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(70, 76); ctx.quadraticCurveTo(-6, 160 - flap * 26, -104, 182 - flap * 36);
  ctx.stroke();

  drawRider(flap);
  ctx.restore();
}

function drawRider(flap) {
  // Saddle platform with lanterns on the whale's back.
  ctx.save(); ctx.translate(38, -148);
  ctx.fillStyle = "#7a2e4d";
  ctx.beginPath();
  ctx.moveTo(-96, 16); ctx.quadraticCurveTo(0, 40, 104, 12);
  ctx.lineTo(92, 34); ctx.quadraticCurveTo(0, 58, -84, 36);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#2a0f22"; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = "#ffd94d";
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-78 + i * 32, 30, 4.5, 0, TAU); ctx.fill(); }
  // Lantern poles fore and aft.
  for (const px of [-88, 96]) {
    ctx.strokeStyle = "#3a2150"; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(px, 14); ctx.lineTo(px + (px < 0 ? -8 : 8), -64); ctx.stroke();
    const lx = px + (px < 0 ? -8 : 8), ly = -76 + Math.sin(G.t * 3 + px) * 3;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 52);
    glow.addColorStop(0, "rgba(255,205,80,0.85)"); glow.addColorStop(1, "rgba(255,205,80,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 52, 0, TAU); ctx.fill();
    ctx.fillStyle = "#ffb03a";
    ctx.beginPath(); ctx.ellipse(lx, ly, 13, 17, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#7a3b12"; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath(); ctx.ellipse(lx, ly, 6, 9, 0, 0, TAU); ctx.fill();
  }
  // The rider: teal coat, red scarf streaming, lantern staff raised.
  const bob = Math.sin(G.t * 3.4) * 3;
  ctx.translate(6, bob);
  ctx.strokeStyle = "#12263f"; ctx.lineWidth = 11; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(-14, 8); ctx.stroke();   // legs
  ctx.beginPath(); ctx.moveTo(2, -38); ctx.lineTo(20, 6); ctx.stroke();
  ctx.fillStyle = "#0f7d8c";                                                 // coat
  ctx.beginPath();
  ctx.moveTo(-17, -96); ctx.quadraticCurveTo(0, -106, 17, -96);
  ctx.lineTo(23, -30); ctx.quadraticCurveTo(0, -20, -23, -30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#07263d"; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.fillStyle = "#ffd94d"; ctx.fillRect(-17, -52, 34, 8);                  // belt
  ctx.strokeStyle = "#0f7d8c"; ctx.lineWidth = 12;                           // arms
  ctx.beginPath(); ctx.moveTo(12, -88); ctx.quadraticCurveTo(38, -104, 52, -128); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12, -88); ctx.quadraticCurveTo(-30, -70, -34, -48); ctx.stroke();
  ctx.strokeStyle = "#3a2150"; ctx.lineWidth = 6;                            // staff
  ctx.beginPath(); ctx.moveTo(46, -96); ctx.lineTo(62, -168); ctx.stroke();
  const sglow = ctx.createRadialGradient(64, -178, 2, 64, -178, 58);
  sglow.addColorStop(0, "rgba(255,220,110,0.95)"); sglow.addColorStop(1, "rgba(255,220,110,0)");
  ctx.fillStyle = sglow;
  ctx.beginPath(); ctx.arc(64, -178, 58, 0, TAU); ctx.fill();
  ctx.fillStyle = "#ffb03a";
  ctx.beginPath(); ctx.ellipse(64, -178, 14, 18, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#7a3b12"; ctx.lineWidth = 3.4; ctx.stroke();
  // Head, hair, hat.
  ctx.fillStyle = "#f2b98a";
  ctx.beginPath(); ctx.arc(0, -118, 17, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#07263d"; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#4a2438";
  ctx.beginPath(); ctx.arc(-4, -126, 16, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillStyle = "#e83e5a";
  ctx.beginPath(); ctx.ellipse(0, -132, 27, 7, -0.08, 0, TAU); ctx.fill();   // hat brim
  ctx.beginPath(); ctx.arc(0, -134, 15, Math.PI, TAU); ctx.fill();          // hat crown
  ctx.fillStyle = "#12263f";
  ctx.beginPath(); ctx.arc(7, -117, 2.6, 0, TAU); ctx.fill();               // eye
  // Red scarf streaming behind in the wind.
  ctx.fillStyle = "#e83e5a";
  ctx.beginPath();
  ctx.moveTo(-8, -104);
  const sw = Math.sin(G.t * 6) * 10;
  ctx.quadraticCurveTo(-58, -112 + sw, -118, -92 + sw * 1.6);
  ctx.quadraticCurveTo(-64, -82 + sw, -14, -88);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#7a1230"; ctx.lineWidth = 3.6; ctx.stroke();
  ctx.fillStyle = "#ffd94d";
  ctx.beginPath(); ctx.arc(-14, -96, 6, 0, TAU); ctx.fill();                 // scarf clasp
  ctx.restore();
}

// ---------------------------------------------------------------- course
function drawRing(r, isNext) {
  const x = r.x - G.worldX, y = r.y + Math.sin(G.t * 1.6 + r.i) * 8;
  if (x < -220 || x > W + 220) return;
  const pulse = isNext ? 1 + Math.sin(G.t * 5) * 0.045 : 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(pulse, pulse);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(0, 0, r.r * 0.5, 0, 0, r.r * 1.75);
  glow.addColorStop(0, "rgba(255,205,80,0.5)"); glow.addColorStop(1, "rgba(255,205,80,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r.r * 1.75, 0, TAU); ctx.fill();
  ctx.restore();
  // Thick golden torus with a dark rim so it reads at any size.
  ctx.strokeStyle = "#7a4a08"; ctx.lineWidth = 30;
  ctx.beginPath(); ctx.arc(0, 0, r.r, 0, TAU); ctx.stroke();
  const gold = ctx.createLinearGradient(-r.r, -r.r, r.r, r.r);
  gold.addColorStop(0, "#ffe98a"); gold.addColorStop(0.5, "#ffb03a"); gold.addColorStop(1, "#ff8a2a");
  ctx.strokeStyle = gold; ctx.lineWidth = 21;
  ctx.beginPath(); ctx.arc(0, 0, r.r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,230,0.9)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, r.r - 6, Math.PI * 1.05, Math.PI * 1.62); ctx.stroke();
  // Orbiting sparkles + number badge.
  for (let i = 0; i < 8; i++) {
    const a = G.t * 1.8 + i * TAU / 8;
    ctx.fillStyle = i % 2 ? "#7dffcb" : "#ffd94d";
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (r.r + 24), Math.sin(a) * (r.r + 24), 5, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = "#123a6e";
  ctx.beginPath(); ctx.arc(0, -r.r - 4, 21, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 24px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(r.i + 1), 0, -r.r - 3);
  if (isNext) {
    ctx.fillStyle = "#ffd94d";
    const bob = Math.sin(G.t * 5) * 7;
    ctx.beginPath();
    ctx.moveTo(-20, -r.r - 66 + bob); ctx.lineTo(20, -r.r - 66 + bob);
    ctx.lineTo(0, -r.r - 38 + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#7a4a08"; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.restore();
}

function drawShard(s) {
  const x = s.x - G.worldX;
  if (x < -90 || x > W + 90 || s.dead) return;
  ctx.save(); ctx.translate(x, s.y + Math.sin(G.t * 2 + s.x) * 9); ctx.rotate(s.rot);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s.s * 2.4);
  glow.addColorStop(0, "rgba(255,60,120,0.5)"); glow.addColorStop(1, "rgba(255,60,120,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, s.s * 2.4, 0, TAU); ctx.fill();
  ctx.restore();
  const cry = ctx.createLinearGradient(0, -s.s * 1.5, 0, s.s * 1.5);
  cry.addColorStop(0, "#ff8fb8"); cry.addColorStop(0.5, "#e83e7a"); cry.addColorStop(1, "#8f1046");
  ctx.fillStyle = cry;
  ctx.beginPath();
  ctx.moveTo(0, -s.s * 1.55); ctx.lineTo(s.s * 0.72, -s.s * 0.2);
  ctx.lineTo(s.s * 0.4, s.s * 1.2); ctx.lineTo(-s.s * 0.34, s.s * 1.45);
  ctx.lineTo(-s.s * 0.78, -s.s * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#3d0620"; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.strokeStyle = "rgba(255,230,245,0.85)"; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(0, -s.s * 1.4); ctx.lineTo(-s.s * 0.2, s.s * 0.9); ctx.stroke();
  ctx.restore();
}

function drawStormFx() {
  if (G.storm < 0.05) return;
  // Dark storm clouds rolling over the top.
  ctx.fillStyle = "rgba(24,10,48," + (0.82 * G.storm).toFixed(3) + ")";
  const off = (G.worldX * 1.15) % 260;
  for (let x = -260; x < W + 260; x += 170) {
    ctx.beginPath();
    ctx.ellipse(x - off, 26 + Math.sin(x * 0.9 + G.t) * 12, 150, 62, 0, 0, TAU);
    ctx.fill();
  }
  // Slashing rain.
  ctx.strokeStyle = "rgba(170,220,255," + (0.5 * G.storm).toFixed(3) + ")";
  ctx.lineWidth = 2.6; ctx.lineCap = "round";
  ctx.beginPath();
  const r = mulberry(4242);
  for (let i = 0; i < 130; i++) {
    const x = ((r() * W + G.t * -520) % W + W) % W;
    const y = ((r() * H + G.t * 780) % H + H) % H;
    ctx.moveTo(x, y); ctx.lineTo(x - 13, y + 30);
  }
  ctx.stroke();
  // Forked lightning, thick enough to read small.
  if (G.flash > 0.12) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(255,240,170," + Math.min(1, G.flash + 0.25).toFixed(3) + ")";
    ctx.lineWidth = 9; ctx.lineJoin = "round";
    const bx = 740 + Math.sin(Math.floor(G.t * 3)) * 150;
    ctx.beginPath();
    ctx.moveTo(bx, 30); ctx.lineTo(bx - 52, 170); ctx.lineTo(bx + 14, 178);
    ctx.lineTo(bx - 78, 360); ctx.lineTo(bx - 6, 330); ctx.lineTo(bx - 40, 470);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bx - 52, 170); ctx.lineTo(bx - 150, 262);
    ctx.moveTo(bx - 78, 360); ctx.lineTo(bx + 30, 428);
    ctx.stroke();
    ctx.restore();
  }
  if (G.flash > 0) {
    ctx.fillStyle = "rgba(240,235,255," + (G.flash * 0.34).toFixed(3) + ")";
    ctx.fillRect(0, 0, W, H);
  }
}

// ---------------------------------------------------------------- HUD + text
function panel(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r || 16);
  ctx.fillStyle = "rgba(6,26,46,0.78)"; ctx.fill();
  ctx.strokeStyle = "rgba(125,255,203,0.75)"; ctx.lineWidth = 3; ctx.stroke();
}
function bigText(text, x, y, size, fill, stroke, align) {
  ctx.font = "900 " + size + "px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = stroke || "#07263d"; ctx.lineWidth = Math.max(5, size / 7);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

function drawHud() {
  if (G.mode === "cover" || G.mode === "victory") return;
  panel(22, 18, 1236, 84, 20);
  // Ring pips.
  bigText("RINGS", 96, 44, 25, "#7dffcb", "#07263d", "center");
  for (let i = 0; i < G.ringGoal; i++) {
    const px = 52 + i * 34, py = 78;
    ctx.beginPath(); ctx.arc(px, py, 12, 0, TAU);
    if (i < G.rings) { ctx.fillStyle = "#ffd94d"; ctx.fill(); }
    ctx.strokeStyle = i < G.rings ? "#ffb03a" : "rgba(190,230,255,0.65)";
    ctx.lineWidth = 5; ctx.stroke();
  }
  bigText(G.rings + " / 12", 540, 60, 44, "#ffd94d");
  bigText("SCORE " + G.score.toLocaleString("en-US"), 800, 60, 36, "#ffffff");
  // Hull + song bars.
  bigText("HULL", 1022, 38, 20, "#ff9ec4");
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath(); ctx.roundRect(962, 50, 118, 15, 7); ctx.fill();
  ctx.fillStyle = G.hull > 35 ? "#ff5d8f" : "#ff2e4d";
  ctx.beginPath(); ctx.roundRect(962, 50, 118 * clamp(G.hull, 0, 100) / 100, 15, 7); ctx.fill();
  bigText("SONG", 1152, 38, 20, "#7dffcb");
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath(); ctx.roundRect(1096, 50, 118, 15, 7); ctx.fill();
  ctx.fillStyle = G.song >= 30 ? "#40ffaa" : "#2a8f6b";
  ctx.beginPath(); ctx.roundRect(1096, 50, 118 * clamp(G.song, 0, 100) / 100, 15, 7); ctx.fill();
  if (G.combo >= 2) bigText("COMBO x" + G.combo, 800, 138, 30, "#ff9ec4");
  if (G.msgT > 0 && G.mode === "play") {
    ctx.save();
    ctx.globalAlpha = clamp(G.msgT, 0, 1);
    bigText(G.msg, W / 2, 140, 34, "#ffffff");
    ctx.restore();
  }
  if (G.mode === "play") {
    ctx.font = "700 19px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.strokeStyle = "rgba(6,26,46,0.85)"; ctx.lineWidth = 4;
    const hint = "WASD / MOUSE steer   ·   SHIFT surge   ·   SPACE whale-song shatters shards";
    ctx.strokeText(hint, W / 2, H - 26); ctx.fillText(hint, W / 2, H - 26);
  }
}

function drawCover() {
  bigText("AURORA", 66, 108, 104, "#7dffcb", "#07263d", "left");
  bigText("LEVIATHAN", 62, 206, 104, "#ffd94d", "#07263d", "left");
  bigText("— SKYWHALE RIDER —", 70, 278, 36, "#ff9ec4", "#07263d", "left");
  panel(58, 318, 470, 118, 18);
  ctx.font = "700 23px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = "#eafff6";
  ctx.fillText("Ride the giant aurora whale.", 84, 350);
  ctx.fillText("Thread 12 golden dawn-rings,", 84, 384);
  ctx.fillText("sing the violet tempest apart.", 84, 418);
  // Start pill.
  const pulse = 1 + Math.sin(G.t * 4) * 0.03;
  ctx.save(); ctx.translate(293, 512); ctx.scale(pulse, pulse);
  ctx.beginPath(); ctx.roundRect(-218, -40, 436, 80, 40);
  ctx.fillStyle = "#e83e5a"; ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.stroke();
  bigText("▶  PRESS ENTER TO FLY", 0, 2, 33, "#ffffff", "#7a1230");
  ctx.restore();
  ctx.font = "700 20px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.strokeStyle = "rgba(6,26,46,0.85)"; ctx.lineWidth = 4;
  const c = "WASD / mouse steer · SHIFT surge · SPACE whale-song";
  ctx.strokeText(c, 66, 592); ctx.fillText(c, 66, 592);
}

function drawVictory() {
  // Petal confetti over the golden dawn.
  const r = mulberry(777);
  const cols = ["#ff5d8f", "#ffd94d", "#40ffaa", "#40dcff", "#ffffff"];
  for (let i = 0; i < 130; i++) {
    const x = ((r() * W + G.t * 60 * (0.5 + r())) % W + W) % W;
    const y = ((r() * H + G.t * 110) % H + H) % H;
    ctx.save(); ctx.translate(x, y); ctx.rotate(G.t * 2 + r() * TAU);
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  bigText("DAWN SONG", 62, 92, 88, "#ffd94d", "#07263d", "left");
  bigText("COMPLETE!  12 / 12 RINGS", 66, 168, 46, "#ffffff", "#07263d", "left");
  panel(58, 528, 560, 138, 22);
  bigText("★ SCORE " + G.score.toLocaleString("en-US") + " ★", 338, 572, 46, "#ffd94d");
  bigText("Hull " + Math.round(G.hull) + "%  ·  Best " +
          Math.max(G.best, G.score).toLocaleString("en-US") +
          "  ·  ENTER again", 338, 628, 24, "#eafff6");
}

function drawGameOver() {
  ctx.fillStyle = "rgba(10,6,30,0.45)"; ctx.fillRect(0, 0, W, H);
  bigText("THE SONG FADES…", W / 2, 190, 76, "#9ad1ff");
  panel(W / 2 - 290, 256, 580, 140, 22);
  bigText(G.rings + " / 12 RINGS  ·  SCORE " + G.score.toLocaleString("en-US"),
          W / 2, 312, 38, "#ffffff");
  bigText("Best " + G.best.toLocaleString("en-US") + " — the whale believes in you.",
          W / 2, 362, 25, "#cfeaff");
  bigText("PRESS ENTER TO FLY AGAIN", W / 2, 470, 34, "#ffd94d");
}

// ---------------------------------------------------------------- render
function render() {
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((rng() - 0.5) * G.shake, (rng() - 0.5) * G.shake);
  }
  drawSky();
  for (const isl of islands) if (isl.s < 0.95) drawIsland(isl, 0.32);   // far isles
  drawBirds();
  const nr = nextRing();
  for (const r of G.ringsList) if (!r.taken && !r.missed) drawRing(r, r === nr);
  for (const s of G.shards) drawShard(s);
  for (const isl of islands) if (isl.s >= 0.95) drawIsland(isl, 0.62);  // near isles

  // Whale-song pulse ring.
  if (G.pulse >= 0) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(125,255,203," + clamp(1 - G.pulse / 560, 0, 1).toFixed(3) + ")";
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(G.whale.x + 60, G.whale.y, G.pulse, 0, TAU); ctx.stroke();
    ctx.strokeStyle = "rgba(255,217,77,0.7)"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(G.whale.x + 60, G.whale.y, G.pulse * 0.86, 0, TAU); ctx.stroke();
    ctx.restore();
    // Musical notes riding the pulse.
    ctx.font = "900 40px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center"; ctx.fillStyle = "#7dffcb";
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + G.t * 1.5;
      ctx.fillText("♪", G.whale.x + 60 + Math.cos(a) * G.pulse,
                   G.whale.y + Math.sin(a) * G.pulse);
    }
  }

  drawWhale();
  drawSeaAndClouds();
  drawStormFx();

  for (const p of G.particles) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  for (const f of G.floaters) {
    ctx.save();
    ctx.globalAlpha = clamp(1.5 - f.t, 0, 1);
    bigText(f.text, f.x, f.y, 30, f.color);
    ctx.restore();
  }

  if (G.mode === "cover") drawCover();
  drawHud();
  if (G.mode === "victory") drawVictory();
  if (G.mode === "gameover") drawGameOver();
  if (G.paused) {
    ctx.fillStyle = "rgba(6,20,40,0.55)"; ctx.fillRect(0, 0, W, H);
    bigText("PAUSED — P TO RESUME", W / 2, H / 2, 52, "#ffffff");
  }
  ctx.restore();
}

// ------------------------------------------------- screenshot scene presets
// ?shot=cover|play|storm|victory freezes a composed, honest frame of the
// real game (same renderer, same course) for the entry screenshots.
function applyShot(name) {
  G.t = 4.2;
  if (name === "cover") {
    G.mode = "cover"; G.worldX = 0; G.storm = 0; G.dawn = 0;
    G.whale = { x: 852, y: 432, vx: 0, vy: 0, tilt: -0.03, flap: 1.2 };
  } else if (name === "play") {
    resetRun();
    G.t = 4.2; G.rings = 5; G.score = 18450; G.combo = 5; G.hull = 94; G.song = 82;
    for (let i = 0; i < 5; i++) G.ringsList[i].taken = true;
    const r6 = G.ringsList[5];
    G.worldX = r6.x - 1010; r6.y = 330;
    G.whale = { x: 430, y: 392, vx: 0, vy: 0, tilt: -0.06, flap: 2.0 };
    G.pulse = 300;
    burst(760, 330, 26, "#ffd94d", 260);
    floater(1010, 196, "+1000  RING 5/12", "#ffd94d");
    say("", 0);
  } else if (name === "storm") {
    resetRun();
    G.t = 5.1; G.rings = 7; G.score = 26700; G.combo = 3; G.hull = 68; G.song = 46;
    G.storm = 1; G.flash = 0.32;
    for (let i = 0; i < 7; i++) G.ringsList[i].taken = true;
    const r8 = G.ringsList[7];
    G.worldX = r8.x - 1030; r8.y = 300;
    G.whale = { x: 420, y: 410, vx: 0, vy: 0, tilt: 0.05, flap: 3.4 };
    G.pulse = 360;
    // A visible thicket of storm-shards around the whale.
    G.shards = G.shards.slice(0, 10);
    const spots = [[820, 180], [930, 470], [700, 540], [1120, 200], [240, 180],
                   [1180, 520], [620, 150], [980, 120], [150, 540], [760, 600]];
    G.shards.forEach((s, i) => {
      s.x = G.worldX + spots[i][0]; s.y = spots[i][1];
      s.s = 30 + (i % 3) * 9; s.dead = false;
    });
    burst(820, 330, 22, "#ff5d8f", 280);
    floater(860, 250, "+150 SHATTERED", "#ff9ec4");
    say("VIOLET TEMPEST — SING! [SPACE]", 9);
  } else if (name === "victory") {
    resetRun();
    G.t = 6.0; G.mode = "victory"; G.rings = 12; G.score = 42300;
    G.hull = 86; G.song = 100; G.dawn = 1; G.storm = 0; G.best = 42300;
    for (const r of G.ringsList) r.taken = true;
    G.worldX = 4200;
    G.whale = { x: 742, y: 462, vx: 0, vy: 0, tilt: -0.07, flap: 0.8 };
    G.shards = [];
    burst(900, 420, 40, "#ffd94d", 320);
    burst(380, 460, 26, "#7dffcb", 240);
  }
}

if (SHOT) {
  applyShot(SHOT);
  render();
  window.__game = G;
} else {
  window.__game = G;
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!G.paused) update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
