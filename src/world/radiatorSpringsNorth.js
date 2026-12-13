import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTerrainHeight } from './terrainAndRoads.js';

/**
 * Radiator Springs North Town Exclusion Zones (Phase 4C)
 * Luigi's Casa Della Tires (east) + Radiator Springs Town Hall & Stanley Statue (west).
 * Flow automatically into TOWN_EXCLUSION_ZONES in radiatorSprings.js.
 */
export const NORTH_EXCLUSION_ZONES = [
  {
    name: "Luigi's Casa Della Tires Lot",
    x: 24,
    z: -56,
    radius: 25,
    flattenToY: 0,
    drivewayMinZ: -78,
    drivewayMaxZ: -34,
  },
  {
    name: 'Radiator Springs Town Hall Lot',
    x: -28,
    z: -88,
    radius: 27,
    flattenToY: 0,
  },
];

/**
 * Radiator Springs North Data-Driven Paved Aprons (Phase 4C)
 * Flow automatically into TOWN_PAVED_APRONS in radiatorSprings.js -> terrainAndRoads.js.
 */
export const NORTH_PAVED_APRONS = [
  { name: "Luigi's Casa Della Tires Apron", minX: 6.8, maxX: 38.5, minZ: -76.0, maxZ: -36.0 },
  { name: 'Radiator Springs Town Hall Plaza', minX: -46.0, maxX: -6.8, minZ: -112.0, maxZ: -64.0 },
];

/**
 * Radiator Springs North Building & Monument Colliders (Phase 4C)
 * Flow automatically into TOWN_COLLIDERS in radiatorSprings.js -> terrainAndRoads.js.
 */
export const NORTH_COLLIDERS = [
  // Luigi's Casa Della Tires (East side of Route 66, open front service apron x=7..23)
  { name: "Luigi's Casa Della Tires Shop", x: 29.5, z: -57.0, hx: 6.2, hz: 11.2 },
  { name: 'Leaning Tower of Tires', x: 15.5, z: -43.5, radius: 2.4 },
  { name: "Luigi's Roadside Sign", x: 11.5, z: -38.5, radius: 1.0 },
  // Radiator Springs Town Hall & Stanley Statue (West side of Route 66, drivable civic plaza loop)
  { name: 'Radiator Springs Town Hall', x: -35.5, z: -88.0, hx: 8.6, hz: 13.4 },
  { name: 'Stanley Statue Fountain', x: -15.5, z: -88.0, radius: 4.5 },
];

/* ============================================================================
 * GEOMETRY NORMALIZATION, UV-ATLAS REMAPPING & VERTEX-COLOR MERGE HELPERS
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
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      geo.deleteAttribute(key);
    }
  }
  rawGeo.dispose();
  return geo;
}

function mergeBucket(geos) {
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

function remapUV(geo, uMin, vMin, uMax, vMax) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, uMin + u * (uMax - uMin), vMin + v * (vMax - vMin));
  }
  uv.needsUpdate = true;
  return geo;
}

/* ============================================================================
 * LANDMARK 3: LUIGI'S CASA DELLA TIRES — PROCEDURAL CANVAS TEXTURES
 * ============================================================================ */

function createLuigisApronTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const minX = 6.8;
  const maxX = 38.5;
  const minZ = -76.0;
  const maxZ = -36.0;
  const toX = (wx) => ((wx - minX) / (maxX - minX)) * width;
  const toY = (wz) => ((wz - minZ) / (maxZ - minZ)) * height;

  // Warm sun-baked Italian piazza concrete base
  ctx.fillStyle = '#D2BFA2';
  ctx.fillRect(0, 0, width, height);

  let seed = 4119;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6200; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = 1 + rng() * 3.0;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(246,232,210,0.22)' : 'rgba(132,98,72,0.18)';
    ctx.fillRect(x, y, r, r);
  }

  // Concrete expansion grid
  ctx.strokeStyle = 'rgba(104, 82, 62, 0.28)';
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

  // Twin yellow garage service-bay lead-in lanes heading toward the shop doors (x=23.5, z=-61.5 & -52.5)
  ctx.strokeStyle = 'rgba(238, 186, 62, 0.82)';
  ctx.lineWidth = 7;
  for (const bayZ of [-61.5, -52.5]) {
    const yTop = toY(bayZ - 2.6);
    const yBot = toY(bayZ + 2.6);
    const xStart = toX(10.5);
    const xEnd = toX(23.2);
    ctx.beginPath();
    ctx.moveTo(xStart, yTop);
    ctx.lineTo(xEnd, yTop);
    ctx.moveTo(xStart, yBot);
    ctx.lineTo(xEnd, yBot);
    ctx.stroke();

    // Subtle dark rubber tire tread tracks rolling into each bay
    ctx.fillStyle = 'rgba(55, 46, 42, 0.16)';
    ctx.fillRect(toX(9.0), toY(bayZ - 1.2), toX(23.5) - toX(9.0), 16);
    ctx.fillRect(toX(9.0), toY(bayZ + 0.6), toX(23.5) - toX(9.0), 16);
  }

  // Decorative Italian tricolor curb accent stripe near the Leaning Tower of Tires (15.5, -43.5)
  const tx = toX(15.5);
  const ty = toY(-43.5);
  ctx.strokeStyle = 'rgba(25, 148, 72, 0.78)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(tx, ty, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(218, 44, 42, 0.78)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(tx, ty, 94, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Unified 1024x1024 UV-Atlas for Luigi's:
 * - Top band (v: 0.55..1.00): "LUIGI'S CASA DELLA TIRES · LEANING TOWER OF TIRES" marquee art
 * - Mid band (v: 0.08..0.53): Recessed illuminated tire-shop garage service bay interior
 * - Bottom strip (v: 0.01..0.05): Italian Green / Cream-White / Red neon tube color swatches
 */
function createLuigisAtlasTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Clear dark enamel backing
  ctx.fillStyle = '#18241C';
  ctx.fillRect(0, 0, width, height);

  // ---- TOP HALF (py: 0..460 -> v: 0.55..1.00): RETRO ITALIAN MARQUEE SIGN ----
  const signH = 460;
  const signGrad = ctx.createLinearGradient(0, 0, 0, signH);
  signGrad.addColorStop(0, '#FFF4D8');
  signGrad.addColorStop(0.55, '#F6E2B8');
  signGrad.addColorStop(1, '#E8CB96');
  ctx.fillStyle = signGrad;
  ctx.fillRect(0, 0, width, signH);

  // Bold Italian flag tricolor top & bottom header bars
  ctx.fillStyle = '#148A45';
  ctx.fillRect(14, 14, (width - 28) / 3, 30);
  ctx.fillStyle = '#FFFDF5';
  ctx.fillRect(14 + (width - 28) / 3, 14, (width - 28) / 3, 30);
  ctx.fillStyle = '#D92A2A';
  ctx.fillRect(14 + ((width - 28) * 2) / 3, 14, (width - 28) / 3, 30);

  // Outer warm red-and-green border frame
  ctx.strokeStyle = '#C92525';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, width - 28, signH - 28);
  ctx.strokeStyle = '#148A45';
  ctx.lineWidth = 5;
  ctx.strokeRect(28, 50, width - 56, signH - 78);

  // Stylized miniature leaning tire stack emblem on the left
  ctx.save();
  ctx.translate(120, 265);
  for (let i = 0; i < 6; i++) {
    const oy = 95 - i * 34;
    const ox = -i * 6;
    ctx.fillStyle = '#202226';
    ctx.fillRect(ox - 46, oy - 14, 92, 26);
    ctx.fillStyle = '#FAF7EE';
    ctx.fillRect(ox - 34, oy - 7, 68, 11);
  }
  ctx.restore();

  // Stylized whitewall tire crest on the right
  ctx.save();
  ctx.translate(width - 118, 250);
  ctx.fillStyle = '#1E2024';
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FAF7EE';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#D92A2A';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // "LUIGI'S" bold red script-serif banner
  ctx.save();
  ctx.shadowColor = 'rgba(217, 42, 42, 0.35)';
  ctx.shadowBlur = 12;
  ctx.font = 'italic 900 108px "Georgia", serif';
  ctx.fillStyle = '#C92020';
  ctx.fillText("LUIGI'S", width * 0.5, 134);
  ctx.restore();

  // "CASA DELLA TIRES" deep Italian emerald lettering
  ctx.font = '900 66px Impact, "Arial Black", sans-serif';
  ctx.fillStyle = '#0F6B36';
  ctx.fillText('CASA DELLA TIRES', width * 0.5, 248);

  // Glowing dark pill bar: "LEANING TOWER OF TIRES"
  ctx.fillStyle = '#1D2923';
  ctx.fillRect(195, 314, width - 390, 96);
  ctx.strokeStyle = '#F6B846';
  ctx.lineWidth = 6;
  ctx.strokeRect(195, 314, width - 390, 96);

  ctx.save();
  ctx.shadowColor = '#FFB833';
  ctx.shadowBlur = 16;
  ctx.font = '900 44px "Arial Black", Impact, sans-serif';
  ctx.fillStyle = '#FFE89E';
  ctx.fillText('LEANING TOWER OF TIRES', width * 0.5, 362);
  ctx.restore();

  // ---- MID BAND (py: 480..940 -> v: 0.08..0.53): WARM GARAGE SERVICE BAY INTERIOR ----
  const bayTop = 480;
  const bayH = 460;
  const bayBg = ctx.createLinearGradient(0, bayTop, 0, bayTop + bayH);
  bayBg.addColorStop(0, '#3C2A1E');
  bayBg.addColorStop(0.32, '#7D512C');
  bayBg.addColorStop(0.75, '#C88944');
  bayBg.addColorStop(1, '#584434');
  ctx.fillStyle = bayBg;
  ctx.fillRect(0, bayTop, width, bayH);

  // Rolled-up white/red segmented garage door valance at top of bay
  ctx.fillStyle = '#EFE2C6';
  ctx.fillRect(0, bayTop, width, 62);
  ctx.fillStyle = '#C8322C';
  ctx.fillRect(0, bayTop + 54, width, 12);

  // Hanging warm workshop ceiling lamps
  for (const lx of [260, 512, 764]) {
    ctx.fillStyle = '#FFEBA6';
    ctx.beginPath();
    ctx.ellipse(lx, bayTop + 108, 72, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    const coneGrad = ctx.createRadialGradient(lx, bayTop + 112, 12, lx, bayTop + 260, 210);
    coneGrad.addColorStop(0, 'rgba(255, 236, 168, 0.55)');
    coneGrad.addColorStop(1, 'rgba(255, 200, 110, 0.0)');
    ctx.fillStyle = coneGrad;
    ctx.fillRect(lx - 200, bayTop + 105, 400, 320);
  }

  // Stacked whitewall tire racks flanking left & right inside the workshop
  for (const rx of [90, 810]) {
    ctx.fillStyle = '#2B2320';
    ctx.fillRect(rx - 14, bayTop + 140, 148, 280);
    for (let row = 0; row < 4; row++) {
      const ry = bayTop + 165 + row * 64;
      ctx.fillStyle = '#17191D';
      ctx.fillRect(rx, ry, 120, 46);
      ctx.fillStyle = '#F7F3E6';
      ctx.fillRect(rx + 18, ry + 10, 84, 24);
      ctx.fillStyle = '#D92A2A';
      ctx.fillRect(rx + 42, ry + 16, 36, 12);
    }
  }

  // Center red hydraulic tire-shop lift & yellow tool chest
  ctx.fillStyle = '#B82B26';
  ctx.fillRect(360, bayTop + 290, 304, 28);
  ctx.fillRect(492, bayTop + 318, 40, 108);
  ctx.fillStyle = '#E8A830';
  ctx.fillRect(310, bayTop + 340, 124, 84);

  // Italian black-and-white checkered service floor lip at bottom
  const sq = 32;
  for (let x = 0; x < width; x += sq) {
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#F2E7CF' : '#242220';
    ctx.fillRect(x, bayTop + bayH - 34, sq, 34);
  }

  // ---- BOTTOM NEON SWATCH STRIP (py: 960..1024 -> v: 0.00..0.06) ----
  ctx.fillStyle = '#2BFF88'; // Italian Emerald Green neon
  ctx.fillRect(0, 960, 342, 64);
  ctx.fillStyle = '#FFF8E2'; // Warm Cream-White neon
  ctx.fillRect(342, 960, 340, 64);
  ctx.fillStyle = '#FF3B2F'; // Italian Red neon
  ctx.fillRect(682, 960, 342, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/* ============================================================================
 * LANDMARK 3 BUILDER: LUIGI'S CASA DELLA TIRES (EXACTLY 3 MERGED DRAW CALLS!)
 * ============================================================================ */

function buildLuigisTires(maxAnisotropy = 8) {
  const group = new THREE.Group();
  group.name = 'LuigisCasaDellaTires';

  const baseY = getTerrainHeight(24, -56);

  const apronGeos = [];
  const archGeos = [];
  const emissiveGeos = [];

  const pushApron = (g) => apronGeos.push(prepareForMerge(g));
  const pushArch = (g, hex) => archGeos.push(prepareForMerge(g, hex));
  const pushAtlas = (g, u0, v0, u1, v1) => {
    remapUV(g, u0, v0, u1, v1);
    emissiveGeos.push(prepareForMerge(g));
  };

  // Tuscan & Italian Route 66 Palette
  const C_STUCCO_OCHRE = '#E5B26B';
  const C_STUCCO_CREAM = '#F3DFB8';
  const C_TERRACOTTA = '#B94E32';
  const C_ITALY_GREEN = '#1A8746';
  const C_ITALY_WHITE = '#FBF6E8';
  const C_ITALY_RED = '#CF2E2A';
  const C_TIRE_RUBBER = '#23252A';
  const C_WHITEWALL = '#F9F5E8';
  const C_RIM_CHROME = '#CFD6DE';
  const C_STONE = '#BD774E';
  const C_DARK_TRIM = '#312925';

  // ---- 1. Paved Concrete Service Apron (x: 6.8..38.5, z: -76..-36) ----
  const apronSlab = new THREE.BoxGeometry(31.7, 0.16, 40.0);
  apronSlab.translate(22.65, baseY + 0.01, -56.0);
  pushApron(apronSlab);

  // Raised concrete shop sidewalk curb along the storefront
  const shopCurb = new THREE.BoxGeometry(13.6, 0.28, 23.4);
  shopCurb.translate(29.5, baseY + 0.14, -57.0);
  pushApron(shopCurb);

  // ---- 2. Warm Tuscan Stucco Storefront & Terracotta Cornice (center: 29.5, -57.0) ----
  const sx = 29.5;
  const sz = -57.0;

  // Main ochre stucco tire-shop building volume
  const mainBody = new THREE.BoxGeometry(12.0, 6.1, 22.0);
  mainBody.translate(sx, baseY + 3.15, sz);
  pushArch(mainBody, C_STUCCO_OCHRE);

  // Lower warm cream plaster wainscoting around base
  const wainscot = new THREE.BoxGeometry(12.24, 1.35, 22.24);
  wainscot.translate(sx, baseY + 0.78, sz);
  pushArch(wainscot, C_STUCCO_CREAM);

  // Stepped Spanish-Tuscan Mission parapet wall crowning the front (-X) facade
  const parapetCenter = new THREE.BoxGeometry(1.1, 2.2, 12.6);
  parapetCenter.translate(sx - 5.6, baseY + 7.1, sz);
  pushArch(parapetCenter, C_STUCCO_OCHRE);

  const parapetArch = new THREE.CylinderGeometry(3.4, 3.4, 1.1, 20, 1, false, 0, Math.PI);
  parapetArch.rotateZ(Math.PI * 0.5);
  parapetArch.rotateY(Math.PI * 0.5);
  parapetArch.translate(sx - 5.6, baseY + 8.1, sz);
  pushArch(parapetArch, C_STUCCO_OCHRE);

  // Terracotta tile roof cornice ledges capping the building & parapet
  const corniceMain = new THREE.BoxGeometry(12.9, 0.55, 22.9);
  corniceMain.translate(sx, baseY + 6.35, sz);
  pushArch(corniceMain, C_TERRACOTTA);

  const corniceCap = new THREE.BoxGeometry(1.55, 0.36, 13.3);
  corniceCap.translate(sx - 5.6, baseY + 8.25, sz);
  pushArch(corniceCap, C_TERRACOTTA);

  // Iconic Italian Green / White / Red horizontal fascia trim stripes across front & sides
  const stripeBands = [
    { y: 5.75, col: C_ITALY_GREEN },
    { y: 5.45, col: C_ITALY_WHITE },
    { y: 5.15, col: C_ITALY_RED },
  ];
  for (const band of stripeBands) {
    const strip = new THREE.BoxGeometry(12.36, 0.28, 22.36);
    strip.translate(sx, baseY + band.y, sz);
    pushArch(strip, band.col);
  }

  // Red-and-White Striped Storefront Awning cantilevered over the front (-X) facade
  const awningSegments = 11;
  const awningSpanZ = 20.4;
  const segW = awningSpanZ / awningSegments;
  for (let i = 0; i < awningSegments; i++) {
    const az = sz - awningSpanZ * 0.5 + (i + 0.5) * segW;
    const stripeColor = i % 2 === 0 ? C_ITALY_RED : C_ITALY_WHITE;

    const slopedPanel = new THREE.BoxGeometry(2.75, 0.16, segW - 0.02);
    slopedPanel.rotateZ(0.34); // slopes gracefully down toward Route 66 (-X)
    slopedPanel.translate(sx - 7.15, baseY + 4.35, az);
    pushArch(slopedPanel, stripeColor);

    const valance = new THREE.BoxGeometry(0.14, 0.58, segW - 0.02);
    valance.translate(sx - 8.42, baseY + 3.65, az);
    pushArch(valance, stripeColor);
  }

  // Thin dark iron awning support brackets
  for (const bz of [-9.4, -4.2, 1.0, 6.2, 9.4]) {
    const bracket = new THREE.BoxGeometry(2.1, 0.09, 0.09);
    bracket.rotateZ(-0.42);
    bracket.translate(sx - 7.0, baseY + 3.55, sz + bz);
    pushArch(bracket, C_DARK_TRIM);
  }

  // Twin Recessed Garage Service Bays on front (-X) wall (z = -61.5 and z = -52.5)
  for (const bayZ of [-61.5, -52.5]) {
    // Cream masonry archway frame surrounding each bay
    const frameTop = new THREE.BoxGeometry(0.45, 0.42, 6.6);
    frameTop.translate(sx - 6.08, baseY + 3.55, bayZ);
    pushArch(frameTop, C_STUCCO_CREAM);

    for (const side of [-3.1, 3.1]) {
      const pillar = new THREE.BoxGeometry(0.45, 3.45, 0.42);
      pillar.translate(sx - 6.08, baseY + 1.82, bayZ + side);
      pushArch(pillar, C_STUCCO_CREAM);
    }

    // Glowing procedural workshop interior bay face mapped to mid band (v: 0.08..0.53)
    const bayFace = new THREE.PlaneGeometry(5.85, 3.25);
    bayFace.rotateY(-Math.PI * 0.5); // faces -X toward Route 66!
    bayFace.translate(sx - 6.06, baseY + 1.78, bayZ);
    pushAtlas(bayFace, 0.02, 0.08, 0.98, 0.53);
  }

  // Outdoor neat stack of display tires by the north side of the shop
  for (let row = 0; row < 4; row++) {
    const tz = sz - 9.2;
    const tx = sx - 6.95;
    const tGeo = new THREE.TorusGeometry(0.62, 0.22, 8, 18);
    tGeo.rotateX(Math.PI * 0.5);
    tGeo.translate(tx, baseY + 0.42 + row * 0.44, tz);
    pushArch(tGeo, C_TIRE_RUBBER);

    const wGeo = new THREE.TorusGeometry(0.56, 0.11, 6, 16);
    wGeo.rotateX(Math.PI * 0.5);
    wGeo.translate(tx, baseY + 0.55 + row * 0.44, tz);
    pushArch(wGeo, C_WHITEWALL);
  }

  // ---- 3. ICONIC LEANING TOWER OF WHITEWALL TIRES at (x: 15.5, z: -43.5) ----
  const lx = 15.5;
  const lz = -43.5;

  // Stepped Tuscan stone pedestal base anchoring the Leaning Tower
  const towerBase = new THREE.CylinderGeometry(2.05, 2.35, 0.72, 16);
  towerBase.translate(lx, baseY + 0.36, lz);
  pushArch(towerBase, C_STONE);

  const towerPlinth = new THREE.CylinderGeometry(1.85, 1.98, 0.32, 16);
  towerPlinth.translate(lx, baseY + 0.85, lz);
  pushArch(towerPlinth, C_STUCCO_CREAM);

  // 10 stacked, playfully leaning black rubber tires with crisp whitewall rings!
  const tireCount = 10;
  let topTireX = lx;
  let topTireY = baseY + 1.25;
  let topTireZ = lz;

  for (let t = 0; t < tireCount; t++) {
    const R = 1.48 - t * 0.036;
    const r = 0.43 - t * 0.008;
    // Playful Pisa lean toward Route 66 (-X) & slightly south (+Z)
    const cx = lx - t * 0.165 - t * t * 0.011;
    const cy = baseY + 1.28 + t * 0.85;
    const cz = lz + t * 0.065;
    const tiltZ = 0.16 + Math.sin(t * 1.3) * 0.035;
    const tiltX = 0.055;

    topTireX = cx;
    topTireY = cy;
    topTireZ = cz;

    const orientTire = (g) => {
      g.rotateZ(tiltZ);
      g.rotateX(tiltX);
      g.translate(cx, cy, cz);
      return g;
    };

    // Main charcoal-black rubber tire tread
    const tire = new THREE.TorusGeometry(R, r, 12, 24);
    tire.rotateX(Math.PI * 0.5);
    pushArch(orientTire(tire), C_TIRE_RUBBER);

    // Bold crisp whitewall sidewall rings visible on BOTH upper & lower outer rims!
    for (const wy of [-r * 0.56, r * 0.56]) {
      const ww = new THREE.TorusGeometry(R * 0.96, r * 0.25, 8, 22);
      ww.rotateX(Math.PI * 0.5);
      ww.translate(0, wy, 0);
      pushArch(orientTire(ww), C_WHITEWALL);
    }

    // Subtle vintage silver wheel hubcap core inside the tire
    const hub = new THREE.CylinderGeometry(R * 0.52, R * 0.52, r * 1.15, 14);
    pushArch(orientTire(hub), t % 2 === 0 ? C_RIM_CHROME : C_ITALY_RED);
  }

  // Crowning glowing Italian tricolor neon rings atop the Leaning Tower of Tires!
  const towerNeonR = new THREE.TorusGeometry(1.18, 0.09, 8, 22);
  towerNeonR.rotateX(Math.PI * 0.5);
  towerNeonR.rotateZ(0.18);
  towerNeonR.translate(topTireX - 0.18, topTireY + 0.65, topTireZ + 0.06);
  pushAtlas(towerNeonR, 0.75, 0.015, 0.94, 0.045); // glowing red neon

  const towerNeonG = new THREE.TorusGeometry(0.88, 0.08, 8, 20);
  towerNeonG.rotateX(Math.PI * 0.5);
  towerNeonG.rotateZ(0.18);
  towerNeonG.translate(topTireX - 0.26, topTireY + 1.05, topTireZ + 0.08);
  pushAtlas(towerNeonG, 0.05, 0.015, 0.25, 0.045); // glowing green neon

  // ---- 4. Storefront Roof Marquee + Roadside Sign + Italian Neon Trim Tubes ----
  // Wide roof-mounted "LUIGI'S CASA DELLA TIRES" marquee facing Route 66 (-X) & slightly south (+Z)
  const roofSignX = sx - 5.2;
  const roofSignY = baseY + 10.0;
  const roofSignZ = sz + 0.2;
  const roofSignYaw = -Math.PI * 0.42;

  for (const offset of [-3.6, 3.6]) {
    const post = new THREE.CylinderGeometry(0.11, 0.14, 2.3, 8);
    post.translate(roofSignX + Math.cos(roofSignYaw) * offset, roofSignY - 1.9, roofSignZ - Math.sin(roofSignYaw) * offset);
    pushArch(post, C_DARK_TRIM);
  }
  const roofCabinet = new THREE.BoxGeometry(11.4, 4.0, 0.44);
  roofCabinet.rotateY(roofSignYaw);
  roofCabinet.translate(roofSignX, roofSignY, roofSignZ);
  pushArch(roofCabinet, C_DARK_TRIM);

  const roofFront = new THREE.PlaneGeometry(11.0, 3.72);
  roofFront.translate(0, 0, 0.24);
  roofFront.rotateY(roofSignYaw);
  roofFront.translate(roofSignX, roofSignY, roofSignZ);
  pushAtlas(roofFront, 0.01, 0.555, 0.99, 0.995);

  const roofBack = new THREE.PlaneGeometry(11.0, 3.72);
  roofBack.rotateY(Math.PI);
  roofBack.translate(0, 0, -0.24);
  roofBack.rotateY(roofSignYaw);
  roofBack.translate(roofSignX, roofSignY, roofSignZ);
  pushAtlas(roofBack, 0.01, 0.555, 0.99, 0.995);

  // Tall Roadside Luigi's Sign at (x: 11.5, z: -38.5) facing approaching Route 66 traffic (+Z)
  const rsx = 11.5;
  const rsz = -38.5;
  const rsBaseY = getTerrainHeight(rsx, rsz);
  const rsYaw = -0.22;

  const rsPed = new THREE.CylinderGeometry(0.85, 1.15, 1.0, 12);
  rsPed.translate(rsx, rsBaseY + 0.5, rsz);
  pushArch(rsPed, C_STONE);

  const rsPole = new THREE.CylinderGeometry(0.16, 0.24, 6.8, 10);
  rsPole.translate(rsx, rsBaseY + 3.8, rsz - 0.14);
  pushArch(rsPole, C_RIM_CHROME);

  const rsBox = new THREE.BoxGeometry(5.3, 2.75, 0.42);
  rsBox.rotateY(rsYaw);
  rsBox.translate(rsx + 0.25, rsBaseY + 7.45, rsz);
  pushArch(rsBox, C_ITALY_GREEN);

  const rsFront = new THREE.PlaneGeometry(5.05, 2.48);
  rsFront.translate(0, 0, 0.23);
  rsFront.rotateY(rsYaw);
  rsFront.translate(rsx + 0.25, rsBaseY + 7.45, rsz);
  pushAtlas(rsFront, 0.01, 0.555, 0.99, 0.995);

  const rsBack = new THREE.PlaneGeometry(5.05, 2.48);
  rsBack.rotateY(Math.PI);
  rsBack.translate(0, 0, -0.23);
  rsBack.rotateY(rsYaw);
  rsBack.translate(rsx + 0.25, rsBaseY + 7.45, rsz);
  pushAtlas(rsBack, 0.01, 0.555, 0.99, 0.995);

  // Glowing 3D Italian tricolor neon trim tubes lining the storefront cornice (mapped to bottom atlas strip!)
  const neonGreen = new THREE.BoxGeometry(0.14, 0.14, 22.5);
  neonGreen.translate(sx - 6.26, baseY + 6.08, sz);
  pushAtlas(neonGreen, 0.05, 0.015, 0.25, 0.045);

  const neonRed = new THREE.BoxGeometry(0.14, 0.14, 22.5);
  neonRed.translate(sx - 6.26, baseY + 4.92, sz);
  pushAtlas(neonRed, 0.75, 0.015, 0.94, 0.045);

  // ---- CREATE 3 MERGED MESHES FOR LUIGI'S CASA DELLA TIRES ----
  const apronTex = createLuigisApronTexture(maxAnisotropy);
  const atlasTex = createLuigisAtlasTexture(maxAnisotropy);

  // Draw Call 1: Concrete Service Apron & Shop Curb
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
  apronMesh.name = 'LuigisServiceApron';
  group.add(apronMesh);

  // Draw Call 2: Tuscan Stucco Shop, Red/White Awning, Leaning Tower of 10 Whitewall Tires & Sign Frames
  const archMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.08,
    clearcoat: 0.26,
    clearcoatRoughness: 0.3,
    envMapIntensity: 1.0,
  });
  const archMesh = new THREE.Mesh(mergeBucket(archGeos), archMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  archMesh.name = 'LuigisArchitectureAndTower';
  group.add(archMesh);

  // Draw Call 3: Glowing Marquee Signs, Recessed Garage Service Bays & 3D Italian Neon Trim
  const emissiveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: atlasTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: atlasTex,
    emissiveIntensity: 0.88,
    roughness: 0.24,
    metalness: 0.08,
  });
  const emissiveMesh = new THREE.Mesh(mergeBucket(emissiveGeos), emissiveMat);
  emissiveMesh.name = 'LuigisSignsBaysAndNeon';
  group.add(emissiveMesh);

  return {
    group,
    textures: [apronTex, atlasTex],
  };
}

