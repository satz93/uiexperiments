// A 3D Christmas tree in the style of a soft studio product render.
// Geometry: three separate, deeply flared tiers with concave slopes and thick, flat,
// bevelled rims; a raised scalloped collar around the middle of each tier; a sharp tip
// with a puffy star; a short wide trunk on a heavy, crisp-edged gold puck.
// Narrow perspective camera (or a parallel one), still scene: drawn once and on resize.
// Fake ambient occlusion darkens the creases under each overhang and wavy edge.
import * as THREE from "./vendor/three-0.187.0.min.js";

const { RoomEnvironment } = THREE;
const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

// ======================================================================
// Settings (geometry)
// ======================================================================
const CAMERA_TILT_DEG = 0;   // 0 = perfectly level front view; a few degrees shows the floor shadow
const CAMERA_MODE = "parallel";     // "perspective" (slight 3D depth) or "parallel" (flat, orthographic)
const CAMERA_FOV = 28;              // perspective only: narrow, like a long studio lens

// Fake ambient occlusion: darkening painted into the tree's surface where light can't reach.
//   strength 0 = none, 1 = black; reach = how far the darkening fades out, in world units
const AO = {
  overhang: { strength: 0.6, reach: 0.9 },   // top of each lower tier, tucked under the tier above
  lip: { strength: 0.5, reach: 0.3 },        // the cone just under each wavy edge
  underside: { strength: 0.55 },             // flat bottom of each tier, darker toward the trunk
};

// Three tiers, bottom first. Each is a flared cone:
//   rim     height of the flat bottom of the rim
//   R       rim radius
//   H       height of the (virtual) cone above the rim; the top tier's tip is at rim + rimThick + H
//   curve   > 1 makes the slope concave: swept in near the top, flaring out toward the rim
//   tuckTo  where a lower tier ends, hidden up inside the tier above
//   collar  the scalloped band: at = height up the visible slope (0 rim .. 1 top), waves around, wave size
const TIERS = [
  { rim: 1.02, R: 2.24, H: 4.6, curve: 1.6, tuckTo: 3.25, collar: { at: 0.42, waves: 10, wave: 0.07 } },
  { rim: 2.9,  R: 1.71, H: 3.3, curve: 1.6, tuckTo: 4.8,  collar: { at: 0.45, waves: 8,  wave: 0.065 } },
  { rim: 4.45, R: 1.21, H: 1.88, curve: 1.4, collar: { at: 0.45, waves: 6, wave: 0.06 } },
];
const RIM = { round: 0.12 };  // radius of the one smooth curve that rolls each slope over into its flat underside
const COLLAR = { thick: 0.12, edge: 0.022 };  // how far the wavy layer stands proud, and the rounding of its edge

const PUCK = { r: 1.9, h: 0.5, chamfer: 0.07, round: 0.02 };
const TRUNK = { r: 0.48, top: 1.2 };
const STAR = { outer: 0.29, inner: 0.135 };

const COLORS = {
  foliage: 0x0a4241,   // deep rich forest-teal
  sheen: 0x3d8e8c,     // soft velvety glow along rims and curves
  gold: 0xd4af37,
  brass: 0xc5a059,
  pedestal: 0xc59b43,  // warm antique gold base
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
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was removed in this Three.js; blur via shadow.radius

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // soft studio reflections
scene.environmentIntensity = 0.45;

const CENTER_Y = 3.6;   // middle of the tree, puck to star
const camera = CAMERA_MODE === "parallel"
  ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  : new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 200);
function aimCamera(dist) {
  const tilt = THREE.MathUtils.degToRad(CAMERA_TILT_DEG);
  camera.position.set(0, CENTER_Y + Math.sin(tilt) * dist, Math.cos(tilt) * dist);
  camera.lookAt(0, CENTER_Y, 0);
}
aimCamera(24);

// ======================================================================
// Lighting
// ======================================================================
// Key: warm white, from the top-left-front, casting the soft shadows
const key = new THREE.DirectionalLight(0xfff2de, 3.3);
key.position.set(-7, 6, 4);   // more from the side: the right half of each cone falls into shadow
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 12, top: 8.2, bottom: -2.5, near: 1, far: 40 }); // wide enough for the floor shadow
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.006;
key.shadow.radius = 4;
key.shadow.blurSamples = 16;
scene.add(key);

// Fill: cool and soft, from the right, lifts the shadows on the right side without flattening
const fill = new THREE.DirectionalLight(0xe8f4f4, 0.8);
fill.position.set(6, 2, 4);
scene.add(fill);

