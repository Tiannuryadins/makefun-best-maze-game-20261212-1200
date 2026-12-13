// LANTERN DEEP — escape the sunken maze.
// An original maze game: five procedural depths under a drowned city. Your
// lantern is the only light — the map on the right fills in cell by cell as
// you explore, the exit portal burns a beacon you can steer by, and every
// depth asks for its brass keys before the way out will open. Sentries hunt
// by sound, spike floors bite, oil runs down, and every run is timed and
// counted: seconds, steps, gems, and how much of the dark you charted.
//
// Controls: WASD / arrows move · SHIFT sprint · click a floor tile to walk
// there (pathfinding) · M mute · P pause · R restart depth · ENTER confirm.

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, VIEW_W = 880, TILE = 46;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED0 = parseInt(params.get('seed') || '7', 10) || 7;

// ---------- deterministic RNG ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- audio (all synthesized, no files) ----------
let AC = null, muted = false, ambientOn = false;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted || !audio()) return;
  const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noiseBurst(dur, vol, freq) {
  if (muted || !audio()) return;
  const n = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(AC.destination); src.start();
}
const sfx = {
  step() { noiseBurst(0.05, 0.035, 700); },
  gem() { tone(1180, 0.14, 'sine', 0.10); tone(1760, 0.2, 'sine', 0.08, 0, 0.06); },
  key() { tone(880, 0.12, 'triangle', 0.14); tone(1318, 0.22, 'triangle', 0.14, 0, 0.1); },
  oil() { tone(392, 0.18, 'sine', 0.12, 220); },
  heart() { tone(659, 0.16, 'sine', 0.12); tone(988, 0.24, 'sine', 0.12, 0, 0.09); },
  hurt() { tone(220, 0.25, 'sawtooth', 0.13, -140); noiseBurst(0.15, 0.1, 500); },
  spike() { tone(1400, 0.08, 'square', 0.06, -900); },
  unlock() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.13, 0, i * 0.11)); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, 0, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 'sine', 0.14, 0, i * 0.17)); },
  click() { tone(740, 0.07, 'triangle', 0.09); },
  sentry() { tone(156, 0.35, 'sawtooth', 0.07, 60); },
};
function startAmbient() {
  if (ambientOn || !audio()) return; ambientOn = true;
  const g = AC.createGain(); g.gain.value = muted ? 0 : 0.028; g.connect(AC.destination);
  [55, 82.4, 110].forEach(f => {
    const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    o.connect(g); o.start();
  });
  setInterval(() => { if (!muted && Math.random() < 0.5) tone(1400 + Math.random() * 900, 0.5, 'sine', 0.012, -600); }, 3400);
}

// ---------- campaign ----------
const DEPTHS = [
  { name: 'The Sunken Steps', cells: [13, 9], keys: 1, sentries: 1, traps: 4, gems: 8, par: 75,
    tint: '#2c5a6e', floor: '#387084', wall: '#0e2230', accent: '#ffd166' },
  { name: 'Flooded Galleries', cells: [15, 11], keys: 2, sentries: 2, traps: 7, gems: 10, par: 110,
    tint: '#2c4a72', floor: '#38598a', wall: '#0e1c30', accent: '#7ee0ff' },
  { name: 'The Brass Vaults', cells: [17, 11], keys: 2, sentries: 3, traps: 10, gems: 12, par: 140,
    tint: '#5e4a2c', floor: '#705a36', wall: '#2a1e0e', accent: '#ffb454' },
  { name: 'Choir of Echoes', cells: [19, 13], keys: 3, sentries: 4, traps: 13, gems: 14, par: 180,
    tint: '#463064', floor: '#543c78', wall: '#1e1232', accent: '#c99aff' },
  { name: 'The Lantern Heart', cells: [21, 13], keys: 3, sentries: 5, traps: 16, gems: 16, par: 220,
    tint: '#64303a', floor: '#783c46', wall: '#2e1218', accent: '#ff7a7a' },
];
const DIFFS = [
  { name: 'Wanderer', hearts: 5, oilDrain: 0.55, sentryMul: 0.8, desc: 'gentle dark, generous oil' },
  { name: 'Delver', hearts: 4, oilDrain: 0.85, sentryMul: 1.0, desc: 'the intended descent' },
  { name: 'Deepdark', hearts: 3, oilDrain: 1.2, sentryMul: 1.22, desc: 'fast sentries, thin oil' },
];

// ---------- maze generation (recursive backtracker + braided loops) ----------
function genMaze(cw, ch, rng) {
  const TW = cw * 2 + 1, TH = ch * 2 + 1;
  const tiles = new Uint8Array(TW * TH).fill(1); // 1 = wall
  const seen = new Uint8Array(cw * ch);
  const stack = [[0, 0]]; seen[0] = 1; tiles[1 * TW + 1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && !seen[ny * cw + nx]) opts.push([nx, ny, dx, dy]);
    }
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = opts[(rng() * opts.length) | 0];
    seen[ny * cw + nx] = 1;
    tiles[(cy * 2 + 1 + dy) * TW + (cx * 2 + 1 + dx)] = 0;
    tiles[(ny * 2 + 1) * TW + (nx * 2 + 1)] = 0;
    stack.push([nx, ny]);
  }
  // braid: knock out ~14% of interior walls so routes loop and chases breathe
  for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
    if (tiles[y * TW + x] !== 1) continue;
    const horiz = tiles[y * TW + x - 1] === 0 && tiles[y * TW + x + 1] === 0;
    const vert = tiles[(y - 1) * TW + x] === 0 && tiles[(y + 1) * TW + x] === 0;
    if ((horiz !== vert) && rng() < 0.14) tiles[y * TW + x] = 0;
  }
  return { tiles, TW, TH };
}
function bfs(maze, sx, sy) {
  const { tiles, TW, TH } = maze;
  const dist = new Int32Array(TW * TH).fill(-1);
  const prev = new Int32Array(TW * TH).fill(-1);
  const q = [sy * TW + sx]; dist[sy * TW + sx] = 0;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], x = cur % TW, y = (cur / TW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= TW || ny >= TH) continue;
      const ni = ny * TW + nx;
      if (tiles[ni] === 1 || dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1; prev[ni] = cur; q.push(ni);
    }
  }
  return { dist, prev };
}
function pathTo(maze, sx, sy, tx, ty) {
  const { dist, prev } = bfs(maze, sx, sy);
  const ti = ty * maze.TW + tx;
  if (dist[ti] < 0) return null;
  const path = [];
  for (let cur = ti; cur !== -1; cur = prev[cur]) path.push([cur % maze.TW, (cur / maze.TW) | 0]);
  return path.reverse();
}

