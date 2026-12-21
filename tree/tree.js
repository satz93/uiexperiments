// A 3D Christmas tree in the style of a soft studio product render.
// Geometry: three separate, overlapping straight cones with thin, crisp, flat-bottomed
// rims; a wavy outer layer around the middle of each tier; a sharp tip with a puffy
// star floating just above it; satin baubles; a short trunk on a brushed gold puck.
// Narrow perspective camera (or a parallel one), still scene: drawn once and on resize.
// Fake ambient occlusion darkens the creases under each overhang and wavy edge.
import * as THREE from "./vendor/three-0.187.0.min.js";

const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

// ======================================================================
// Studio: what every surface reflects. A dark room with large glowing softboxes,
// built in code instead of a downloaded HDRI. The camera looks along -z, so
// "front" panels have positive z and "back" panels sit behind the tree.
//   pos = centre of the panel, size = [width, height], power = brightness,
//   tilt = extra rotation in degrees after the panel turns to face the tree
// ======================================================================
const STUDIO = {
  room: { color: 0x0d0b0b, floor: 0x3b0a0d },        // dark walls; dark red floor bounce
  softboxes: [
    // Tall strip on the left-front: the long highlights running down the cones
    { pos: [-9, 4, 7], size: [3.5, 14], color: 0xfff2de, power: 7 },
    // Wide panel overhead: smooth top-to-bottom gradients on the gold and rims
    { pos: [0, 13, 3], size: [10, 6], color: 0xffffff, power: 3 },
    // Narrow fill strip on the right-front: keeps the right side from going flat black
    { pos: [9, 3, 6], size: [2, 10], color: 0xf2fbfb, power: 1.4 },
    // Large, dim panel behind the camera: something for the gold's front faces to mirror
    { pos: [0, 3, 14], size: [14, 8], color: 0xfff4e2, power: 1.6 },
    // Warm strips behind on both sides: edge highlights that separate the tree from the red
    { pos: [6, 5, -8], size: [2, 12], color: 0xffd0b0, power: 3.5 },
    { pos: [-6, 5, -8], size: [2, 12], color: 0xffd0b0, power: 2 },
  ],
};

function buildStudio() {
  const studio = new THREE.Scene();
  // Room: a big sphere seen from inside, dark walls fading to a red-tinted floor
  const roomGeo = new THREE.SphereGeometry(30, 48, 24);
  const wall = new THREE.Color(STUDIO.room.color), floor = new THREE.Color(STUDIO.room.floor);
  const pos = roomGeo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v++) {
    const c = wall.clone().lerp(floor, smooth(-pos.getY(v) / 30 * 1.5));
    col.set([c.r, c.g, c.b], v * 3);
  }
  roomGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  studio.add(new THREE.Mesh(roomGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // Softboxes: flat glowing panels turned to face the tree
  for (const box of STUDIO.softboxes) {
    const glow = new THREE.Color(box.color).multiplyScalar(box.power);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(box.size[0], box.size[1]),
      new THREE.MeshBasicMaterial({ color: glow, side: THREE.DoubleSide }),
    );
    panel.position.set(...box.pos);
    panel.lookAt(0, 3.5, 0);
    if (box.tilt) panel.rotateZ(THREE.MathUtils.degToRad(box.tilt));
    studio.add(panel);
  }
  return studio;
}

// ======================================================================
// Settings (geometry)
// ======================================================================
const CAMERA_TILT_DEG = 0;   // 0 = perfectly level front view; a few degrees shows the floor shadow
const CAMERA_MODE = "parallel";     // "perspective" (slight 3D depth) or "parallel" (flat, orthographic)
const CAMERA_FOV = 28;              // perspective only: narrow, like a long studio lens

// Fake ambient occlusion: darkening painted into the tree's surface where light can't reach.
//   strength 0 = none, 1 = black; reach = how far the darkening fades out, in world units
const AO = {
  overhang: { strength: 0.35, reach: 0.7 },   // top of each lower tier, tucked under the tier above
  lip: { strength: 0.25, reach: 0.25 },        // the cone just under each wavy edge
  underside: { strength: 0.35 },             // flat bottom of each tier, darker toward the trunk
  contact: { strength: 0.85, reach: 0.06 },   // the tight crease right where an edge meets the cone below it
  bauble: { strength: 0.75, reach: 0.06 },    // the tree's surface right round each bauble
};

