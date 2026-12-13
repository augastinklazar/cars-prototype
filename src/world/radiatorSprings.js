import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTerrainHeight } from './terrainAndRoads.js';
import {
  NORTH_EXCLUSION_ZONES,
  NORTH_PAVED_APRONS,
  NORTH_COLLIDERS,
  buildNorthLandmarks,
} from './radiatorSpringsNorth.js';

/**
 * Radiator Springs Town Exclusion Zones
 * Desert props (sagebrush, boulders, cacti) and utility poles skip these town lots.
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
  {
    name: 'Cozy Cone Motel Lot',
    x: -27,
    z: 36,
    radius: 25,
    flattenToY: 0,
  },
  ...NORTH_EXCLUSION_ZONES,
];

/**
 * Data-Driven Radiator Springs Paved Aprons
 * Checked in getSurfaceType(x, z) so town courtyards and service lots deliver crisp asphalt grip.
 */
export const TOWN_PAVED_APRONS = [
  { name: "Flo's V8 Cafe Apron", minX: 6.8, maxX: 39.5, minZ: -4.5, maxZ: 39.5 },
  { name: 'Cozy Cone Motel Courtyard', minX: -43.5, maxX: -6.8, minZ: 12.0, maxZ: 60.0 },
  ...NORTH_PAVED_APRONS,
];

/**
 * Radiator Springs Building & Prop Collision Footprints
 * Supports both circular ({ x, z, radius }) and rectangular AABB ({ x, z, hx, hz }) colliders.
 */