// ---------- game state ----------
const G = {
  screen: 'title', // title | play | pause | clear | dead | victory
  diff: 1, depth: 0, seed: SEED0,
  maze: null, explored: null, items: [], sentries: [], particles: [], floaters: [],
  px: 0, py: 0, vx: 0, vy: 0, face: 1, walkPhase: 0, lastTile: '',
  hearts: 4, maxHearts: 4, oil: 100, stamina: 100, keysGot: 0, keysNeed: 1,
  gems: 0, gemsTotal: 0, steps: 0, time: 0, score: 0, totalScore: 0,
  exit: null, start: null, invuln: 0, shake: 0, msg: '', msgT: 0,
  clickPath: null, hoverTile: null, best: {}, clearStats: null, runTime: 0, runSteps: 0,
  unlocked: false, flicker: 0, stepSndT: 0,
};
try { G.best = JSON.parse(localStorage.getItem('lantern-deep-best') || '{}'); } catch { G.best = {}; }

function loadDepth(idx, keepScore = true) {
  const d = DEPTHS[idx], diff = DIFFS[G.diff];
  const rng = mulberry(G.seed * 100003 + idx * 7919 + G.diff * 131);
  G.depth = idx;
  G.maze = genMaze(d.cells[0], d.cells[1], rng);
  const { tiles, TW, TH } = G.maze;
  G.explored = new Uint8Array(TW * TH);
  G.start = { x: 1, y: 1 };
  const { dist } = bfs(G.maze, 1, 1);
  // exit: farthest reachable floor tile
  let far = 1 * TW + 1;
  for (let i = 0; i < dist.length; i++) if (dist[i] > dist[far]) far = i;
  G.exit = { x: far % TW, y: (far / TW) | 0 };
  const floors = [];
  for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
    if (tiles[y * TW + x] === 0 && dist[y * TW + x] > 6) floors.push([x, y, dist[y * TW + x]]);
  }
  const shuffled = floors.slice().sort(() => rng() - 0.5);
  const used = new Set([G.exit.y * TW + G.exit.x]);
  const take = (pred) => {
    for (const [x, y, dd] of shuffled) {
      const i = y * TW + x;
      if (!used.has(i) && pred(dd)) { used.add(i); return { x, y }; }
    }
    return null;
  };
  G.items = [];
  // keys hide in the far half; gems/oil/hearts scatter; spikes guard corridors
  const farHalf = [...floors].sort((a, b) => b[2] - a[2]).slice(0, Math.floor(floors.length / 2));
  farHalf.sort(() => rng() - 0.5);
  for (let k = 0; k < d.keys; k++) {
    const spot = farHalf.find(([x, y]) => !used.has(y * TW + x));
    if (spot) { used.add(spot[1] * TW + spot[0]); G.items.push({ kind: 'key', x: spot[0], y: spot[1], got: false, bob: rng() * 6 }); }
  }
  for (let i = 0; i < d.gems; i++) { const s = take(() => true); if (s) G.items.push({ kind: 'gem', ...s, got: false, bob: rng() * 6 }); }
  for (let i = 0; i < 4; i++) { const s = take(() => true); if (s) G.items.push({ kind: 'oil', ...s, got: false, bob: rng() * 6 }); }
  for (let i = 0; i < 2; i++) { const s = take(dd => dd > 12); if (s) G.items.push({ kind: 'heart', ...s, got: false, bob: rng() * 6 }); }
  for (let i = 0; i < d.traps; i++) { const s = take(dd => dd > 8); if (s) G.items.push({ kind: 'spike', ...s, got: false, bob: 0, cd: 0 }); }
  G.sentries = [];
  for (let i = 0; i < d.sentries; i++) {
    const s = take(dd => dd > 16) || take(() => true);
    if (s) G.sentries.push({
      x: s.x * TILE + TILE / 2, y: s.y * TILE + TILE / 2, tx: s.x, ty: s.y,
      path: null, repath: rng() * 0.5, alert: 0, phase: rng() * 6, home: s,
    });
  }
  G.px = TILE * 1.5; G.py = TILE * 1.5; G.vx = G.vy = 0; G.face = 1;
  G.hearts = diff.hearts; G.maxHearts = diff.hearts;
  G.oil = 100; G.stamina = 100; G.keysGot = 0; G.keysNeed = d.keys;
  G.gems = 0; G.gemsTotal = d.gems; G.steps = 0; G.time = 0;
  if (!keepScore) { G.score = 0; G.totalScore = 0; G.runTime = 0; G.runSteps = 0; }
  G.invuln = 0; G.clickPath = null; G.unlocked = false; G.particles = []; G.floaters = [];
  G.msg = `Depth ${idx + 1} — ${d.name}. Find ${d.keys} brass key${d.keys > 1 ? 's' : ''}.`;
  G.msgT = 4.5;
  markExplored();
}
function markExplored() {
  const { TW, TH } = G.maze;
  const cx = Math.floor(G.px / TILE), cy = Math.floor(G.py / TILE);
  const R = 3;
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    if (x < 0 || y < 0 || x >= TW || y >= TH) continue;
    if ((x - cx) ** 2 + (y - cy) ** 2 <= R * R + 1) G.explored[y * TW + x] = 1;
  }
}
function exploredPct() {
  let n = 0, tot = 0;
  for (let i = 0; i < G.maze.tiles.length; i++) {
    if (G.maze.tiles[i] === 0) { tot++; if (G.explored[i]) n++; }
  }
  return tot ? Math.round(100 * n / tot) : 0;
}
function floater(x, y, text, color) { G.floaters.push({ x, y, text, color, t: 0 }); }
function burst(x, y, color, n = 16, spd = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.9);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0, life: 0.5 + Math.random() * 0.6, color, r: 2 + Math.random() * 3 });
  }
}

// ---------- input ----------
const keys = {};
let mouse = { x: 0, y: 0 };
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (keys[k]) return; keys[k] = true;
  audio(); startAmbient();
  if (k === 'm') { muted = !muted; }
  if (G.screen === 'title') {
    if (k === '1') G.diff = 0; if (k === '2') G.diff = 1; if (k === '3') G.diff = 2;
    if (k === 'enter' || k === ' ') startRun();
  } else if (G.screen === 'play') {
    if (k === 'p' || k === 'escape') G.screen = 'pause';
    if (k === 'r') loadDepth(G.depth);
  } else if (G.screen === 'pause') {
    if (k === 'p' || k === 'escape' || k === 'enter') G.screen = 'play';
    if (k === 'r') { loadDepth(G.depth); G.screen = 'play'; }
    if (k === 'q') G.screen = 'title';
  } else if (G.screen === 'clear') {
    if (k === 'enter' || k === ' ') nextDepth();
  } else if (G.screen === 'dead') {
    if (k === 'enter' || k === 'r') { loadDepth(G.depth); G.screen = 'play'; }
    if (k === 'q') G.screen = 'title';
  } else if (G.screen === 'victory') {
    if (k === 'enter' || k === 'q') G.screen = 'title';
  }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousemove', e => { mouse = canvasPos(e); });