// Rim: warm back lights from behind and above, tracing the right and left silhouette
// edges so the tree separates from the red backdrop
const rim = new THREE.DirectionalLight(0xffaa99, 1.5);
rim.position.set(2, 6, -6);
scene.add(rim);
const rimLeft = new THREE.DirectionalLight(0xffaa99, 0.8);
rimLeft.position.set(-3, 6, -6);
scene.add(rimLeft);

// Ambient: white from above, dark red from the floor/backdrop below
scene.add(new THREE.HemisphereLight(0xffffff, 0x3b0a0d, 0.18));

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
    new THREE.PlaneGeometry(5.4, 5.4),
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
  roughness: 0.48,           // broad, soft specular highlight without looking like plastic
  metalness: 0.12,
  clearcoat: 0.35,           // smooth ceramic/lacquer outer sheen
  clearcoatRoughness: 0.45,  // keeps the clearcoat highlight broad and diffused
  sheen: 0.25,               // velvety glow along rims and curves
  sheenRoughness: 0.6,
  sheenColor: COLORS.sheen,
  // Given its own copy of the studio map: Three.js would otherwise replace
  // envMapIntensity with the scene-wide value used for the gold parts.
  envMap: scene.environment,
  envMapIntensity: 0.3,
  vertexColors: true,        // carries the fake ambient occlusion
});
const goldMat = new THREE.MeshStandardMaterial({ color: COLORS.gold, metalness: 0.9, roughness: 0.25 });
// Pedestal: warm brushed gold; the studio reflections give its dark-to-bright sweep
const pedestalMat = new THREE.MeshStandardMaterial({ color: COLORS.pedestal, metalness: 0.9, roughness: 0.28 });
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
// Store a brightness per vertex as its colour; the material multiplies its colour by it
function paintAO(geo, shade) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  for (let v = 0; v < p.count; v++) {
    const f = shade(p.getX(v), p.getY(v), p.getZ(v));
    col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = f;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
}
const solid = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

// ======================================================================
// Helper: a surface of revolution whose profile may change with the angle
// ======================================================================
// rows: number of profile points; pointAt(a, row) returns { r, y } for angle a.
// A profile point marked as a crease is listed twice in a row (same position):
// that keeps the edge crisp because normals aren't averaged across it.
function revolveGrid(rows, pointAt, segments = 192) {
  const cols = segments + 1;
  const pos = new Float32Array(cols * rows * 3);
  for (let c = 0; c < cols; c++) {
    const a = (c / segments) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 0; r < rows; r++) {
      const p = pointAt(a, r), i = (r * cols + c) * 3;
      pos[i] = p.r * ca; pos[i + 1] = p.y; pos[i + 2] = p.r * sa;
    }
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
  // Weld the seam so there's no visible line where the surface closes
  const n = geo.attributes.normal.array;
  for (let r = 0; r < rows; r++) {
    const i = r * cols * 3, j = (r * cols + segments) * 3;
    for (let k = 0; k < 3; k++) { const m = (n[i + k] + n[j + k]) / 2; n[i + k] = m; n[j + k] = m; }
  }
  return geo;
}
const lathe = (profile, segments) => revolveGrid(profile.length, (a, r) => profile[r], segments);
const arc = (cx, cy, rad, a0, a1, steps = 5) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + (a1 - a0) * (i / steps);
    return { r: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) };
  });

// ======================================================================
// Base: heavy gold puck with a crisp top chamfer, and a short wide trunk
// ======================================================================
{
  const { r, h, chamfer: c, round } = PUCK;
  const profile = [
    { r: 0, y: h },
    { r: r - c, y: h }, { r: r - c, y: h },              // crisp edge into the chamfer
    { r, y: h - c }, { r, y: h - c },                    // crisp edge out of the chamfer
    ...arc(r - round, round, round, 0, -Math.PI / 2, 3), // slightly softened bottom edge
    { r: 0, y: 0 },
  ];
  tree.add(solid(new THREE.Mesh(lathe(profile, 160), pedestalMat)));
}
{
  const { r, top } = TRUNK;
  const profile = [{ r: 0, y: top }, { r, y: top }, { r, y: top }, { r, y: PUCK.h }, { r, y: PUCK.h }, { r: 0, y: PUCK.h }];
  tree.add(solid(new THREE.Mesh(lathe(profile, 96), brassMat)));
  const fillet = solid(new THREE.Mesh(new THREE.TorusGeometry(r + 0.005, 0.04, 16, 96), brassMat));
  fillet.rotation.x = Math.PI / 2;
  fillet.position.y = PUCK.h + 0.012;
  tree.add(fillet);
}

