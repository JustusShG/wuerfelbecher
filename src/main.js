import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* ---------- Zufall: jede Zahl exakt 1/6 ----------
   Ein Zufallsbyte hat 256 Werte. 252 ist durch 6 teilbar, 252–255 werden
   verworfen – so ist jede Zahl exakt gleich wahrscheinlich. */
const pool = new Uint8Array(4096);
let poolPos = pool.length;
function wurf() {
  for (;;) {
    if (poolPos >= pool.length) { crypto.getRandomValues(pool); poolPos = 0; }
    const b = pool[poolPos++];
    if (b < 252) return (b % 6) + 1;
  }
}

const $ = (id) => document.getElementById(id);
const N = 5, HALF = 0.5;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Szene ---------- */
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#3a1019');
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.38;

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
const sun = new THREE.DirectionalLight('#fff0dc', 2.7);
sun.position.set(-9, 20, 6.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 9, bottom: -9, near: 1, far: 45 });
sun.shadow.radius = 4;
sun.shadow.normalBias = 0.03;
scene.add(sun);

/* ---------- Texturen (alles gezeichnet, keine Bilddateien) ---------- */
function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ledernarbung: Zellrauschen, Zellgrenzen werden zu Furchen
function leather() {
  const S = 256, G = 22, cell = S / G, pts = [];
  for (let i = 0; i < G * G; i++) pts.push([Math.random(), Math.random(), Math.random()]);
  const [cc, cx] = makeCanvas(S), [bc, bx] = makeCanvas(S);
  const ci = cx.createImageData(S, S), bi = bx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    let d1 = 1e9, d2 = 1e9, tone = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((gy + j + G) % G) * G + ((gx + i + G) % G)];
      const d = Math.hypot((gx + i + p[0]) * cell - x, (gy + j + p[1]) * cell - y);
      if (d < d1) { d2 = d1; d1 = d; tone = p[2]; } else if (d < d2) d2 = d;
    }
    const e = smooth((d2 - d1) / 4.5), k = (y * S + x) * 4;
    const l = 0.86 + 0.14 * e + (tone - 0.5) * 0.05 + (Math.random() - 0.5) * 0.03;
    ci.data[k] = 216 * l; ci.data[k + 1] = 183 * l; ci.data[k + 2] = 138 * l; ci.data[k + 3] = 255;
    bi.data[k] = bi.data[k + 1] = bi.data[k + 2] = 70 + 165 * e + tone * 20; bi.data[k + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); bx.putImageData(bi, 0, 0);
  return [cc, bc];
}

function felt() {
  const S = 256, [c, g] = makeCanvas(S);
  g.fillStyle = '#74202f'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * S, y = Math.random() * S, a = Math.random() * 6.28;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,170,170,.07)' : 'rgba(20,0,5,.13)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke();
  }
  return c;
}

const table = new THREE.Mesh(
  new THREE.PlaneGeometry(90, 90),
  new THREE.MeshStandardMaterial({ map: tex(felt(), 26, 26), roughness: 1, envMapIntensity: 0.5 }),
);
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(table);

