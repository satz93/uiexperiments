// A 3D Christmas tree in the style of a soft studio product render:
// plump bell-shaped foliage tiers with wavy hems, a velvety satin teal finish,
// metallic and glossy baubles, a puffy gold star, and a thick gold puck and trunk.
// Orthographic camera (no perspective), still scene: drawn once and on resize.
import * as THREE from "./vendor/three-0.187.0.min.js";

const { RoomEnvironment } = THREE;
const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

// ======================================================================
// Settings
// ======================================================================
const CAMERA_TILT_DEG = 5;   // 0 = perfectly level front view; a few degrees shows the floor shadow
const APEX_Y = 5.62;         // the tip of the tree
const ENVELOPE = 0.36;       // how fast the tree narrows toward the tip (radius per unit of height)

// Foliage tiers, bottom first. Each tier's hem sits at height y; its rim flares a little
// beyond the tree's outline; waves = bumps around the hem; the top tier runs up to the tip.
// Four tiers plus the small apex tip on top.
const TIERS = [
  { y: 1.25, flare: 0.16, waves: 9, wave: 0.07 },
  { y: 2.12, flare: 0.15, waves: 8, wave: 0.065 },
  { y: 2.92, flare: 0.14, waves: 7, wave: 0.058 },
  { y: 3.66, flare: 0.13, waves: 6, wave: 0.05 },
  { y: 4.36, flare: 0.11, waves: 5, wave: 0.042 },   // apex tip
];
const TUCK = 0.4;            // how far each tier reaches up inside the one above

const PUCK = { r: 1.32, h: 0.42, round: 0.1 };
const TRUNK = { r: 0.42, top: 1.55, round: 0.06 };
const STAR = { y: 5.93, outer: 0.34, inner: 0.16 };

const COLORS = {
  foliage: 0x154a43,   // deep pine teal
  sheen: 0x3f7e72,     // soft velvet glow at grazing angles
  gold: 0xd4af37,
  brass: 0xc5a059,
  silver: 0xdfe3e6,
  crimson: 0x7d0f1a,
};

// ======================================================================
// Renderer, scene, camera
// ======================================================================
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was removed in this Three.js; blur via shadow.radius

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // soft studio reflections
scene.environmentIntensity = 0.45;

const CENTER_Y = 3.05;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
{
  const tilt = THREE.MathUtils.degToRad(CAMERA_TILT_DEG), dist = 24;
  camera.position.set(0, CENTER_Y + Math.sin(tilt) * dist, Math.cos(tilt) * dist);
  camera.lookAt(0, CENTER_Y, 0);
}

// ======================================================================
// Lighting
// ======================================================================
// Key: warm, from the top-left-front, casting the soft shadows
const key = new THREE.DirectionalLight(0xffe6c8, 3.0);
key.position.set(-4.5, 12, 7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 8, top: 7.5, bottom: -2.5, near: 1, far: 40 }); // wide enough for the floor shadow
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.025;
key.shadow.radius = 6;
key.shadow.blurSamples = 16;
scene.add(key);

// Fill: soft, from the bottom-right, lifts the dark crevices under each tier
const fill = new THREE.DirectionalLight(0xffcfc4, 0.7);
fill.position.set(5, -1.5, 6);
scene.add(fill);

// Rim: from behind and above, a gentle halo that separates the tree from the red backdrop
const rim = new THREE.DirectionalLight(0xffe2d2, 1.8);
rim.position.set(2.5, 8, -9);
scene.add(rim);

// Warm ambient so nothing goes muddy
scene.add(new THREE.AmbientLight(0xffe2d6, 0.6));

// Floor that only shows the shadow
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.2 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Soft contact shadow right under the base, like a studio render's ambient occlusion
{
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.3)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(3.9, 3.9),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  scene.add(blob);
}

// ======================================================================
// Materials
// ======================================================================
const foliageMat = new THREE.MeshPhysicalMaterial({
  color: COLORS.foliage,
  roughness: 0.78,
  metalness: 0.06,
  sheen: 0.4,               // velvety light falloff at the edges
  sheenRoughness: 0.8,
  sheenColor: COLORS.sheen,
});
const goldMat = new THREE.MeshStandardMaterial({ color: COLORS.gold, metalness: 0.9, roughness: 0.25 });
const brassMat = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.9, roughness: 0.3 });
const ORNAMENT_MATS = {
  silver: new THREE.MeshStandardMaterial({ color: COLORS.silver, metalness: 0.85, roughness: 0.15 }),
  gold: new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.85, roughness: 0.17 }),
  crimson: new THREE.MeshPhysicalMaterial({
    color: COLORS.crimson, metalness: 0.3, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08,
  }),
};

