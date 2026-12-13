import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTerrainHeight } from './terrainAndRoads.js';

/**
 * Radiator Springs Town Exclusion Zones
 * Desert props (sagebrush, boulders, cacti) and utility poles skip these town lots.
 * Subsequent landmarks (Cozy Cone Motel, Luigi's Casa Della Tires, Town Hall) append cleanly here.
 */
export const TOWN_EXCLUSION_ZONES = [
  {
    name: "Flo's V8 Cafe Lot",
    x: 24,
    z: 18,
    radius: 27,
    flattenToY: 0,
    drivewayMinZ: -8,
    drivewayMaxZ: 56,
  },
];

/**
 * Radiator Springs Building & Prop Collision Footprints
 * Supports both circular ({ x, z, radius }) and rectangular AABB ({ x, z, hx, hz }) colliders.
 */
export const TOWN_COLLIDERS = [
  { name: "Flo's V8 Cafe Diner", x: 29.0, z: 16.5, radius: 7.5 },
  { name: "Flo's V8 Kitchen Wing", x: 35.5, z: 16.5, hx: 3.2, hz: 5.0 },
  { name: "Flo's Fuel Pump Island", x: 15.0, z: 17.5, hx: 1.35, hz: 7.2 },
  { name: "Flo's V8 Marquee Sign", x: 11.5, z: 32.0, radius: 1.0 },
];

/* ============================================================================
 * GEOMETRY NORMALIZATION & VERTEX-COLOR MERGE HELPERS
 * Ensures mergeGeometries never fails due to mismatched index/UV/normal/color attributes.
 * ============================================================================ */

function prepareForMerge(rawGeo, colorHex = null) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (colorHex !== null) {
    const col = new THREE.Color(colorHex);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else if (geo.attributes.color) {
    geo.deleteAttribute('color');
  }
  // Strip any stray tangent/uv2 attributes so all merged geometries share an identical schema
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      geo.deleteAttribute(key);
    }
  }
  rawGeo.dispose();
  return geo;
}

function mergeBucket(geos) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

/* ============================================================================
 * PROCEDURAL HTML5 CANVAS TEXTURES FOR FLO'S V8 CAFE (ZERO EXTERNAL ASSETS)
 * ============================================================================ */

/**
 * 1. Mid-Century Concrete & Terrazzo Service Apron Texture
 */
