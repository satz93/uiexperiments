// A 3D snowy Christmas tree: stacked matte cones, metallic ornaments, a gold star
// and pedestal, lit like a studio product shot. Snow falls, piles up on each tier,
// gathers on the ridges and rims, and slides off in clumps. Tilt (or drag) turns the tree.
import * as THREE from "./vendor/three-0.187.0.min.js";

const { RoomEnvironment } = THREE;

// ---------- Shape of the tree (world units; the floor is y = 0) ----------
// Each tier is a cone: rim radius R at height y0, tip at y0 + h. Listed bottom first.
const TIERS = [
  { R: 1.85, y0: 1.25, h: 2.4 },
  { R: 1.5, y0: 2.5, h: 2.1 },
  { R: 1.15, y0: 3.65, h: 1.8 },
];
const PEDESTAL = { r: 1.45, h: 0.22 };
const STAR_Y = 5.72;
const RIDGE = { at: 0.42, wave: 0.07, waves: 8 }; // wavy icing ridge: height on the tier, wave size, count

const SNOW = {
  flakes: 520,          // falling flakes on a phone; fewer with reduced motion
  ledgeMax: 0.13,       // snow that can rest on a ledge (rim, ridge)
  slopeMax: 0.006,      // the steep slopes keep almost nothing: snow there is on its way down
  tipMax: 0.07,         // a little cap on the very top
  K: 96,                // snow slices around each tier
  J: 28,                // snow rows up each tier's visible slope
  landAmount: 0.05,     // snow one flake adds where it lands
};

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const prefill = location.hash === "#snowy"; // start with snow already on the tree

// ---------- Renderer, scene, camera ----------
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // studio reflections
scene.environmentIntensity = 0.6;

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const LOOK = new THREE.Vector3(0, 2.95, 0);

// Soft key light from the upper left, warm; a red bounce from the backdrop
const key = new THREE.DirectionalLight(0xfff0e0, 2.4);
key.position.set(-4, 9, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 7, bottom: -1, near: 1, far: 25 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.02;
key.shadow.radius = 4;
scene.add(key);
scene.add(new THREE.HemisphereLight(0xffd9d2, 0x4a0b12, 0.45));

// Invisible floor that only shows the tree's soft shadow
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.3 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ---------- Materials ----------
const teal = new THREE.MeshStandardMaterial({ color: 0x1d5e56, roughness: 0.72 });
const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.28, metalness: 1 });
const goldSatin = new THREE.MeshStandardMaterial({ color: 0xc8963a, roughness: 0.38, metalness: 1 });
const silver = new THREE.MeshStandardMaterial({ color: 0xe2e2e2, roughness: 0.2, metalness: 1 });
const ruby = new THREE.MeshStandardMaterial({ color: 0x8e1820, roughness: 0.3, metalness: 0.65 });
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.95 });

const tree = new THREE.Group();
scene.add(tree);
const solid = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

// ---------- Pedestal and trunk ----------
const pedestalProfile = [
  [0, 0], [PEDESTAL.r - 0.05, 0], [PEDESTAL.r, 0.03], [PEDESTAL.r, PEDESTAL.h - 0.03],
  [PEDESTAL.r - 0.03, PEDESTAL.h], [0, PEDESTAL.h],
].map(([x, y]) => new THREE.Vector2(x, y));
tree.add(solid(new THREE.Mesh(new THREE.LatheGeometry(pedestalProfile, 96), gold)));

const trunkH = TIERS[0].y0 + 0.1 - PEDESTAL.h;
const trunk = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, trunkH, 48), goldSatin));
trunk.position.y = PEDESTAL.h + trunkH / 2;
tree.add(trunk);

// ---------- Tiers ----------
const radiusAt = (t, y) => t.R * (1 - (y - t.y0) / t.h); // cone surface radius at height y