const tree = new THREE.Group();
scene.add(tree);
const solid = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

// ======================================================================
// Helpers: a smooth surface of revolution with optional waves
// ======================================================================
// profile: [{ r, y, w }] from top to bottom; w (0..1) is how much the hem wave moves that point.
// waveFn(theta) returns { dy, dr } for a full-strength point.
function revolve(profile, segments, waveFn) {
  const cols = segments + 1, rows = profile.length;
  const pos = new Float32Array(cols * rows * 3);
  for (let c = 0; c < cols; c++) {
    const a = (c / segments) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const wv = waveFn ? waveFn(a) : { dy: 0, dr: 0 };
    profile.forEach((p, r) => {
      const rad = Math.max(0, p.r + wv.dr * p.w), y = p.y + wv.dy * p.w, i = (r * cols + c) * 3;
      pos[i] = rad * ca; pos[i + 1] = y; pos[i + 2] = rad * sa;
    });
  }
  const index = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < segments; c++) {
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    index.push(a, b, d, b, e, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Weld the seam: average normals of the first and last column so there's no visible line
  const n = geo.attributes.normal.array;
  for (let r = 0; r < rows; r++) {
    const i = (r * cols) * 3, j = (r * cols + segments) * 3;
    for (let k = 0; k < 3; k++) { const m = (n[i + k] + n[j + k]) / 2; n[i + k] = m; n[j + k] = m; }
  }
  return geo;
}

// A rounded-edge cylinder profile (for the puck and trunk), from top center down to bottom center
function roundedCylinderProfile(r, y0, y1, round, roundBottom = true) {
  const pts = [{ r: 0, y: y1 }];
  const arc = (cx, cy, a0, a1) => {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (a1 - a0) * (i / 6);
      pts.push({ r: cx + round * Math.cos(a), y: cy + round * Math.sin(a) });
    }
  };
  arc(r - round, y1 - round, Math.PI / 2, 0);                 // top edge
  if (roundBottom) arc(r - round, y0 + round, 0, -Math.PI / 2); // bottom edge
  else pts.push({ r, y: y0 });
  pts.push({ r: 0, y: y0 });
  return pts.map((p) => ({ ...p, w: 0 }));
}

// ======================================================================
// Base: thick gold puck and a stubby brass trunk
// ======================================================================
tree.add(solid(new THREE.Mesh(revolve(roundedCylinderProfile(PUCK.r, 0, PUCK.h, PUCK.round), 128), goldMat)));
tree.add(solid(new THREE.Mesh(
  revolve(roundedCylinderProfile(TRUNK.r, PUCK.h - 0.01, TRUNK.top, TRUNK.round, false), 96), brassMat)));
// A small rounded fillet where the trunk meets the puck
const fillet = solid(new THREE.Mesh(new THREE.TorusGeometry(TRUNK.r + 0.01, 0.045, 16, 96), brassMat));
fillet.rotation.x = Math.PI / 2;
fillet.position.y = PUCK.h + 0.015;
tree.add(fillet);

// ======================================================================
// Foliage tiers: plump bells with a rolled, wavy hem
// ======================================================================
const outline = (y) => ENVELOPE * (APEX_Y - y);   // the tree's overall taper