function createTerrazzoApronTexture(maxAnisotropy = 8) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Sun-warmed cream concrete base
  ctx.fillStyle = '#D7C3A8';
  ctx.fillRect(0, 0, size, size);

  // Subtle terrazzo aggregate & warm desert dust patina
  for (let i = 0; i < 4200; i++) {
    const x = (i * 73.13) % size;
    const y = (i * 151.7) % size;
    const r = 0.8 + ((i * 17) % 10) * 0.14;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(64, 152, 148, 0.22)' : i % 3 === 0 ? 'rgba(186, 114, 72, 0.22)' : 'rgba(255, 246, 232, 0.28)';
    ctx.fillRect(x, y, r, r);
  }

  // Concrete expansion grid joints
  ctx.strokeStyle = 'rgba(104, 79, 60, 0.36)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Retro turquoise & coral Googie drive-in service lane stripes
  ctx.fillStyle = 'rgba(32, 168, 160, 0.42)';
  ctx.fillRect(size * 0.12, size * 0.08, 12, size * 0.84);
  ctx.fillRect(size * 0.46, size * 0.08, 10, size * 0.84);

  // Subtle sunburst terrazzo star motif near diner entrance
  ctx.save();
  ctx.translate(size * 0.72, size * 0.50);
  ctx.strokeStyle = 'rgba(222, 92, 74, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 14, Math.sin(ang) * 14);
    ctx.lineTo(Math.cos(ang) * 52, Math.sin(ang) * 52);
    ctx.stroke();
  }
  ctx.restore();

  // Warm red-ochre desert dust feathering around apron edges
  const edgeGrad = ctx.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.56);
  edgeGrad.addColorStop(0, 'rgba(182, 98, 60, 0)');
  edgeGrad.addColorStop(1, 'rgba(182, 98, 60, 0.42)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 2. Warm Diner Interior Glow Glass Texture (painted booths, pendant lamps, counter & reflections)
 */
function createDinerInteriorGlassTexture(maxAnisotropy = 8) {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Warm inviting golden-amber diner interior backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#5A3628');
  bg.addColorStop(0.28, '#D98E45');
  bg.addColorStop(0.65, '#FFCC78');
  bg.addColorStop(0.82, '#C86D48');
  bg.addColorStop(1, '#3B2520');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Checkered retro diner floor reflection band along bottom
  const sq = 16;
  for (let y = height - 48; y < height; y += sq) {
    for (let x = 0; x < width; x += sq) {
      const dark = ((Math.floor(x / sq) + Math.floor(y / sq)) % 2) === 0;
      ctx.fillStyle = dark ? 'rgba(32, 24, 24, 0.65)' : 'rgba(255, 242, 220, 0.42)';
      ctx.fillRect(x, y, sq, sq);
    }
  }

  // Stylized turquoise vinyl diner booths & chrome counter stools silhouettes
  for (let i = 0; i < 6; i++) {
    const bx = 28 + i * 84;
    // Glowing golden pendant lamp overhead
    const lampGrad = ctx.createRadialGradient(bx + 24, 52, 4, bx + 24, 52, 46);
    lampGrad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
    lampGrad.addColorStop(0.45, 'rgba(255, 196, 98, 0.55)');
    lampGrad.addColorStop(1, 'rgba(255, 160, 70, 0)');
    ctx.fillStyle = lampGrad;
    ctx.fillRect(bx - 24, 6, 96, 96);

    ctx.strokeStyle = '#33221D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + 24, 0);
    ctx.lineTo(bx + 24, 42);
    ctx.stroke();

    ctx.fillStyle = '#FFF5D1';
    ctx.beginPath();
    ctx.arc(bx + 24, 48, 10, Math.PI, 0);
    ctx.fill();

    // Turquoise diner booth seat + warm wood tabletop
    ctx.fillStyle = '#1B8C88';
    ctx.fillRect(bx, 152, 48, 56);
    ctx.fillStyle = '#E85A4F';
    ctx.fillRect(bx + 6, 168, 36, 10);
  }

  // Subtle diagonal golden-hour glass specular sheen streaks
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = '#FFE4BA';
  for (let s = -40; s < width; s += 110) {
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(s + 36, 0);
    ctx.lineTo(s - 34, height);
    ctx.lineTo(s - 70, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Horizontal chrome transom window bar
  ctx.fillStyle = '#D9E1E8';
  ctx.fillRect(0, 62, width, 6);
  ctx.fillStyle = '#2A1E1B';
  ctx.fillRect(0, 0, width, 8);
  ctx.fillRect(0, height - 10, width, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 3. Roof-Mounted "FLO'S V8 CAFE" Retro Neon Sign Texture
 */
function createRoofSignTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 384;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Deep retro teal-charcoal enamel backing
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#102A33');
  bg.addColorStop(0.5, '#143844');
  bg.addColorStop(1, '#0E232B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Glowing outer turquoise neon frame + inner coral pinstripe
  ctx.strokeStyle = '#3BFFF0';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.strokeStyle = '#FF6B5B';
  ctx.lineWidth = 5;
  ctx.strokeRect(34, 34, width - 68, height - 68);

  // Mid-century atomic starbursts flanking the lettering
  const drawStarburst = (cx, cy, rOuter, rInner, color) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawStarburst(115, 190, 48, 11, '#FFE066');
  drawStarburst(width - 115, 190, 48, 11, '#FFE066');

  // Bold Neon "FLO'S" + "V8" + "CAFE" Typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // "FLO'S" in radiant turquoise neon
  ctx.save();
  ctx.shadowColor = '#28F5E8';
  ctx.shadowBlur = 18;
  ctx.font = 'italic 900 108px "Georgia", "Arial Black", serif';
  ctx.fillStyle = '#B8FFF9';
  ctx.fillText("FLO'S", width * 0.31, 148);
  ctx.restore();

  // Giant coral-gold "V8" emblem center-right
  ctx.save();
  ctx.shadowColor = '#FF5733';
  ctx.shadowBlur = 22;
  ctx.font = '900 156px Impact, "Arial Black", sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#FF4E3A';
  ctx.strokeText('V8', width * 0.67, 154);
  const v8Grad = ctx.createLinearGradient(0, 72, 0, 226);
  v8Grad.addColorStop(0, '#FFF6C2');
  v8Grad.addColorStop(0.5, '#FFB833');
  v8Grad.addColorStop(1, '#FF5C38');
  ctx.fillStyle = v8Grad;
  ctx.fillText('V8', width * 0.67, 154);
  ctx.restore();

  // Bottom glowing neon bar: "CAFE  ·  FINEST FUEL"
  ctx.save();
  ctx.shadowColor = '#FF7A59';
  ctx.shadowBlur = 14;
  ctx.font = '900 66px "Arial Black", Impact, sans-serif';
  ctx.fillStyle = '#FFE4C4';
  ctx.fillText('CAFE  ·  FINEST FUEL', width * 0.5, 296);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 4. Roadside Tall V8 Marquee Pole Sign Texture
 */
function createMarqueePoleSignTexture(maxAnisotropy = 8) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Cream & turquoise atomic diamond/panel backdrop
  ctx.fillStyle = '#13343E';
  ctx.fillRect(0, 0, size, size);

  // Outer glowing coral neon frame
  ctx.strokeStyle = '#FF6A55';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  ctx.strokeStyle = '#42FFF2';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, size - 72, size - 72);

  // Diagonal Googie cream ribbon behind "FLO'S"
  ctx.fillStyle = '#F7ECD5';
  ctx.beginPath();
  ctx.moveTo(46, 86);
  ctx.lineTo(size - 46, 62);
  ctx.lineTo(size - 46, 152);
  ctx.lineTo(46, 174);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'italic 900 72px "Georgia", serif';
  ctx.fillStyle = '#D91E18';
  ctx.fillText("FLO'S", size * 0.5, 118);

  // Giant glowing golden-coral "V8"
  ctx.save();
  ctx.shadowColor = '#FF6238';
  ctx.shadowBlur = 20;
  ctx.font = '900 166px Impact, "Arial Black", sans-serif';
  ctx.strokeStyle = '#FF5238';
  ctx.lineWidth = 8;
  ctx.strokeText('V8', size * 0.5, 268);
  ctx.fillStyle = '#FFE37A';
  ctx.fillText('V8', size * 0.5, 268);
  ctx.restore();

  // "CAFE" + "GAS & OIL" subtitle
  ctx.save();
  ctx.shadowColor = '#32FFF0';
  ctx.shadowBlur = 12;
  ctx.font = '900 54px "Arial Black", sans-serif';
  ctx.fillStyle = '#9EFFF8';
  ctx.fillText('CAFE', size * 0.5, 382);
  ctx.restore();

  ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillStyle = '#FFD199';
  ctx.fillText('GAS · MOTOR OIL', size * 0.5, 442);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/* ============================================================================
 * FLO'S V8 CAFE COMPOSITE GOOGIE ARCHITECTURE BUILDER (8 MERGED DRAW CALLS)
 * Positioned along the east side of Route 66 Main Street around (x: 24, z: 18),
 * facing -X (Route 66), flush on getTerrainHeight(x, z).
 * ============================================================================ */

function buildFlosV8Cafe(maxAnisotropy = 8) {
  const group = new THREE.Group();
  group.name = 'FlosV8Cafe';

  // Anchor elevation directly from shared heightmap (flattened smoothly to ~0 on lot)
  const baseY = getTerrainHeight(24, 18);

  // Material buckets — every static part merges into one of 8 tight draw calls!
  const apronGeos = [];
  const paintedGeos = [];
  const chromeGeos = [];
  const glassGeos = [];
  const tealNeonGeos = [];
  const coralNeonGeos = [];

  const pushPainted = (geo, hex) => paintedGeos.push(prepareForMerge(geo, hex));
  const pushChrome = (geo) => chromeGeos.push(prepareForMerge(geo));
  const pushApron = (geo) => apronGeos.push(prepareForMerge(geo));
  const pushTealNeon = (geo) => tealNeonGeos.push(prepareForMerge(geo));
  const pushCoralNeon = (geo) => coralNeonGeos.push(prepareForMerge(geo));

  // Palette constants — authentic Pixar Cars 1 Mid-Century Googie register
  const C_TURQUOISE = '#1FA8A0';
  const C_TURQ_DEEP = '#157D78';
  const C_CORAL = '#E85C4F';
  const C_CREAM = '#F4E7CF';
  const C_STONE = '#C2744E';
  const C_DARK_ROOF = '#3E3330';

  // ---- 1. Paved Concrete / Terrazzo Service Apron connecting to Route 66 East Shoulder (x=+7..+39) ----
  const apronSlab = new THREE.BoxGeometry(32.5, 0.16, 44.0);
  apronSlab.translate(23.1, baseY + 0.01, 17.5);
  pushApron(apronSlab);

  // Raised concrete fuel pump island curb at (x: 15.0, z: 17.5)
  const islandCurb = new THREE.BoxGeometry(2.6, 0.34, 14.2);
  islandCurb.translate(15.0, baseY + 0.17, 17.5);
  pushApron(islandCurb);

  // Curved concrete sidewalk patio skirt around diner rotunda
  const patioCurb = new THREE.CylinderGeometry(9.2, 9.5, 0.24, 28);
  patioCurb.translate(29.0, baseY + 0.12, 16.5);
  pushApron(patioCurb);

  // ---- 2. Iconic Mid-Century Curved Diner Rotunda at (29.0, 16.5) ----
  const rx = 29.0;
  const rz = 16.5;

  // Warm red-sandstone masonry lower wainscoting base
  const plinth = new THREE.CylinderGeometry(7.2, 7.55, 1.35, 28);
  plinth.translate(rx, baseY + 0.72, rz);
  pushPainted(plinth, C_STONE);

  // Solid turquoise rear half-cylinder diner wall behind the panoramic glass bay (+X east half)
  const rearWall = new THREE.CylinderGeometry(7.0, 7.0, 3.6, 20, 1, false, 0, Math.PI);
  rearWall.translate(rx, baseY + 3.15, rz);
  pushPainted(rearWall, C_TURQUOISE);

  // Rear service/kitchen wing anchoring the diner to the east
  const kitchenWing = new THREE.BoxGeometry(6.4, 4.3, 9.6);
  kitchenWing.translate(rx + 6.2, baseY + 2.25, rz);
  pushPainted(kitchenWing, C_CREAM);

  const kitchenTrim = new THREE.BoxGeometry(6.7, 0.52, 10.0);
  kitchenTrim.translate(rx + 6.2, baseY + 4.45, rz);
  pushPainted(kitchenTrim, C_TURQUOISE);

  // Upper rotunda turquoise fascia drum above the angled glass dining bay
  const upperFascia = new THREE.CylinderGeometry(7.95, 7.45, 1.15, 28);
  upperFascia.translate(rx, baseY + 5.15, rz);
  pushPainted(upperFascia, C_TURQUOISE);

  // Iconic "Vintage V8 Air-Cleaner" Fluted Roof Dome crowning the rotunda!
  const airCleanerPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(8.1, 0),
    new THREE.Vector2(8.35, 0.45),
    new THREE.Vector2(7.6, 1.25),
    new THREE.Vector2(5.9, 2.05),
    new THREE.Vector2(4.4, 2.55),
    new THREE.Vector2(3.9, 3.05),
    new THREE.Vector2(1.4, 3.22),
    new THREE.Vector2(0.01, 3.25),
  ];
  const airCleanerDome = new THREE.LatheGeometry(airCleanerPts, 32);
  airCleanerDome.translate(rx, baseY + 5.65, rz);
  pushPainted(airCleanerDome, C_CREAM);

  // Coral mid-century accent collar ring on the air-cleaner dome
  const domeCollar = new THREE.CylinderGeometry(6.25, 7.05, 0.55, 28);
  domeCollar.translate(rx, baseY + 7.22, rz);
  pushPainted(domeCollar, C_CORAL);

  // Chrome center air-cleaner wingnut finial spire on the very top!
  const finialBase = new THREE.CylinderGeometry(0.9, 1.5, 0.45, 16);
  finialBase.translate(rx, baseY + 9.0, rz);
  pushChrome(finialBase);
  const finialSpire = new THREE.ConeGeometry(0.28, 3.4, 12);
  finialSpire.translate(rx, baseY + 10.8, rz);
  pushChrome(finialSpire);
  const finialRing = new THREE.TorusGeometry(0.85, 0.09, 8, 20);
  finialRing.rotateX(Math.PI * 0.5);
  finialRing.translate(rx, baseY + 9.75, rz);
  pushChrome(finialRing);

  // ---- 3. Dramatic Sweeping "Flying V8" Cantilevered Googie Roof Canopy ----
  // Sweeps boldly outward over the drive-in bays and vintage fuel island (x = 12.2..28.5),
  // tilted dramatically upward toward Route 66 like a 1950s Cadillac tailfin / V8 valve cover!
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(0, -10.8);
  canopyShape.quadraticCurveTo(8.5, -12.6, 16.2, -9.2);
  canopyShape.lineTo(17.6, 0);
  canopyShape.lineTo(16.2, 9.2);
  canopyShape.quadraticCurveTo(8.5, 12.6, 0, 10.8);
  canopyShape.quadraticCurveTo(-2.5, 0, 0, -10.8);

  const mainCanopy = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 0.65,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.22,
    bevelSegments: 2,
  });
  // Lay horizontal in XZ, sweeping westward (-X) from the rotunda over the fuel island
  mainCanopy.rotateX(Math.PI * 0.5);
  mainCanopy.rotateY(Math.PI);
  // Dramatic Googie upward cantilever tilt toward Route 66 (-X rises!)
  mainCanopy.rotateZ(-0.11);
  mainCanopy.translate(28.2, baseY + 5.65, 17.5);
  pushPainted(mainCanopy, C_CREAM);

  // Bold turquoise & coral Googie aerodynamic dorsal ribs atop the cantilevered canopy
  for (const ribZ of [-6.8, 0.0, 6.8]) {
    const rib = new THREE.BoxGeometry(15.2, 0.55, 0.62);
    rib.rotateZ(-0.11);
    rib.translate(20.6, baseY + 6.45, 17.5 + ribZ);
    pushPainted(rib, ribZ === 0 ? C_CORAL : C_TURQUOISE);
  }

  // Sculpted cantilevered fuel canopy fascia lip
  const canopyEdge = new THREE.BoxGeometry(0.45, 0.72, 19.6);
  canopyEdge.translate(11.65, baseY + 7.15, 17.5);
  pushPainted(canopyEdge, C_TURQ_DEEP);

  // ---- 4. Tapered Angled Chrome Googie Support Pylons & Trim ----
  // Dramatic outward-splayed twin-V chrome columns anchoring the cantilevered canopy to the fuel island
  const pylonPairs = [
    { z: 10.8, tiltZ: -0.18 },
    { z: 17.5, tiltZ: 0.0 },
    { z: 24.2, tiltZ: 0.18 },
  ];
  for (const p of pylonPairs) {
    // Primary outward-angled chrome pylon rising from the fuel island curb to the western canopy lip
    const colA = new THREE.CylinderGeometry(0.18, 0.30, 6.85, 12);
    colA.rotateZ(0.20);
    colA.rotateX(p.tiltZ);
    colA.translate(14.5, baseY + 3.55, p.z);
    pushChrome(colA);

    // Secondary counter-angled V strut rising from the same island curb toward the canopy spine
    const colB = new THREE.CylinderGeometry(0.14, 0.24, 6.55, 10);
    colB.rotateZ(-0.26);
    colB.translate(15.85, baseY + 3.4, p.z);
    pushChrome(colB);

    // Chrome base boot collar grounded squarely on the fuel island curb
    const boot = new THREE.CylinderGeometry(0.42, 0.48, 0.38, 12);
    boot.translate(15.0, baseY + 0.45, p.z);
    pushChrome(boot);
  }

  // Horizontal polished chrome speed-ribs circling the diner rotunda
  for (const ry of [1.45, 4.65, 5.65]) {
    const ring = new THREE.TorusGeometry(ry > 4 ? 7.72 : 7.38, 0.11, 8, 36);
    ring.rotateX(Math.PI * 0.5);
    ring.translate(rx, baseY + ry, rz);
    pushChrome(ring);
  }

  // Vertical chrome window mullions around the angled glass-front dining bay (-X front arc)
  for (let m = 0; m < 7; m++) {
    const ang = Math.PI * 0.55 + (m / 6) * Math.PI * 0.90; // front half facing -X
    const mx = rx + Math.cos(ang) * 7.22;
    const mz = rz + Math.sin(ang) * 7.22;
    const mullion = new THREE.CylinderGeometry(0.08, 0.09, 3.35, 8);
    // Outward Googie window rake
    mullion.rotateZ(-Math.cos(ang) * 0.14);
    mullion.rotateX(Math.sin(ang) * 0.14);
    mullion.translate(mx, baseY + 3.05, mz);
    pushChrome(mullion);
  }

  // ---- 5. Angled Glass-Front Dining Bay (1 draw call, procedural warm glowing diner interior!) ----
  // Outward-raked curved panoramic window facing Route 66 (-X)
  const glassBay = new THREE.CylinderGeometry(
    7.48, // wider top = authentic 1950s Googie outward-angled diner window!
    6.95,
    3.28,
    24,
    1,
    true,
    Math.PI * 1.02, // covers the front west-facing semicircle facing Route 66
    Math.PI * 0.96,
  );
  glassBay.translate(rx, baseY + 3.02, rz);
  glassGeos.push(prepareForMerge(glassBay));

  // ---- 6. Vintage Roadside Fuel Island: 3 Stylized Mid-Century Gas Pumps ----
  const pumpZs = [13.2, 17.5, 21.8];
  pumpZs.forEach((pz, idx) => {
    const px = 15.0;
    const py = baseY + 0.34;
    const bodyColor = idx === 1 ? C_CORAL : C_TURQUOISE;

    // Rounded mid-century pump cabinet
    const cabinet = new THREE.BoxGeometry(0.95, 1.95, 0.72);
    cabinet.translate(px, py + 0.98, pz);
    pushPainted(cabinet, bodyColor);

    // Cream recessed meter dial face panel
    const dialFace = new THREE.BoxGeometry(1.02, 0.64, 0.54);
    dialFace.translate(px, py + 1.42, pz);
    pushPainted(dialFace, C_CREAM);

    // Chrome top dome cap & side nozzle cradle
    const cap = new THREE.CylinderGeometry(0.32, 0.44, 0.22, 14);
    cap.translate(px, py + 2.04, pz);
    pushChrome(cap);

    const sideNozzle = new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8);
    sideNozzle.translate(px, py + 1.15, pz + 0.44);
    pushChrome(sideNozzle);

    // Glowing spherical frosted vintage gas globe on top of each pump
    const globe = new THREE.SphereGeometry(0.28, 12, 10);
    globe.translate(px, py + 2.38, pz);
    pushCoralNeon(globe);
  });

  // Chrome fuel-island protective end bollards
  for (const bz of [10.8, 24.2]) {
    const bollard = new THREE.CylinderGeometry(0.14, 0.16, 1.05, 10);
    bollard.translate(15.0, baseY + 0.72, bz);
    pushChrome(bollard);
  }

  // ---- 7. Glowing Teal & Coral Neon Trim Strips (2 merged draw calls) ----
  // Curved teal neon ring crowning the outer rotunda cornice
  const rotundaTeal = new THREE.TorusGeometry(8.02, 0.11, 8, 40);
  rotundaTeal.rotateX(Math.PI * 0.5);
  rotundaTeal.translate(rx, baseY + 5.45, rz);
  pushTealNeon(rotundaTeal);

  // Glowing teal neon strip wrapping the front & side leading edges of the cantilevered V8 canopy!
  const canopyNeonPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(24.5, baseY + 5.75, 6.7),
    new THREE.Vector3(11.6, baseY + 7.22, 8.1),
    new THREE.Vector3(10.5, baseY + 7.36, 17.5),
    new THREE.Vector3(11.6, baseY + 7.22, 26.9),
    new THREE.Vector3(24.5, baseY + 5.75, 28.3),
  ]);
  pushTealNeon(new THREE.TubeGeometry(canopyNeonPath, 36, 0.13, 8, false));

  // Glowing coral-red neon accent rings under the air-cleaner dome & canopy soffit
  const domeCoralRing = new THREE.TorusGeometry(6.85, 0.12, 8, 36);
  domeCoralRing.rotateX(Math.PI * 0.5);
  domeCoralRing.translate(rx, baseY + 6.95, rz);
  pushCoralNeon(domeCoralRing);

  const canopyCoralUnder = new THREE.CatmullRomCurve3([
    new THREE.Vector3(24.0, baseY + 5.38, 7.2),
    new THREE.Vector3(12.0, baseY + 6.82, 8.6),
    new THREE.Vector3(11.0, baseY + 6.96, 17.5),
    new THREE.Vector3(12.0, baseY + 6.82, 26.4),
    new THREE.Vector3(24.0, baseY + 5.38, 27.8),
  ]);
  pushCoralNeon(new THREE.TubeGeometry(canopyCoralUnder, 32, 0.11, 8, false));

  // ---- 8. Tall Roadside V8 Marquee Pole Sign Structure at (x: 11.5, z: 32.0) ----
  const sx = 11.5;
  const sz = 32.0;
  const signBaseY = getTerrainHeight(sx, sz);

  // Masonry stone planter pedestal at base of pole
  const signPedestal = new THREE.CylinderGeometry(0.95, 1.25, 1.1, 12);
  signPedestal.translate(sx, signBaseY + 0.55, sz);
  pushPainted(signPedestal, C_STONE);

  // Tall tapered Googie chrome main pole + angled atomic boomerang accent fin
  const mainPole = new THREE.CylinderGeometry(0.18, 0.30, 11.2, 12);
  mainPole.translate(sx, signBaseY + 6.1, sz);
  pushChrome(mainPole);

  const boomerangFin = new THREE.BoxGeometry(0.28, 8.4, 0.72);
  boomerangFin.rotateX(0.18);
  boomerangFin.translate(sx + 0.65, signBaseY + 5.8, sz + 0.35);
  pushPainted(boomerangFin, C_CORAL);

  // Chrome outer frame around the marquee signboard
  const marqueeFrame = new THREE.BoxGeometry(4.55, 4.55, 0.42);
  marqueeFrame.rotateY(-0.22); // Angled gracefully toward oncoming Route 66 traffic from (0, 120)!
  marqueeFrame.translate(sx + 0.3, signBaseY + 9.2, sz);
  pushPainted(marqueeFrame, C_TURQUOISE);

  // Glowing teal neon arrow pointing from marquee into Flo's driveway apron
  const arrowShaft = new THREE.BoxGeometry(1.75, 0.24, 0.24);
  arrowShaft.rotateY(-0.22);
  arrowShaft.rotateZ(-0.18);
  arrowShaft.translate(sx + 1.15, signBaseY + 6.15, sz);
  pushTealNeon(arrowShaft);

  // ---- 9. Roof-Mounted "FLO'S V8 CAFE" Sign Structural Backing & Chrome Struts ----
  const roofSignX = 22.8;
  const roofSignY = baseY + 9.25;
  const roofSignZ = 18.2;
  const roofSignYaw = -Math.PI * 0.28; // Faces approaching Route 66 traffic (+Z) and main street (-X) cleanly without marquee overlap!

  // Twin chrome roof-sign A-frame mount posts
  for (const offset of [-3.4, 3.4]) {
    const post = new THREE.CylinderGeometry(0.12, 0.16, 2.5, 8);
    const ox = Math.cos(roofSignYaw) * offset;
    const oz = -Math.sin(roofSignYaw) * offset;
    post.translate(roofSignX + ox, roofSignY - 1.9, roofSignZ + oz);
    pushChrome(post);
  }

  // Painted dark steel housing behind the roof neon sign
  const roofHousing = new THREE.BoxGeometry(10.6, 3.7, 0.46);
  roofHousing.rotateY(roofSignYaw);
  roofHousing.translate(roofSignX, roofSignY, roofSignZ);
  pushPainted(roofHousing, C_DARK_ROOF);

  // ==========================================================================
  // CREATE MERGED MESHES (EXACTLY 8 DRAW CALLS TOTAL FOR ENTIRE FLO'S V8 CAFE)
  // ==========================================================================

  const apronTex = createTerrazzoApronTexture(maxAnisotropy);
  const glassTex = createDinerInteriorGlassTexture(maxAnisotropy);
  const roofSignTex = createRoofSignTexture(maxAnisotropy);
  const marqueeSignTex = createMarqueePoleSignTexture(maxAnisotropy);

  // Draw Call 1: Paved Concrete / Terrazzo Apron & Curbs
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: apronTex,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const apronMesh = new THREE.Mesh(mergeBucket(apronGeos), apronMat);
  apronMesh.receiveShadow = true;
  apronMesh.name = 'FlosConcreteApron';
  group.add(apronMesh);

  // Draw Call 2: All Painted Googie Architecture (Rotunda, Air-Cleaner Dome, Cantilevered Canopy, Pumps, Sign Housings)
  const paintedMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.15,
  });
  const paintedMesh = new THREE.Mesh(mergeBucket(paintedGeos), paintedMat);
  paintedMesh.castShadow = true;
  paintedMesh.receiveShadow = true;
  paintedMesh.name = 'FlosGoogieArchitecture';
  group.add(paintedMesh);

  // Draw Call 3: All Polished Chrome Trim, Pylons, Mullions, Finial & Pole
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#F2F5F8',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.55,
  });
  const chromeMesh = new THREE.Mesh(mergeBucket(chromeGeos), chromeMat);
  chromeMesh.castShadow = true;
  chromeMesh.receiveShadow = true;
  chromeMesh.name = 'FlosChromeTrim';
  group.add(chromeMesh);

  // Draw Call 4: Angled Glass-Front Dining Bay with Warm Procedural Diner Interior Glow
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: glassTex,
    emissive: new THREE.Color('#FFBE66'),
    emissiveMap: glassTex,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  const glassMesh = new THREE.Mesh(mergeBucket(glassGeos), glassMat);
  glassMesh.name = 'FlosDiningGlassBay';
  group.add(glassMesh);

  // Draw Call 5: Glowing Teal Neon Trim Tubes
  const tealNeonMat = new THREE.MeshStandardMaterial({
    color: '#A6FFF8',
    emissive: new THREE.Color('#1EF2E6'),
    emissiveIntensity: 2.3,
    roughness: 0.2,
    metalness: 0.05,
  });
  const tealNeonMesh = new THREE.Mesh(mergeBucket(tealNeonGeos), tealNeonMat);
  tealNeonMesh.name = 'FlosTealNeon';
  group.add(tealNeonMesh);

  // Draw Call 6: Glowing Coral-Orange Neon Trim & Pump Globes
  const coralNeonMat = new THREE.MeshStandardMaterial({
    color: '#FFD2C9',
    emissive: new THREE.Color('#FF4B3A'),
    emissiveIntensity: 2.1,
    roughness: 0.2,
    metalness: 0.05,
  });
  const coralNeonMesh = new THREE.Mesh(mergeBucket(coralNeonGeos), coralNeonMat);
  coralNeonMesh.name = 'FlosCoralNeon';
  group.add(coralNeonMesh);

  // Draw Call 7: Roof-Mounted "FLO'S V8 CAFE" Glowing Double-Sided Neon Sign Face
  const roofFaceFront = new THREE.PlaneGeometry(10.3, 3.45);
  roofFaceFront.translate(0, 0, 0.25);
  const roofFaceBack = new THREE.PlaneGeometry(10.3, 3.45);
  roofFaceBack.rotateY(Math.PI);
  roofFaceBack.translate(0, 0, -0.25);
  const roofFacesMerged = mergeBucket([prepareForMerge(roofFaceFront), prepareForMerge(roofFaceBack)]);
  roofFacesMerged.rotateY(roofSignYaw);
  roofFacesMerged.translate(roofSignX, roofSignY, roofSignZ);

  const roofSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roofSignTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: roofSignTex,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.1,
  });
  const roofSignMesh = new THREE.Mesh(roofFacesMerged, roofSignMat);
  roofSignMesh.name = 'FlosRoofNeonSign';
  group.add(roofSignMesh);

  // Draw Call 8: Tall Roadside V8 Marquee Pole Sign Faces (double-sided facing north & south Route 66!)
  const marqFront = new THREE.PlaneGeometry(4.25, 4.25);
  marqFront.translate(0, 0, 0.23);
  const marqBack = new THREE.PlaneGeometry(4.25, 4.25);
  marqBack.rotateY(Math.PI);
  marqBack.translate(0, 0, -0.23);
  const marqFacesMerged = mergeBucket([prepareForMerge(marqFront), prepareForMerge(marqBack)]);
  marqFacesMerged.rotateY(-0.22);
  marqFacesMerged.translate(sx + 0.3, signBaseY + 9.2, sz);

  const marqSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: marqueeSignTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: marqueeSignTex,
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.1,
  });
  const marqSignMesh = new THREE.Mesh(marqFacesMerged, marqSignMat);
  marqSignMesh.name = 'FlosRoadsideMarqueeSign';
  group.add(marqSignMesh);

  return {
    group,
    textures: [apronTex, glassTex, roofSignTex, marqueeSignTex],
  };
}

/**
 * Mount the Radiator Springs Town Landmark System into the 3D scene.
 * Modular entry point for Flo's V8 Café (Phase 4A) and future landmarks (Cozy Cone, Luigi's, Town Hall).
 */
export function createRadiatorSprings(scene, textures) {
  const townGroup = new THREE.Group();
  townGroup.name = 'RadiatorSpringsTown';

  const maxAnisotropy = textures?.asphalt?.map?.anisotropy || 8;
  const flos = buildFlosV8Cafe(maxAnisotropy);
  townGroup.add(flos.group);

  scene.add(townGroup);

  const ownedTextures = [...flos.textures];

  return {
    townGroup,
    landmarks: {
      flosV8Cafe: flos.group,
    },
    dispose() {
      townGroup.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      ownedTextures.forEach((t) => t?.dispose?.());
      scene.remove(townGroup);
    },
  };
}