/* ---------- Becher ---------- */
const CUP_H = 3.1, R0 = 1.18, R1 = 1.42;
const cup = new THREE.Group(); // Ursprung = Bechermitte
const K = 1.55, H = CUP_H * K;
{
  const body = new THREE.Group();
  body.scale.setScalar(K); body.position.y = -H / 2;
  cup.add(body);
  const [lc, lb] = leather();
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex(lc, 5, 2), bumpMap: tex(lb, 5, 2, false), bumpScale: 2.2,
    roughness: 0.58, clearcoat: 0.12, clearcoatRoughness: 0.55,
  });
  const trim = new THREE.MeshPhysicalMaterial({
    color: '#e6cfae', map: tex(lc, 12, 0.5), bumpMap: tex(lb, 12, 0.5, false), bumpScale: 1.6, roughness: 0.55,
  });
  const inner = new THREE.MeshStandardMaterial({ color: '#5b3a22', roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  const thread = new THREE.MeshStandardMaterial({ color: '#fbf1dc', roughness: 0.8 });
  const rAt = (y) => R0 + (R1 - R0) * (y / CUP_H);
  const v = (r, y) => new THREE.Vector2(r, y);
  const add = (geo, m) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = o.receiveShadow = true;
    body.add(o);
    return o;
  };
  add(new THREE.LatheGeometry([v(R0 - 0.06, 0), v(R0, 0.06), v(rAt(CUP_H), CUP_H)], 80), mat);
  add(new THREE.LatheGeometry([v(0, 0.16), v(R0 - 0.13, 0.16), v(R1 - 0.13, CUP_H)], 64), inner);
  add(new THREE.CircleGeometry(R0 - 0.05, 64).rotateX(Math.PI / 2), trim);
  // Bänder oben und unten, leicht aufgesetzt
  const band = (y0, y1) => add(new THREE.LatheGeometry([
    v(rAt(y0), y0), v(rAt(y0) + 0.055, y0 + 0.04), v(rAt(y1) + 0.055, y1 - 0.04), v(rAt(y1), y1),
  ], 80), trim);
  band(0.02, 0.44);
  band(CUP_H - 0.46, CUP_H);
  const rim = add(new THREE.TorusGeometry(R1 - 0.06, 0.1, 14, 80), trim);
  rim.rotation.x = Math.PI / 2; rim.position.y = CUP_H;

  // Nähte
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const list = [];
  const ring = (y, count) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2, r = rAt(y) + 0.06;
      q.setFromEuler(e.set(0, -a, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      list.push(m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, one).clone());
    }
  };
  ring(0.36, 50); ring(CUP_H - 0.38, 56);
  // Senkrechte Doppelnaht, schräg vorn
  for (const da of [-0.075, 0.075]) for (let y = 0.6; y < CUP_H - 0.55; y += 0.17) {
    const a = 1.05 + da, r = rAt(y) + 0.008;
    q.setFromEuler(e.set(0, -a, 0));
    list.push(m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, one).clone());
  }
  const st = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.022, 0.085, 3, 6), thread, list.length);
  list.forEach((mm, i) => st.setMatrixAt(i, mm));
  st.castShadow = true;
  body.add(st);
}
scene.add(cup);

/* ---------- Würfel ---------- */
const PIPS = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};
function face(n) {
  const S = 256, [c, g] = makeCanvas(S);
  g.fillStyle = '#f8f0df'; g.fillRect(0, 0, S, S);
  const r = n === 1 ? 31 : 25;
  for (const [x, y] of PIPS[n]) {
    const px = S / 2 + x * 61, py = S / 2 + y * 61;
    const gr = g.createRadialGradient(px, py - 9, 2, px, py, r);
    gr.addColorStop(0, '#0d0a0a'); gr.addColorStop(0.8, '#231b1a'); gr.addColorStop(1, '#54453f');
    g.fillStyle = gr;
    g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
  }
  return new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: 0.42, clearcoat: 0.12, clearcoatRoughness: 0.4 });
}
// Seiten +x −x +y −y +z −z; gegenüberliegende Augen ergeben immer 7
const SIDES = [3, 4, 1, 6, 2, 5];
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((a) => new THREE.Vector3(...a));
const axisOf = (n) => AXES[SIDES.indexOf(n)];
const faceMats = SIDES.map(face);
const dieGeo = new RoundedBoxGeometry(1, 1, 1, 5, 0.13);
const dice = Array.from({ length: N }, () => {
  const o = new THREE.Mesh(dieGeo, faceMats);
  o.castShadow = o.receiveShadow = true;
  scene.add(o);
  return o;
});
function topValue(q) {
  let best = 0, bd = -2;
  AXES.forEach((a, i) => { const d = a.clone().applyQuaternion(q).y; if (d > bd) { bd = d; best = i; } });
  return { value: SIDES[best], axis: AXES[best], dot: bd };
}

/* ---------- Kamera ---------- */
function resize() {
  const w = innerWidth, h = innerHeight, asp = w / h;
  renderer.setSize(w, h, false);
  camera.aspect = asp;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(3.6 / (t * asp) + 1.6, 6.6 / t);
  const dir = new THREE.Vector3(0, 1.28, 1).normalize();
  const target = new THREE.Vector3(0, 0, asp < 0.8 ? -1.1 : -1.6);
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  draw();
}
const draw = () => renderer.render(scene, camera);

/* ---------- Klang ---------- */
let ac = null, noise = null, sound = true;
function audioOn() {
  if (!sound) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ac) {
    ac = new AC();
    noise = ac.createBuffer(1, ac.sampleRate * 0.12, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
function knock(freq, vol, len) {
  if (!sound || !ac || ac.state !== 'running') return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq * rnd(0.85, 1.18); f.Q.value = 3.2;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  s.connect(f).connect(g).connect(ac.destination);
  s.start(t); s.stop(t + len);
}
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* nicht unterstützt */ } };

