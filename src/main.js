import * as THREE from 'three';
import * as CANNON from 'cannon-es';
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
sun.position.set(-5, 11, 3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 9, bottom: -9, near: 1, far: 30 });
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
const cup = new THREE.Group();
{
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
    cup.add(o);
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
  cup.add(st);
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
const area = { x: 2.55, z0: -1.55, z1: 3.6 };
function resize() {
  const w = innerWidth, h = innerHeight, asp = w / h;
  renderer.setSize(w, h, false);
  camera.aspect = asp;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(3.55 / (t * asp) + 1.6, 6.3 / t);
  const dir = new THREE.Vector3(0, 1.28, 1).normalize();
  const target = new THREE.Vector3(0, 0, asp < 0.8 ? -0.55 : 0.1);
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  draw();
}
const draw = () => renderer.render(scene, camera);

/* ---------- Physik ----------
   Der Flug wird vorausberechnet. Die Physik bestimmt nur, WIE die Würfel
   rollen. WELCHE Zahl oben liegt, steht vorher durch wurf() fest: Die
   Augen werden passend auf den Würfel gedreht, solange er im Becher ist. */
const TILT = 1.92;
const cupDir = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT));
const POUR = { p: new THREE.Vector3(0, 3.1, -1.7).addScaledVector(cupDir, -CUP_H), rx: TILT, rz: 0 };
const REST = { p: new THREE.Vector3(0, 0, -3.35), rx: 0, rz: 0 };
const HOLD = { p: new THREE.Vector3(0, 1.0, -2.7), rx: 0.12, rz: 0 };
const SLOTS = [[-0.4, 2.45, 0.1], [0.4, 2.2, -0.15], [0, 1.6, 0.3], [-0.33, 0.95, -0.2], [0.33, 0.8, 0.2]];

function poseCup(a, b, t) {
  const k = smooth(t);
  cup.position.lerpVectors(a.p, b.p, k);
  cup.rotation.set(a.rx + (b.rx - a.rx) * k, 0, a.rz + (b.rz - a.rz) * k);
}
function newSim() {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -34, 0) });
  world.solver.iterations = 14;
  world.defaultContactMaterial.friction = 0.22;
  world.defaultContactMaterial.restitution = 0.34;
  const plane = (x, y, z, ex, ey) => {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    b.position.set(x, y, z); b.quaternion.setFromEuler(ex, ey, 0); world.addBody(b);
  };
  plane(0, 0, 0, -Math.PI / 2, 0);
  plane(-area.x - 0.1, 0, 0, 0, Math.PI / 2);
  plane(area.x + 0.1, 0, 0, 0, -Math.PI / 2);
  plane(0, 0, area.z1 + 0.1, 0, Math.PI);
  const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TILT);
  const start = [], hits = [];
  let step = 0;
  const bodies = SLOTS.map((s, i) => {
    const lq = new THREE.Quaternion().random(), lp = new THREE.Vector3(...s);
    start.push({ p: lp, q: lq });
    const p = lp.clone().applyQuaternion(rot).add(POUR.p), q = rot.clone().multiply(lq);
    const b = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)), linearDamping: 0.12, angularDamping: 0.16 });
    b.position.set(p.x, p.y, p.z); b.quaternion.set(q.x, q.y, q.z, q.w);
    // Im Becher rutscht der Würfel nur längs; ab der Öffnung fliegt er frei
    b.speed = rnd(8.5, 11);
    b.axial = lp.y;
    b.side = rnd(-3.4, 3.4) + s[0] * 4;
    b.inside = true;
    b.collisionResponse = false;
    b.addEventListener('collide', (e) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v > 1.2 && !b.inside && !e.body.inside) hits.push({ t: step / 120, v, dice: e.body.mass > 0 });
    });
    world.addBody(b);
    return b;
  });
  const frames = [];
  let calm = 0;
  return {
    start, hits, frames,
    // liefert 'ok', 'bad' oder null (rechnet noch)
    advance(n) {
      while (n--) {
        if (step % 2 === 0) frames.push(bodies.map((b) => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]));
        bodies.forEach((b) => {
          if (!b.inside) return;
          if (b.axial > CUP_H - 0.1) {
            b.inside = false;
            b.collisionResponse = true;
            b.velocity.set(b.side, cupDir.y * b.speed, cupDir.z * b.speed);
            b.angularVelocity.set(rnd(2, 14), rnd(-8, 8), rnd(-9, 9));
            return;
          }
          b.axial += b.speed / 120;
          b.velocity.set(0, cupDir.y * b.speed + 34 / 120, cupDir.z * b.speed - world.gravity.z / 120);
          b.angularVelocity.set(3, 0, 0);
        });
        world.gravity.z = step < 85 ? 11 : 0; // Schwung nach vorn aus dem Becher
        world.step(1 / 120); step++;
        calm = bodies.every((b) => b.velocity.length() < 0.12 && b.angularVelocity.length() < 0.15) ? calm + 1 : 0;
        if (calm > 10) {
          const flat = bodies.every((b) => {
            const q = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
            return topValue(q).dot > 0.998 && Math.abs(b.position.y - HALF) < 0.04
              && b.position.z > area.z0 && Math.abs(b.position.x) < area.x && b.position.z < area.z1;
          });
          return flat ? 'ok' : 'bad';
        }
        if (step > 480) return 'bad';
      }
      return null;
    },
  };
}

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