/* ============================================================================
 * LANDMARK 4: RADIATOR SPRINGS TOWN HALL & STANLEY STATUE — PROCEDURAL TEXTURES
 * ============================================================================ */

function createTownHallPlazaTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const minX = -46.0;
  const maxX = -6.8;
  const minZ = -112.0;
  const maxZ = -64.0;
  const toX = (wx) => ((wx - minX) / (maxX - minX)) * width;
  const toY = (wz) => ((wz - minZ) / (maxZ - minZ)) * height;

  // Warm historic desert sandstone civic paving base
  ctx.fillStyle = '#D5BC9B';
  ctx.fillRect(0, 0, width, height);

  let seed = 8821;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6000; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = 1 + rng() * 3.0;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(250,236,212,0.22)' : 'rgba(136,96,68,0.18)';
    ctx.fillRect(x, y, r, r);
  }

  // Flagstone civic plaza tile grid
  ctx.strokeStyle = 'rgba(112, 84, 62, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Radial sunburst civic medallion paving centered directly around Stanley Fountain (-15.5, -88.0)
  const fx = toX(-15.5);
  const fy = toY(-88.0);
  ctx.save();
  ctx.strokeStyle = 'rgba(164, 96, 62, 0.55)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(fx, fy, 175, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(246, 228, 194, 0.72)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(fx, fy, 225, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle decorative terracotta brick compass rays radiating from the fountain
  ctx.strokeStyle = 'rgba(158, 86, 56, 0.35)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(fx + Math.cos(a) * 115, fy + Math.sin(a) * 115);
    ctx.lineTo(fx + Math.cos(a) * 222, fy + Math.sin(a) * 222);
    ctx.stroke();
  }
  ctx.restore();

  // Grand ceremonial red-brick walkway band leading from Route 66 (+X) toward Courthouse steps
  ctx.fillStyle = 'rgba(168, 86, 58, 0.24)';
  ctx.fillRect(toX(-27.0), toY(-92.5), toX(-6.8) - toX(-27.0), toY(-83.5) - toY(-92.5));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Unified 1024x1024 UV-Atlas for Radiator Springs Town Hall:
 * - Top band (v: 0.75..1.00): "RADIATOR SPRINGS COURTHOUSE" carved classical pediment frieze
 * - Bottom-left (u: 0.02..0.48, v: 0.02..0.72): Warm glowing arched civic courthouse window
 * - Bottom-right (u: 0.52..0.98, v: 0.02..0.72): Illuminated municipal clock tower face (10:10)
 */
function createTownHallAtlasTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#EBD9B7';
  ctx.fillRect(0, 0, width, height);

  // ---- TOP BAND (py: 0..256 -> v: 0.75..1.00): COURTHOUSE FRIEZE ----
  const friezeGrad = ctx.createLinearGradient(0, 0, 0, 256);
  friezeGrad.addColorStop(0, '#F5E7C9');
  friezeGrad.addColorStop(0.5, '#EAD5AE');
  friezeGrad.addColorStop(1, '#D4BA8E');
  ctx.fillStyle = friezeGrad;
  ctx.fillRect(0, 0, width, 256);

  ctx.strokeStyle = '#9C5C38';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, width - 28, 228);
  ctx.strokeStyle = '#6D3E25';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, width - 56, 200);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 54px "Georgia", "Times New Roman", serif';
  ctx.fillStyle = '#5B2E1A';
  ctx.fillText('RADIATOR SPRINGS', width * 0.5, 92);

  ctx.font = '800 44px "Georgia", "Times New Roman", serif';
  ctx.fillStyle = '#8C3B22';
  ctx.fillText('COURTHOUSE  ·  EST. 1909', width * 0.5, 174);

  // ---- BOTTOM-LEFT (px: 20..492, py: 286..1004 -> u: 0.02..0.48, v: 0.02..0.72): ARCHED CIVIC WINDOW ----
  const wx = 20;
  const wy = 286;
  const ww = 472;
  const wh = 718;

  ctx.fillStyle = '#A84B31';
  ctx.fillRect(wx, wy, ww, wh);

  // Warm cream sandstone arched surround
  const cx = wx + ww * 0.5;
  const archR = ww * 0.42;
  const archCy = wy + archR + 36;

  ctx.fillStyle = '#F0DEC0';
  ctx.beginPath();
  ctx.arc(cx, archCy, archR + 22, Math.PI, 0);
  ctx.lineTo(cx + archR + 22, wy + wh - 24);
  ctx.lineTo(cx - archR - 22, wy + wh - 24);
  ctx.closePath();
  ctx.fill();

  // Warm golden illuminated interior window glow
  const winGrad = ctx.createLinearGradient(0, wy + 40, 0, wy + wh - 30);
  winGrad.addColorStop(0, '#FFF5C4');
  winGrad.addColorStop(0.45, '#FFC563');
  winGrad.addColorStop(1, '#D87D2E');
  ctx.fillStyle = winGrad;
  ctx.beginPath();
  ctx.arc(cx, archCy, archR, Math.PI, 0);
  ctx.lineTo(cx + archR, wy + wh - 42);
  ctx.lineTo(cx - archR, wy + wh - 42);
  ctx.closePath();
  ctx.fill();

  // Classical dark bronze window mullion grid & radial fanlight spokes
  ctx.strokeStyle = '#5C3A22';
  ctx.lineWidth = 10;
  for (let gx = -1; gx <= 1; gx++) {
    ctx.beginPath();
    ctx.moveTo(cx + gx * (archR * 0.48), archCy);
    ctx.lineTo(cx + gx * (archR * 0.48), wy + wh - 42);
    ctx.stroke();
  }
  for (let gy = 0; gy < 4; gy++) {
    const lineY = archCy + gy * 115;
    ctx.beginPath();
    ctx.moveTo(cx - archR, lineY);
    ctx.lineTo(cx + archR, lineY);
    ctx.stroke();
  }
  for (let s = 1; s < 5; s++) {
    const a = Math.PI + (s / 5) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, archCy);
    ctx.lineTo(cx + Math.cos(a) * archR, archCy + Math.sin(a) * archR);
    ctx.stroke();
  }

  // ---- BOTTOM-RIGHT (px: 532..1004, py: 286..1004 -> u: 0.52..0.98, v: 0.02..0.72): CLOCK FACE ----
  const clockCx = 768;
  const clockCy = 645;
  const clockR = 205;

  ctx.fillStyle = '#C8A878';
  ctx.fillRect(532, 286, 472, 718);

  // Burnished bronze bezel
  ctx.fillStyle = '#6A4728';
  ctx.beginPath();
  ctx.arc(clockCx, clockCy, clockR + 22, 0, Math.PI * 2);
  ctx.fill();

  // Warm illuminated cream clock dial
  const dialGrad = ctx.createRadialGradient(clockCx, clockCy, 20, clockCx, clockCy, clockR);
  dialGrad.addColorStop(0, '#FFFBE6');
  dialGrad.addColorStop(0.78, '#FCE8B2');
  dialGrad.addColorStop(1, '#E6C27A');
  ctx.fillStyle = dialGrad;
  ctx.beginPath();
  ctx.arc(clockCx, clockCy, clockR, 0, Math.PI * 2);
  ctx.fill();

  // Hour ticks & Roman numerals
  ctx.strokeStyle = '#3B2618';
  ctx.fillStyle = '#3B2618';
  ctx.font = '900 34px "Georgia", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labels = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI * 0.5;
    ctx.lineWidth = h % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(clockCx + Math.cos(a) * (clockR - 18), clockCy + Math.sin(a) * (clockR - 18));
    ctx.lineTo(clockCx + Math.cos(a) * (clockR - 6), clockCy + Math.sin(a) * (clockR - 6));
    ctx.stroke();
    if (h % 3 === 0) {
      ctx.fillText(labels[h], clockCx + Math.cos(a) * (clockR - 46), clockCy + Math.sin(a) * (clockR - 46));
    }
  }

  // Classic 10:10 clock hands
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#251810';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(clockCx, clockCy);
  ctx.lineTo(clockCx - 96, clockCy - 56);
  ctx.stroke();

  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(clockCx, clockCy);
  ctx.lineTo(clockCx + 124, clockCy - 72);
  ctx.stroke();

  ctx.fillStyle = '#8C5E2A';
  ctx.beginPath();
  ctx.arc(clockCx, clockCy, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/* ============================================================================
 * LANDMARK 4 BUILDER: TOWN HALL & STANLEY STATUE (EXACTLY 4 MERGED DRAW CALLS!)
 * ============================================================================ */

function buildTownHallAndStanley(maxAnisotropy = 8) {
  const group = new THREE.Group();
  group.name = 'RadiatorSpringsTownHall';

  const baseY = getTerrainHeight(-28, -88);

  const plazaGeos = [];
  const archGeos = [];
  const detailGeos = [];
  const bronzeGeos = [];

  const pushPlaza = (g) => plazaGeos.push(prepareForMerge(g));
  const pushArch = (g, hex) => archGeos.push(prepareForMerge(g, hex));
  const pushDetail = (g, u0, v0, u1, v1) => {
    remapUV(g, u0, v0, u1, v1);
    detailGeos.push(prepareForMerge(g));
  };
  const pushBronze = (g) => bronzeGeos.push(prepareForMerge(g));

  // Historic Southwest Courthouse Palette
  const C_BRICK = '#A84A32';
  const C_BRICK_DARK = '#8B3A26';
  const C_SANDSTONE = '#E8D5B4';
  const C_SANDSTONE_WARM = '#D8BA8E';
  const C_COPPER_PATINA = '#4FA08E';
  const C_COPPER_DEEP = '#3A7E70';
  const C_STONE_CURB = '#C9B192';
  const C_WATER_TURQ = '#3CC7C4';
  const C_ROOF_SLATE = '#4B3A33';

  // ---- 1. Paved Civic Stone Plaza Apron (x: -46.0..-6.8, z: -112..-64) ----
  const plazaSlab = new THREE.BoxGeometry(39.2, 0.16, 48.0);
  plazaSlab.translate(-26.4, baseY + 0.01, -88.0);
  pushPlaza(plazaSlab);

  // Stepped Octagonal Fountain Outer Rim Curb at (-15.5, -88.0)
  const fx = -15.5;
  const fz = -88.0;
  const fountainStep = new THREE.CylinderGeometry(4.45, 4.7, 0.28, 8);
  fountainStep.rotateY(Math.PI / 8);
  fountainStep.translate(fx, baseY + 0.16, fz);
  pushPlaza(fountainStep);

  // ---- 2. Historic Municipal Courthouse / Town Hall (x: -35.5, z: -88.0, facing +X) ----
  const bx = -35.5;
  const bz = -88.0;

  // Grand stepped civic limestone plinth & front entry stairs descending east (+X)
  const plinthBase = new THREE.BoxGeometry(17.4, 0.65, 26.8);
  plinthBase.translate(bx + 0.3, baseY + 0.36, bz);
  pushArch(plinthBase, C_SANDSTONE_WARM);

  for (let st = 0; st < 3; st++) {
    const step = new THREE.BoxGeometry(2.6 - st * 0.6, 0.24, 13.8 - st * 0.4);
    step.translate(bx + 8.6 - st * 0.32, baseY + 0.16 + st * 0.22, bz);
    pushArch(step, C_SANDSTONE);
  }

  // Main Southwestern red-brick municipal courthouse hall
  const mainHall = new THREE.BoxGeometry(13.6, 8.2, 24.4);
  mainHall.translate(bx - 0.8, baseY + 4.75, bz);
  pushArch(mainHall, C_BRICK);

  // Classical sandstone corner quoins & horizontal string-course moldings
  const midBelt = new THREE.BoxGeometry(13.92, 0.38, 24.72);
  midBelt.translate(bx - 0.8, baseY + 4.85, bz);
  pushArch(midBelt, C_SANDSTONE);

  const roofCornice = new THREE.BoxGeometry(14.5, 0.72, 25.3);
  roofCornice.translate(bx - 0.8, baseY + 9.05, bz);
  pushArch(roofCornice, C_SANDSTONE);

  // Low hipped dark-slate roof deck behind the parapet
  const roofDeck = new THREE.CylinderGeometry(7.2, 11.5, 1.85, 4);
  roofDeck.rotateY(Math.PI * 0.25);
  roofDeck.scale(0.82, 1.0, 1.48);
  roofDeck.translate(bx - 0.8, baseY + 10.25, bz);
  pushArch(roofDeck, C_ROOF_SLATE);

  // Grand Classical Front Portico (+X) with 6 fluted cream columns
  const porticoRoof = new THREE.BoxGeometry(3.2, 0.65, 16.4);
  porticoRoof.translate(bx + 7.2, baseY + 8.95, bz);
  pushArch(porticoRoof, C_SANDSTONE);

  const colZs = [-6.8, -4.1, -1.45, 1.45, 4.1, 6.8];
  for (const cz of colZs) {
    const colBase = new THREE.BoxGeometry(0.95, 0.42, 0.95);
    colBase.translate(bx + 7.55, baseY + 0.9, bz + cz);
    pushArch(colBase, C_SANDSTONE);

    const shaft = new THREE.CylinderGeometry(0.34, 0.41, 7.35, 14);
    shaft.translate(bx + 7.55, baseY + 4.78, bz + cz);
    pushArch(shaft, C_SANDSTONE);

    const capital = new THREE.BoxGeometry(1.02, 0.38, 1.02);
    capital.translate(bx + 7.55, baseY + 8.55, bz + cz);
    pushArch(capital, C_SANDSTONE_WARM);
  }

  // Classical Triangular Pediment crowning the front portico (+X)
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-8.2, 0);
  pedShape.lineTo(8.2, 0);
  pedShape.lineTo(0, 3.05);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, {
    depth: 2.8,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 1,
  });
  pedGeo.rotateY(Math.PI * 0.5);
  pedGeo.translate(bx + 5.8, baseY + 9.25, bz);
  pushArch(pedGeo, C_SANDSTONE);

  // Inset red-brick tympanum accent inside the front pediment
  const tympShape = new THREE.Shape();
  tympShape.moveTo(-6.7, 0.3);
  tympShape.lineTo(6.7, 0.3);
  tympShape.lineTo(0, 2.45);
  tympShape.closePath();
  const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 0.22, bevelEnabled: false });
  tympGeo.rotateY(Math.PI * 0.5);
  tympGeo.translate(bx + 8.62, baseY + 9.28, bz);
  pushArch(tympGeo, C_BRICK_DARK);

  // "RADIATOR SPRINGS COURTHOUSE" Procedural Canvas Frieze right below the pediment (+X)
  const friezeFace = new THREE.PlaneGeometry(14.8, 1.48);
  friezeFace.rotateY(Math.PI * 0.5); // faces +X toward Route 66!
  friezeFace.translate(bx + 8.85, baseY + 8.88, bz);
  pushDetail(friezeFace, 0.01, 0.76, 0.99, 0.99);

  // Warm Glowing Arched Civic Courthouse Windows on East (+X), North (-Z), and South (+Z) facades
  // Front facade (+X) windows flanking the central portal
  for (const wz of [-9.4, -5.2, 0.0, 5.2, 9.4]) {
    const winH = wz === 0 ? 4.4 : 3.6;
    const winW = wz === 0 ? 2.8 : 2.15;
    const winY = wz === 0 ? baseY + 3.05 : baseY + 5.45;
    const wf = new THREE.PlaneGeometry(winW, winH);
    wf.rotateY(Math.PI * 0.5);
    wf.translate(bx + 6.08, winY, bz + wz);
    pushDetail(wf, 0.02, 0.02, 0.48, 0.72);
  }
  // North (-Z) and South (+Z) side windows
  for (const side of [-1, 1]) {
    for (const wxOff of [-4.2, 0.0, 3.6]) {
      const sw = new THREE.PlaneGeometry(2.15, 3.45);
      sw.rotateY(side > 0 ? 0 : Math.PI);
      sw.translate(bx - 0.8 + wxOff, baseY + 5.4, bz + side * 12.26);
      pushDetail(sw, 0.02, 0.02, 0.48, 0.72);
    }
  }

  // ---- 3. Centered Octagonal Clock Tower & Verdigris Copper-Patina Cupola Dome ----
  const tx = bx + 0.5;
  const tz = bz;

  // Square sandstone clock-tower base drum rising from the roof
  const towerBase = new THREE.BoxGeometry(5.6, 3.6, 5.6);
  towerBase.translate(tx, baseY + 12.2, tz);
  pushArch(towerBase, C_BRICK);

  const towerCornice = new THREE.BoxGeometry(6.2, 0.48, 6.2);
  towerCornice.translate(tx, baseY + 14.1, tz);
  pushArch(towerCornice, C_SANDSTONE);

  // Octagonal belfry lantern stage
  const belfry = new THREE.CylinderGeometry(2.55, 2.75, 2.55, 8);
  belfry.translate(tx, baseY + 15.55, tz);
  pushArch(belfry, C_SANDSTONE);

  // Classic Verdigris Copper-Patina Cupola Dome + Spire crowning Town Hall!
  const cupolaPts = [
    new THREE.Vector2(2.85, 0.0),
    new THREE.Vector2(2.75, 0.45),
    new THREE.Vector2(2.35, 1.35),
    new THREE.Vector2(1.55, 2.25),
    new THREE.Vector2(0.75, 2.85),
    new THREE.Vector2(0.42, 3.2),
    new THREE.Vector2(0.01, 3.3),
  ];
  const cupola = new THREE.LatheGeometry(cupolaPts, 16);
  cupola.translate(tx, baseY + 16.8, tz);
  pushArch(cupola, C_COPPER_PATINA);

  const cupolaCollar = new THREE.CylinderGeometry(2.9, 3.05, 0.35, 8);
  cupolaCollar.translate(tx, baseY + 16.75, tz);
  pushArch(cupolaCollar, C_COPPER_DEEP);

  const finialSpire = new THREE.ConeGeometry(0.18, 2.1, 10);
  finialSpire.translate(tx, baseY + 21.05, tz);
  pushBronze(finialSpire); // gleaming bronze weather-spire matching Stanley!

  // 4 Illuminated Municipal Clock Faces on all 4 cardinal sides of the clock tower!
  const clockDirs = [
    { dx: 2.85, dz: 0, ry: Math.PI * 0.5 },
    { dx: -2.85, dz: 0, ry: -Math.PI * 0.5 },
    { dx: 0, dz: 2.85, ry: 0 },
    { dx: 0, dz: -2.85, ry: Math.PI },
  ];
  for (const cd of clockDirs) {
    const cf = new THREE.PlaneGeometry(2.45, 2.45);
    cf.rotateY(cd.ry);
    cf.translate(tx + cd.dx, baseY + 12.35, tz + cd.dz);
    pushDetail(cf, 0.53, 0.05, 0.97, 0.69);
  }

  // ---- 4. Octagonal Stone Fountain Basin & Weathered Stanley Pedestal at (-15.5, -88.0) ----
  // Outer octagonal stone fountain basin walls (hollow rim via 8 sculpted wall segments)
  const fR = 3.92;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const seg = new THREE.BoxGeometry(0.62, 0.78, 3.25);
    seg.rotateY(-a);
    seg.translate(fx + Math.cos(a) * fR, baseY + 0.62, fz + Math.sin(a) * fR);
    pushArch(seg, C_STONE_CURB);
  }

  // Shimmering turquoise fountain water disc inside the stone basin
  const waterDisc = new THREE.CylinderGeometry(3.72, 3.72, 0.14, 16);
  waterDisc.translate(fx, baseY + 0.74, fz);
  pushArch(waterDisc, C_WATER_TURQ);

  // Central sculpted stone pedestal rising from the fountain to hold Stanley proudly
  const pedLower = new THREE.BoxGeometry(3.0, 1.0, 2.4);
  pedLower.translate(fx, baseY + 1.15, fz);
  pushArch(pedLower, C_SANDSTONE_WARM);

  const pedShaft = new THREE.BoxGeometry(2.55, 1.65, 1.95);
  pedShaft.translate(fx, baseY + 2.45, fz);
  pushArch(pedShaft, C_SANDSTONE);

  const pedCap = new THREE.BoxGeometry(3.25, 0.34, 2.45);
  pedCap.translate(fx, baseY + 3.4, fz);
  pushArch(pedCap, C_SANDSTONE_WARM);

  // Bronze dedicatory plaque mounted on the Route 66 (+X) side of Stanley's pedestal
  const plaque = new THREE.BoxGeometry(0.12, 0.68, 1.15);
  plaque.translate(fx + 1.32, baseY + 2.45, fz);
  pushBronze(plaque);

  // ---- 5. SCULPTED BRONZE STANLEY STATUE (1909 Stanley Steamer Monument, facing +X!) ----
  const sy = baseY + 3.58; // stands flush atop pedCap

  // Lower chassis frame rails
  const chassis = new THREE.BoxGeometry(2.95, 0.24, 1.25);
  chassis.translate(fx - 0.05, sy + 0.56, fz);
  pushBronze(chassis);

  // Iconic sloped vintage Stanley Steamer coffin-nose hood & cowl (+X nose)
  const hood = new THREE.BoxGeometry(1.38, 0.66, 0.96);
  hood.translate(fx + 0.58, sy + 1.0, fz);
  pushBronze(hood);

  const hoodCrown = new THREE.CylinderGeometry(0.48, 0.48, 1.38, 14, 1, false, 0, Math.PI);
  hoodCrown.rotateZ(Math.PI * 0.5);
  hoodCrown.translate(fx + 0.58, sy + 1.32, fz);
  pushBronze(hoodCrown);

  // Tall upright brass radiator grille & radiator cap emblem at the nose (+X)
  const radGrille = new THREE.BoxGeometry(0.24, 1.08, 0.92);
  radGrille.translate(fx + 1.32, sy + 1.06, fz);
  pushBronze(radGrille);

  const radCap = new THREE.CylinderGeometry(0.11, 0.14, 0.24, 10);
  radCap.translate(fx + 1.32, sy + 1.68, fz);
  pushBronze(radCap);

  // Twin proud vintage brass carriage headlamps flanking the radiator
  for (const hz of [-0.46, 0.46]) {
    const lamp = new THREE.CylinderGeometry(0.19, 0.14, 0.26, 12);
    lamp.rotateZ(Math.PI * 0.5);
    lamp.translate(fx + 1.44, sy + 1.04, fz + hz);
    pushBronze(lamp);
  }

  // Open vintage touring-car passenger cab, tufted seat backrest & folded brass canopy frame
  const cabTub = new THREE.BoxGeometry(1.35, 0.62, 1.18);
  cabTub.translate(fx - 0.65, sy + 0.98, fz);
  pushBronze(cabTub);

  const seatBack = new THREE.BoxGeometry(0.32, 0.88, 1.24);
  seatBack.rotateZ(0.22);
  seatBack.translate(fx - 1.18, sy + 1.54, fz);
  pushBronze(seatBack);

  // Brass windshield frame & steering column
  const windFrame = new THREE.BoxGeometry(0.08, 0.68, 1.08);
  windFrame.rotateZ(-0.12);
  windFrame.translate(fx - 0.08, sy + 1.62, fz);
  pushBronze(windFrame);

  const steerCol = new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8);
  steerCol.rotateZ(-0.55);
  steerCol.translate(fx - 0.28, sy + 1.42, fz + 0.24);
  pushBronze(steerCol);

  // Swept front & rear vintage fenders + running boards
  for (const fSide of [-0.72, 0.72]) {
    const runBoard = new THREE.BoxGeometry(1.35, 0.09, 0.34);
    runBoard.translate(fx - 0.05, sy + 0.5, fz + fSide);
    pushBronze(runBoard);

    for (const wxOff of [-0.95, 0.95]) {
      const fender = new THREE.TorusGeometry(0.56, 0.08, 8, 14, Math.PI * 0.85);
      fender.rotateZ(0.22);
      fender.translate(fx + wxOff, sy + 0.56, fz + fSide);
      pushBronze(fender);
    }
  }

  // 4 Tall Spoked Vintage Carriage Wheels!
  const wheelCoords = [
    [fx + 0.96, fz + 0.76],
    [fx + 0.96, fz - 0.76],
    [fx - 0.96, fz + 0.76],
    [fx - 0.96, fz - 0.76],
  ];
  for (const [wx, wz] of wheelCoords) {
    const rim = new THREE.TorusGeometry(0.46, 0.085, 10, 18);
    rim.translate(wx, sy + 0.48, wz);
    pushBronze(rim);

    const hub = new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10);
    hub.rotateX(Math.PI * 0.5);
    hub.translate(wx, sy + 0.48, wz);
    pushBronze(hub);

    // 4 crossed brass carriage spokes per wheel
    for (let sp = 0; sp < 4; sp++) {
      const spoke = new THREE.CylinderGeometry(0.025, 0.025, 0.88, 6);
      spoke.rotateZ((sp / 4) * Math.PI);
      spoke.translate(wx, sy + 0.48, wz);
      pushBronze(spoke);
    }
  }

  // ---- CREATE 4 MERGED MESHES FOR TOWN HALL & STANLEY STATUE ----
  const plazaTex = createTownHallPlazaTexture(maxAnisotropy);
  const atlasTex = createTownHallAtlasTexture(maxAnisotropy);

  // Draw Call 1: Civic Stone Plaza & Fountain Step Curb
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plazaTex,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const plazaMesh = new THREE.Mesh(mergeBucket(plazaGeos), plazaMat);
  plazaMesh.receiveShadow = true;
  plazaMesh.name = 'TownHallCivicPlaza';
  group.add(plazaMesh);

  // Draw Call 2: Red-Brick & Sandstone Courthouse, Portico Columns, Copper Cupola & Fountain Water
  const archMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.08,
    clearcoat: 0.18,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.0,
  });
  const archMesh = new THREE.Mesh(mergeBucket(archGeos), archMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  archMesh.name = 'TownHallArchitecture';
  group.add(archMesh);

  // Draw Call 3: Courthouse Frieze, Warm Glowing Arched Windows & 4 Illuminated Clock Tower Faces
  const detailMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: atlasTex,
    emissive: new THREE.Color('#FFDD99'),
    emissiveMap: atlasTex,
    emissiveIntensity: 0.55,
    roughness: 0.32,
    metalness: 0.08,
  });
  const detailMesh = new THREE.Mesh(mergeBucket(detailGeos), detailMat);
  detailMesh.name = 'TownHallFriezeWindowsClock';
  group.add(detailMesh);

  // Draw Call 4: Burnished Vintage Bronze Stanley Statue Monument + Weather Spire
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: '#CC944B',
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.55,
  });
  const bronzeMesh = new THREE.Mesh(mergeBucket(bronzeGeos), bronzeMat);
  bronzeMesh.castShadow = true;
  bronzeMesh.receiveShadow = true;
  bronzeMesh.name = 'StanleyBronzeStatue';
  group.add(bronzeMesh);

  return {
    group,
    textures: [plazaTex, atlasTex],
  };
}

/**
 * Build both Phase 4C North Radiator Springs landmarks (7 merged draw calls combined).
 * Mounted and disposed seamlessly by createRadiatorSprings() in radiatorSprings.js.
 */
export function buildNorthLandmarks(maxAnisotropy = 8) {
  const luigis = buildLuigisTires(maxAnisotropy);
  const townHall = buildTownHallAndStanley(maxAnisotropy);

  return {
    luigisGroup: luigis.group,
    townHallGroup: townHall.group,
    textures: [...luigis.textures, ...townHall.textures],
  };
}