/* ---------- Haltungen des Bechers ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const DOWN = { p: V(0, H / 2, 0), rx: -Math.PI };                  // steht verdeckt
const OPEN = { p: V(0, H / 2 + 3, -4.7), rx: -Math.PI - 0.3 };     // hochgehalten, gibt alle Würfel frei
const HOLD = { p: V(0, H / 2 + 1.1, -0.6), rx: 0.2 };              // beim Schütteln

/* Fünfeck: Nachbarn liegen immer weiter auseinander als ihre Diagonale –
   die Würfel überdecken sich nie und passen immer unter den Becher. */
function layout(values) {
  const turn = rnd(0, Math.PI * 2);
  return values.map((n, i) => {
    const a = turn + (i / N) * Math.PI * 2, q = new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, Math.PI * 2));
    return {
      p: V(Math.cos(a) * 1.22, HALF, Math.sin(a) * 1.22),
      q: q.multiply(new THREE.Quaternion().setFromUnitVectors(axisOf(n), UP)),
    };
  });
}
const toLocal = (o) => {
  const inv = cup.quaternion.clone().invert();
  return { p: o.p.clone().sub(cup.position).applyQuaternion(inv), q: inv.clone().multiply(o.q) };
};
function attach(loc) {
  dice.forEach((d, i) => {
    d.position.copy(loc[i].p).applyQuaternion(cup.quaternion).add(cup.position);
    d.quaternion.copy(cup.quaternion).multiply(loc[i].q);
  });
}

/* ---------- Ablauf ----------
   down: Becher steht (lift 0–1 = hochgehalten) · shake: in der Hand · slam: wird umgestülpt */
let mode = 'down', lift = 0, lifted = false, tMode = 0, wantSlam = false;
let values = Array.from({ length: N }, wurf), counted = false;
let loc = [], from = [], goal = [];
const hand = { x: 0, y: 0, cx: 0, cy: 0, energy: 0 };
const wob = dice.map((_, i) => [rnd(0, 6), rnd(0, 6), rnd(13, 19), i]);
let phase = 0, rattleIn = 0, flip = { p: DOWN.p, rx: DOWN.rx, rz: 0 };
const stats = [0, 0, 0, 0, 0, 0];

function place(list) {
  list.forEach((o, i) => { dice[i].position.copy(o.p); dice[i].quaternion.copy(o.q); });
}
function startShake() {
  if (mode !== 'down') return;
  lifted = false; showResult(false);
  flip = { p: cup.position.clone(), rx: cup.rotation.x, rz: 0 };
  from = dice.map((d) => toLocal({ p: d.position, q: d.quaternion }));
  loc = from.map((o) => ({ p: o.p.clone(), q: o.q.clone() }));
  lift = 0; mode = 'shake'; tMode = 0; wantSlam = false; hand.energy = 1;
  hint('Loslassen zum Umstülpen');
  run();
}
function startSlam() {
  // Hier fällt die Entscheidung: fünf unabhängige Zufallszahlen
  values = Array.from({ length: N }, wurf); counted = false;
  mode = 'slam'; tMode = 0;
  flip = { p: cup.position.clone(), rx: cup.rotation.x, rz: cup.rotation.z };
  from = loc.map((o) => ({ p: o.p.clone(), q: o.q.clone() }));
  const target = layout(values);
  const inv = new THREE.Quaternion().setFromEuler(new THREE.Euler(DOWN.rx, 0, 0)).invert();
  goal = target.map((o) => ({ p: o.p.clone().sub(DOWN.p).applyQuaternion(inv), q: inv.clone().multiply(o.q) }));
}
function setLift(on) {
  if (on === lifted || (on && mode !== 'down')) return;
  lifted = on;
  if (on) { knock(520, 0.2, 0.06); hint('Loslassen zum Zudecken'); } else hint();
  showResult(on);
  run();
}

