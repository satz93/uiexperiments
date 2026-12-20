// A 3D Christmas tree seen straight from the front, lit like a studio product shot.
// Stacked matte cones with wavy ridges, metallic ornaments, a gold star, trunk and pedestal.
// The camera is orthographic (no perspective) and nothing moves: the scene is drawn
// once, and again only when the screen size changes.
import * as THREE from "./vendor/three-0.187.0.min.js";

const { RoomEnvironment } = THREE;

// ---------- Shape (world units; the floor is y = 0) ----------
// Each tier is a cone: rim radius R at height y0, tip at y0 + h. Listed bottom first.
const TIERS = [
  { R: 1.85, y0: 1.25, h: 2.4 },
  { R: 1.5, y0: 2.5, h: 2.1 },
  { R: 1.15, y0: 3.65, h: 1.8 },
];
const PEDESTAL = { r: 1.45, h: 0.22 };
const STAR_Y = 5.72;
const RIDGE = { at: 0.42, wave: 0.07, waves: 8 }; // wavy ridge: height on the tier, wave size, count

const COLORS = {
  cone: 0x1d5e56,
  gold: 0xd9a441,
  silver: 0xe2e2e2,
  ruby: 0x8e1820,
};

// ---------- Renderer and scene ----------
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

// Flat front view: orthographic camera at the tree's mid-height, looking straight at it
const CENTER_Y = 3.0;   // middle of pedestal-to-star
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
camera.position.set(0, CENTER_Y, 20);
camera.lookAt(0, CENTER_Y, 0);

// Soft key light from the upper left and in front; a red bounce from the backdrop
const key = new THREE.DirectionalLight(0xfff0e0, 2.4);
key.position.set(-4, 8, 10);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 7, bottom: -1, near: 1, far: 30 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.02;
key.shadow.radius = 4;
scene.add(key);
scene.add(new THREE.HemisphereLight(0xffd9d2, 0x4a0b12, 0.45));

// ---------- Materials ----------
const coneMat = new THREE.MeshStandardMaterial({ color: COLORS.cone, roughness: 0.72 });
const gold = new THREE.MeshStandardMaterial({ color: COLORS.gold, roughness: 0.28, metalness: 1 });
const goldSatin = new THREE.MeshStandardMaterial({ color: COLORS.gold, roughness: 0.38, metalness: 1 });
const silver = new THREE.MeshStandardMaterial({ color: COLORS.silver, roughness: 0.2, metalness: 1 });
const ruby = new THREE.MeshStandardMaterial({ color: COLORS.ruby, roughness: 0.3, metalness: 0.65 });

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
  const cone = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 128);
  tree.add(solid(new THREE.Mesh(cone, coneMat)));

  // Wavy ridge around the cone
  const yb = t.y0 + RIDGE.at * t.h;
  const ridgePts = [];
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    const y = yb + RIDGE.wave * Math.sin(RIDGE.waves * a);
    const r = radiusAt(t, y) + 0.012;
    ridgePts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
  }
  const ridge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ridgePts, true), 320, 0.045, 12, true);
  tree.add(solid(new THREE.Mesh(ridge, coneMat)));
});

// ---------- Ornaments: [angle, height along the tier (0 = rim, 1 = tip), material] ----------
// Angle 90° (π/2) faces the camera; 0 and π sit on the left and right edges.
const ORNAMENTS = [
  [[0.3, 0.18, gold], [1.4, 0.12, ruby], [2.5, 0.3, silver], [3.7, 0.15, gold], [4.8, 0.28, ruby], [5.7, 0.2, silver]],
  [[0.9, 0.2, silver], [2.0, 0.34, gold], [3.2, 0.18, ruby], [4.3, 0.3, silver], [5.4, 0.15, gold]],
  [[0.4, 0.34, ruby], [1.9, 0.2, silver], [3.4, 0.4, gold], [4.9, 0.25, ruby]],
];
const ballGeo = new THREE.SphereGeometry(0.13, 48, 24);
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

// ---------- Fit the tree to the screen and draw ----------
const VIEW = { halfH: 3.45, halfW: 2.35 }; // space around the tree, in world units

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