const tierShapes = TIERS.map((t, i) => {
  const isTop = i === TIERS.length - 1;
  const R = outline(t.y) + t.flare;                // hem radius
  const yTop = isTop ? APEX_Y : TIERS[i + 1].y + TUCK;
  const rTop = isTop ? 0 : outline(yTop) * 0.82;   // tucked inside the tier above
  const roll = 0.085;                              // radius of the rolled hem
  const phase = i * 1.7;

  // Body: from the top down to the hem, bowed outward like a bell
  const body = [];
  const N = 28;
  const surface = (s) => {
    // s = 0 at the top, 1 at the hem
    const y = yTop + (t.y + roll - yTop) * s;
    let r = rTop + (R - rTop) * Math.pow(s, 0.92);
    r += R * 0.055 * Math.sin(Math.PI * s) * (isTop ? 0.6 : 1);           // plump bulge
    if (isTop) r *= smooth(s / 0.06) * 0.85 + 0.15 * Math.min(1, s / 0.06); // rounded tip
    return { r, y };
  };
  for (let k = 0; k <= N; k++) {
    const s = k / N, p = surface(s);
    body.push({ ...p, w: smooth((s - 0.35) / 0.55) });
  }
  // Rolled hem: curls around and tucks underneath
  const cx = R - roll, cy = t.y + roll;
  for (let k = 1; k <= 10; k++) {
    const a = -(k / 10) * Math.PI * 1.05;            // from the outside, down and under
    body.push({ r: cx + roll * Math.cos(a), y: cy + roll * Math.sin(a), w: 1 });
  }
  // Underside: rises inward like the inside of a bell
  const under = [[0.82, 0.07], [0.62, 0.2], [0.42, 0.32], [0.24, 0.4]];
  for (const [f, dy] of under) body.push({ r: (R - 2 * roll) * f, y: t.y + dy, w: smooth((f - 0.4) / 0.4) });

  const waveFn = (a) => ({
    dy: t.wave * Math.sin(t.waves * a + phase),
    dr: t.wave * 0.45 * Math.cos(t.waves * a + phase),
  });
  tree.add(solid(new THREE.Mesh(revolve(body, 192, waveFn), foliageMat)));
  return { t, R, yTop, surface, waveFn, roll };
});

// ======================================================================
// Ornaments: nestled on the tiers, near the hems. [angle°, height on tier (0 hem .. 1 top), size, finish]
// Angle 90° faces the camera; 0° is the right edge, 180° the left.
// ======================================================================
const ORNAMENTS = [
  [[38, 0.14, 0.14, "crimson"], [102, 0.3, 0.13, "gold"], [148, 0.14, 0.15, "silver"]],
  [[28, 0.2, 0.13, "gold"], [80, 0.16, 0.14, "silver"], [135, 0.3, 0.13, "crimson"]],
  [[52, 0.24, 0.12, "silver"], [118, 0.14, 0.13, "gold"], [160, 0.34, 0.115, "crimson"]],
  [[66, 0.22, 0.11, "crimson"], [128, 0.3, 0.11, "silver"]],
  [[100, 0.3, 0.1, "gold"]],
];
const ballGeo = new THREE.SphereGeometry(1, 48, 24);
ORNAMENTS.forEach((list, ti) => {
  const { surface, waveFn, roll } = tierShapes[ti];
  for (const [deg, h, size, finish] of list) {
    const a = THREE.MathUtils.degToRad(deg);
    const s = 1 - h;                                   // surface() runs top (0) to hem (1)
    const p = surface(s), wv = waveFn(a), w = smooth((s - 0.35) / 0.55);
    const r = p.r + wv.dr * w + size * 0.72, y = p.y + wv.dy * w + size * 0.25 + (h < 0.15 ? roll : 0);
    const ball = solid(new THREE.Mesh(ballGeo, ORNAMENT_MATS[finish]));
    ball.scale.setScalar(size);
    ball.position.set(r * Math.cos(a), y, r * Math.sin(a));
    tree.add(ball);
  }
});

// ======================================================================
// Star: puffy, rounded, satin gold
// ======================================================================
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? STAR.inner : STAR.outer;
  const x = r * Math.cos(a), y = r * Math.sin(a);
  i ? starShape.lineTo(x, y) : starShape.moveTo(x, y);
}
const starGeo = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.04, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.065, bevelSegments: 12, curveSegments: 6,
});
starGeo.center();
starGeo.computeVertexNormals();
const star = solid(new THREE.Mesh(starGeo, goldMat));
star.position.y = STAR.y;
tree.add(star);

// ======================================================================
// Fit to the screen and draw
// ======================================================================
const VIEW = { halfH: 3.6, halfW: 2.3 }; // space around the tree, in world units

function render() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  const halfH = Math.max(VIEW.halfH, VIEW.halfW / aspect);
  Object.assign(camera, { left: -halfH * aspect, right: halfH * aspect, top: halfH, bottom: -halfH });
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  document.getElementById("loading")?.remove();
}
new ResizeObserver(render).observe(canvas);
render();