function frame(dt) {
  tMode += dt;
  if (mode === 'down') {
    const to = lifted ? 1 : 0, before = lift;
    lift = reduced ? to : lift + (to - lift) * (1 - Math.exp(-dt * 15));
    if (Math.abs(to - lift) < 0.002) lift = to;
    if (!to && before > 0.04 && lift <= 0.04) thud(0.5);
    cup.position.set(0, DOWN.p.y + (OPEN.p.y - DOWN.p.y) * Math.sqrt(lift), OPEN.p.z * lift);
    cup.rotation.set(DOWN.rx + (OPEN.rx - DOWN.rx) * lift, 0, 0);
    return lift !== to;
  }
  if (mode === 'shake') {
    const k = smooth(tMode / 0.3), ease = 1 - Math.exp(-dt * 22);
    const vx = (hand.x - hand.cx) * ease, vy = (hand.y - hand.cy) * ease;
    hand.cx += vx; hand.cy += vy;
    const speed = Math.hypot(vx, vy) / Math.max(dt, 0.004);
    hand.energy = Math.max(hand.energy * Math.exp(-dt * 5), Math.min(1, speed / 9));
    const E = Math.max(hand.energy, k < 1 ? 0.6 : 0);
    cup.position.lerpVectors(flip.p, HOLD.p, k);
    cup.position.x += hand.cx * k; cup.position.y += hand.cy * k + Math.sin(k * Math.PI) * 0.9;
    cup.rotation.set(flip.rx + (HOLD.rx - flip.rx) * k + vy * 0.5, 0, Math.max(-0.5, Math.min(0.5, -vx * 1.1)));
    phase += dt * E;
    dice.forEach((_, i) => {
      const [a, b, f] = wob[i], low = -H / 2 + 0.95 + (i % 3) * 0.72;
      const p = V(Math.sin(phase * f + a) * 0.72, low + Math.abs(Math.sin(phase * f * 0.8 + b)) * 0.75 * E, Math.cos(phase * f * 0.9 + b) * 0.72);
      loc[i].p.lerpVectors(from[i].p, p, k);
      loc[i].q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dt * f * E, dt * (9 + i) * E, dt * 6 * E)));
    });
    attach(loc);
    rattleIn -= dt * E;
    if (rattleIn < 0 && E > 0.12) { rattleIn = rnd(0.03, 0.07); knock(rnd(420, 980), rnd(0.2, 0.6) * E, 0.06); buzz(8); }
    if (wantSlam && tMode > 0.45) startSlam();
    return true;
  }
  // slam: Öffnung dreht vom Betrachter weg, damit niemand vorher etwas sieht
  const k = clamp01(tMode / 0.3), e = k * k * (2.2 - 1.2 * k);
  cup.position.lerpVectors(flip.p, DOWN.p, e);
  cup.position.y += Math.sin(k * Math.PI) * 1.5;
  cup.rotation.set(flip.rx + (DOWN.rx - flip.rx) * e, 0, flip.rz * (1 - e));
  loc.forEach((l, i) => { l.p.lerpVectors(from[i].p, goal[i].p, e); l.q.slerpQuaternions(from[i].q, goal[i].q, e); });
  attach(loc);
  if (k < 1) return true;
  mode = 'down'; lift = 0; lifted = false;
  hand.x = hand.y = hand.cx = hand.cy = 0;
  thud(1); hint();
  gesture();           // Finger schon wieder oben?
  return lifted;
}
function thud(v) { knock(170, v, 0.16); knock(420, v * 0.7, 0.08); buzz(v > 0.8 ? 35 : 12); }

let running = false, last = 0;
function run() {
  if (running) return;
  running = true; last = 0;
  const tick = (now) => {
    const dt = last ? Math.min(0.04, (now - last) / 1000) : 0.016;
    last = now;
    const more = frame(dt);
    draw();
    if (more) requestAnimationFrame(tick); else running = false;
  };
  requestAnimationFrame(tick);
}