// ======================================================================
// Tiers: concave flared cones with thick, flat, bevelled rims
// ======================================================================
// Radius of a tier's slope at height y (concave: r = R * (1 - u)^curve)
function slopeR(t, y) {
  const u = Math.min(1, Math.max(0, (y - t.yEdge) / t.H));
  return t.Rs * Math.pow(1 - u, t.curve);
}
// Rounded edge: the slope runs straight into one arc whose tangent matches the slope
// where they meet, so there is no crease or groove. The arc rolls round the outside
// and ends flat underneath. a, b = direction of the slope at its foot (outward, down).
for (const t of TIERS) {
  const rr = RIM.round;
  let Rs = t.R, a = 0, b = 1;
  for (let k = 0; k < 3; k++) {
    const out = (Rs * t.curve) / t.H, len = Math.hypot(out, 1);
    a = out / len; b = 1 / len;
    Rs = t.R - rr * (1 - b);                   // so the edge's outermost point is exactly R
  }
  t.Rs = Rs;
  t.yEdge = t.rim + rr * (1 + a);              // where the slope hands over to the rounded edge
  t.edgeArc = { cx: Rs - rr * b, cy: t.rim + rr, rr, a0: Math.atan2(a, b) };
}
// Top of the visible slope: the top tier's tip, or where the tier above covers it
const visibleTop = (i) => (i === TIERS.length - 1 ? TIERS[i].yEdge + TIERS[i].H : TIERS[i + 1].rim);

TIERS.forEach((t, i) => {
  const isTop = i === TIERS.length - 1;
  const yEdge = t.yEdge;                          // where the slope meets the rounded edge
  const yEnd = isTop ? yEdge + t.H : t.tuckTo;     // sharp tip, or tucked inside the tier above
  const profile = [];
  if (isTop) profile.push({ r: 0, y: yEnd }, { r: 0, y: yEnd }); // sharp point
  else profile.push({ r: 0, y: yEnd }, { r: slopeR(t, yEnd), y: yEnd });
  for (let k = 1; k <= 48; k++) {
    const y = yEnd + (yEdge - yEnd) * (k / 48);
    profile.push({ r: slopeR(t, y), y });
  }
  // Edge: one smooth arc from the slope, round the outside, to the flat underside
  const { cx, cy, rr, a0 } = t.edgeArc;
  profile.push(...arc(cx, cy, rr, a0, -Math.PI / 2, 24).slice(1));
  profile.push({ r: Math.max(TRUNK.r + 0.02, t.R * 0.3), y: t.rim });
  profile.push({ r: 0, y: t.rim + 0.15 });
  const tierGeo = lathe(profile, 192);
  tree.add(solid(new THREE.Mesh(tierGeo, foliageMat)));

  // Scalloped collar: a separate outer layer laid over the upper slope, ending in a
  // thick wavy lip that stands proud of the cone below it (and casts a small shadow).
  const { at, waves, wave } = t.collar;
  const yMid = yEdge + at * (visibleTop(i) - yEdge);
  const { thick, edge: rf } = COLLAR;
  const lipY = (a) => yMid + wave * Math.sin(waves * a + i * 0.9);
  // The layer reaches up to the tip (top tier, thinning to nothing so the point stays sharp)
  // or up inside the tier above (lower tiers, where its top is hidden), at full thickness.
  const yCap = isTop ? yEnd : t.tuckTo;
  const rows = [];
  for (let k = 0; k <= 40; k++) rows.push({ s: k / 40, lip: false });
  for (let k = 1; k <= 10; k++) rows.push({ s: k / 10, lip: true });
  const collarGeo = revolveGrid(rows.length, (a, ri) => {
    const row = rows[ri], yl = lipY(a);
    if (!row.lip) {
      const y = yCap + (yl + rf - yCap) * row.s;
      const k = isTop ? row.s : 1;              // top tier: shell tapers to the sharp point
      return { r: slopeR(t, y) + thick * k, y };
    }
    // Crisp lip: a small rounded corner, then a flat underside back into the slope
    const cx = slopeR(t, yl + rf) + thick - rf;
    if (row.s <= 0.5) {
      const ang = -(row.s / 0.5) * (Math.PI / 2);
      return { r: cx + rf * Math.cos(ang), y: yl + rf + rf * Math.sin(ang) };
    }
    const u = (row.s - 0.5) / 0.5;
    return { r: cx + (slopeR(t, yl) - 0.004 - cx) * u, y: yl };
  }, 256);
  tree.add(solid(new THREE.Mesh(collarGeo, foliageMat)));

  // Fake ambient occlusion, painted per vertex (1 = untouched, lower = darker)
  const yUnder = isTop ? Infinity : TIERS[i + 1].rim;   // bottom of the tier above
  const fade = (d, { strength, reach }) => (d >= reach ? 1 : 1 - strength * (1 - smooth(d / reach)));
  const occlusion = (x, y, z, onCollar) => {
    let f = fade(yUnder - y, AO.overhang);
    const yl = lipY(Math.atan2(z, x));
    if (!onCollar && y < yl + 0.01) f *= fade(yl - y, AO.lip);          // cone just under the wavy edge
    if (onCollar && y < yl + rf) f *= 0.75;                               // underside of the wavy edge
    if (!onCollar && y <= t.rim + 1e-4) {                                 // flat underside of the tier
      const r = Math.hypot(x, z);
      f *= 1 - AO.underside.strength * (1 - smooth(r / t.R));
    }
    return f;
  };
  paintAO(tierGeo, (x, y, z) => occlusion(x, y, z, false));
  paintAO(collarGeo, (x, y, z) => occlusion(x, y, z, true));
});