// Three tiers, bottom first. Each is a flared cone:
//   rim     height of the flat bottom of the rim
//   R       rim radius
//   H       height of the (virtual) cone above the rim; the top tier's tip is at rim + rimThick + H
//   curve   > 1 makes the slope concave: swept in near the top, flaring out toward the rim
//   tuckTo  where a lower tier ends, hidden up inside the tier above
//   collar  the scalloped band: at = height up the visible slope (0 rim .. 1 top), waves around, wave size
const TIERS = [
  { rim: 1.05, R: 2.24, H: 3.95, curve: 1, tuckTo: 3.3, collar: { at: 0.45, waves: 13, wave: 0.07 } },
  { rim: 2.92, R: 1.72, H: 2.95, curve: 1, tuckTo: 4.85, collar: { at: 0.48, waves: 11, wave: 0.065 } },
  { rim: 4.5,  R: 1.22, H: 1.86, curve: 1, collar: { at: 0.48, waves: 9, wave: 0.055 } },
];
const RIM = { round: 0.045 };  // radius of the one smooth curve that rolls each slope over into its flat underside
const COLLAR = { thick: 0.07, edge: 0.018 };  // how far the wavy layer stands proud, and the rounding of its edge

const PUCK = { r: 1.9, h: 0.5, chamfer: 0.07, round: 0.02 };
const TRUNK = { r: 0.46, top: 1.2 };
const STAR = { outer: 0.31, inner: 0.2, thick: 0.1 };
// Gold cone the star stands on. The top tier's sharp tip is cut off flat (depth below
// the tip) and this short cone carries on from the cut, exactly as wide as the tree there.
const TOPPER = { depth: 0.25, height: 0.18, top: 0.035 };   // depth/height in tree units; top = neck radius