cv.addEventListener('click', e => {
  mouse = canvasPos(e); audio(); startAmbient();
  const b = buttons.find(b => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  if (b) { sfx.click(); b.fn(); return; }
  if (G.screen === 'play' && mouse.x < VIEW_W) {
    const cam = camera();
    const tx = Math.floor((mouse.x + cam.x) / TILE), ty = Math.floor((mouse.y + cam.y) / TILE);
    const { tiles, TW, TH } = G.maze;
    if (tx >= 0 && ty >= 0 && tx < TW && ty < TH && tiles[ty * TW + tx] === 0) {
      const p = pathTo(G.maze, Math.floor(G.px / TILE), Math.floor(G.py / TILE), tx, ty);
      if (p && p.length > 1) { G.clickPath = p.slice(1); burst(tx * TILE + 23, ty * TILE + 23, '#ffd166', 8, 70); }
    }
  }
});
let buttons = [];
function button(x, y, w, h, label, fn, hot = false) {
  buttons.push({ x, y, w, h, fn });
  const hov = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = hot || hov ? '#ffd166' : 'rgba(24,36,58,.92)';
  ctx.strokeStyle = hot || hov ? '#fff3c4' : '#3d5a80'; ctx.lineWidth = 2;
  roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = hot || hov ? '#241a05' : '#dceaff';
  ctx.font = '700 19px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function startRun() { G.seed = SHOT ? SEED0 : (Date.now() % 100000); loadDepth(0, false); G.screen = 'play'; }
function nextDepth() {
  if (G.depth + 1 >= DEPTHS.length) { G.screen = 'victory'; sfx.win(); return; }
  loadDepth(G.depth + 1); G.screen = 'play';
}

// ---------- simulation ----------
function solidAt(px, py) {
  const { tiles, TW, TH } = G.maze;
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= TW || ty >= TH) return true;
  return tiles[ty * TW + tx] === 1;
}
function moveActor(a, dx, dy, r) {
  if (!solidAt(a.x + dx + Math.sign(dx) * r, a.y - r * 0.7) && !solidAt(a.x + dx + Math.sign(dx) * r, a.y + r * 0.7)) a.x += dx;
  if (!solidAt(a.x - r * 0.7, a.y + dy + Math.sign(dy) * r) && !solidAt(a.x + r * 0.7, a.y + dy + Math.sign(dy) * r)) a.y += dy;
}
function hurtPlayer(why) {
  if (G.invuln > 0) return;
  G.hearts--; G.invuln = 1.4; G.shake = 9; sfx.hurt();
  burst(G.px, G.py, '#ff6b6b', 20, 170);
  floater(G.px, G.py - 34, why, '#ff8f8f');
  if (G.hearts <= 0) { G.screen = 'dead'; sfx.lose(); }
}
function update(dt) {
  G.flicker = Math.sin(performance.now() / 90) * 0.5 + Math.sin(performance.now() / 37) * 0.5;
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const f of G.floaters) { f.t += dt; f.y -= 34 * dt; }
  G.floaters = G.floaters.filter(f => f.t < 1.5);
  if (G.msgT > 0) G.msgT -= dt;
  if (G.screen !== 'play') return;
  const diff = DIFFS[G.diff], d = DEPTHS[G.depth];
  G.time += dt; G.runTime += dt;
  G.oil = Math.max(0, G.oil - diff.oilDrain * dt);
  if (G.invuln > 0) G.invuln -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);

  // movement: keyboard vector, else follow click path
  let mx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  let my = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  if (mx || my) G.clickPath = null;
  const sprint = (keys['shift']) && G.stamina > 1 && (mx || my || G.clickPath);
  if (sprint) G.stamina = Math.max(0, G.stamina - 30 * dt);
  else G.stamina = Math.min(100, G.stamina + 20 * dt);
  const speed = (sprint ? 262 : 178) * (G.oil <= 0 ? 0.82 : 1);
  const holder = { x: G.px, y: G.py };
  if (mx || my) {
    const len = Math.hypot(mx, my);
    moveActor(holder, mx / len * speed * dt, my / len * speed * dt, 13);
    if (mx) G.face = Math.sign(mx);
  } else if (G.clickPath && G.clickPath.length) {
    const [tx, ty] = G.clickPath[0];
    const gx = tx * TILE + TILE / 2, gy = ty * TILE + TILE / 2;
    const dx = gx - G.px, dy = gy - G.py, dist = Math.hypot(dx, dy);
    if (dist < 5) G.clickPath.shift();
    else { moveActor(holder, dx / dist * speed * dt, dy / dist * speed * dt, 13); if (dx) G.face = Math.sign(dx); }
    if (!G.clickPath.length) G.clickPath = null;
  }
  const moved = Math.hypot(holder.x - G.px, holder.y - G.py);
  G.px = holder.x; G.py = holder.y;
  if (moved > 0.1) {
    G.walkPhase += dt * (sprint ? 13 : 9);
    G.stepSndT -= dt;
    if (G.stepSndT <= 0) { sfx.step(); G.stepSndT = sprint ? 0.24 : 0.34; }
    if (Math.random() < 0.25) G.particles.push({ x: G.px, y: G.py + 14, vx: (Math.random() - 0.5) * 30, vy: -14, t: 0, life: 0.5, color: 'rgba(190,210,235,.5)', r: 2.4 });
  }
  const tileKey = Math.floor(G.px / TILE) + ',' + Math.floor(G.py / TILE);
  if (tileKey !== G.lastTile) { if (G.lastTile) { G.steps++; G.runSteps++; } G.lastTile = tileKey; markExplored(); }

  // pickups & traps
  const ptx = Math.floor(G.px / TILE), pty = Math.floor(G.py / TILE);
  for (const it of G.items) {
    if (it.cd > 0) it.cd -= dt;
    if (it.got || it.x !== ptx || it.y !== pty) continue;
    const cx = it.x * TILE + 23, cy = it.y * TILE + 23;
    if (it.kind === 'gem') { it.got = true; G.gems++; G.score += 50; sfx.gem(); burst(cx, cy, '#7ee0ff', 12, 110); floater(cx, cy - 20, '+50 gem', '#aee9ff'); }
    else if (it.kind === 'key') {
      it.got = true; G.keysGot++; G.score += 200; sfx.key(); burst(cx, cy, '#ffd166', 24, 160);
      floater(cx, cy - 22, `BRASS KEY ${G.keysGot}/${G.keysNeed}`, '#ffd166');
      if (G.keysGot >= G.keysNeed && !G.unlocked) {
        G.unlocked = true; sfx.unlock();
        G.msg = 'The exit portal is OPEN — follow the beacon of light!'; G.msgT = 4;
        burst(G.exit.x * TILE + 23, G.exit.y * TILE + 23, '#ffe9a8', 40, 220);
      } else { G.msg = `Key ${G.keysGot} of ${G.keysNeed}. The portal still sleeps…`; G.msgT = 3; }
    }
    else if (it.kind === 'oil') { it.got = true; G.oil = Math.min(100, G.oil + 45); sfx.oil(); burst(cx, cy, '#ffb454', 14, 110); floater(cx, cy - 20, '+ lantern oil', '#ffc98a'); }
    else if (it.kind === 'heart') {
      if (G.hearts < G.maxHearts) { it.got = true; G.hearts++; sfx.heart(); burst(cx, cy, '#ff8fab', 16, 120); floater(cx, cy - 20, '+1 heart', '#ffb3c6'); }
    }
    else if (it.kind === 'spike' && it.cd <= 0) { it.cd = 1.2; sfx.spike(); hurtPlayer('SPIKES!'); }
  }

  // sentries: patrol home area, hunt when the lantern is near
  for (const s of G.sentries) {
    s.repath -= dt;
    const stx = Math.floor(s.x / TILE), sty = Math.floor(s.y / TILE);
    const pDist = Math.hypot(s.x - G.px, s.y - G.py) / TILE;
    const hunting = pDist < 6.5;
    if (hunting && s.alert < 1) { s.alert = Math.min(1, s.alert + dt * 2); if (s.alert >= 1) sfx.sentry(); }
    if (!hunting) s.alert = Math.max(0, s.alert - dt);
    if (s.repath <= 0) {
      s.repath = 0.45;
      let gx, gy;
      if (hunting) { gx = ptx; gy = pty; }
      else {
        // wander toward a random nearby floor tile
        gx = s.home.x; gy = s.home.y;
        for (let tries = 0; tries < 12; tries++) {
          const rx = stx + ((Math.random() * 9) | 0) - 4, ry = sty + ((Math.random() * 9) | 0) - 4;
          if (rx > 0 && ry > 0 && rx < G.maze.TW && ry < G.maze.TH && G.maze.tiles[ry * G.maze.TW + rx] === 0) { gx = rx; gy = ry; break; }
        }
      }
      const p = pathTo(G.maze, stx, sty, gx, gy);
      s.path = p && p.length > 1 ? p.slice(1) : null;
    }
    if (s.path && s.path.length) {
      const [tx, ty] = s.path[0];
      const gx = tx * TILE + 23, gy = ty * TILE + 23;
      const dx = gx - s.x, dy = gy - s.y, dist = Math.hypot(dx, dy);
      const spd = (hunting ? 148 : 82) * diff.sentryMul;
      if (dist < 4) s.path.shift();
      else { const h = { x: s.x, y: s.y }; moveActor(h, dx / dist * spd * dt, dy / dist * spd * dt, 12); s.x = h.x; s.y = h.y; }
      s.phase += dt * 8;
    }
    if (Math.hypot(s.x - G.px, s.y - G.py) < 30) {
      hurtPlayer('SENTRY GOT YOU!');
      if (G.screen === 'play') { // knock the sentry back so escape is possible
        s.x = s.home.x * TILE + 23; s.y = s.home.y * TILE + 23; s.path = null; s.alert = 0;
      }
    }
  }

  // exit
  if (ptx === G.exit.x && pty === G.exit.y) {
    if (G.unlocked) {
      const timeBonus = Math.max(0, Math.round((d.par - G.time) * 6));
      const chartBonus = exploredPct() * 2;
      G.score += 300 + timeBonus + chartBonus;
      G.totalScore = G.score;
      G.clearStats = { time: G.time, steps: G.steps, gems: G.gems, chart: exploredPct(), timeBonus, chartBonus, par: d.par };
      const key = 'd' + G.depth + '-' + G.diff;
      if (!G.best[key] || G.time < G.best[key]) {
        G.best[key] = Math.round(G.time);
        try { localStorage.setItem('lantern-deep-best', JSON.stringify(G.best)); } catch { /* offline ok */ }
      }
      burst(G.px, G.py, '#ffe9a8', 60, 260);
      sfx.win();
      G.screen = 'clear';
    } else if (G.msgT <= 0) {
      G.msg = `The portal is sealed — ${G.keysNeed - G.keysGot} brass key(s) still missing.`; G.msgT = 2.6;
    }
  }
}
function camera() {
  const mw = G.maze.TW * TILE, mh = G.maze.TH * TILE;
  return {
    x: Math.max(0, Math.min(Math.max(0, mw - VIEW_W), G.px - VIEW_W / 2)),
    y: Math.max(0, Math.min(Math.max(0, mh - H), G.py - H / 2)),
  };
}
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}