// ======================================================================
// Ornaments: [tier, angle°, where, size, finish]
//   where >= 0: on the slope (0 = just above the rim, 1 = top of the visible slope)
//   where = "rim": sitting on the outer edge of the rim
// Angle 90° faces the camera; 0° is the right edge, 180° the left.
// ======================================================================
const ORNAMENTS = [
  [0, 160, "rim", 0.19, "gold"], [0, 18, "rim", 0.18, "crimson"],
  [0, 118, 0.2, 0.18, "gold"], [0, 72, 0.62, 0.17, "silver"],
  [1, 165, "rim", 0.17, "gold"], [1, 14, "rim", 0.17, "gold"],
  [1, 128, 0.72, 0.16, "silver"], [1, 55, 0.78, 0.16, "crimson"], [1, 108, 0.18, 0.16, "gold"],
  [2, 125, 0.35, 0.15, "silver"], [2, 30, 0.12, 0.14, "crimson"],
];
const SHOW_ORNAMENTS = false;  // set to true to bring the baubles back
const ballGeo = new THREE.SphereGeometry(1, 48, 24);
for (const [ti, deg, where, size, finish] of SHOW_ORNAMENTS ? ORNAMENTS : []) {
  const t = TIERS[ti], a = THREE.MathUtils.degToRad(deg);
  let r, y;
  if (where === "rim") {
    y = t.rim + RIM.round;
    r = t.R + size * 0.55;                                  // tucked against the rim's edge
  } else {
    const yEdge = t.yEdge;
    y = yEdge + 0.08 + where * (visibleTop(ti) - yEdge - 0.16);
    r = slopeR(t, y) + size * 0.6;                          // slightly embedded in the slope
  }
  const ball = solid(new THREE.Mesh(ballGeo, ORNAMENT_MATS[finish]));
  ball.scale.setScalar(size);
  ball.position.set(r * Math.cos(a), y, r * Math.sin(a));
  tree.add(ball);
}

// ======================================================================
// Star: smaller, thick and puffy, sitting on the sharp tip
// ======================================================================
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? STAR.inner : STAR.outer;
  const x = r * Math.cos(a), y = r * Math.sin(a);
  i ? starShape.lineTo(x, y) : starShape.moveTo(x, y);
}
const starGeo = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.08, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.055, bevelSegments: 12, curveSegments: 8,
});
starGeo.center();
starGeo.computeVertexNormals();
const star = solid(new THREE.Mesh(starGeo, goldMat));
{
  const top = TIERS[TIERS.length - 1], tipY = top.yEdge + top.H;
  star.position.y = tipY + STAR.inner + 0.04;   // the tip sits in the notch between the two lower points
}
tree.add(star);

// ======================================================================
// Fit to the screen and draw
// ======================================================================
// Space around the tree, in world units (perspective needs a little more: the front of the base looms closer)
const VIEW = CAMERA_MODE === "parallel" ? { halfH: 3.95, halfW: 2.65 } : { halfH: 4.3, halfW: 2.85 };

function render() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  const halfH = Math.max(VIEW.halfH, VIEW.halfW / aspect);
  if (camera.isOrthographicCamera) {
    Object.assign(camera, { left: -halfH * aspect, right: halfH * aspect, top: halfH, bottom: -halfH });
  } else {
    // Back off until the same area fits the screen at the tree's centre
    camera.aspect = aspect;
    aimCamera(halfH / Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)));
  }
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  document.getElementById("loading")?.remove();
}
new ResizeObserver(render).observe(canvas);
render();