const COLORS = {
  sheen: 0x3d8e8c,     // soft velvety glow along rims and curves
  foliage: 0x004548,   // deep blue-teal (bluer than it looks: the warm lights pull it toward green)
  gold: 0xe0b44c,      // star
  brass: 0x5e3f14,     // trunk: dark bronze
  pedestal: 0x9c7a45,  // brushed bronze-gold base
  silver: 0xd9dcde,
  baubleGold: 0xc89b45,
  crimson: 0x8a1b22,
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
scene.environment = pmrem.fromScene(buildStudio(), 0.04).texture; // soft studio reflections
scene.environmentIntensity = 0.85;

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
const key = new THREE.DirectionalLight(0xfff2de, 3.0);
key.position.set(-9, 12, 4);  // from the left, front and high: soft, level shadows under each tier
key.castShadow = true;
key.shadow.mapSize.set(4096, 4096);   // fine enough to place shadows right at the thin edges
Object.assign(key.shadow.camera, { left: -4, right: 12, top: 8.2, bottom: -2.5, near: 1, far: 40 }); // wide enough for the floor shadow
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.006;
key.shadow.radius = 14;          // wider blur: softer edge on the band each tier casts
key.shadow.intensity = 0.8;      // shadows a little lighter, not pitch dark
key.shadow.blurSamples = 24;
scene.add(key);

// Front fill: brightens the front-facing surfaces while the crevices under the tiers stay dark
const fill = new THREE.DirectionalLight(0xffffff, 0.6);
fill.position.set(5, 4, 6);
scene.add(fill);

// Rim: warm back lights from behind and above, tracing the right and left silhouette
// edges so the tree separates from the red backdrop
const rim = new THREE.DirectionalLight(0xffd0b0, 1.5);
rim.position.set(2, 7, -6);
scene.add(rim);
const rimLeft = new THREE.DirectionalLight(0xd0fff4, 0.9);   // secondary rim, slightly cool
rimLeft.position.set(-4, 5, -5);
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
// Soft satin finish: broad, gentle highlights, no glossy coat. It has its own copy of the
// studio map: Three.js would otherwise replace envMapIntensity with the scene-wide value.
const foliageMat = new THREE.MeshPhysicalMaterial({
  color: COLORS.foliage,
  metalness: 0.0,
  roughness: 0.6,
  clearcoat: 0.05,
  clearcoatRoughness: 0.6,
  sheen: 0.2,
  sheenRoughness: 0.7,
  sheenColor: COLORS.sheen,
  envMap: scene.environment,
  envMapIntensity: 0.35,
  vertexColors: true,        // carries the fake ambient occlusion
});
// Apply the fake ambient occlusion to all of the light, not just the base colour: a real
// crease blocks reflections and highlights too. Otherwise the shine stays bright in the
// darkened creases and shows up as a thin grey line under each edge.
foliageMat.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <color_fragment>", "")
    .replace("#include <opaque_fragment>", "outgoingLight *= vColor.rgb;\n#include <opaque_fragment>");
};
// Brushed, satin gold: soft gradients rather than mirror-sharp reflections
const goldMat = new THREE.MeshStandardMaterial({ color: COLORS.gold, metalness: 0.75, roughness: 0.4 });
const pedestalMat = new THREE.MeshStandardMaterial({ color: COLORS.pedestal, metalness: 0.9, roughness: 0.45 });
const brassMat = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.9, roughness: 0.45 });
// Satin baubles
const ORNAMENT_MATS = {
  silver: new THREE.MeshStandardMaterial({ color: COLORS.silver, metalness: 0.8, roughness: 0.35 }),
  gold: new THREE.MeshStandardMaterial({ color: COLORS.baubleGold, metalness: 0.85, roughness: 0.35 }),
  crimson: new THREE.MeshPhysicalMaterial({
    color: COLORS.crimson, metalness: 0.1, roughness: 0.35, clearcoat: 0.3, clearcoatRoughness: 0.4,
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
// Tiers: overlapping cones with thin, crisp, flat-bottomed rims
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

const foliageGeos = [];   // kept so the baubles can darken the surface round them
TIERS.forEach((t, i) => {
  const isTop = i === TIERS.length - 1;
  const yEdge = t.yEdge;                          // where the slope meets the rounded edge
  // Flat top: cut below the tip for the gold cone (top tier), or tucked inside the tier above
  const yEnd = isTop ? yEdge + t.H - TOPPER.depth : t.tuckTo;
  const profile = [];
  profile.push({ r: 0, y: yEnd }, { r: slopeR(t, yEnd), y: yEnd });
  const slopeRows = 360;   // fine rows so the painted creases stay sharp
  for (let k = 1; k <= slopeRows; k++) {
    const y = yEnd + (yEdge - yEnd) * (k / slopeRows);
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
  t.lipY = lipY;   // the ornaments need to know where the wavy layer is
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
      const k = isTop ? row.s : 1;              // top tier: shell tapers to nothing at the cut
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
    let f = fade(yUnder - y, AO.overhang) * fade(yUnder - y, AO.contact);
    const yl = lipY(Math.atan2(z, x));
    if (!onCollar && y < yl + 0.01) f *= fade(yl - y, AO.lip) * fade(yl - y, AO.contact); // cone just under the wavy edge
    if (onCollar && y < yl + rf * 0.5) f *= 0.45;                         // underside of the wavy edge
    if (!onCollar && y <= t.rim + 1e-4) {                                 // flat underside of the tier
      const r = Math.hypot(x, z);
      f *= 1 - AO.underside.strength * (1 - smooth(r / t.R));
    }
    return f;
  };
  paintAO(tierGeo, (x, y, z) => occlusion(x, y, z, false));
  paintAO(collarGeo, (x, y, z) => occlusion(x, y, z, true));
  foliageGeos.push(tierGeo, collarGeo);
});

// ======================================================================
// Ornaments: [tier, angle°, height, size, finish]
//   Angle 90° faces the camera; 0° is the right edge, 180° the left.
//   Height is in world units; each bauble sits partly sunk into the surface there.
// ======================================================================
const ORNAMENTS = [
  [2, 130, 5.2, 0.17, "silver"], [2, -25, 5.3, 0.16, "crimson"],
  [1, 210, 4.1, 0.18, "silver"], [1, 40, 4.1, 0.18, "crimson"],
  [1, 136, 3.42, 0.18, "gold"], [1, -20, 3.42, 0.18, "gold"],
  [0, 210, 2.6, 0.18, "gold"], [0, 70, 2.45, 0.18, "silver"],
  [0, 110, 1.72, 0.19, "gold"], [0, -22, 1.6, 0.2, "crimson"],
];
const SHOW_ORNAMENTS = true;   // set to false to hide the baubles
const ORNAMENT_SCALE = 0.75;   // multiplies every bauble's size above
const ballGeo = new THREE.SphereGeometry(1, 48, 24);
const baubles = [];
for (const [ti, deg, y, baseSize, finish] of SHOW_ORNAMENTS ? ORNAMENTS : []) {
  const t = TIERS[ti], a = THREE.MathUtils.degToRad(deg), size = baseSize * ORNAMENT_SCALE;
  // Angle in the tree's own frame (the wavy layer's angle runs the other way round)
  const onLayer = y > t.lipY(-a);
  const rs = slopeR(t, y) + (onLayer ? COLLAR.thick : 0);   // the surface at this height
  // Sit on the surface: push the centre out along the cone's slanted normal by one radius,
  // so the ball just touches the tree instead of cutting into it
  const len = Math.hypot(t.H, t.Rs), nr = t.H / len, ny = t.Rs / len;
  const r = rs + size * nr;
  const ball = solid(new THREE.Mesh(ballGeo, ORNAMENT_MATS[finish]));
  ball.scale.setScalar(size);
  ball.position.set(r * Math.cos(a), y + size * ny, r * Math.sin(a));
  tree.add(ball);
  baubles.push({ c: ball.position.clone(), size });
}
// Darken the tree's surface right round each bauble, where light can't get in
{
  const { strength, reach } = AO.bauble, v = new THREE.Vector3();
  for (const geo of foliageGeos) {
    const p = geo.attributes.position, col = geo.attributes.color;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      let f = 1;
      for (const { c, size } of baubles) {
        const d = v.distanceTo(c) - size;              // gap between this point and the ball
        if (d < reach) f *= 1 - strength * (1 - smooth(Math.max(0, d) / reach));
      }
      if (f < 1) col.setXYZ(k, col.getX(k) * f, col.getY(k) * f, col.getZ(k) * f);
    }
  }
}

// ======================================================================
// Wire: a black cable round each tier, wrapping round once as it goes down, so one
// strand crosses the front of each tier.
// It starts and ends at the back and hugs the surface.
// ======================================================================
// Per tier: from/to = heights where the coil starts and ends (share of the tier's visible
// height, from its rim), start = angle where it begins (180-360° is the back), turns = wraps.
// These keep every coil clear of the baubles, above the rim and below the tier above.
const WIRE = { r: 0.022, gap: 0.006 };
const wireEdges = [];
const bulbs = [];       // { mat, glow, base, group }: animated by the blink loop   // where each wire passes round the tree's left and right edges (the snow leaves a gap there)
// Old-style string lights on each wire: a little clip round the wire, and a teardrop bulb
// hanging from it down the slope. Spots are picked at random (seeded, so every load matches).
const LIGHTS = {
  perTier: 2, seed: 7,
  socket: { r: 0.032, len: 0.065, color: 0xf2a531 },
  bulb: { r: 0.05, len: 0.15 },
  colors: { red: 0xff3020, green: 0x3fd23a, yellow: 0xffcf6a, amber: 0xff9a1f },
  // Bulb colours along each strand, left to right as seen from the front
  order: [['red', 'amber', 'green'], ['red', 'yellow'], ['green', 'red']],    // bottom, middle, top tier
  glow: 0.36, reach: 0.9, lift: 0.14,      // light each bulb throws on the tree, centred behind it (kept dimmer than the bulb)
  extra: { tier: 0 },                       // one more bulb, between the two on the bottom tier
  // Blinking (off: the lights stay on): every other bulb is lit while its neighbours are dim, then they swap
  blink: { enabled: false, period: 2.4, dim: 0.12, soft: 0.35 },   // seconds per cycle; brightness when dim; softness of the switch
};
// Each strand keeps to one side of its tier's wavy ridge, never crossing it: top tier
// below the ridge, middle and bottom tiers above it. tilt (share of the tier's visible
// height) lifts the right-hand side and drops the left, so the strand slants more across the front.
const WIRE_COILS = [
  { tier: 0, from: 0.84, to: 0.77, start: 350, turns: 1, tilt: 0.08 },   // above the ridge
  { tier: 1, from: 0.87, to: 0.71, start: 240, turns: 1, tilt: 0.08 },   // above the ridge
  { tier: 2, from: 0.44, to: 0.1, start: 200, turns: 1, tilt: 0 },       // below the ridge
];
{
  // Radius of the tree's outer surface at height y, angle a (whichever tier sticks out most)
  const surfaceR = (y, a) => {
    let r = 0;
    TIERS.forEach((t, i) => {
      const yTop = i === TIERS.length - 1 ? t.yEdge + t.H - TOPPER.depth : TIERS[i + 1].rim + 0.4;
      if (y < t.rim || y > yTop) return;
      let rr = y <= t.yEdge ? t.R : slopeR(t, y);
      if (y > t.lipY(a)) rr += COLLAR.thick;                         // on the wavy layer
      r = Math.max(r, rr);
    });
    return r;
  };
  const wireMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0b0b, metalness: 0, roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3,
  });
  const capGeo = new THREE.SphereGeometry(WIRE.r, 12, 8);

  // Lights: a clip round the wire and a glowing glass bulb hanging from it, down the slope.
  // Each bulb also carries a small point light, so its glow falls on the tree round it.
  let seed = LIGHTS.seed;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const { socket: SO, bulb: BU } = LIGHTS;
  const socketGeo = new THREE.CylinderGeometry(SO.r, SO.r * 1.08, SO.len, 24);
  const socketMat = new THREE.MeshStandardMaterial({ color: SO.color, roughness: 0.55, metalness: 0 });
  // Teardrop (C7-style) bulb along +y: narrow neck at y = 0, round belly, soft point at the end
  const bulbGeo = (() => {
    const neck = SO.r * 0.85, pts = [];
    for (let k = 24; k >= 0; k--) {                 // tip to neck, like the other lathed parts
      const s = k / 24;
      const r = s < 0.4
        ? neck + (BU.r - neck) * Math.sin((s / 0.4) * Math.PI / 2)
        : BU.r * Math.pow(Math.max(0, 1 - Math.pow((s - 0.4) / 0.6, 1.8)), 0.62);
      pts.push({ r, y: s * BU.len });
    }
    return lathe(pts, 48);
  })();
  const bulbMat = (c) => new THREE.MeshPhysicalMaterial({
    color: c, emissive: c, emissiveIntensity: 0.85, roughness: 0.12, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.92,
  });
  const bulbMats = Object.fromEntries(Object.entries(LIGHTS.colors).map(([name, c]) => [name, bulbMat(c)]));
  const UP = new THREE.Vector3(0, 1, 0);
  function addLights(pts, tier) {
    const t = TIERS[tier], n = pts.length - 1, len = Math.hypot(t.H, t.Rs);
    const drop = (SO.len + BU.len) * (t.H / len) + 0.05;   // how far below the wire a bulb reaches
    // Where a bulb would sit for wire point k: anchor on the outside of the wire, pointing down the slope
    const place = (k) => {
      const p = pts[k], out = new THREE.Vector3(p.x, 0, p.z).normalize();
      const normal = out.clone().multiplyScalar(t.H / len).add(new THREE.Vector3(0, t.Rs / len, 0));
      const down = out.clone().multiplyScalar(t.Rs / len).add(new THREE.Vector3(0, -t.H / len, 0));
      const anchor = p.clone().addScaledVector(normal, BU.r + 0.012 - WIRE.r - WIRE.gap);
      return { p, normal, down, anchor };
    };
    // Spots on the side facing the camera, away from the ends, clear of the baubles,
    // and with room below for the bulb before the wavy ridge
    const ok = [];
    pts.forEach((p, k) => {
      const r = Math.hypot(p.x, p.z);
      if (k < n * 0.08 || k > n * 0.92 || p.z < r * 0.55) return;
      const { anchor, down } = place(k);
      const tip = anchor.clone().addScaledVector(down, SO.len + BU.len);
      const midB = anchor.clone().addScaledVector(down, SO.len + BU.len * 0.5);
      if (baubles.some((b) => [anchor, midB, tip].some((q) => q.distanceTo(b.c) < b.size + BU.r + 0.03))) return;
      const lip = t.lipY(Math.atan2(p.z, p.x));
      if (p.y > lip && p.y - drop < lip + COLLAR.edge + 0.02) return;   // ridge right under it
      if (p.y - drop < t.yEdge + 0.03) return;                          // would hang off the rim
      ok.push(k);
    });
    const picked = [];
    for (let tries = 0; tries < 300 && picked.length < LIGHTS.perTier && ok.length; tries++) {
      const k = ok[Math.floor(random() * ok.length)];
      if (picked.every((j) => Math.abs(j - k) > n * 0.12)) picked.push(k);   // keep them apart
    }
    picked.sort((x, y) => x - y);
    const add = (k, color, mat) => {
      const { normal, down, anchor } = place(k);
      const turn = new THREE.Quaternion().setFromUnitVectors(UP, down);
      const socket = solid(new THREE.Mesh(socketGeo, socketMat));       // clip round the wire
      socket.quaternion.copy(turn);
      socket.position.copy(anchor).addScaledVector(down, SO.len * 0.5 - SO.r * 0.6);
      tree.add(socket);
      mat = mat.clone();                                                   // its own, so it can blink on its own
      const bulb = new THREE.Mesh(bulbGeo, mat);                          // glass bulb below it
      bulb.castShadow = true;
      bulb.quaternion.copy(turn);
      bulb.position.copy(anchor).addScaledVector(down, SO.len - SO.r * 0.6 - 0.004);
      tree.add(bulb);
      const glow = new THREE.PointLight(color, LIGHTS.glow, LIGHTS.reach, 2);   // its light on the tree
      // Put the light just off the surface straight behind the bulb (as seen from the camera),
      // so its glow is centred on the bulb even where the tree turns away near the edges
      const c = anchor.clone().addScaledVector(down, SO.len + BU.len * 0.45);
      // The tree's surface there: the cone, plus the wavy layer's thickness above the ridge
      const R = slopeR(t, c.y) + (c.y > t.lipY(Math.atan2(c.z, c.x)) ? COLLAR.thick : 0);
      if (R > Math.abs(c.x)) {
        const s = new THREE.Vector3(c.x, c.y, Math.sqrt(R * R - c.x * c.x));
        const nS = new THREE.Vector3(s.x, 0, s.z).normalize().multiplyScalar(t.H / len).add(new THREE.Vector3(0, t.Rs / len, 0));
        glow.position.copy(s).addScaledVector(nS, LIGHTS.lift);
        // Near the edges the slope turns away and the glow smears sideways: fade it there
        const facing = s.z / R;                                     // 1 facing the camera, 0 at the edge
        const front = THREE.MathUtils.smoothstep(facing, 0.35, 0.85);
        glow.intensity *= 0.4 + 0.6 * front;                       // a small, tight glow at the edge
        glow.distance *= 0.35 + 0.65 * front;
        glow.position.addScaledVector(nS, -LIGHTS.lift * 0.5 * (1 - front));   // and closer in, so it stays round
      } else glow.position.copy(c).addScaledVector(normal, 0.02);
      tree.add(glow);
      bulbs.push({ mat, glow, base: glow.intensity, emissive: mat.emissiveIntensity, group: bulbs.length % 2 });
    };
    // The extra one: the free spot nearest halfway between the two
    if (tier === LIGHTS.extra.tier && picked.length === 2) {
      const mid = (picked[0] + picked[1]) / 2;
      const k = ok.filter((j) => picked.every((i) => Math.abs(i - j) > n * 0.05))
        .sort((x, y) => Math.abs(x - mid) - Math.abs(y - mid))[0];
      if (k !== undefined) picked.push(k);
    }
    // Left to right on screen, then colour them in the tier's order
    picked.sort((x, y) => pts[x].x - pts[y].x).forEach((k, i) => {
      const order = LIGHTS.order[tier], name = order[i % order.length];
      add(k, LIGHTS.colors[name], bulbMats[name]);
    });
  }

  for (const { tier, from, to, start, turns, tilt } of WIRE_COILS) {
    const t = TIERS[tier], span = visibleTop(tier) - t.rim;
    const y0 = t.rim + from * span, y1 = t.rim + to * span, a0 = THREE.MathUtils.degToRad(start);
    const n = 1200, rs = [], ys = [], as = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n, a = a0 + u * turns * Math.PI * 2;
      const y = y0 + (y1 - y0) * u + tilt * span * Math.cos(a);    // cos(a): +1 on the right, -1 on the left
      as.push(a); ys.push(y); rs.push(surfaceR(y, a) + WIRE.r + WIRE.gap);
    }
    // Ease the radius over the wavy edge so the wire bends instead of kinking: take the
    // widest radius nearby (never cutting into the tree), then soften it
    const W = 8, at = (arr, k) => arr[Math.min(n, Math.max(0, k))];
    const wide = rs.map((_, k) => { let m = 0; for (let d = -W; d <= W; d++) m = Math.max(m, at(rs, k + d)); return m; });
    const soft = wide.map((_, k) => { let sum = 0; for (let d = -W; d <= W; d++) sum += at(wide, k + d); return sum / (2 * W + 1); });
    const pts = soft.map((r, k) => new THREE.Vector3(r * Math.cos(as[k]), ys[k], r * Math.sin(as[k])));
    tree.add(solid(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, WIRE.r, 10, false), wireMat)));
    addLights(pts, tier);
    for (let k = 0; k < n; k++) {                                     // crossing the silhouette (z = 0)
      const p = pts[k], q = pts[k + 1];
      if ((p.z > 0) !== (q.z > 0)) wireEdges.push(p.clone().lerp(q, p.z / (p.z - q.z)));
    }
    for (const p of [pts[0], pts[n]]) {                               // rounded ends
      const cap = solid(new THREE.Mesh(capGeo, wireMat));
      cap.position.copy(p);
      tree.add(cap);
    }
  }
}