// ---------- drawing ----------
function drawMaze(now) {
  const d = DEPTHS[G.depth], { tiles, TW, TH } = G.maze;
  const cam = camera();
  const shx = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  const shy = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, H); ctx.clip();
  ctx.fillStyle = '#04060b'; ctx.fillRect(0, 0, VIEW_W, H);
  ctx.translate(-cam.x + shx, -cam.y + shy);
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1), x1 = Math.min(TW - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1), y1 = Math.min(TH - 1, Math.ceil((cam.y + H) / TILE) + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x * TILE, py = y * TILE, wall = tiles[y * TW + x] === 1;
    const hash = ((x * 73856093) ^ (y * 19349663)) % 100 / 100;
    if (wall) {
      ctx.fillStyle = d.wall; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = 'rgba(190,225,255,.28)'; ctx.fillRect(px, py, TILE, 6); ctx.fillStyle='rgba(190,225,255,.12)'; ctx.fillRect(px, py, 5, TILE);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(px, py + TILE - 6, TILE, 6);
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      if (hash > 0.82) { // moss / cracks
        ctx.fillStyle = 'rgba(94,180,140,.35)';
        ctx.beginPath(); ctx.arc(px + 10 + hash * 26, py + 12 + hash * 20, 4 + hash * 5, 0, 7); ctx.fill();
      }
    } else {
      ctx.fillStyle = (x + y) % 2 ? d.floor : d.tint;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      if (hash > 0.9) { ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.beginPath(); ctx.arc(px + 23, py + 23, 3, 0, 7); ctx.fill(); }
    }
  }
  // click-path breadcrumbs
  if (G.clickPath) {
    ctx.fillStyle = 'rgba(255,209,102,.75)';
    for (const [tx, ty] of G.clickPath) { ctx.beginPath(); ctx.arc(tx * TILE + 23, ty * TILE + 23, 3.4, 0, 7); ctx.fill(); }
  }
  // exit portal + beacon
  const ex = G.exit.x * TILE + 23, ey = G.exit.y * TILE + 23;
  const pulse = 1 + Math.sin(now / 320) * 0.12;
  const grad = ctx.createRadialGradient(ex, ey, 2, ex, ey, 120 * pulse);
  grad.addColorStop(0, G.unlocked ? 'rgba(255,233,168,.85)' : 'rgba(150,170,220,.45)');
  grad.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(ex, ey, 120 * pulse, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = G.unlocked ? '#ffe9a8' : '#8fa8cc'; ctx.lineWidth = 3 - i * 0.6;
    ctx.beginPath();
    ctx.ellipse(ex, ey, (17 - i * 4) * pulse, (24 - i * 5) * pulse, Math.sin(now / 500 + i) * 0.25, 0, 7);
    ctx.stroke();
  }
  ctx.fillStyle = G.unlocked ? '#fff7d6' : '#c8d6ee';
  ctx.font = '800 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(G.unlocked ? '✦ EXIT OPEN ✦' : '🔒 EXIT', ex, ey - 34);
  // start marker
  ctx.fillStyle = 'rgba(160,220,255,.8)'; ctx.font = '700 11px Georgia, serif';
  ctx.fillText('▼ START', TILE * 1.5, TILE * 1.5 - 30);

  // items
  for (const it of G.items) {
    if (it.got) continue;
    const cx = it.x * TILE + 23, cy = it.y * TILE + 23 + Math.sin(now / 420 + it.bob) * 3;
    if (cx < cam.x - 60 || cx > cam.x + VIEW_W + 60 || cy < cam.y - 60 || cy > cam.y + H + 60) continue;
    if (it.kind === 'spike') {
      ctx.fillStyle = 'rgba(20,16,24,.85)'; ctx.fillRect(it.x * TILE + 4, it.y * TILE + 4, TILE - 8, TILE - 8);
      ctx.fillStyle = '#c9d4e8';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const sx = it.x * TILE + 10 + i * 9, sy = it.y * TILE + 12 + j * 9;
        ctx.beginPath(); ctx.moveTo(sx - 3.4, sy + 4); ctx.lineTo(sx, sy - 5); ctx.lineTo(sx + 3.4, sy + 4); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,90,90,.85)'; ctx.font = '800 10px Georgia,serif'; ctx.textAlign = 'center';
      ctx.fillText('SPIKES', it.x * TILE + 23, it.y * TILE + TILE - 3);
    } else if (it.kind === 'key') {
      const g2 = ctx.createRadialGradient(cx, cy, 2, cx, cy, 42);
      g2.addColorStop(0, 'rgba(255,209,102,.75)'); g2.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(cx, cy, 42, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx - 7, cy, 7, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 16, cy); ctx.stroke();
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(cx + 11, cy); ctx.lineTo(cx + 11, cy + 8); ctx.moveTo(cx + 16, cy); ctx.lineTo(cx + 16, cy + 10); ctx.stroke();
      ctx.fillStyle = '#ffe9a8'; ctx.font = '800 10px Georgia,serif'; ctx.textAlign = 'center';
      ctx.fillText('KEY', cx, cy - 18);
    } else if (it.kind === 'gem') {
      ctx.fillStyle = '#54d8ff'; ctx.strokeStyle = '#dff7ff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx, cy - 11); ctx.lineTo(cx + 8, cy); ctx.lineTo(cx, cy + 12); ctx.lineTo(cx - 8, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(cx - 2.5, cy - 3.5, 2.2, 0, 7); ctx.fill();
    } else if (it.kind === 'oil') {
      ctx.fillStyle = '#8a5a20'; roundRect(cx - 7, cy - 10, 14, 20, 4); ctx.fill();
      ctx.fillStyle = '#ffb454'; roundRect(cx - 5, cy - 4, 10, 12, 3); ctx.fill();
      ctx.fillStyle = '#5c3a10'; ctx.fillRect(cx - 3, cy - 15, 6, 6);
      ctx.fillStyle = '#ffc98a'; ctx.font = '800 9px Georgia,serif'; ctx.textAlign = 'center';
      ctx.fillText('OIL', cx, cy + 20);
    } else if (it.kind === 'heart') {
      ctx.fillStyle = '#ff5d7e'; ctx.strokeStyle = '#ffd3dd'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 11);
      ctx.bezierCurveTo(cx - 16, cy - 2, cx - 9, cy - 14, cx, cy - 5);
      ctx.bezierCurveTo(cx + 9, cy - 14, cx + 16, cy - 2, cx, cy + 11);
      ctx.fill(); ctx.stroke();
    }
  }
  // sentries
  for (const s of G.sentries) {
    const bob = Math.sin(s.phase) * 2.4;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 16, 14, 5, 0, 0, 7); ctx.fill();
    const cloak = ctx.createLinearGradient(s.x, s.y - 22, s.x, s.y + 18);
    cloak.addColorStop(0, s.alert > 0.5 ? '#5c1630' : '#2a2140'); cloak.addColorStop(1, '#120d20');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 24 + bob);
    ctx.quadraticCurveTo(s.x + 17, s.y - 6 + bob, s.x + 13, s.y + 17);
    ctx.quadraticCurveTo(s.x, s.y + 11, s.x - 13, s.y + 17);
    ctx.quadraticCurveTo(s.x - 17, s.y - 6 + bob, s.x, s.y - 24 + bob);
    ctx.fill();
    ctx.strokeStyle = s.alert > 0.5 ? '#ff5d7e' : '#6a5aa8'; ctx.lineWidth = 2; ctx.stroke();
    const eye = s.alert > 0.5 ? '#ffdf6b' : '#b8a8ff';
    ctx.fillStyle = eye;
    ctx.beginPath(); ctx.arc(s.x - 5.5, s.y - 12 + bob, 2.8, 0, 7); ctx.arc(s.x + 5.5, s.y - 12 + bob, 2.8, 0, 7); ctx.fill();
    if (s.alert > 0.15) {
      ctx.fillStyle = '#ffdf6b'; ctx.font = '900 17px Georgia,serif'; ctx.textAlign = 'center';
      ctx.fillText('!', s.x, s.y - 34 + bob);
    }
  }
  // player: little delver with lantern
  const blink = G.invuln > 0 && Math.floor(now / 90) % 2 === 0;
  if (!blink) {
    const bob = Math.abs(Math.sin(G.walkPhase)) * 3;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(G.px, G.py + 17, 14, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#274b73'; // coat
    ctx.beginPath();
    ctx.moveTo(G.px, G.py - 16 - bob);
    ctx.quadraticCurveTo(G.px + 14, G.py - 2 - bob, G.px + 11, G.py + 16);
    ctx.lineTo(G.px - 11, G.py + 16);
    ctx.quadraticCurveTo(G.px - 14, G.py - 2 - bob, G.px, G.py - 16 - bob);
    ctx.fill();
    ctx.strokeStyle = '#7ee0ff'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(G.px, G.py - 19 - bob, 8.5, 0, 7); ctx.fill(); // head
    ctx.fillStyle = '#8a5a20'; // hat
    ctx.beginPath(); ctx.ellipse(G.px, G.py - 24 - bob, 12, 4, 0, 0, 7); ctx.fill();
    ctx.fillRect(G.px - 7, G.py - 32 - bob, 14, 8);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(G.px - 7, G.py - 26 - bob, 14, 2.6);
    ctx.fillStyle = '#20303f';
    ctx.beginPath(); ctx.arc(G.px + G.face * 3 - 2.6, G.py - 19 - bob, 1.5, 0, 7); ctx.arc(G.px + G.face * 3 + 2.6, G.py - 19 - bob, 1.5, 0, 7); ctx.fill();
    // lantern in hand
    const lx = G.px + G.face * 17, ly = G.py + 2 - bob + Math.sin(G.walkPhase) * 2;
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(G.px + G.face * 8, G.py - 4 - bob); ctx.lineTo(lx, ly - 9); ctx.stroke();
    ctx.fillStyle = '#3a2c10'; roundRect(lx - 6, ly - 9, 12, 16, 3); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; roundRect(lx - 3.6, ly - 5.6, 7.2, 10, 2); ctx.fill();
    ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(lx, ly, 2.6, 0, 7); ctx.fill();
  }
  // particles + floaters
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '800 15px Georgia,serif'; ctx.textAlign = 'center';
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
    ctx.fillStyle = '#000'; ctx.fillText(f.text, f.x + 1.5, f.y + 1.5);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // darkness: lantern radius shrinks with oil; explored memory stays dim
  const radius = (165 + 245 * (G.oil / 100)) * (1 + G.flicker * 0.035);
  const dark = ctx.createRadialGradient(G.px, G.py, radius * 0.25, G.px, G.py, radius);
  dark.addColorStop(0, 'rgba(2,4,10,0)');
  dark.addColorStop(0.62, 'rgba(2,4,10,.10)');
  dark.addColorStop(1, 'rgba(2,4,10,.80)');
  ctx.fillStyle = dark;
  ctx.fillRect(cam.x - 20, cam.y - 20, VIEW_W + 40, H + 40);
  // warm lantern glow
  const glow = ctx.createRadialGradient(G.px, G.py, 4, G.px, G.py, radius * 0.72);
  glow.addColorStop(0, 'rgba(255,196,92,.30)'); glow.addColorStop(1, 'rgba(255,196,92,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(G.px, G.py, radius * 0.72, 0, 7); ctx.fill();
  // exit beacon shaft, visible through the dark
  ctx.globalCompositeOperation = 'lighter';
  const shaft = ctx.createLinearGradient(ex, ey - 260, ex, ey);
  shaft.addColorStop(0, 'rgba(255,233,168,0)');
  shaft.addColorStop(1, G.unlocked ? 'rgba(255,233,168,.38)' : 'rgba(160,185,235,.20)');
  ctx.fillStyle = shaft;
  ctx.beginPath(); ctx.moveTo(ex - 9, ey); ctx.lineTo(ex + 9, ey); ctx.lineTo(ex + 30, ey - 280); ctx.lineTo(ex - 30, ey - 280); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  // compass arrow to exit at viewport edge
  const sx = ex - cam.x, sy = ey - cam.y;
  if (sx < 30 || sx > VIEW_W - 30 || sy < 70 || sy > H - 30) {
    const cxp = Math.max(34, Math.min(VIEW_W - 34, sx)), cyp = Math.max(84, Math.min(H - 34, sy));
    const ang = Math.atan2(sy - cyp, sx - cxp);
    ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(ang);
    ctx.fillStyle = G.unlocked ? '#ffe9a8' : '#a9c2e8';
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = G.unlocked ? '#ffe9a8' : '#a9c2e8'; ctx.font = '800 11px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText('EXIT', cxp, cyp + 26);
  }
}

function drawPanel(now) {
  const d = DEPTHS[G.depth], x = VIEW_W;
  ctx.fillStyle = '#0b1220'; ctx.fillRect(x, 0, W - x, H);
  ctx.fillStyle = d.accent; ctx.fillRect(x, 0, 3, H);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffe9a8'; ctx.font = '900 25px Georgia,serif';
  ctx.fillText('🏮 LANTERN DEEP', x + 22, 40);
  ctx.fillStyle = '#9db8d8'; ctx.font = 'italic 14.5px Georgia,serif';
  ctx.fillText(`Depth ${G.depth + 1} of 5 — ${d.name}`, x + 22, 64);
  ctx.fillStyle = '#5f7896'; ctx.font = '13px Georgia,serif';
  ctx.fillText(`${DIFFS[G.diff].name} · par ${fmtTime(d.par)}${G.best['d' + G.depth + '-' + G.diff] ? ' · best ' + fmtTime(G.best['d' + G.depth + '-' + G.diff]) : ''}`, x + 22, 84);

  // minimap — fills in as you explore
  const { tiles, TW, TH } = G.maze;
  const mapW = W - x - 44, cell = Math.min(mapW / TW, 252 / TH);
  const mw = cell * TW, mh = cell * TH, mx = x + 22 + (mapW - mw) / 2, my = 100;
  ctx.fillStyle = '#060a14'; roundRect(mx - 8, my - 26, mw + 16, mh + 40, 10); ctx.fill();
  ctx.strokeStyle = '#2a3f5f'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#dceaff'; ctx.font = '800 13px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillText(`🗺  CHARTED MAP — ${exploredPct()}% explored`, mx - 2, my - 8);
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    const i = ty * TW + tx;
    if (!G.explored[i]) { ctx.fillStyle = '#0a101d'; }
    else ctx.fillStyle = tiles[i] === 1 ? '#33465f' : '#c8b98a';
    ctx.fillRect(mx + tx * cell, my + ty * cell, Math.ceil(cell), Math.ceil(cell));
  }
  // charted points of interest (only once explored)
  const dot = (tx, ty, color, r = 3.4) => {
    if (!G.explored[ty * TW + tx]) return;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(mx + (tx + 0.5) * cell, my + (ty + 0.5) * cell, r, 0, 7); ctx.fill();
  };
  for (const it of G.items) {
    if (it.got) continue;
    if (it.kind === 'key') dot(it.x, it.y, '#ffd166', 4);
    else if (it.kind === 'gem') dot(it.x, it.y, '#54d8ff', 2.6);
    else if (it.kind === 'oil') dot(it.x, it.y, '#ffb454', 2.8);
  }
  // exit always marked (the beacon) — pulsing ring
  const exx = mx + (G.exit.x + 0.5) * cell, eyy = my + (G.exit.y + 0.5) * cell;
  ctx.strokeStyle = G.unlocked ? '#ffe9a8' : '#8fa8cc'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(exx, eyy, 5 + Math.sin(now / 280) * 1.6, 0, 7); ctx.stroke();
  ctx.fillStyle = G.unlocked ? '#ffe9a8' : '#8fa8cc'; ctx.beginPath(); ctx.arc(exx, eyy, 2.6, 0, 7); ctx.fill();
  // player dot
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#274b73'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + G.px / TILE * cell, my + G.py / TILE * cell, 4.4, 0, 7); ctx.fill(); ctx.stroke();
  for (const s of G.sentries) if (s.alert > 0.4) dot(Math.floor(s.x / TILE), Math.floor(s.y / TILE), '#ff5d7e', 3.4);

  // timed + counted run
  let yy = my + mh + 52;
  ctx.fillStyle = '#0e1830'; roundRect(x + 22, yy - 30, W - x - 44, 104, 10); ctx.fill();
  ctx.strokeStyle = '#2a3f5f'; ctx.stroke();
  ctx.fillStyle = '#9db8d8'; ctx.font = '800 12px Georgia,serif';
  ctx.fillText('⏱  TIMED & COUNTED RUN', x + 38, yy - 8);
  ctx.fillStyle = '#fff'; ctx.font = '900 34px Georgia,serif';
  ctx.fillText(fmtTime(G.time), x + 38, yy + 30);
  ctx.font = '700 15px Georgia,serif'; ctx.fillStyle = '#dceaff';
  ctx.fillText(`👣 ${G.steps} steps`, x + 170, yy + 6);
  ctx.fillText(`💎 ${G.gems}/${G.gemsTotal} gems`, x + 170, yy + 30);
  ctx.fillText(`⭐ ${G.score} pts`, x + 170, yy + 54);
  ctx.fillStyle = G.time <= d.par ? '#8fe3a8' : '#ffb3b3'; ctx.font = 'italic 13px Georgia,serif';
  ctx.fillText(G.time <= d.par ? `under par ${fmtTime(d.par)}` : `over par ${fmtTime(d.par)}`, x + 38, yy + 56);

  yy += 96;
  // objective + keys
  ctx.fillStyle = '#0e1830'; roundRect(x + 22, yy - 26, W - x - 44, 86, 10); ctx.fill();
  ctx.strokeStyle = '#2a3f5f'; ctx.stroke();
  ctx.fillStyle = '#ffe9a8'; ctx.font = '800 13px Georgia,serif';
  ctx.fillText(G.unlocked ? '✦ PORTAL OPEN — REACH THE BEACON!' : '🔑 FIND THE BRASS KEYS', x + 38, yy - 2);
  for (let i = 0; i < G.keysNeed; i++) {
    const kx = x + 52 + i * 44, ky = yy + 30;
    ctx.globalAlpha = i < G.keysGot ? 1 : 0.28;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(kx - 8, ky, 8, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 18, ky); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(kx + 12, ky); ctx.lineTo(kx + 12, ky + 9); ctx.moveTo(kx + 18, ky); ctx.lineTo(kx + 18, ky + 11); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#dceaff'; ctx.font = '700 16px Georgia,serif';
  ctx.fillText(`${G.keysGot} / ${G.keysNeed}`, x + 52 + G.keysNeed * 44 + 8, yy + 36);

  yy += 86;
  // hearts / oil / stamina bars
  const bar = (label, val, max, color, warn) => {
    ctx.fillStyle = '#9db8d8'; ctx.font = '800 12.5px Georgia,serif'; ctx.textAlign = 'left';
    ctx.fillText(label, x + 22, yy + 4);
    ctx.fillStyle = '#16233c'; roundRect(x + 118, yy - 9, W - x - 140, 15, 7); ctx.fill();
    ctx.fillStyle = warn && Math.floor(now / 240) % 2 ? '#ff5d5d' : color;
    const wdt = Math.max(0, (W - x - 140) * val / max);
    if (wdt > 4) { roundRect(x + 118, yy - 9, wdt, 15, 7); ctx.fill(); }
    yy += 27;
  };
  let heartsStr = '';
  for (let i = 0; i < G.maxHearts; i++) heartsStr += i < G.hearts ? '❤️' : '🖤';
  ctx.font = '16px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#9db8d8'; ctx.font = '800 12.5px Georgia,serif';
  ctx.fillText('HEARTS', x + 22, yy + 4);
  ctx.font = '17px Georgia,serif'; ctx.fillText(heartsStr, x + 118, yy + 5);
  yy += 27;
  bar('🏮 OIL', G.oil, 100, '#ffb454', G.oil < 22);
  bar('⚡ SPRINT', G.stamina, 100, '#7ee0ff', false);

  ctx.fillStyle = '#5f7896'; ctx.font = '12.5px Georgia,serif';
  ctx.fillText('WASD/arrows move · SHIFT sprint · click floor to walk there', x + 22, H - 44);
  ctx.fillText('P pause · R restart depth · M mute', x + 22, H - 24);
}

function drawTopBar() {
  const d = DEPTHS[G.depth];
  ctx.fillStyle = 'rgba(6,10,20,.78)'; ctx.fillRect(0, 0, VIEW_W, 52);
  ctx.fillStyle = d.accent; ctx.fillRect(0, 52, VIEW_W, 2);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9a8'; ctx.font = '900 20px Georgia,serif';
  ctx.fillText(`DEPTH ${G.depth + 1} · ${d.name.toUpperCase()}`, 18, 34);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = '900 21px Georgia,serif';
  ctx.fillText(`⏱ ${fmtTime(G.time)}   👣 ${G.steps}   🔑 ${G.keysGot}/${G.keysNeed}`, VIEW_W - 18, 34);
  if (G.msgT > 0 && G.msg) {
    ctx.textAlign = 'center';
    ctx.font = '700 17px Georgia,serif';
    const wdt = ctx.measureText(G.msg).width + 36;
    ctx.fillStyle = 'rgba(10,16,30,.88)'; roundRect(VIEW_W / 2 - wdt / 2, 64, wdt, 36, 18); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(G.msg, VIEW_W / 2, 88);
  }
}

function overlayPanel(title, lines, titleColor = '#ffe9a8') {
  ctx.fillStyle = 'rgba(3,5,11,.72)'; ctx.fillRect(0, 0, VIEW_W, H);
  const pw = 600, ph = 120 + lines.length * 30, px = (VIEW_W - pw) / 2, py = (H - ph) / 2 - 30;
  ctx.fillStyle = 'rgba(11,18,34,.97)'; roundRect(px, py, pw, ph, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = titleColor; ctx.font = '900 38px Georgia,serif';
  ctx.fillText(title, VIEW_W / 2, py + 58);
  ctx.font = '17px Georgia,serif'; ctx.fillStyle = '#dceaff';
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, py + 98 + i * 30));
  return py + ph;
}