TIERS.forEach((t) => {
  // Profile: underside, a softly rounded rim, the slope, a rounded tip
  const pts = [[0, t.y0 + 0.14], [t.R * 0.9, t.y0 + 0.01], [t.R - 0.01, t.y0], [t.R + 0.012, t.y0 + 0.025]];
  for (let i = 1; i <= 10; i++) {
    const y = t.y0 + 0.045 + (i / 10) * (t.h - 0.12);
    pts.push([Math.max(0.05, radiusAt(t, y)), y]);
  }
  pts.push([0.025, t.y0 + t.h - 0.02], [0, t.y0 + t.h]);
  const cone = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96);
  tree.add(solid(new THREE.Mesh(cone, teal)));

  // Wavy "icing" ridge around the cone
  const yb = t.y0 + RIDGE.at * t.h;
  const ridgePts = [];
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    const y = yb + RIDGE.wave * Math.sin(RIDGE.waves * a);
    const r = radiusAt(t, y) + 0.012;
    ridgePts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
  }
  const ridge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ridgePts, true), 320, 0.045, 10, true);
  tree.add(solid(new THREE.Mesh(ridge, teal)));
});

// ---------- Ornaments: [angle, height along the tier (0 = rim, 1 = tip), material] ----------
const ORNAMENTS = [
  [[0.3, 0.18, gold], [1.4, 0.12, ruby], [2.5, 0.3, silver], [3.7, 0.15, gold], [4.8, 0.28, ruby], [5.7, 0.2, silver]],
  [[0.9, 0.2, silver], [2.0, 0.34, gold], [3.2, 0.18, ruby], [4.3, 0.3, silver], [5.4, 0.15, gold]],
  [[0.4, 0.34, ruby], [1.9, 0.2, silver], [3.4, 0.4, gold], [4.9, 0.25, ruby]],
];
const ballGeo = new THREE.SphereGeometry(0.13, 32, 16);
ORNAMENTS.forEach((list, ti) => {
  const t = TIERS[ti];
  for (const [a, f, mat] of list) {
    const y = t.y0 + f * t.h, r = radiusAt(t, y) + 0.07;
    const ball = solid(new THREE.Mesh(ballGeo, mat));
    ball.position.set(r * Math.cos(a), y, r * Math.sin(a));
    tree.add(ball);
  }
});

// ---------- Star ----------
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.14 : 0.31;
  const x = r * Math.cos(a), y = r * Math.sin(a);
  i ? starShape.lineTo(x, y) : starShape.moveTo(x, y);
}
const starGeo = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.06, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 5, curveSegments: 4,
});
starGeo.center();
const star = solid(new THREE.Mesh(starGeo, gold));
star.position.y = STAR_Y;
tree.add(star);

// ---------- Snow on the tiers ----------
// Each tier keeps a grid of snow depths: K slices around, J+1 rows up the part you can see.
const K = SNOW.K, J = SNOW.J;
const smooth = (u) => u * u * (3 - 2 * u);
const caps = TIERS.map((t, ti) => {
  const top = ti < TIERS.length - 1 ? TIERS[ti + 1].y0 + 0.06 : t.y0 + t.h;
  const rowY = (j) => t.y0 + 0.012 + (j / J) * (top - t.y0 - 0.012);
  // How much snow each cell can hold. The cones are too steep for snow to stay,
  // so it slides down until it reaches a ledge: the wavy ridge or the rim.
  const isTop = ti === TIERS.length - 1;
  const max = new Float32Array(K * (J + 1));
  for (let k = 0; k < K; k++) {
    const a = ((k + 0.5) / K) * Math.PI * 2;
    const ridgeY = t.y0 + RIDGE.at * t.h + RIDGE.wave * Math.sin(RIDGE.waves * a);
    for (let j = 0; j <= J; j++) {
      const y = rowY(j), u = (y - t.y0) / t.h;
      let m = SNOW.slopeMax;
      const aboveRidge = y - ridgeY;                         // snow drifts against the top of the ridge
      if (aboveRidge > -0.02 && aboveRidge < 0.13) m = SNOW.ledgeMax * smooth(1 - Math.abs(aboveRidge - 0.05) / 0.08 * 0.6);
      if (y - t.y0 < 0.14) m = SNOW.ledgeMax * (1 - (y - t.y0) / 0.3);  // the rim
      if (isTop && u > 0.82) m = Math.max(m, SNOW.tipMax * smooth(Math.min(1, (u - 0.82) / 0.1)) * smooth(Math.min(1, (1 - u) / 0.05 + 0.3)));
      max[k * (J + 1) + j] = m;
    }
  }
  // Fixed lumpiness so the snow looks hand-piled, not machined
  const lump = new Float32Array(K * (J + 1));
  for (let k = 0; k < K; k++) for (let j = 0; j <= J; j++) {
    const a = (k / K) * Math.PI * 2;
    lump[k * (J + 1) + j] = 1 + 0.16 * Math.sin(3 * a + ti * 1.7 + j * 0.4) + 0.1 * Math.sin(7 * a + ti + j * 0.9);
  }
  const depth = new Float32Array(K * (J + 1));
  if (prefill) depth.forEach((_, i) => { depth[i] = max[i] * 0.85; });

  // Mesh: one extra row hangs over the rim as a little lip of snow
  const rows = J + 2, cols = K + 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rows * cols * 3), 3));
  const index = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    index.push(a, d, b, b, d, e);
  }
  geo.setIndex(index);
  const mesh = solid(new THREE.Mesh(geo, snowMat));
  mesh.frustumCulled = false;
  tree.add(mesh);
  return { t, ti, top, rowY, max, lump, depth, spill: new Float32Array(K), geo, mesh, rows, cols };
});