// ======================================================================
// Star: soft and puffy, like a cushion, floating just above the sharp tip
// ======================================================================
// Built as a "pillow": for each direction round the centre, the outline radius
// follows a rounded five-point star, and the surface bulges out front and back.
// Outline radius of the star at angle a (a = 1.5π is the top point once turned to face the camera)
const starOutline = (a) => STAR.inner + (STAR.outer - STAR.inner) * Math.pow(0.5 + 0.5 * Math.cos(5 * (a - 1.5 * Math.PI)), 1.1);
const starGeo = (() => {
  const { thick } = STAR, outline = starOutline;
  const rows = [];
  for (let k = 0; k <= 20; k++) rows.push({ side: 1, t: k / 20 });     // front: centre to edge
  for (let k = 19; k >= 0; k--) rows.push({ side: -1, t: k / 20 });    // back: edge to centre
  const geo = revolveGrid(rows.length, (a, ri) => {
    const { side, t } = rows[ri], rho = Math.sin((t * Math.PI) / 2);
    return { r: rho * outline(a), y: side * thick * Math.pow(1 - rho * rho, 0.45) };
  }, 200);
  geo.rotateX(Math.PI / 2);   // turn the pillow to face the camera
  return geo;
})();
const star = solid(new THREE.Mesh(starGeo, goldMat));
{
  const top = TIERS[TIERS.length - 1], tipY = top.yEdge + top.H;
  // Topper: a short gold cone standing on the cut, as wide as the tree there,
  // narrowing to a small neck under the star
  const { depth, height, top: neck } = TOPPER;
  const baseY = tipY - depth, topY = baseY + height;
  const base = slopeR(top, baseY) + 0.002;             // a hair wider than the cut, so they never flicker
  TOPPER.base = base;                                  // the snow needs to know (it leaves this bit bare)
  const profile = [                                    // top to bottom, like the other lathed parts
    { r: 0, y: topY },
    { r: neck, y: topY }, { r: neck, y: topY },
    { r: base, y: baseY - 0.002 }, { r: base, y: baseY - 0.002 },
    { r: 0, y: baseY - 0.002 },
  ];
  tree.add(solid(new THREE.Mesh(lathe(profile, 96), goldMat)));
  // Star: the notch between its two lower points rests on the neck
  star.position.y = topY + STAR.inner - 0.03;
}
tree.add(star);