function drawTitle(now) {
  // backdrop: a staged depth behind the title
  drawMaze(now); drawPanel(now);
  ctx.fillStyle = 'rgba(3,5,11,.62)'; ctx.fillRect(0, 0, VIEW_W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 74px Georgia,serif';
  ctx.shadowColor = 'rgba(255,180,60,.65)'; ctx.shadowBlur = 34;
  ctx.fillText('🏮 LANTERN DEEP', VIEW_W / 2, 128);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dceaff'; ctx.font = 'italic 20px Georgia,serif';
  ctx.fillText('Five drowned depths. One lantern. A map that fills as you go.', VIEW_W / 2, 164);
  const feats = [
    '🗺  Chart the maze — the map fills cell by cell as you explore',
    '🔑  Brass keys unlock the exit portal and its beacon of light',
    '👁  Sentries hunt the lantern-glow · spike floors bite · oil runs down',
    '⏱  Every run timed & counted: seconds, steps, gems, % charted',
  ];
  ctx.font = '16.5px Georgia,serif'; ctx.fillStyle = '#bcd2ee';
  feats.forEach((f, i) => ctx.fillText(f, VIEW_W / 2, 206 + i * 28));
  ctx.fillStyle = '#9db8d8'; ctx.font = '800 14px Georgia,serif';
  ctx.fillText('CHOOSE YOUR DESCENT  (keys 1 · 2 · 3)', VIEW_W / 2, 344);
  DIFFS.forEach((df, i) => {
    const bx = VIEW_W / 2 - 330 + i * 226;
    button(bx, 360, 210, 64, `${i + 1}. ${df.name}`, () => { G.diff = i; }, G.diff === i);
    ctx.fillStyle = '#8fa8cc'; ctx.font = 'italic 12.5px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(df.desc, bx + 105, 444);
  });
  button(VIEW_W / 2 - 150, 472, 300, 62, '▶  BEGIN THE DESCENT', startRun, true);
  ctx.fillStyle = '#7d94b5'; ctx.font = '14px Georgia,serif';
  ctx.fillText('WASD / arrows move · SHIFT sprint · click a floor tile to walk there · P pause · M mute', VIEW_W / 2, 572);
  ctx.fillText('Beat par, chart the dark, and bring the lantern home.', VIEW_W / 2, 596);
}

function draw(now) {
  buttons = [];
  ctx.clearRect(0, 0, W, H);
  if (G.screen === 'title') { drawTitle(now); return; }
  drawMaze(now);
  drawPanel(now);
  drawTopBar();
  if (G.screen === 'pause') {
    const bottom = overlayPanel('⏸ PAUSED', [
      `Depth ${G.depth + 1} — ${DEPTHS[G.depth].name}`,
      `⏱ ${fmtTime(G.time)} · 👣 ${G.steps} steps · 🔑 ${G.keysGot}/${G.keysNeed} · 🗺 ${exploredPct()}% charted`,
      'ENTER resume · R restart depth · Q title',
    ]);
    button(VIEW_W / 2 - 130, bottom + 18, 260, 52, '▶ RESUME', () => { G.screen = 'play'; }, true);
  } else if (G.screen === 'clear') {
    const s = G.clearStats, last = G.depth + 1 >= DEPTHS.length;
    const bottom = overlayPanel(last ? '✦ LANTERN HEART CLAIMED ✦' : `DEPTH ${G.depth + 1} CLEARED!`, [
      `⏱  Time ${fmtTime(s.time)}  (par ${fmtTime(s.par)}${s.timeBonus ? `, +${s.timeBonus} bonus` : ''})`,
      `👣  ${s.steps} steps    💎 ${s.gems} gems    🗺 ${s.chart}% charted (+${s.chartBonus})`,
      `⭐  Score so far: ${G.score}`,
      last ? 'One last step into the light…' : `Next: Depth ${G.depth + 2} — ${DEPTHS[G.depth + 1].name}`,
    ]);
    button(VIEW_W / 2 - 150, bottom + 18, 300, 54, last ? '✦ CLAIM THE DAWN' : '▼ DESCEND DEEPER', nextDepth, true);
  } else if (G.screen === 'dead') {
    const bottom = overlayPanel('🕯 THE LANTERN GOES OUT', [
      `Depth ${G.depth + 1} — ${DEPTHS[G.depth].name} keeps its secret… this time.`,
      `⏱ ${fmtTime(G.time)} · 👣 ${G.steps} steps · 🔑 ${G.keysGot}/${G.keysNeed} · 🗺 ${exploredPct()}% charted`,
      'The map remembers. So will you.',
    ], '#ff9a9a');
    button(VIEW_W / 2 - 270, bottom + 18, 260, 52, '↻ TRY THE DEPTH AGAIN', () => { loadDepth(G.depth); G.screen = 'play'; }, true);
    button(VIEW_W / 2 + 10, bottom + 18, 260, 52, 'TITLE', () => { G.screen = 'title'; });
  } else if (G.screen === 'victory') {
    const bottom = overlayPanel('🌅 DAWN, AT LAST', [
      'You carried the lantern through all five depths.',
      `⏱  Total time ${fmtTime(G.runTime)}    👣 ${G.runSteps} steps`,
      `⭐  Final score: ${G.score}  (${DIFFS[G.diff].name})`,
      'The sunken city keeps its maps. You keep the light.',
    ]);
    button(VIEW_W / 2 - 140, bottom + 18, 280, 54, '🏮 PLAY AGAIN', () => { G.screen = 'title'; }, true);
  }
}

// ---------- screenshot staging (?shot=title|play|deep|win) ----------
function stageShot() {
  G.diff = 1; G.seed = SEED0;
  if (SHOT === 'title') {
    loadDepth(1, false);
    // chart a good chunk so the minimap behind the title looks alive
    walkChart(0.55);
    G.screen = 'title';
  } else if (SHOT === 'play') {
    loadDepth(0, false);
    walkChart(0.42);
    G.keysGot = 1; G.unlocked = true; G.gems = 5; G.score = 450; G.time = 47; G.steps = 132; G.oil = 72;
    G.msg = 'The exit portal is OPEN — follow the beacon of light!'; G.msgT = 99;
    G.screen = 'play';
  } else if (SHOT === 'deep') {
    loadDepth(3, false);
    walkChart(0.5);
    G.keysGot = 2; G.gems = 9; G.score = 1380; G.time = 121; G.steps = 318; G.oil = 38; G.hearts = 3;
    for (const s of G.sentries) s.alert = 1;
    G.msg = 'Key 2 of 3. The portal still sleeps…'; G.msgT = 99;
    G.screen = 'play';
  } else if (SHOT === 'win') {
    loadDepth(4, false);
    walkChart(0.8);
    G.keysGot = 3; G.unlocked = true; G.gems = 13; G.score = 2640; G.time = 168; G.steps = 402;
    G.runTime = 612; G.runSteps = 1640;
    G.clearStats = { time: 168, steps: 402, gems: 13, chart: exploredPct(), timeBonus: 312, chartBonus: exploredPct() * 2, par: 220 };
    G.screen = 'clear';
  }
  // let particles/floaters settle into a lively frame
  burst(G.px + 60, G.py - 30, '#ffd166', 22, 150);
  burst(G.px - 70, G.py + 20, '#7ee0ff', 14, 120);
  for (let i = 0; i < 26; i++) update(1 / 60);
  if (SHOT === 'play' || SHOT === 'deep') G.screen = 'play';
  if (SHOT === 'win') G.screen = 'clear';
  if (SHOT === 'title') G.screen = 'title';
}
function walkChart(frac) {
  // walk the solution path partway, charting the map like a real run
  const p = pathTo(G.maze, 1, 1, G.exit.x, G.exit.y);
  if (!p) return;
  const upto = Math.max(2, Math.floor(p.length * frac));
  for (let i = 0; i < upto; i++) {
    G.px = p[i][0] * TILE + TILE / 2; G.py = p[i][1] * TILE + TILE / 2;
    markExplored();
  }
  // side detours so the chart looks explored, not a single thread
  const rng = mulberry(SEED0 * 31 + G.depth);
  for (let i = 0; i < upto; i += 3) {
    let [x, y] = p[i];
    for (let s = 0; s < 7; s++) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) =>
        G.maze.tiles[(y + dy) * G.maze.TW + (x + dx)] === 0);
      if (!opts.length) break;
      const [dx, dy] = opts[(rng() * opts.length) | 0];
      x += dx; y += dy;
      const keepX = G.px, keepY = G.py;
      G.px = x * TILE + TILE / 2; G.py = y * TILE + TILE / 2;
      markExplored();
      G.px = keepX; G.py = keepY;
    }
  }
  // park a sentry in lantern range for the shot
  if (G.sentries.length) {
    const near = p[Math.min(p.length - 1, upto + 4)];
    G.sentries[0].x = near[0] * TILE + 23; G.sentries[0].y = near[1] * TILE + 23;
    G.sentries[0].alert = 1;
  }
  markExplored();
}

// ---------- boot + loop ----------
loadDepth(0, false);
if (SHOT) stageShot();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