const at = (k, j) => ((k + K) % K) * (J + 1) + j;

function updateCapMesh(cap) {
  const { t, rowY, depth, lump, geo, cols } = cap;
  const pos = geo.attributes.position.array;
  const ny = t.R / t.h;
  for (let c = 0; c < cols; c++) {
    const k = c % K, a = (c / K) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const nl = Math.hypot(1, ny);
    // Lip row: curls over the rim when there is snow, hides inside the cone when there isn't
    const d0 = depth[at(k, 0)] * lump[at(k, 0)];
    const lr = t.R - 0.03 + d0 * 0.75, ly = t.y0 + 0.03 - d0 * 0.6;
    let p = c * 3;
    pos[p] = lr * ca; pos[p + 1] = ly; pos[p + 2] = lr * sa;
    for (let j = 0; j <= J; j++) {
      const y = rowY(j), r = radiusAt(t, y);
      const d = depth[at(k, j)] * lump[at(k, j)] - 0.008; // no snow: tucked just under the surface
      p = ((j + 1) * cols + c) * 3;
      pos[p] = r * ca + (ca / nl) * d;
      pos[p + 1] = y + (ny / nl) * d;
      pos[p + 2] = r * sa + (sa / nl) * d;
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
}

// ---------- Where does a flake land? (tree-local cylinder coordinates) ----------
function sliceOf(x, z) {
  const a = Math.atan2(z, x) - tree.rotation.y;
  const u = ((a / (Math.PI * 2)) % 1 + 1) % 1;
  return Math.floor(u * K) % K;
}

function deposit(cap, k, j, amount) {
  const w = [[0, 0, 0.4], [1, 0, 0.1], [-1, 0, 0.1], [0, 1, 0.1], [0, -1, 0.1],
             [1, 1, 0.05], [-1, 1, 0.05], [1, -1, 0.05], [-1, -1, 0.05]];
  for (const [dk, dj, f] of w) {
    const jj = j + dj;
    if (jj < 0 || jj > J) continue;
    const i = at(k + dk, jj);
    // A full ledge takes no more; a slope briefly holds fresh snow while it slides
    const room = cap.max[i] > SNOW.slopeMax * 2 ? cap.max[i] : cap.max[i] + 0.03;
    cap.depth[i] = Math.max(cap.depth[i], Math.min(room, cap.depth[i] + amount * f));
  }
}

// Returns true if the flake (radius s) at world (x, y, z) hit something and should be recycled
function land(x, y, z, s, amount) {
  const r = Math.hypot(x, z);
  if (Math.abs(y - STAR_Y) < 0.32 && r < 0.32) return true; // the star catches it
  if (r < 0.34 && y < TIERS[0].y0) return true;             // the trunk
  for (let ti = caps.length - 1; ti >= 0; ti--) {           // top tier first
    const cap = caps[ti], t = cap.t;
    if (y < t.y0 - 0.02 || y > cap.top || r > t.R + 0.25) continue;
    const j = Math.max(0, Math.min(J, Math.round(((y - t.y0) / (cap.top - t.y0)) * J)));
    const k = sliceOf(x, z);
    const surface = radiusAt(t, Math.max(y, t.y0)) + cap.depth[at(k, j)];
    if (r <= surface + s) { deposit(cap, k, j, amount); return true; }
  }
  if (y <= PEDESTAL.h + s && r < PEDESTAL.r) return true;
  return y < 0;
}

// ---------- Snow physics on the tiers ----------
const clumps = [];
function slide(dt, shake) {
  for (const cap of caps) {
    const { depth, max, spill, t } = cap;
    for (let k = 0; k < K; k++) {
      // Bottom row first, so snow moves one row per frame
      for (let j = 0; j <= J; j++) {
        const i = at(k, j), d = depth[i], m = max[i];
        if (d <= 0) continue;
        let out = 0;
        if (d > m) out += (d - m) * Math.min(1, 2.5 * dt); // too deep for this spot: slides down
        out += d * shake * dt;                           // a sharp tilt shakes snow loose
        out = Math.min(out, d);
        depth[i] -= out;
        if (j === 0) spill[k] += out; else depth[at(k, j - 1)] += out;
      }
      // Smooth neighbouring slices so the snow stays soft, without overfilling either one
      for (let j = 0; j <= J; j++) {
        const i = at(k, j), n = at(k + 1, j), diff = depth[i] - depth[n];
        if (Math.abs(diff) < 0.03) continue;
        const [from, to] = diff > 0 ? [i, n] : [n, i];
        const move = Math.min(Math.abs(diff) * 0.15, Math.max(0, max[to] - depth[to]));
        depth[from] -= move; depth[to] += move;
      }
      // Enough snow off the rim falls as a clump
      if (spill[k] > 0.05) {
        const a = ((k + 0.5) / K) * Math.PI * 2 + tree.rotation.y, r = t.R + 0.08;
        if (clumps.length < 90) {
          clumps.push({
            x: r * Math.cos(a), y: t.y0 - 0.02, z: r * Math.sin(a),
            vx: Math.cos(a) * 0.35, vy: 0, vz: Math.sin(a) * 0.35,
            s: 0.035 + Math.min(0.04, spill[k] * 0.25), amount: spill[k],
          });
        }
        spill[k] = 0;
      }
    }
  }
}

// ---------- Falling snow ----------
const flakeCount = reduceMotion ? 150 : SNOW.flakes;
const flakeMesh = new THREE.InstancedMesh(
  new THREE.IcosahedronGeometry(1, 1),
  new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  flakeCount,
);
flakeMesh.frustumCulled = false;
scene.add(flakeMesh);
const clumpMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), snowMat, 90);
clumpMesh.frustumCulled = false;
clumpMesh.castShadow = true;
scene.add(clumpMesh);