// ======================================================================
// Fit to the screen and draw
// ======================================================================
// Space around the tree, in world units (perspective needs a little more: the front of the base looms closer)
const VIEW = CAMERA_MODE === "parallel" ? { halfH: 5.3, halfW: 3.6 } : { halfH: 4.95, halfW: 3.3 };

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
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  document.getElementById("loading")?.remove();
  publishSnowLedges(w, h);
}

// Tell snow.js where snow can settle, as lines in screen pixels (see snow.js):
// the pedestal's top either side of the trunk and the tree's outline (slopes, and the
// notches where one tier meets the next). Nothing settles on the wavy layers.
// chance: share of the flakes over it that land there (the rest fall past in front).
function publishSnowLedges(w, h) {
  const toScreen = (x, y, z = 0) => {
    const p = new THREE.Vector3(x, y, z).project(camera);
    return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h];
  };
  const ledges = [];

  // Pedestal top
  const edge = PUCK.r - PUCK.chamfer, inner = TRUNK.r + 0.05;
  [[-edge, -inner], [inner, edge]].forEach(([a, b], i) => {
    ledges.push({ id: "pedestal" + i, pts: [toScreen(a, PUCK.h), toScreen(b, PUCK.h)], chance: 1, max: 8 });
  });

  // Tree outline: the highest tier surface at each x. Above each wavy ridge the layer
  // stands proud of the cone, so the outline steps out there and the snow follows it.
  // Top of tier i alone at x (-Infinity where it isn't under x)
  const tierTopY = (i, x) => {
    const t = TIERS[i];
    let y = -Infinity;
    {
      const ax = Math.abs(x);
      if (ax > t.R + COLLAR.thick) return y;
      if (ax <= t.R) {
        const u = ax >= t.Rs ? 0 : 1 - Math.pow(ax / t.Rs, 1 / t.curve);
        y = Math.max(y, t.yEdge + u * t.H);
      }
      // The wavy layer at the side (silhouette) of the tree: radius slopeR + thick·k
      // from the lip up to where it ends (the top tier's tapers to nothing at the cut)
      const isTop = i === TIERS.length - 1;
      const lip = t.lipY(x >= 0 ? 0 : Math.PI) + COLLAR.edge;
      const yCap = isTop ? t.yEdge + t.H - TOPPER.depth : t.tuckTo;
      const rAt = (yy) => slopeR(t, yy) + COLLAR.thick * (isTop ? (yCap - yy) / (yCap - lip) : 1);
      if (ax > rAt(lip) || ax < rAt(yCap)) return y;
      let lo = lip, hi = yCap;                          // rAt falls as y rises: find rAt(y) = ax
      for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (rAt(mid) > ax) lo = mid; else hi = mid; }
      y = Math.max(y, lo);
    }
    return y;
  };
  const outlineY = (x) => Math.max(...TIERS.map((_, i) => tierTopY(i, x)));
  const R0 = TIERS[0].R, xs = [];
  for (let k = 0; k <= 400; k++) xs.push(-R0 + (2 * R0 * k) / 400);
  for (const t of TIERS) {
    xs.push(-t.R - 1e-3, -t.R + 1e-3, t.R - 1e-3, t.R + 1e-3);  // crisp steps
    for (const sx of [-1, 1]) {                                 // and at the wavy ridge
      const rl = slopeR(t, t.lipY(sx > 0 ? 0 : Math.PI) + COLLAR.edge) + COLLAR.thick;
      xs.push(sx * (rl - 1e-3), sx * (rl + 1e-3));
    }
  }
  xs.push(0);
  // (leaving out the top, where the gold cone stands)
  const outline = xs.filter((x) => Math.abs(x) <= R0 && Math.abs(x) > TOPPER.base).sort((a, b) => a - b)
    .map((x) => toScreen(x, outlineY(x)));
  // Split at near-vertical drops (where one tier steps down to the next, or the side of
  // a star point), so no snow hangs down them
  const pushSplit = (pts, id, chance, max) => {
    let piece = [pts[0]], n = 0;
    const pushPiece = () => { if (piece.length > 2) ledges.push({ id: id + n++, pts: piece, chance, max }); };
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
      const gap = x1 - x0 > 8;                         // a stretch left out (the tip under the gold cone)
      if (gap || Math.abs(y1 - y0) > 3 * Math.max(1, Math.abs(x1 - x0))) { pushPiece(); piece = []; }
      piece.push(pts[k]);
    }
    pushPiece();
  };
  pushSplit(outline, "outline", 0.75, 10);
  // The top of each lower tier's wavy layer, tucked under the rim of the tier above: that
  // rim covers it from straight above, but flakes falling just in front of the rim
  // (the deeper 0.75..0.9 share) still settle on it, so the snow runs right up the layer.
  for (let i = 0; i < TIERS.length - 1; i++) {
    const above = TIERS[i + 1];
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 60; k++) {
        const x = sx * (above.R + 0.02) * (k / 60), y = tierTopY(i, x);
        if (y > -Infinity && y < above.rim - 0.03) pts.push(toScreen(x, y));
      }
      pts.sort((a, b) => a[0] - b[0]);
      if (pts.length > 2) pushSplit(pts, "under" + i + (sx < 0 ? "L" : "R"), 0.9, 10);
    }
  }

  // Star: the top edge of its outline (the faces facing up between the points).
  // The pillow is turned to face the camera, so angle a sits at (r cos a, -r sin a).
  const bins = 90, top = new Array(bins + 1).fill(-Infinity), So = STAR.outer;
  for (let k = 0; k < 2000; k++) {
    const a = (k / 2000) * Math.PI * 2, r = starOutline(a);
    const x = r * Math.cos(a), y = -r * Math.sin(a);
    const b = Math.round(((x + So) / (2 * So)) * bins);
    top[b] = Math.max(top[b], y);
  }
  const starPts = [];
  top.forEach((y, b) => { if (y > -Infinity) starPts.push(toScreen(-So + (2 * So * b) / bins, star.position.y + y)); });
  pushSplit(starPts, "star", 0.6, 2.5);

  // Leave a gap in the snow where a wire passes over the edge
  const cuts = wireEdges.map((p) => toScreen(p.x, p.y, p.z));
  const [ox] = toScreen(0, 0), [rx] = toScreen(WIRE.r + 0.05, 0), gapPx = rx - ox;
  const cutLedges = [];
  for (const l of ledges) {
    let piece = [], n = 0;
    const flush = () => { if (piece.length > 1) cutLedges.push({ ...l, id: l.id + "c" + n++, pts: piece }); piece = []; };
    for (const q of l.pts) {
      if (cuts.some(([cx, cy]) => Math.hypot(q[0] - cx, q[1] - cy) < gapPx)) flush();
      else piece.push(q);
    }
    flush();
  }
  window.snowLedges = cutLedges;
}

new ResizeObserver(render).observe(canvas);

// ---- Blinking lights ----
// The scene is still except for the bulbs, so the key light's shadow map is drawn once
// (and again on resize) and each frame only re-renders with new bulb brightness.
{
  const { enabled, period, dim, soft } = LIGHTS.blink;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const setBulbs = (time) => {
    const wave = Math.cos((time / period) * Math.PI * 2);
    for (const b of bulbs) {
      const on = THREE.MathUtils.smoothstep(b.group ? -wave : wave, -soft, soft);   // 0..1
      const k = still.matches ? 1 : dim + (1 - dim) * on;
      b.mat.emissiveIntensity = b.emissive * k;
      b.glow.intensity = b.base * k;
    }
  };
  let last = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (now - last < 1000 / 30 || still.matches) return;   // 30 fps is plenty for a slow blink
    last = now;
    setBulbs(now / 1000);
    renderer.shadowMap.autoUpdate = false;                 // shadows don't change: keep the last ones
    renderer.render(scene, camera);
  };
  still.addEventListener?.("change", () => { setBulbs(0); render(); });
  if (enabled) requestAnimationFrame(frame);   // otherwise the bulbs simply stay lit
}
render();