/* ---------- Anzeige ---------- */
function hint(t) {
  document.body.classList.toggle('hand', !!t); // Becher in der Hand: Knöpfe oben ausblenden
  $('hint').innerHTML = t || '<b>Hin und her wischen</b> zum Schütteln<br><b>Hochwischen und halten</b> zum Ansehen';
}
function showResult(on) {
  $('res').classList.toggle('off', !on);
  if (!on) return;
  // Gezählt wird, was wirklich oben liegt
  const c = [0, 0, 0, 0, 0, 0];
  dice.forEach((d) => c[topValue(d.quaternion).value - 1]++);
  const groups = c.map((n, i) => [n, i + 1]).filter((g) => g[0]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  $('res').innerHTML = groups.map(([n, z]) => `<span>${n}× <b>${z}</b></span>`).join('');
  $('live').textContent = groups.map(([n, z]) => `${n} mal die ${z}`).join(', ');
  if (!counted) { counted = true; c.forEach((n, i) => { stats[i] += n; }); }
}

/* ---------- Bedienung ---------- */
let ptr = null;
// hoch = ansehen, jede andere Richtung = schütteln
function gesture() {
  if (!ptr) return;
  const dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0;
  if (!ptr.kind && mode === 'down' && Math.hypot(dx, dy) > 14) {
    ptr.kind = dy < 0 && -dy > Math.abs(dx) * 0.8 ? 'lift' : 'shake';
    if (ptr.kind === 'shake') { ptr.x0 = ptr.x; ptr.y0 = ptr.y; startShake(); }
  }
  if (ptr.kind === 'lift') setLift(true);
  if (ptr.kind === 'shake') {
    const u = 7.2 / Math.min(innerWidth, 520);
    hand.x = Math.max(-1.05, Math.min(1.05, (ptr.x - ptr.x0) * u));
    hand.y = Math.max(-0.7, Math.min(1.6, (ptr.y0 - ptr.y) * u));
  }
}
function release() {
  if (!ptr) return;
  const k = ptr.kind; ptr = null;
  if (k === 'lift') setLift(false);
  if (k === 'shake') wantSlam = true;
}
canvas.addEventListener('pointerdown', (e) => {
  if (ptr || e.button) return;
  audioOn();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* egal */ }
  ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, kind: null };
});
canvas.addEventListener('pointermove', (e) => {
  if (!ptr || e.pointerId !== ptr.id) return;
  ptr.x = e.clientX; ptr.y = e.clientY; gesture();
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (e) => { if (ptr && e.pointerId === ptr.id) release(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

// Tastatur: Leertaste halten = schütteln, Pfeil hoch halten = ansehen
let keyTimer = 0;
addEventListener('keydown', (e) => {
  if ($('fair').open || e.repeat) return;
  if (e.code === 'ArrowUp') { audioOn(); setLift(true); }
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON' && mode === 'down') {
    e.preventDefault(); audioOn(); startShake();
    keyTimer = setInterval(() => { hand.x = hand.x > 0 ? -1 : 1; }, 110);
  }
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowUp') setLift(false);
  if (e.code === 'Space' && keyTimer) { clearInterval(keyTimer); keyTimer = 0; wantSlam = true; }
});

$('snd').addEventListener('click', () => {
  sound = !sound;
  $('snd').setAttribute('aria-pressed', sound);
  $('snd').textContent = sound ? 'Ton an' : 'Ton aus';
  audioOn();
});

// Handy schütteln: Becher folgt, solange geschüttelt wird
let shakeOn = false, lastShake = 0, shakes = 0, calm = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null || ptr || $('fair').open) return;
  if (Math.abs(Math.hypot(a.x, a.y, a.z) - 9.8) < 8) return;
  const now = Date.now();
  shakes = now - lastShake < 500 ? shakes + 1 : 1;
  lastShake = now;
  if (shakes < 3) return;
  startShake();
  if (mode !== 'shake') return;
  hand.x = hand.x > 0 ? -1.1 : 1.1; hand.y = rnd(0, 0.9);
  clearTimeout(calm);
  calm = setTimeout(() => { wantSlam = true; shakes = 0; }, 420);
}
if (window.DeviceMotionEvent && matchMedia('(pointer: coarse)').matches) $('shake').hidden = false;
$('shake').addEventListener('click', async () => {
  if (!shakeOn) {
    try {
      if (DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission()) !== 'granted') throw 0;
    } catch { $('shake').textContent = 'Schütteln gesperrt'; return; }
    addEventListener('devicemotion', onMotion);
  } else removeEventListener('devicemotion', onMotion);
  shakeOn = !shakeOn;
  $('shake').setAttribute('aria-pressed', shakeOn);
  $('shake').textContent = shakeOn ? 'Handy schütteln an' : 'Handy schütteln aus';
});

// Fairness
const pct = (x) => x.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
function bars(c, label) {
  const n = c.reduce((a, b) => a + b, 0);
  $('fairlabel').textContent = n ? `${label}: ${n.toLocaleString('de-DE')} Würfel` : 'Noch kein Wurf.';
  $('bars').innerHTML = c.map((x, i) => {
    const p = n ? (100 * x) / n : 0;
    return `<li><b>${i + 1}</b><span class="track"><i style="width:${Math.min(100, p * 3)}%"></i></span><span class="p">${pct(p)}</span></li>`;
  }).join('');
}
$('openfair').addEventListener('click', () => { bars(stats, 'Deine Würfe'); $('fair').showModal(); });
$('closefair').addEventListener('click', () => $('fair').close());
$('fair').addEventListener('click', (e) => { if (e.target === $('fair')) $('fair').close(); });
$('test').addEventListener('click', () => {
  const c = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 600000; i++) c[wurf() - 1]++;
  bars(c, 'Test');
});

/* ---------- Start ---------- */
place(layout(values));
frame(0);
hint();
addEventListener('resize', resize);
resize();
window.__test = () => ({ mode, lift, values, seen: dice.map((d) => topValue(d.quaternion).value), dice: dice.map((d) => d.position.toArray()) });