/* ---------- Ablauf ---------- */
let busy = false;
const stats = [0, 0, 0, 0, 0, 0];

function loop(fn) {
  return new Promise((done) => {
    let t0 = null, last = 0;
    const tick = (now) => {
      if (t0 === null) { t0 = now; last = now; }
      const more = fn((now - t0) / 1000, Math.min(0.05, (now - last) / 1000));
      last = now;
      draw();
      if (more === false) done(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function roll() {
  if (busy) return;
  busy = true;
  audioOn();
  $('roll').disabled = true;
  $('roll').textContent = 'Würfelt …';
  $('sum').classList.add('off');

  const result = Array.from({ length: N }, wurf);
  let sim = newSim(), ready = false;
  const compute = (n) => {
    if (ready) return;
    const s = sim.advance(n);
    if (s === 'ok') ready = true; else if (s === 'bad') sim = newSim();
  };

  if (reduced) while (!ready) compute(200);
  else {
    // 1. Würfel springen in den Becher
    const from = dice.map((d) => ({ p: d.position.clone(), q: d.quaternion.clone() }));
    const spin = dice.map(() => new THREE.Quaternion().random());
    const inCup = SLOTS.map((s) => new THREE.Vector3(...s));
    let popped = 0;
    await loop((t) => {
      compute(30);
      let n = 0;
      dice.forEach((d, i) => {
        const k = clamp01((t - i * 0.055) / 0.36);
        const goal = inCup[i].clone().add(REST.p).setY(inCup[i].y * 0.75);
        const e = smooth(k);
        d.position.lerpVectors(from[i].p, goal, e);
        d.position.y += Math.sin(Math.PI * Math.pow(k, 0.85)) * 3.1;
        d.quaternion.slerpQuaternions(from[i].q, spin[i], e);
        if (k >= 1) n++;
      });
      if (n > popped) { popped = n; knock(620, 0.5, 0.07); }
      return n < N;
    });

    // 2. Schütteln – läuft, bis der Flug fertig berechnet ist
    const at = dice.map((d) => d.position.clone().sub(cup.position));
    const wob = dice.map(() => [rnd(0, 6), rnd(0, 6), rnd(13, 19)]);
    let nextRattle = 0;
    const local = dice.map((_, i) => ({ p: at[i].clone(), q: spin[i].clone() }));
    const attach = () => {
      cup.updateMatrixWorld();
      dice.forEach((d, i) => {
        d.position.copy(local[i].p).applyMatrix4(cup.matrixWorld);
        d.quaternion.copy(cup.quaternion).multiply(local[i].q);
      });
    };
    buzz([30, 40, 30, 40, 30, 40, 30, 40, 30]);
    await loop((t, dt) => {
      compute(60);
      poseCup(REST, HOLD, t / 0.2);
      const amp = smooth(t / 0.2);
      cup.position.x += Math.sin(t * 31) * 0.27 * amp;
      cup.position.y += Math.abs(Math.sin(t * 23)) * 0.42 * amp;
      cup.rotation.z += Math.sin(t * 31 + 0.7) * 0.2 * amp;
      cup.rotation.x += Math.cos(t * 26) * 0.1 * amp;
      dice.forEach((_, i) => {
        const [a, b, f] = wob[i];
        local[i].p.set(Math.sin(t * f + a) * 0.45, 0.85 + (i % 3) * 0.5 + Math.abs(Math.sin(t * f * 0.8 + b)) * 0.35, Math.cos(t * f * 0.9 + b) * 0.45);
        local[i].q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dt * f, dt * (9 + i), dt * 6)));
      });
      if (t > nextRattle) { nextRattle = t + rnd(0.035, 0.075); knock(rnd(420, 980), rnd(0.25, 0.6), 0.06); }
      attach();
      return !(t > 0.85 && ready);
    });

    // 3. Kippen
    const a = { p: cup.position.clone(), rx: cup.rotation.x, rz: cup.rotation.z };
    const l0 = local.map((l) => ({ p: l.p.clone(), q: l.q.clone() }));
    const goalQ = fixes(sim, result).map((f, i) => sim.start[i].q.clone().multiply(f));
    await loop((t) => {
      const k = clamp01(t / 0.2), e = k * k;
      cup.position.lerpVectors(a.p, POUR.p, e);
      cup.rotation.set(a.rx + (POUR.rx - a.rx) * e, 0, a.rz * (1 - e));
      local.forEach((l, i) => {
        l.p.lerpVectors(l0[i].p, sim.start[i].p, e);
        l.q.slerpQuaternions(l0[i].q, goalQ[i], e);
      });
      attach();
      return k < 1;
    });
  }

  // 4. Rollen
  const fix = fixes(sim, result), frames = sim.frames, end = (frames.length - 1) / 60;
  const hits = sim.hits.slice().sort((x, y) => x.t - y.t);
  let h = 0;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const show = (t) => {
    const f = Math.min(frames.length - 1, t * 60), i0 = Math.floor(f), i1 = Math.min(frames.length - 1, i0 + 1), k = f - i0;
    dice.forEach((d, i) => {
      const A = frames[i0][i], B = frames[i1][i];
      d.position.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
      qa.set(A[3], A[4], A[5], A[6]); qb.set(B[3], B[4], B[5], B[6]);
      d.quaternion.slerpQuaternions(qa, qb, k).multiply(fix[i]);
    });
  };
  if (reduced) { show(end); draw(); }
  else {
    const total = Math.max(end, 1);
    await loop((t) => {
      show(t);
      if (t > 0.36) poseCup(POUR, REST, (t - 0.36) / 0.6);
      let burst = 0;
      while (h < hits.length && hits[h].t <= t) {
        const x = hits[h++];
        if (burst++ < 3) knock(x.dice ? 2100 : 330, Math.min(0.9, x.v * (x.dice ? 0.06 : 0.09)), x.dice ? 0.045 : 0.085);
      }
      if (burst) buzz(12);
      return t < total;
    });
  }

  // Angezeigt wird, was wirklich oben liegt
  const seen = dice.map((d) => topValue(d.quaternion).value);
  seen.forEach((n) => stats[n - 1]++);
  const sum = seen.reduce((x, y) => x + y, 0);
  $('sumval').textContent = sum;
  $('hint').hidden = true;
  $('sum').hidden = false;
  $('sum').classList.remove('off');
  $('live').textContent = `${seen.join(', ')}. Summe ${sum}.`;
  $('roll').textContent = 'Würfeln';
  $('roll').disabled = false;
  busy = false;
  window.__last = { result, seen };
}

// Dreht die gewürfelte Zahl auf die Seite, die am Ende oben liegt
function fixes(sim, result) {
  return sim.frames[sim.frames.length - 1].map((B, i) => {
    const q = new THREE.Quaternion(B[3], B[4], B[5], B[6]);
    return new THREE.Quaternion().setFromUnitVectors(axisOf(result[i]), topValue(q).axis);
  });
}

/* ---------- Bedienung ---------- */
$('roll').addEventListener('click', roll);
canvas.addEventListener('click', roll);
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !$('fair').open && e.target.tagName !== 'BUTTON') { e.preventDefault(); roll(); }
});
$('snd').addEventListener('click', () => {
  sound = !sound;
  $('snd').setAttribute('aria-pressed', sound);
  $('snd').textContent = sound ? 'Ton an' : 'Ton aus';
  audioOn();
});

// Handy schütteln
let shakeOn = false, lastShake = 0, shakes = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null) return;
  const now = Date.now();
  if (Math.abs(Math.hypot(a.x, a.y, a.z) - 9.8) > 11) {
    shakes = now - lastShake < 600 ? shakes + 1 : 1;
    lastShake = now;
    if (shakes >= 3 && !$('fair').open) { shakes = 0; roll(); }
  }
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
  $('shake').textContent = shakeOn ? 'Schütteln an' : 'Schütteln aus';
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
poseCup(REST, REST, 0);
[[-1.55, 0.2, 0.3], [0.05, -0.3, -0.25], [1.6, 0.35, 0.5], [-0.8, 1.9, -0.4], [0.95, 2.0, 0.15]].forEach(([x, z, yaw], i) => {
  dice[i].position.set(x, HALF, z);
  dice[i].quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    .multiply(new THREE.Quaternion().setFromUnitVectors(axisOf(i + 1), AXES[2]));
});
addEventListener('resize', resize);
resize();