let spanX = 4; // half-width of the snowy area, set by the camera fit
const rand = (a, b) => a + Math.random() * (b - a);
function newFlake(f, anywhere) {
  f.x = rand(-spanX, spanX);
  f.z = rand(-3, 3.5);
  f.y = anywhere ? rand(0, 8.5) : rand(8, 9.5);
  f.s = rand(0.016, 0.04);
  f.v = rand(0.45, 0.95);
  f.phase = rand(0, Math.PI * 2);
  return f;
}
const flakes = Array.from({ length: flakeCount }, () => newFlake({}, true));

const m4 = new THREE.Matrix4();
function placeInstances(mesh, list) {
  list.forEach((f, i) => { m4.makeScale(f.s, f.s, f.s).setPosition(f.x, f.y, f.z); mesh.setMatrixAt(i, m4); });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
}

// ---------- Tilt: gyroscope, with drag as a fallback ----------
let tilt = 0, tiltTarget = 0, prevTilt = 0, spin = 0.35;
const clamp = (v) => Math.max(-1, Math.min(1, v));
const tiltBtn = document.getElementById("tilt");
let sensorLive = false;

function onOrientation(e) {
  if (e.gamma == null) return;
  if (!sensorLive) { sensorLive = true; tiltBtn.hidden = true; }
  const angle = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  let deg = e.gamma;
  if (angle === 90) deg = -e.beta;
  else if (angle === -90 || angle === 270) deg = e.beta;
  else if (angle === 180) deg = -e.gamma;
  const d = Math.abs(deg) < 4 ? 0 : deg - Math.sign(deg) * 4;
  tiltTarget = clamp(d / 40);
}
const needsPermission = typeof DeviceOrientationEvent !== "undefined" &&
  typeof DeviceOrientationEvent.requestPermission === "function";