export const TOWN_COLLIDERS = [
  // Flo's V8 Cafe (East side of Route 66)
  { name: "Flo's V8 Cafe Diner", x: 29.0, z: 16.5, radius: 7.5 },
  { name: "Flo's V8 Kitchen Wing", x: 35.5, z: 16.5, hx: 3.2, hz: 5.0 },
  { name: "Flo's Fuel Pump Island", x: 15.0, z: 17.5, hx: 1.35, hz: 7.2 },
  { name: "Flo's V8 Marquee Sign", x: 11.5, z: 32.0, radius: 1.0 },
  // Cozy Cone Motel (West side of Route 66 — wide open horseshoe drive-in loop)
  { name: 'Cozy Cone Office', x: -18.5, z: 53.5, radius: 4.5 },
  { name: 'Cozy Cone Cabin 2', x: -31.5, z: 54.0, radius: 3.7 },
  { name: 'Cozy Cone Cabin 3', x: -38.5, z: 44.5, radius: 3.7 },
  { name: 'Cozy Cone Cabin 4', x: -39.5, z: 34.5, radius: 3.7 },
  { name: 'Cozy Cone Cabin 5', x: -38.5, z: 24.5, radius: 3.7 },
  { name: 'Cozy Cone Cabin 6', x: -28.0, z: 17.5, radius: 3.7 },
  { name: 'Cozy Cone Courtyard Planter', x: -23.5, z: 35.0, radius: 3.5 },
  { name: 'Cozy Cone Marquee Sign', x: -11.5, z: 48.0, radius: 1.0 },
  ...NORTH_COLLIDERS,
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

/* ============================================================================
 * COZY CONE MOTEL — PROCEDURAL CANVAS TEXTURES (ZERO EXTERNAL ASSETS)
 * ============================================================================ */

const COZY_CONE_CABINS = [
  { num: 1, x: -18.5, z: 53.5, targetX: -14.5, targetZ: 42.0, scale: 1.22, isOffice: true },
  { num: 2, x: -31.5, z: 54.0, targetX: -23.5, targetZ: 35.0, scale: 1.0, isOffice: false },
  { num: 3, x: -38.5, z: 44.5, targetX: -23.5, targetZ: 35.0, scale: 1.0, isOffice: false },
  { num: 4, x: -39.5, z: 34.5, targetX: -23.5, targetZ: 35.0, scale: 1.0, isOffice: false },
  { num: 5, x: -38.5, z: 24.5, targetX: -23.5, targetZ: 35.0, scale: 1.0, isOffice: false },
  { num: 6, x: -28.0, z: 17.5, targetX: -23.5, targetZ: 35.0, scale: 1.0, isOffice: false },
];

/**
 * 1. Paved Horseshoe Courtyard Concrete Texture with Numbered Parking Bays (1-6)
 */
function createCozyConeCourtyardTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const minX = -43.5;
  const maxX = -6.8;
  const minZ = 12.0;
  const maxZ = 60.0;
  const toX = (wx) => ((wx - minX) / (maxX - minX)) * width;
  const toY = (wz) => ((wz - minZ) / (maxZ - minZ)) * height;

  // Warm sun-baked desert concrete base
  ctx.fillStyle = '#D1BEA3';
  ctx.fillRect(0, 0, width, height);

  // Subtle concrete mottling & fine Mojave dust speckles
  let seed = 7331;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = 1 + rng() * 3.0;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(244,230,206,0.22)' : 'rgba(138,104,76,0.16)';
    ctx.fillRect(x, y, r, r);
  }

  // Concrete expansion joint grid
  ctx.strokeStyle = 'rgba(104, 82, 64, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= width; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Darker worn tire-track horseshoe drive loop around the central planter island (-23.5, 35.0)
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 74, 60, 0.24)';
  ctx.lineWidth = 105;
  ctx.beginPath();
  ctx.ellipse(toX(-23.5), toY(35.0), 215, 195, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Warm faded cream driveway guide lines leading in from Route 66 (+X edge)
  ctx.strokeStyle = 'rgba(246, 224, 178, 0.72)';
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 18]);
  ctx.beginPath();
  ctx.moveTo(width - 10, toY(27.0));
  ctx.lineTo(toX(-23.5), toY(27.0));
  ctx.arc(toX(-23.5), toY(35.0), 175, -Math.PI * 0.5, Math.PI * 0.5, true);
  ctx.lineTo(width - 10, toY(43.0));
  ctx.stroke();
  ctx.restore();

  // Numbered Parking Bay Stalls (1 through 6) directly in front of each Cone Cabin!
  COZY_CONE_CABINS.forEach((c) => {
    const dx = c.targetX - c.x;
    const dz = c.targetZ - c.z;
    const len = Math.hypot(dx, dz) || 1;
    const fx = dx / len;
    const fz = dz / len;
    // Place parking bay center 5.6m (or 6.4m for Office) in front of the cone center
    const bayDist = c.isOffice ? 6.5 : 5.4;
    const bx = toX(c.x + fx * bayDist);
    const by = toY(c.z + fz * bayDist);
    const ang = Math.atan2(fz, fx);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);

    // Painted rectangular parking stall lines
    ctx.strokeStyle = 'rgba(255, 241, 206, 0.85)';
    ctx.lineWidth = 5;
    ctx.strokeRect(-42, -32, 84, 64);

    // Subtle warm orange painted bay number badge
    ctx.fillStyle = 'rgba(232, 92, 36, 0.82)';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();

    // Rotate number upright relative to approaching courtyard view
    ctx.rotate(-ang);
    ctx.font = '900 28px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFF5E1';
    ctx.fillText(String(c.num), 0, 1);
    ctx.restore();
  });

  // Subtle terracotta-dusted edge vignette along the outer desert perimeter
  const edgeGrad = ctx.createRadialGradient(width * 0.55, height * 0.5, width * 0.34, width * 0.5, height * 0.5, width * 0.72);
  edgeGrad.addColorStop(0, 'rgba(196, 118, 76, 0.0)');
  edgeGrad.addColorStop(1, 'rgba(182, 102, 62, 0.28)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 2. Warm Glowing Motel Doorway & Venetian-Blind Window Texture
 */
function createCozyConeWindowTexture(maxAnisotropy = 8) {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Cozy golden-amber interior lamp glow gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#FFF1BD');
  grad.addColorStop(0.45, '#FFB84D');
  grad.addColorStop(1, '#D96B27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle mid-century turquoise-cream frame perimeter
  ctx.strokeStyle = '#1E7E79';
  ctx.lineWidth = 28;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Left side: recessed vintage motel door panel with transom glow
  ctx.fillStyle = '#2A918B';
  ctx.fillRect(36, 128, 196, 356);
  ctx.strokeStyle = '#F7E7C6';
  ctx.lineWidth = 8;
  ctx.strokeRect(50, 144, 168, 326);
  // Warm glowing diamond door peep-window
  ctx.fillStyle = '#FFE79A';
  ctx.beginPath();
  ctx.moveTo(134, 184);
  ctx.lineTo(172, 232);
  ctx.lineTo(134, 280);
  ctx.lineTo(96, 232);
  ctx.closePath();
  ctx.fill();

  // Right side: warm glowing motel window with horizontal Venetian blinds
  ctx.fillStyle = '#FFDC80';
  ctx.fillRect(256, 128, 220, 240);
  ctx.fillStyle = 'rgba(176, 86, 30, 0.36)';
  for (let y = 142; y < 358; y += 18) {
    ctx.fillRect(262, y, 208, 6);
  }
  // Subtle warm table-lamp silhouette behind the blinds
  ctx.fillStyle = 'rgba(255, 250, 214, 0.65)';
  ctx.beginPath();
  ctx.arc(366, 252, 46, 0, Math.PI * 2);
  ctx.fill();

  // Window frame muntin & sill
  ctx.strokeStyle = '#F7E7C6';
  ctx.lineWidth = 10;
  ctx.strokeRect(256, 128, 220, 240);
  ctx.fillStyle = '#C95A2B';
  ctx.fillRect(248, 368, 236, 114);

  // Upper glowing fanlight transom bar
  ctx.fillStyle = '#FFF4C8';
  ctx.fillRect(36, 40, 440, 68);
  ctx.strokeStyle = '#F7E7C6';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 40, 440, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * 3. Roadside Tall "COZY CONE MOTEL · VACANCY" Retro Neon Sign Texture
 */
function createCozyConeSignTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 768;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Deep mid-century night-teal enamel panel backing
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#13313B');
  bg.addColorStop(0.55, '#19424E');
  bg.addColorStop(1, '#102730');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Outer glowing tangerine-orange neon border + inner cream & turquoise pinstripe
  ctx.strokeStyle = '#FF7E26';
  ctx.lineWidth = 24;
  ctx.strokeRect(22, 22, width - 44, height - 44);

  ctx.strokeStyle = '#F9ECCD';
  ctx.lineWidth = 7;
  ctx.strokeRect(46, 46, width - 92, height - 92);

  // Stylized vintage cream atomic trapezoid banner behind "COZY CONE"
  ctx.fillStyle = '#F7EAD0';
  ctx.beginPath();
  ctx.moveTo(78, 108);
  ctx.lineTo(width - 78, 84);
  ctx.lineTo(width - 96, 378);
  ctx.lineTo(96, 398);
  ctx.closePath();
  ctx.fill();

  // Mini stylized orange traffic-cone emblem on the left side of the banner
  ctx.save();
  ctx.translate(186, 250);
  ctx.fillStyle = '#E8531E';
  ctx.beginPath();
  ctx.moveTo(-48, 86);
  ctx.lineTo(-14, -84);
  ctx.quadraticCurveTo(0, -98, 14, -84);
  ctx.lineTo(48, 86);
  ctx.closePath();
  ctx.fill();
  // Reflective white bands on emblem cone
  ctx.fillStyle = '#FFFDF5';
  ctx.fillRect(-26, -34, 52, 20);
  ctx.fillRect(-35, 10, 70, 22);
  // Square cone base
  ctx.fillStyle = '#C93F12';
  ctx.fillRect(-58, 82, 116, 18);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Bold retro "COZY" & "CONE" typography
  ctx.save();
  ctx.shadowColor = 'rgba(217, 62, 18, 0.35)';
  ctx.shadowBlur = 10;
  ctx.font = '900 132px Impact, "Arial Black", sans-serif';
  ctx.fillStyle = '#E44E1B';
  ctx.fillText('COZY', width * 0.59, 182);
  ctx.fillStyle = '#135761';
  ctx.fillText('CONE', width * 0.59, 314);
  ctx.restore();

  // Glowing turquoise "MOTEL" neon lettering
  ctx.save();
  ctx.shadowColor = '#32FFF0';
  ctx.shadowBlur = 22;
  ctx.font = '900 112px "Arial Black", Impact, sans-serif';
  ctx.fillStyle = '#A6FFF8';
  ctx.fillText('MOTEL', width * 0.5, 496);
  ctx.restore();

  // Glowing coral-amber "VACANCY" neon pill marquee at bottom
  ctx.save();
  ctx.fillStyle = '#2A1412';
  ctx.fillRect(190, 582, width - 380, 106);
  ctx.strokeStyle = '#FF9C3B';
  ctx.lineWidth = 8;
  ctx.strokeRect(190, 582, width - 380, 106);

  ctx.shadowColor = '#FF5522';
  ctx.shadowBlur = 24;
  ctx.font = '900 72px "Arial Black", Impact, sans-serif';
  ctx.fillStyle = '#FFE394';
  ctx.fillText('VACANCY', width * 0.5, 638);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/* ============================================================================
 * COZY CONE MOTEL COMPOSITE BUILDER (EXACTLY 6 MERGED DRAW CALLS)
 * Positioned on the west side of Route 66 Main Street around (x: -27, z: 36),
 * facing +X (Route 66), well clear of the Willy's Butte dirt spur at z = -20.
 * ============================================================================ */

function buildCozyConeMotel(maxAnisotropy = 8) {
  const group = new THREE.Group();
  group.name = 'CozyConeMotel';

  const baseY = getTerrainHeight(-27, 36);

  // 6 tight merged draw-call buckets
  const apronGeos = [];
  const paintedGeos = [];
  const chromeGeos = [];
  const windowGeos = [];
  const neonGeos = [];

  const pushApron = (geo) => apronGeos.push(prepareForMerge(geo));
  const pushPainted = (geo, hex) => paintedGeos.push(prepareForMerge(geo, hex));
  const pushChrome = (geo) => chromeGeos.push(prepareForMerge(geo));
  const pushWindow = (geo) => windowGeos.push(prepareForMerge(geo));
  const pushNeon = (geo) => neonGeos.push(prepareForMerge(geo));

  // Authentic Pixar Cozy Cone color palette
  const C_CONE_ORANGE = '#EE5B22';
  const C_CONE_OFFICE = '#F46828';
  const C_CONE_WHITE = '#F7F3E8';
  const C_PLINTH = '#C9B59B';
  const C_TURQUOISE = '#1F9E96';
  const C_CREAM = '#F5E8CE';
  const C_STONE = '#C2744E';
  const C_SAND = '#D98E59';
  const C_CACTUS = '#4E7544';
  const C_SIGN_DARK = '#163540';

  // ---- 1. Paved Horseshoe Courtyard & Drive-In Apron (x = -43.5..-6.8, z = 12..60) ----
  const apronSlab = new THREE.BoxGeometry(36.7, 0.16, 48.0);
  apronSlab.translate(-25.15, baseY + 0.01, 36.0);
  pushApron(apronSlab);

  // Raised circular concrete curb around the central courtyard planter island (-23.5, 35.0)
  const islandCurb = new THREE.CylinderGeometry(3.35, 3.55, 0.42, 24);
  islandCurb.translate(-23.5, baseY + 0.21, 35.0);
  pushApron(islandCurb);

  // ---- 2. Reusable Sculpted Traffic-Cone Profile (LatheGeometry with Pixar Rounded Tip) ----
  const coneProfile = [
    new THREE.Vector2(3.15, 0.0),
    new THREE.Vector2(3.05, 0.35),
    new THREE.Vector2(2.78, 1.4),
    new THREE.Vector2(2.34, 3.1),
    new THREE.Vector2(1.88, 4.9),
    new THREE.Vector2(1.42, 6.7),
    new THREE.Vector2(0.95, 8.35),
    new THREE.Vector2(0.62, 9.0),
    new THREE.Vector2(0.28, 9.25),
    new THREE.Vector2(0.01, 9.32),
  ];

  // Build all 6 Traffic-Cone Cabins (5 guest cones + 1 slightly larger Office Cone)
  COZY_CONE_CABINS.forEach((cabin) => {
    const s = cabin.scale;
    const dx = cabin.targetX - cabin.x;
    const dz = cabin.targetZ - cabin.z;
    // Local +X points toward (dx, dz) when rotated by yaw around Y
    const yaw = Math.atan2(-dz, dx);

    const place = (geo) => {
      geo.scale(s, s, s);
      geo.rotateY(yaw);
      geo.translate(cabin.x, baseY, cabin.z);
      return geo;
    };

    // Flared square concrete traffic-cone base plinth + bevel step
    const plinth = new THREE.BoxGeometry(6.3, 0.56, 6.3);
    plinth.translate(0, 0.28, 0);
    pushPainted(place(plinth), C_PLINTH);

    const plinthLip = new THREE.BoxGeometry(6.65, 0.22, 6.65);
    plinthLip.translate(0, 0.11, 0);
    pushPainted(place(plinthLip), C_STONE);

    // Sculpted iconic orange traffic-cone cabin body
    const body = new THREE.LatheGeometry(coneProfile, 26);
    body.translate(0, 0.52, 0);
    pushPainted(place(body), cabin.isOffice ? C_CONE_OFFICE : C_CONE_ORANGE);

    // Twin crisp white reflective collar bands hugging the outer cone slope cleanly (+0.07m offset)
    const bandLower = new THREE.CylinderGeometry(1.84, 2.09, 0.95, 26, 1, true);
    bandLower.translate(0, 5.42, 0);
    pushPainted(place(bandLower), C_CONE_WHITE);

    const bandUpper = new THREE.CylinderGeometry(1.46, 1.67, 0.78, 26, 1, true);
    bandUpper.translate(0, 6.95, 0);
    pushPainted(place(bandUpper), C_CONE_WHITE);

    // Recessed vertical doorway & window alcove housing on the front (+X) slope
    const alcoveW = cabin.isOffice ? 3.55 : 2.65;
    const alcoveBox = new THREE.BoxGeometry(1.55, 2.75, alcoveW);
    alcoveBox.translate(2.12, 1.92, 0);
    pushPainted(place(alcoveBox), C_CREAM);

    // Warm glowing door & Venetian-blind window face flush on the front of the alcove
    const winFace = new THREE.PlaneGeometry(alcoveW - 0.24, 2.48);
    winFace.rotateY(Math.PI * 0.5);
    winFace.translate(2.91, 1.92, 0);
    pushWindow(place(winFace));

    // Cantilevered mid-century angled Googie entry awning over the doorway
    const awningDepth = cabin.isOffice ? 2.65 : 1.75;
    const awningWidth = cabin.isOffice ? 4.35 : 3.25;
    const awning = new THREE.BoxGeometry(awningDepth, 0.24, awningWidth);
    awning.rotateZ(0.14); // upward Googie kick toward courtyard!
    awning.translate(2.45 + awningDepth * 0.35, 3.48, 0);
    pushPainted(place(awning), C_TURQUOISE);

    // Awning cream fascia edge
    const awningEdge = new THREE.BoxGeometry(0.18, 0.32, awningWidth + 0.12);
    awningEdge.translate(2.45 + awningDepth * 0.85, 3.66, 0);
    pushPainted(place(awningEdge), C_CREAM);

    // Glowing warm amber neon trim strip beneath the front awning lip
    const awningNeon = new THREE.BoxGeometry(0.11, 0.11, awningWidth - 0.16);
    awningNeon.translate(2.45 + awningDepth * 0.82, 3.42, 0);
    pushNeon(place(awningNeon));

    // Thin chrome awning support struts (or twin Office entrance columns)
    for (const sz of [-awningWidth * 0.42, awningWidth * 0.42]) {
      if (cabin.isOffice) {
        const col = new THREE.CylinderGeometry(0.09, 0.12, 3.25, 10);
        col.rotateZ(-0.08);
        col.translate(4.35, 1.98, sz);
        pushChrome(place(col));
      } else {
        const strut = new THREE.CylinderGeometry(0.045, 0.045, 1.45, 8);
        strut.rotateZ(-0.78);
        strut.translate(3.12, 3.05, sz);
        pushChrome(place(strut));
      }
    }

    // Office Cone gets an extra glowing warm neon collar ring encircling its lower mid-band!
    if (cabin.isOffice) {
      const officeRing = new THREE.TorusGeometry(2.58, 0.085, 8, 32);
      officeRing.rotateX(Math.PI * 0.5);
      officeRing.translate(0, 3.92, 0);
      pushNeon(place(officeRing));
    }
  });

  // ---- 3. Central Courtyard Planter Island: Desert Cactus, Lamp Post & Warm Neon Trim ----
  const ix = -23.5;
  const iz = 35.0;

  // Sun-warmed red sand mound inside planter curb
  const planterSoil = new THREE.CylinderGeometry(3.05, 3.15, 0.25, 22);
  planterSoil.translate(ix, baseY + 0.45, iz);
  pushPainted(planterSoil, C_SAND);

  // Sculpted centerpiece saguaro cactus inside the courtyard planter
  const cTrunk = new THREE.CapsuleGeometry(0.26, 3.1, 5, 10);
  cTrunk.translate(ix - 0.75, baseY + 2.15, iz + 0.35);
  pushPainted(cTrunk, C_CACTUS);

  const cArm1 = new THREE.CapsuleGeometry(0.18, 0.8, 4, 8);
  cArm1.rotateZ(Math.PI * 0.5);
  cArm1.translate(ix - 1.25, baseY + 2.2, iz + 0.35);
  pushPainted(cArm1, C_CACTUS);

  const cArm2 = new THREE.CapsuleGeometry(0.18, 1.15, 4, 8);
  cArm2.translate(ix - 1.62, baseY + 2.75, iz + 0.35);
  pushPainted(cArm2, C_CACTUS);

  const cArm3 = new THREE.CapsuleGeometry(0.17, 0.75, 4, 8);
  cArm3.rotateZ(Math.PI * 0.5);
  cArm3.translate(ix - 0.28, baseY + 2.65, iz + 0.35);
  pushPainted(cArm3, C_CACTUS);

  const cArm4 = new THREE.CapsuleGeometry(0.17, 0.95, 4, 8);
  cArm4.translate(ix + 0.08, baseY + 3.1, iz + 0.35);
  pushPainted(cArm4, C_CACTUS);

  // Decorative sandstone accent boulders inside the planter
  const pRock1 = new THREE.DodecahedronGeometry(0.65, 1);
  pRock1.scale(1.25, 0.65, 1.0);
  pRock1.translate(ix + 1.15, baseY + 0.72, iz + 0.95);
  pushPainted(pRock1, C_STONE);

  const pRock2 = new THREE.DodecahedronGeometry(0.52, 1);
  pRock2.scale(1.1, 0.6, 1.15);
  pRock2.translate(ix - 0.95, baseY + 0.68, iz - 1.25);
  pushPainted(pRock2, C_STONE);

  // Mid-century double-arm chrome courtyard lamp post with warm glowing amber globes
  const lampPost = new THREE.CylinderGeometry(0.10, 0.16, 6.2, 10);
  lampPost.translate(ix + 0.65, baseY + 3.45, iz - 0.45);
  pushChrome(lampPost);

  for (const side of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.055, 0.055, 1.35, 8);
    arm.rotateZ(side * 1.15);
    arm.translate(ix + 0.65 + side * 0.58, baseY + 6.25, iz - 0.45);
    pushChrome(arm);

    const lampShade = new THREE.ConeGeometry(0.46, 0.24, 14);
    lampShade.translate(ix + 0.65 + side * 1.18, baseY + 6.62, iz - 0.45);
    pushPainted(lampShade, C_TURQUOISE);

    const lampGlobe = new THREE.SphereGeometry(0.28, 12, 10);
    lampGlobe.translate(ix + 0.65 + side * 1.18, baseY + 6.32, iz - 0.45);
    pushNeon(lampGlobe);
  }

  // Warm amber neon ring hugging the courtyard planter curb rim
  const planterNeon = new THREE.TorusGeometry(3.45, 0.09, 8, 32);
  planterNeon.rotateX(Math.PI * 0.5);
  planterNeon.translate(ix, baseY + 0.48, iz);
  pushNeon(planterNeon);

  // ---- 4. Tall Roadside "COZY CONE MOTEL · VACANCY" Retro Neon Sign at (x: -11.5, z: 48.0) ----
  const sx = -11.5;
  const sz = 48.0;
  const signBaseY = getTerrainHeight(sx, sz);
  const signYaw = 0.20; // Angled toward approaching Route 66 traffic from (0, 120)!

  // Warm sandstone planter pedestal
  const signPedestal = new THREE.CylinderGeometry(0.95, 1.25, 1.15, 12);
  signPedestal.translate(sx, signBaseY + 0.58, sz);
  pushPainted(signPedestal, C_STONE);

  // Tall tapered Googie chrome pole + turquoise boomerang fin mounted cleanly behind the sign face
  const mainPole = new THREE.CylinderGeometry(0.18, 0.30, 8.2, 12);
  mainPole.translate(sx, signBaseY + 4.4, sz - 0.15);
  pushChrome(mainPole);

  const boomerangFin = new THREE.BoxGeometry(0.28, 6.4, 0.72);
  boomerangFin.rotateX(-0.14);
  boomerangFin.translate(sx - 0.62, signBaseY + 4.2, sz - 0.38);
  pushPainted(boomerangFin, C_TURQUOISE);

  // Wide retro sign housing cabinet
  const signBox = new THREE.BoxGeometry(5.15, 3.85, 0.46);
  signBox.rotateY(signYaw);
  signBox.translate(sx - 0.25, signBaseY + 9.25, sz);
  pushPainted(signBox, C_SIGN_DARK);

  // Glowing warm orange-amber neon perimeter tube framing the sign board
  const signBorderPts = [
    new THREE.Vector3(-2.65, -2.0, 0),
    new THREE.Vector3(2.65, -2.0, 0),
    new THREE.Vector3(2.65, 2.0, 0),
    new THREE.Vector3(-2.65, 2.0, 0),
  ];
  for (let b = 0; b < 4; b++) {
    const p0 = signBorderPts[b];
    const p1 = signBorderPts[(b + 1) % 4];
    const isHoriz = Math.abs(p1.x - p0.x) > 0.1;
    const bar = isHoriz
      ? new THREE.BoxGeometry(5.45, 0.14, 0.56)
      : new THREE.BoxGeometry(0.14, 4.15, 0.56);
    bar.translate((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, 0);
    bar.rotateY(signYaw);
    bar.translate(sx - 0.25, signBaseY + 9.25, sz);
    pushNeon(bar);
  }

  // Miniature sculpted orange-and-white traffic-cone topper crowning the marquee sign!
  const miniConeBase = new THREE.BoxGeometry(1.65, 0.22, 1.65);
  miniConeBase.rotateY(signYaw);
  miniConeBase.translate(sx - 0.25, signBaseY + 11.35, sz);
  pushPainted(miniConeBase, C_CREAM);

  const miniConeBody = new THREE.LatheGeometry(coneProfile, 20);
  miniConeBody.scale(0.24, 0.24, 0.24);
  miniConeBody.translate(sx - 0.25, signBaseY + 11.42, sz);
  pushPainted(miniConeBody, C_CONE_ORANGE);

  const miniBand = new THREE.CylinderGeometry(0.44, 0.51, 0.28, 18, 1, true);
  miniBand.translate(sx - 0.25, signBaseY + 12.62, sz);
  pushPainted(miniBand, C_CONE_WHITE);

  const miniGlowRing = new THREE.TorusGeometry(0.55, 0.065, 8, 22);
  miniGlowRing.rotateX(Math.PI * 0.5);
  miniGlowRing.translate(sx - 0.25, signBaseY + 12.1, sz);
  pushNeon(miniGlowRing);

  // ==========================================================================
  // CREATE MERGED MESHES (EXACTLY 6 DRAW CALLS TOTAL FOR COZY CONE MOTEL)
  // ==========================================================================

  const courtyardTex = createCozyConeCourtyardTexture(maxAnisotropy);
  const windowTex = createCozyConeWindowTexture(maxAnisotropy);
  const marqueeSignTex = createCozyConeSignTexture(maxAnisotropy);

  // Draw Call 1: Paved Horseshoe Courtyard Apron with Numbered Bays (1-6) & Planter Curb
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: courtyardTex,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const apronMesh = new THREE.Mesh(mergeBucket(apronGeos), apronMat);
  apronMesh.receiveShadow = true;
  apronMesh.name = 'CozyConeCourtyardApron';
  group.add(apronMesh);

  // Draw Call 2: All 6 Sculpted Orange Cone Cabins + Office + Planter Cactus + Sign Frame & Mini Cone Topper
  const paintedMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.05,
  });
  const paintedMesh = new THREE.Mesh(mergeBucket(paintedGeos), paintedMat);
  paintedMesh.castShadow = true;
  paintedMesh.receiveShadow = true;
  paintedMesh.name = 'CozyConeArchitecture';
  group.add(paintedMesh);

  // Draw Call 3: Chrome Sign Pole, Courtyard Lamp Post & Awning Hardware
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#F2F5F8',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.55,
  });
  const chromeMesh = new THREE.Mesh(mergeBucket(chromeGeos), chromeMat);
  chromeMesh.castShadow = true;
  chromeMesh.receiveShadow = true;
  chromeMesh.name = 'CozyConeChromeHardware';
  group.add(chromeMesh);

  // Draw Call 4: Recessed Warm-Glowing Doorway & Window Alcoves across all 6 Cones
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: windowTex,
    emissive: new THREE.Color('#FFBA55'),
    emissiveMap: windowTex,
    emissiveIntensity: 0.88,
    roughness: 0.18,
    metalness: 0.12,
    envMapIntensity: 1.2,
  });
  const windowMesh = new THREE.Mesh(mergeBucket(windowGeos), windowMat);
  windowMesh.name = 'CozyConeGlowingWindows';
  group.add(windowMesh);

  // Draw Call 5: Warm Amber-Orange Neon Trim & Courtyard Lamp Globes
  const neonMat = new THREE.MeshStandardMaterial({
    color: '#FFE0B0',
    emissive: new THREE.Color('#FF7A26'),
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.05,
  });
  const neonMesh = new THREE.Mesh(mergeBucket(neonGeos), neonMat);
  neonMesh.name = 'CozyConeWarmNeon';
  group.add(neonMesh);

  // Draw Call 6: Double-Sided "COZY CONE MOTEL · VACANCY" Roadside Neon Sign Face
  const signFront = new THREE.PlaneGeometry(4.85, 3.55);
  signFront.translate(0, 0, 0.25);
  const signBack = new THREE.PlaneGeometry(4.85, 3.55);
  signBack.rotateY(Math.PI);
  signBack.translate(0, 0, -0.25);
  const signFacesMerged = mergeBucket([prepareForMerge(signFront), prepareForMerge(signBack)]);
  signFacesMerged.rotateY(signYaw);
  signFacesMerged.translate(sx - 0.25, signBaseY + 9.25, sz);

  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: marqueeSignTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: marqueeSignTex,
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.1,
  });
  const signMesh = new THREE.Mesh(signFacesMerged, signMat);
  signMesh.name = 'CozyConeMarqueeSign';
  group.add(signMesh);

  return {
    group,
    textures: [courtyardTex, windowTex, marqueeSignTex],
  };
}

/**
 * Mount the Radiator Springs Town Landmark System into the 3D scene.
 * Complete Phase 4 roster: Flo's V8 Café (4A), Cozy Cone Motel (4B),
 * Luigi's Casa Della Tires & Town Hall / Stanley Statue (4C).
 */
export function createRadiatorSprings(scene, textures) {
  const townGroup = new THREE.Group();
  townGroup.name = 'RadiatorSpringsTown';

  const maxAnisotropy = textures?.asphalt?.map?.anisotropy || 8;
  const flos = buildFlosV8Cafe(maxAnisotropy);
  const cozyCone = buildCozyConeMotel(maxAnisotropy);
  const north = buildNorthLandmarks(maxAnisotropy);

  townGroup.add(flos.group);
  townGroup.add(cozyCone.group);
  townGroup.add(north.luigisGroup);
  townGroup.add(north.townHallGroup);

  scene.add(townGroup);

  const ownedTextures = [...flos.textures, ...cozyCone.textures, ...north.textures];

  return {
    townGroup,
    landmarks: {
      flosV8Cafe: flos.group,
      cozyConeMotel: cozyCone.group,
      luigisTires: north.luigisGroup,
      townHall: north.townHallGroup,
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