if ("DeviceOrientationEvent" in window) window.addEventListener("deviceorientation", onOrientation);
if (needsPermission) {
  setTimeout(() => { if (!sensorLive) tiltBtn.hidden = false; }, 1000);
  tiltBtn.addEventListener("click", async () => {
    try { await DeviceOrientationEvent.requestPermission(); } catch (_) { /* drag still works */ }
    tiltBtn.hidden = true;
  });
}
let dragX = null;
addEventListener("pointerdown", (e) => { if (!sensorLive && e.target !== tiltBtn) dragX = e.clientX; });
addEventListener("pointermove", (e) => {
  if (dragX == null || sensorLive) return;
  tiltTarget = clamp((e.clientX - dragX) / (innerWidth * 0.35));
});
const endDrag = () => { if (dragX != null && !sensorLive) tiltTarget = 0; dragX = null; };
addEventListener("pointerup", endDrag);
addEventListener("pointercancel", endDrag);

// ---------- Fit the camera to the screen ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(3.5 / tanV, 2.75 / (tanV * camera.aspect));
  camera.userData.dist = dist;
  camera.updateProjectionMatrix();
  spanX = tanV * camera.aspect * dist + 1;
}
new ResizeObserver(resize).observe(canvas);
resize();

// ---------- Main loop ----------
let last = performance.now(), raf = 0, frameNo = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  tilt += (tiltTarget - tilt) * Math.min(1, dt * 4);
  const tiltSpeed = Math.abs(tilt - prevTilt) / dt;
  prevTilt = tilt;
  canvas.dataset.tilt = tilt.toFixed(2);
  if (!reduceMotion) spin += 0.12 * dt;
  tree.rotation.y = spin + tilt * 0.9;
  star.rotation.y = Math.sin(now / 1400) * 0.35;

  const dist = camera.userData.dist || 14;
  camera.position.set(tilt * 0.9, 3.6, dist);
  camera.lookAt(LOOK);

  // Falling flakes: drift, sway, wind from tilt
  const wind = tilt * 1.2;
  for (const f of flakes) {
    f.phase += dt * 1.3;
    f.y -= f.v * dt;
    f.x += (wind * (0.6 + f.v * 0.5) + Math.sin(f.phase) * 0.12) * dt;
    f.z += Math.cos(f.phase * 0.7) * 0.05 * dt;
    if (f.x > spanX) f.x -= 2 * spanX; else if (f.x < -spanX) f.x += 2 * spanX;
    if (land(f.x, f.y, f.z, f.s, SNOW.landAmount)) newFlake(f, false);
  }
  // Clumps sliding off the rims
  for (let i = clumps.length - 1; i >= 0; i--) {
    const c = clumps[i];
    c.vy -= 6 * dt;
    c.x += (c.vx + wind * 0.3) * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    if (land(c.x, c.y, c.z, c.s, c.amount)) clumps.splice(i, 1);
  }

  slide(dt, tiltSpeed > 0.9 ? Math.min(1.5, tiltSpeed - 0.9) : 0);
  caps.forEach(updateCapMesh);
  placeInstances(flakeMesh, flakes);
  placeInstances(clumpMesh, clumps);

  renderer.render(scene, camera);
  if (frameNo++ === 0) document.getElementById("loading")?.remove();
  raf = requestAnimationFrame(frame);
}

function start() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); }
document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });
start();

setTimeout(() => document.getElementById("hint")?.classList.add("gone"), 6000);
