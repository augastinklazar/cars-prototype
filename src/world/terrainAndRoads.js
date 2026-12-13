import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TOWN_EXCLUSION_ZONES, TOWN_PAVED_APRONS, TOWN_COLLIDERS } from './radiatorSprings.js';

export const WORLD_SIZE = 1400;
export const WORLD_HALF = WORLD_SIZE * 0.5;
export const ROAD_WIDTH = 14.0;
export const ROAD_HALF = ROAD_WIDTH * 0.5;

// Banked Red-Dirt Oval (Willy's Butte Dirt Track) parameters
export const DIRT_OVAL = {
  cx: -165,
  cz: -20,
  rx: 90,
  rz: 56,
  angle: -0.18, // slight natural valley rotation
  cosA: Math.cos(0.18),
  sinA: Math.sin(0.18),
  trackWidth: 18,
  baseY: 0.4,
  maxBankHeight: 2.35,
};

// Dirt spur linking Route 66 Main Street (x=0, z=-20) directly to the dirt oval
const DIRT_SPUR = {
  xMin: -82,
  xMax: 0,
  zCenter: -20,
  halfWidth: 6.5,
};

// Major landmark obstacle colliders (circle collisions in XZ for crisp bounce physics)
const LANDMARK_COLLIDERS = [
  { name: 'Radiator Cap Peak', x: -10, z: -345, radius: 66 },
  { name: "Willy's Butte", x: -305, z: -60, radius: 52 },
  { name: 'East Canyon Mesa', x: 455, z: -135, radius: 68 },
  { name: 'South Mesa Spire', x: 375, z: 315, radius: 58 },
  { name: 'West Rim Butte', x: -410, z: 225, radius: 66 },
  // Cadillac Range semicircle tailfins along the northern horizon
  { name: 'Cadillac Fin 1', x: -355, z: -470, radius: 46 },
  { name: 'Cadillac Fin 2', x: -230, z: -520, radius: 50 },
  { name: 'Cadillac Fin 3', x: -95, z: -555, radius: 54 },
  { name: 'Cadillac Fin 4', x: 60, z: -555, radius: 54 },
  { name: 'Cadillac Fin 5', x: 205, z: -515, radius: 50 },
  { name: 'Cadillac Fin 6', x: 340, z: -460, radius: 46 },
];

// Deterministic PRNG for scattering & terrain noise
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth multi-octave continuous heightfield noise (deterministic, zero deps).
 */
function desertNoise(x, z) {
  const n1 = Math.sin(x * 0.0085 + 0.7) * Math.cos(z * 0.0092 - 0.4);
  const n2 = Math.sin((x * 0.019 - z * 0.015) + 1.9) * 0.52;
  const n3 = Math.cos((x * 0.038 + z * 0.031) - 0.8) * 0.24;
  const n4 = Math.sin(x * 0.075) * Math.sin(z * 0.075) * 0.09;
  return (n1 + n2 + n3 + n4) * 0.55;
}

/**
 * Build the continuous Route 66 Main Street + Ornament Valley Scenic Loop spline.
 * Main Street runs dead-straight along x=0 from z=+215 to z=-165 at y=0,
 * pointing straight at Radiator Cap Peak (-10, -345) and the Cadillac Range.
 */
function buildRoadSplineData() {
  const waypoints = [
    // Route 66 Main Street straightaway (flat y=0)
    new THREE.Vector3(0, 0, 215),
    new THREE.Vector3(0, 0, 145),
    new THREE.Vector3(0, 0, 65),
    new THREE.Vector3(0, 0, -20),
    new THREE.Vector3(0, 0, -105),
    new THREE.Vector3(0, 0, -170),
    // Sweep north-east around the base of Radiator Cap Peak
    new THREE.Vector3(52, 1.5, -238),
    new THREE.Vector3(165, 5.5, -258),
    new THREE.Vector3(282, 12.5, -185),
    // Scenic Overlook Ridge along eastern desert wall
    new THREE.Vector3(345, 17.5, -45),
    new THREE.Vector3(325, 13.5, 115),
    // Southern canyon sweep
    new THREE.Vector3(230, 7.0, 255),
    new THREE.Vector3(110, 3.0, 325),
    new THREE.Vector3(-45, 2.0, 325),
    new THREE.Vector3(-125, 1.8, 270),
    new THREE.Vector3(-68, 0.4, 232),
  ];

  const curve = new THREE.CatmullRomCurve3(waypoints, true, 'centripetal', 0.4);
  const sampleCount = 520;
  const pts = curve.getSpacedPoints(sampleCount);

  // Build segments and spatial acceleration grid over [-700, 700]
  const gridCells = 28;
  const cellSize = WORLD_SIZE / gridCells;
  const grid = Array.from({ length: gridCells * gridCells }, () => []);

  const segments = [];
  for (let i = 0; i < sampleCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % sampleCount];
    // Force exact flatness on the Main Street corridor
    const isMainA = Math.abs(a.x) < 3 && a.z <= 216 && a.z >= -172;
    const isMainB = Math.abs(b.x) < 3 && b.z <= 216 && b.z >= -172;
    const ay = isMainA ? 0 : a.y;
    const by = isMainB ? 0 : b.y;

    const seg = {
      ax: a.x,
      ay,
      az: a.z,
      bx: b.x,
      by,
      bz: b.z,
      dx: b.x - a.x,
      dz: b.z - a.z,
      lenSq: Math.max(1e-6, (b.x - a.x) ** 2 + (b.z - a.z) ** 2),
    };
    segments.push(seg);

    const minX = Math.min(seg.ax, seg.bx) - 34;
    const maxX = Math.max(seg.ax, seg.bx) + 34;
    const minZ = Math.min(seg.az, seg.bz) - 34;
    const maxZ = Math.max(seg.az, seg.bz) + 34;

    const cx0 = Math.max(0, Math.min(gridCells - 1, Math.floor((minX + WORLD_HALF) / cellSize)));
    const cx1 = Math.max(0, Math.min(gridCells - 1, Math.floor((maxX + WORLD_HALF) / cellSize)));
    const cz0 = Math.max(0, Math.min(gridCells - 1, Math.floor((minZ + WORLD_HALF) / cellSize)));
    const cz1 = Math.max(0, Math.min(gridCells - 1, Math.floor((maxZ + WORLD_HALF) / cellSize)));

    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        grid[cz * gridCells + cx].push(i);
      }
    }
  }

  return { curve, pts, segments, grid, gridCells, cellSize };
}

const ROAD_DATA = buildRoadSplineData();

/**
 * Query minimum distance & target elevation to the Route 66 + Scenic Loop highway in O(1).
 */
export function queryRoadDistance(x, z) {
  const { segments, grid, gridCells, cellSize } = ROAD_DATA;
  const cx = Math.floor((x + WORLD_HALF) / cellSize);
  const cz = Math.floor((z + WORLD_HALF) / cellSize);
  if (cx < 0 || cx >= gridCells || cz < 0 || cz >= gridCells) {
    return { dist: 999, roadY: 0 };
  }
  const bucket = grid[cz * gridCells + cx];
  if (bucket.length === 0) {
    return { dist: 999, roadY: 0 };
  }

  let bestDistSq = Infinity;
  let bestY = 0;

  for (let i = 0; i < bucket.length; i++) {
    const s = segments[bucket[i]];
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.lenSq));
    const px = s.ax + s.dx * t;
    const pz = s.az + s.dz * t;
    const dSq = (x - px) ** 2 + (z - pz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestY = s.ay + (s.by - s.ay) * t;
    }
  }

  return { dist: Math.sqrt(bestDistSq), roadY: bestY };
}

/**
 * Query signed distance from the Banked Red-Dirt Oval centerline.
 * signedOffset < 0 means inside the oval, > 0 means outer banked half.
 */
export function queryDirtOval(x, z) {
  const dx = x - DIRT_OVAL.cx;
  const dz = z - DIRT_OVAL.cz;
  const lx = dx * DIRT_OVAL.cosA - dz * DIRT_OVAL.sinA;
  const lz = dx * DIRT_OVAL.sinA + dz * DIRT_OVAL.cosA;

  // Approximate Euclidean distance to ellipse (rx, rz)
  const ex = lx / DIRT_OVAL.rx;
  const ez = lz / DIRT_OVAL.rz;
  const rNorm = Math.sqrt(ex * ex + ez * ez);
  if (rNorm < 1e-4) {
    return { absDist: Math.min(DIRT_OVAL.rx, DIRT_OVAL.rz), signedOffset: -DIRT_OVAL.rz, bankY: DIRT_OVAL.baseY };
  }

  // Gradient magnitude of implicit ellipse gives accurate perpendicular distance
  const gx = ex / DIRT_OVAL.rx;
  const gz = ez / DIRT_OVAL.rz;
  const gradLen = Math.sqrt(gx * gx + gz * gz);
  const signedOffset = (rNorm - 1.0) / gradLen;
  const absDist = Math.abs(signedOffset);

  // Smooth banking: flat on inside edge (-9m), rising gently to +maxBankHeight on outer edge (+9m)
  const halfW = DIRT_OVAL.trackWidth * 0.5;
  const bankT = smoothstep(-halfW, halfW, signedOffset);
  const bankY = DIRT_OVAL.baseY + bankT * bankT * DIRT_OVAL.maxBankHeight;

  return { absDist, signedOffset, bankY };
}

function queryDirtSpur(x, z) {
  const clampedX = Math.max(DIRT_SPUR.xMin, Math.min(DIRT_SPUR.xMax, x));
  const dx = x - clampedX;
  const dz = z - DIRT_SPUR.zCenter;
  return Math.sqrt(dx * dx + dz * dz);
}

/**
 * Unified Heightmap Function used by BOTH terrain geometry rendering AND vehicle physics.
 * Guaranteed smooth, finite, and C1-continuous across the entire 1400m x 1400m valley.
 */
export function getTerrainHeight(x, z) {
  // 1. Base rolling desert valley undulations
  let h = desertNoise(x, z) * 5.2 + 1.8;

  // 2. Flatten central Radiator Springs town corridor around Route 66 Main Street
  const inTownX = Math.abs(x);
  const inTownZ = z > -200 && z < 230 ? 0 : Math.min(Math.abs(z - 230), Math.abs(z + 200));
  const townBlend = (1 - smoothstep(18, 95, inTownX)) * (1 - smoothstep(0, 65, inTownZ));
  h *= 1 - townBlend * 0.92;

  // 3. Natural valley perimeter rim hills (keeps the 1400m desert naturally framed, never a floating edge)
  const radial = Math.sqrt(x * x + z * z);
  const rimT = smoothstep(430, 685, radial);
  const rimRidges = 0.65 + 0.35 * Math.sin(Math.atan2(z, x) * 9.0 + desertNoise(x * 0.5, z * 0.5) * 3.0);
  h += rimT * rimT * 78.0 * rimRidges;

  // 4. Gentle pedestal skirts beneath major mesas so they sit organically in the soil
  for (let i = 0; i < 5; i++) {
    const col = LANDMARK_COLLIDERS[i];
    const dist = Math.hypot(x - col.x, z - col.z);
    const skirt = 1 - smoothstep(col.radius * 0.75, col.radius * 1.55, dist);
    h += skirt * skirt * 12.0;
  }

  // 5. Banked Red-Dirt Oval carving & banking
  const oval = queryDirtOval(x, z);
  const ovalHalf = DIRT_OVAL.trackWidth * 0.5;
  if (oval.absDist < ovalHalf + 18) {
    const ovalBlend = 1 - smoothstep(ovalHalf + 1.0, ovalHalf + 18.0, oval.absDist);
    h = h * (1 - ovalBlend) + oval.bankY * ovalBlend;
  }

  // 6. Dirt spur connector flattening
  const spurDist = queryDirtSpur(x, z);
  if (spurDist < DIRT_SPUR.halfWidth + 10) {
    const spurBlend = 1 - smoothstep(DIRT_SPUR.halfWidth, DIRT_SPUR.halfWidth + 10, spurDist);
    h = h * (1 - spurBlend) + 0.15 * spurBlend;
  }

  // 7. Radiator Springs town lot flattening (keeps Flo's apron & future landmarks dead-level with Main Street)
  for (let i = 0; i < TOWN_EXCLUSION_ZONES.length; i++) {
    const zone = TOWN_EXCLUSION_ZONES[i];
    const dist = Math.hypot(x - zone.x, z - zone.z);
    if (dist < zone.radius + 14) {
      const lotBlend = 1 - smoothstep(zone.radius, zone.radius + 14, dist);
      const targetY = zone.flattenToY ?? 0;
      h = h * (1 - lotBlend) + targetY * lotBlend;
    }
  }

  // 8. Route 66 Main Street & Scenic Loop roadbed flattening (highest priority)
  const road = queryRoadDistance(x, z);
  if (road.dist < ROAD_HALF + 20) {
    const roadBlend = 1 - smoothstep(ROAD_HALF + 1.5, ROAD_HALF + 20.0, road.dist);
    h = h * (1 - roadBlend) + road.roadY * roadBlend;
  }

  return h;
}

/**
 * Analytic finite-difference surface normal for vehicle pitch/roll alignment.
 */
export function getTerrainNormal(x, z, out = new THREE.Vector3()) {
  const eps = 0.65;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

/**
 * Determine driving surface type for distinct grip profiles & HUD badge:
 * 'asphalt' | 'dirt_oval' | 'desert'
 */
function isInsideTownExclusion(x, z, pad = 0) {
  for (let i = 0; i < TOWN_EXCLUSION_ZONES.length; i++) {
    const zone = TOWN_EXCLUSION_ZONES[i];
    if (Math.hypot(x - zone.x, z - zone.z) < zone.radius + pad) {
      return true;
    }
  }
  return false;
}

export function getSurfaceType(x, z) {
  const road = queryRoadDistance(x, z);
  if (road.dist <= ROAD_HALF + 0.45) {
    return 'asphalt';
  }
  // Data-driven paved concrete/terrazzo service aprons inside Radiator Springs town lots
  for (let i = 0; i < TOWN_PAVED_APRONS.length; i++) {
    const a = TOWN_PAVED_APRONS[i];
    if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) {
      return 'asphalt';
    }
  }
  const oval = queryDirtOval(x, z);
  if (oval.absDist <= DIRT_OVAL.trackWidth * 0.5 + 0.8) {
    return 'dirt_oval';
  }
  const spurDist = queryDirtSpur(x, z);
  if (spurDist <= DIRT_SPUR.halfWidth) {
    return 'dirt_oval';
  }
  return 'desert';
}

export function getWorldColliders() {
  return [...LANDMARK_COLLIDERS, ...TOWN_COLLIDERS];
}

/**
 * Resolve circle collision against major mesas, Cadillac Range cliffs, and valley rim boundary.
 * Returns { hit, nx, nz, penetration, colliderName }.
 */
export function resolveWorldCollisions(x, z, radius = 1.6) {
  let hit = false;
  let nx = 0;
  let nz = 0;
  let maxPen = 0;
  let colliderName = null;

  for (let i = 0; i < LANDMARK_COLLIDERS.length; i++) {
    const c = LANDMARK_COLLIDERS[i];
    const dx = x - c.x;
    const dz = z - c.z;
    const dist = Math.hypot(dx, dz);
    const minDist = c.radius + radius;
    if (dist < minDist) {
      const inv = dist > 1e-4 ? 1 / dist : 1;
      const pen = minDist - dist;
      if (pen > maxPen) {
        maxPen = pen;
        nx = dx * inv;
        nz = dz * inv;
        colliderName = c.name;
        hit = true;
      }
    }
  }

  // Radiator Springs town building & roadside fixture colliders (circle or AABB)
  for (let i = 0; i < TOWN_COLLIDERS.length; i++) {
    const c = TOWN_COLLIDERS[i];
    if (typeof c.radius === 'number') {
      const dx = x - c.x;
      const dz = z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = c.radius + radius;
      if (dist < minDist) {
        const inv = dist > 1e-4 ? 1 / dist : 1;
        const pen = minDist - dist;
        if (pen > maxPen) {
          maxPen = pen;
          nx = dx * inv;
          nz = dz * inv;
          colliderName = c.name;
          hit = true;
        }
      }
    } else if (typeof c.hx === 'number' && typeof c.hz === 'number') {
      const dx = x - c.x;
      const dz = z - c.z;
      const clampedX = Math.max(-c.hx, Math.min(c.hx, dx));
      const clampedZ = Math.max(-c.hz, Math.min(c.hz, dz));
      const diffX = dx - clampedX;
      const diffZ = dz - clampedZ;
      const dist = Math.hypot(diffX, diffZ);

      if (dist < radius) {
        let pen = 0;
        let outNx = 0;
        let outNz = 0;
        if (dist > 1e-4) {
          pen = radius - dist;
          outNx = diffX / dist;
          outNz = diffZ / dist;
        } else {
          // Vehicle center inside AABB: eject along shallowest axis
          const penX = c.hx - Math.abs(dx) + radius;
          const penZ = c.hz - Math.abs(dz) + radius;
          if (penX < penZ) {
            pen = penX;
            outNx = dx >= 0 ? 1 : -1;
            outNz = 0;
          } else {
            pen = penZ;
            outNx = 0;
            outNz = dz >= 0 ? 1 : -1;
          }
        }
        if (pen > maxPen) {
          maxPen = pen;
          nx = outNx;
          nz = outNz;
          colliderName = c.name;
          hit = true;
        }
      }
    }
  }

  // Soft natural canyon rim boundary so the player stays inside the sculpted valley
  const maxValleyR = 540;
  const r = Math.hypot(x, z);
  if (r > maxValleyR) {
    const pen = r - maxValleyR;
    if (pen > maxPen) {
      maxPen = pen;
      nx = -x / r;
      nz = -z / r;
      colliderName = 'Valley Rim';
      hit = true;
    }
  }

  return { hit, nx, nz, penetration: maxPen, colliderName };
}

/* ============================================================================
 * 3D PROCEDURAL WORLD GEOMETRY BUILDERS
 * ============================================================================ */

function buildTerrainMesh(textures) {
  const segs = 200;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cFlatSoil = new THREE.Color('#D47447');
  const cWarmSand = new THREE.Color('#E39A63');
  const cSlopeCliff = new THREE.Color('#B24E33');
  const cRoadShoulder = new THREE.Color('#C88559');
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    // Rich painterly vertex-color tinting across slopes, flats, and shoulders
    const slopeFactor = smoothstep(8, 52, y);
    const patch = desertNoise(x * 1.4, z * 1.4) * 0.5 + 0.5;
    cTmp.copy(cFlatSoil).lerp(cWarmSand, patch * 0.55);
    cTmp.lerp(cSlopeCliff, slopeFactor * 0.72);

    const road = queryRoadDistance(x, z);
    if (road.dist < ROAD_HALF + 8) {
      const sBlend = 1 - smoothstep(ROAD_HALF, ROAD_HALF + 8, road.dist);
      cTmp.lerp(cRoadShoulder, sBlend * 0.45);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.desert.map,
    normalMap: textures.desert.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.desert.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'DesertValleyTerrain';
  return mesh;
}

/**
 * Build continuous Route 66 Main Street + Scenic Loop Highway ribbon mesh
 * cleanly elevated +0.06m above roadbed with polygonOffset so zero Z-fighting ever occurs.
 */
function buildRoute66RibbonMesh(textures) {
  const { pts } = ROAD_DATA;
  const count = pts.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  let accumLen = 0;
  const vTileLen = 22.0; // meters per asphalt texture repeat

  for (let i = 0; i <= count; i++) {
    const curr = pts[i % count];
    const prev = pts[(i - 1 + count) % count];
    const next = pts[(i + 1) % count];

    if (i > 0) {
      accumLen += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    }

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    // Right perpendicular vector in XZ
    const rx = -tz / tLen;
    const rz = tx / tLen;

    const lx = curr.x - rx * ROAD_HALF;
    const lz = curr.z - rz * ROAD_HALF;
    const rxPos = curr.x + rx * ROAD_HALF;
    const rzPos = curr.z + rz * ROAD_HALF;

    const ly = getTerrainHeight(lx, lz) + 0.065;
    const ry = getTerrainHeight(rxPos, rzPos) + 0.065;
    const cy = getTerrainHeight(curr.x, curr.z) + 0.085; // subtle road crown

    // 3 vertices across width (left edge, center crown, right edge)
    positions.push(lx, ly, lz, curr.x, cy, curr.z, rxPos, ry, rzPos);
    const vCoord = accumLen / vTileLen;
    uvs.push(0, vCoord, 0.5, vCoord, 1, vCoord);

    if (i < count) {
      const base = i * 3;
      const nextBase = (i + 1) * 3;
      // Left lane strip
      indices.push(base, base + 1, nextBase);
      indices.push(base + 1, nextBase + 1, nextBase);
      // Right lane strip
      indices.push(base + 1, base + 2, nextBase + 1);
      indices.push(base + 2, nextBase + 2, nextBase + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphalt.map,
    normalMap: textures.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.asphalt.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'Route66Highway';
  return mesh;
}

/**
 * Build Banked Red-Dirt Off-Road Oval + Connector Spur mesh (1 draw call).
 */
function buildDirtOvalMesh(textures) {
  const segs = 96;
  const halfW = DIRT_OVAL.trackWidth * 0.5;
  const positions = [];
  const uvs = [];
  const indices = [];

  let accum = 0;
  let prevX = 0;
  let prevZ = 0;

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const lx = Math.cos(theta) * DIRT_OVAL.rx;
    const lz = Math.sin(theta) * DIRT_OVAL.rz;
    // Outward normal on ellipse
    const nxL = Math.cos(theta) / DIRT_OVAL.rx;
    const nzL = Math.sin(theta) / DIRT_OVAL.rz;
    const nLen = Math.hypot(nxL, nzL) || 1;
    const oxL = nxL / nLen;
    const ozL = nzL / nLen;

    // Rotate back to world (+angle)
    const cosA = DIRT_OVAL.cosA;
    const sinA = DIRT_OVAL.sinA;
    const wx = DIRT_OVAL.cx + lx * cosA + lz * sinA;
    const wz = DIRT_OVAL.cz - lx * sinA + lz * cosA;
    const owx = oxL * cosA + ozL * sinA;
    const owz = -oxL * sinA + ozL * cosA;

    if (i > 0) {
      accum += Math.hypot(wx - prevX, wz - prevZ);
    }
    prevX = wx;
    prevZ = wz;

    const ix = wx - owx * halfW;
    const iz = wz - owz * halfW;
    const ox = wx + owx * halfW;
    const oz = wz + owz * halfW;

    const iy = getTerrainHeight(ix, iz) + 0.055;
    const cy = getTerrainHeight(wx, wz) + 0.06;
    const oy = getTerrainHeight(ox, oz) + 0.055;

    positions.push(ix, iy, iz, wx, cy, wz, ox, oy, oz);
    const vCoord = accum / 18;
    uvs.push(0, vCoord, 0.5, vCoord, 1, vCoord);

    if (i < segs) {
      const b = i * 3;
      const nb = (i + 1) * 3;
      indices.push(b, nb, b + 1, b + 1, nb, nb + 1);
      indices.push(b + 1, nb + 1, b + 2, b + 2, nb + 1, nb + 2);
    }
  }

  const ovalGeo = new THREE.BufferGeometry();
  ovalGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ovalGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  ovalGeo.setIndex(indices);
  ovalGeo.computeVertexNormals();

  // Connector spur strip linking Main Street to the oval
  const spurLen = DIRT_SPUR.xMax - DIRT_SPUR.xMin;
  const spurGeo = new THREE.PlaneGeometry(spurLen, DIRT_SPUR.halfWidth * 2, 16, 2);
  spurGeo.rotateX(-Math.PI / 2);
  const sPos = spurGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const wx = sPos.getX(i) + (DIRT_SPUR.xMin + DIRT_SPUR.xMax) * 0.5;
    const wz = sPos.getZ(i) + DIRT_SPUR.zCenter;
    sPos.setXYZ(i, wx, getTerrainHeight(wx, wz) + 0.05, wz);
  }
  spurGeo.computeVertexNormals();

  const merged = mergeGeometries([ovalGeo, spurGeo], false);
  ovalGeo.dispose();
  spurGeo.dispose();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dirtTrack.map,
    normalMap: textures.dirtTrack.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.93,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = true;
  mesh.name = 'WillysButteDirtOval';
  return mesh;
}

/**
 * Sculpt a stratified Southwest Mesa / Butte with fluted vertical cliff walls and flat table top.
 */
function createMesaGeometry({ baseRadius, topRadius, height, capFlare = 0, radialSegs = 28, heightSegs = 14, seed = 42 }) {
  const geo = new THREE.CylinderGeometry(topRadius, baseRadius, height, radialSegs, heightSegs, false);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;

    const ang = Math.atan2(z, x);
    const yn = y / height; // 0..1

    // Iconic Monument Valley / Radiator Cap mesa profile:
    // Broad talus apron at bottom -> sheer fluted cliff -> optional flared Radiator Cap rim at top!
    let profileScale = 1.0;
    if (yn < 0.36) {
      // Sweeping talus apron
      const t = 1 - yn / 0.36;
      profileScale += t * t * 0.55;
    } else if (yn > 0.72 && capFlare > 0) {
      // Iconic pinched neck + flared vintage radiator cap rim!
      const neck = Math.sin(((yn - 0.72) / 0.28) * Math.PI);
      const flare = smoothstep(0.84, 0.95, yn) * capFlare;
      profileScale = profileScale - neck * 0.14 + flare;
    }

    // Horizontal sedimentary strata ledges & vertical erosion ribs
    const flute =
      Math.sin(ang * 5 + seed) * 0.09 +
      Math.cos(ang * 9 - seed * 1.7) * 0.055 +
      Math.sin(ang * 15 + yn * 4.0) * 0.025;
    const strataStep = Math.sin(yn * Math.PI * 10) * 0.035;

    const finalScale = profileScale * (1 + flute + strataStep);
    const nx = x * finalScale;
    const nz = z * finalScale;

    // Slight uneven flat mesa crown
    const ny = yn > 0.98 ? y + Math.sin(ang * 3 + seed) * 1.1 : y;
    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Build "Radiator Cap Peak" mesa + subtle sun-weathered "RS" rock lettering on its south apron.
 */
function buildRadiatorCapPeakAndMesas(sandstoneMat) {
  const group = new THREE.Group();
  group.name = 'DesertMesas';

  // 1. Central iconic Radiator Cap Peak directly down Route 66 Main Street
  const rcpGeo = createMesaGeometry({
    baseRadius: 56,
    topRadius: 30,
    height: 112,
    capFlare: 0.24,
    radialSegs: 32,
    heightSegs: 16,
    seed: 11,
  });
  const rcpMesh = new THREE.Mesh(rcpGeo, sandstoneMat);
  const rcpY = getTerrainHeight(-10, -345) - 6;
  rcpMesh.position.set(-10, rcpY, -345);
  rcpMesh.castShadow = true;
  rcpMesh.receiveShadow = true;
  group.add(rcpMesh);

  // Add subtle "RS" hillside rock lettering on the sunlit south-facing talus slope of Radiator Cap Peak
  const rsMat = new THREE.MeshStandardMaterial({
    color: '#EAD7B7',
    roughness: 0.95,
    metalness: 0.0,
  });
  const rsParts = [];
  const addBar = (x, y, w, h, rotZ = 0) => {
    const g = new THREE.BoxGeometry(w, h, 2.2);
    g.rotateZ(rotZ);
    g.translate(x, y, 0);
    rsParts.push(g);
  };
  // Letter "R" (left)
  addBar(-11.5, 0, 2.6, 13.0);
  addBar(-7.8, 5.2, 6.2, 2.5);
  addBar(-7.8, 0.2, 6.0, 2.4);
  addBar(-5.0, 2.7, 2.5, 6.4);
  addBar(-6.4, -3.2, 2.6, 7.2, 0.52);

  // Letter "S" (right)
  addBar(6.8, 5.2, 8.2, 2.5);
  addBar(3.6, 2.7, 2.5, 5.2);
  addBar(6.8, 0.2, 8.0, 2.4);
  addBar(9.9, -2.5, 2.5, 5.4);
  addBar(6.8, -5.2, 8.2, 2.5);

  const rsMerged = mergeGeometries(rsParts, false);
  rsParts.forEach((g) => g.dispose());
  const rsMesh = new THREE.Mesh(rsMerged, rsMat);
  // Lean flush against the south-facing apron of Radiator Cap Peak facing Route 66 (+Z)
  rsMesh.position.set(-10, rcpY + 34, -345 + 62.5);
  rsMesh.rotation.x = -0.58;
  rsMesh.receiveShadow = true;
  group.add(rsMesh);

  // 2. Surrounding Valley Mesas (Willy's Butte, East Canyon Mesa, South Mesa Spire, West Rim Butte)
  const secondarySpecs = [
    { x: -305, z: -60, baseRadius: 48, topRadius: 27, height: 78, capFlare: 0.1, seed: 23 },
    { x: 455, z: -135, baseRadius: 64, topRadius: 36, height: 105, capFlare: 0.08, seed: 37 },
    { x: 375, z: 315, baseRadius: 54, topRadius: 22, height: 92, capFlare: 0.0, seed: 51 },
    { x: -410, z: 225, baseRadius: 62, topRadius: 34, height: 88, capFlare: 0.06, seed: 67 },
  ];

  const secondaryGeos = secondarySpecs.map((spec) => {
    const g = createMesaGeometry({
      baseRadius: spec.baseRadius,
      topRadius: spec.topRadius,
      height: spec.height,
      capFlare: spec.capFlare,
      radialSegs: 22,
      heightSegs: 12,
      seed: spec.seed,
    });
    const baseY = getTerrainHeight(spec.x, spec.z) - 8;
    g.translate(spec.x, baseY, spec.z);
    return g;
  });

  const mergedSecondary = mergeGeometries(secondaryGeos, false);
  secondaryGeos.forEach((g) => g.dispose());
  const secondaryMesh = new THREE.Mesh(mergedSecondary, sandstoneMat);
  secondaryMesh.receiveShadow = true;
  secondaryMesh.castShadow = false;
  group.add(secondaryMesh);

  return group;
}

/**
 * Build the iconic "Cadillac Range" — a dramatic semicircle of 6 colossal slanted,
 * jagged red-rock tailfin formations glowing warm orange-coral in the sunset light.
 * Merged into 1 single draw call!
 */
function buildCadillacRangeMesh(textures) {
  const finSpecs = [
    { x: -355, z: -470, h: 158, w: 78, d: 44, slant: 0.28, rotY: 0.34, tiltDir: 1 },
    { x: -230, z: -520, h: 185, w: 84, d: 48, slant: 0.26, rotY: 0.18, tiltDir: 1 },
    { x: -95, z: -555, h: 206, w: 88, d: 52, slant: 0.24, rotY: 0.06, tiltDir: 1 },
    { x: 60, z: -555, h: 198, w: 86, d: 50, slant: 0.25, rotY: -0.07, tiltDir: 1 },
    { x: 205, z: -515, h: 180, w: 82, d: 46, slant: 0.27, rotY: -0.20, tiltDir: 1 },
    { x: 340, z: -460, h: 154, w: 76, d: 42, slant: 0.29, rotY: -0.35, tiltDir: 1 },
  ];

  const geos = finSpecs.map((f, idx) => {
    // Sculpt a terraced, jagged red-rock sandstone Cadillac tailfin silhouette
    const shape = new THREE.Shape();
    const hw = f.w * 0.5;
    const slantOffset = f.h * Math.tan(f.slant) * f.tiltDir;

    shape.moveTo(-hw * 1.45, 0);
    shape.lineTo(-hw * 1.15, f.h * 0.20);
    shape.lineTo(-hw * 0.92 + slantOffset * 0.16, f.h * 0.36);
    shape.lineTo(-hw * 0.72 + slantOffset * 0.34, f.h * 0.54);
    shape.lineTo(-hw * 0.45 + slantOffset * 0.58, f.h * 0.74);
    shape.lineTo(-hw * 0.20 + slantOffset * 0.85, f.h * 0.92);
    // Iconic slanted tailfin summit with weathered sandstone crown
    shape.lineTo(hw * 0.14 + slantOffset, f.h * 1.0);
    shape.lineTo(hw * 0.30 + slantOffset * 0.92, f.h * 0.94);
    // Stepped canyon cliff ledges down trailing edge
    shape.lineTo(hw * 0.44 + slantOffset * 0.72, f.h * 0.78);
    shape.lineTo(hw * 0.58 + slantOffset * 0.58, f.h * 0.68);
    shape.lineTo(hw * 0.68 + slantOffset * 0.40, f.h * 0.48);
    shape.lineTo(hw * 0.95 + slantOffset * 0.18, f.h * 0.24);
    shape.lineTo(hw * 1.38, 0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: f.d,
      steps: 5,
      bevelEnabled: true,
      bevelThickness: 10,
      bevelSize: 8,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -f.d * 0.5);

    // Taper thickness toward peak, flare lower talus apron cleanly into ground,
    // add stepped sandstone strata crags, and normalize UVs so strata bands render crisply!
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color('#B2513B');
    const cMid = new THREE.Color('#DC7148');
    const cTip = new THREE.Color('#FFA468');
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      const yn = THREE.MathUtils.clamp(vy / f.h, 0, 1);

      // Wide grounded talus flare at base (yn < 0.35), tapering smoothly to crisp rock fin ridge at summit
      const baseFlare = yn < 0.35 ? Math.pow(1 - yn / 0.35, 1.8) * 0.75 : 0;
      const taperZ = (1.0 - yn * 0.64) + baseFlare;
      const strataLedge = Math.sin(yn * Math.PI * 14 + idx) * 2.2;
      const crag = Math.sin(vy * 0.085 + vx * 0.055 + idx * 2.1) * 3.2;

      vz = vz * taperZ + crag * 0.55 + strataLedge * 0.4;
      vx = vx * (1 + baseFlare * 0.28) + Math.cos(vy * 0.075 + idx) * 2.1;

      pos.setXYZ(i, vx, vy, vz);

      // World-scale planar-cylindrical UVs so horizontal sandstone strata match Radiator Cap Peak!
      uv.setXY(i, (vx + vz * 0.6) / 140, vy / 95);

      if (yn < 0.5) {
        cTmp.copy(cBase).lerp(cMid, yn * 2);
      } else {
        cTmp.copy(cMid).lerp(cTip, (yn - 0.5) * 2);
      }
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.rotateY(f.rotY);
    // Sink base deeply (-32m) so fins merge seamlessly into the valley floor & rim hills with zero gap
    const baseY = getTerrainHeight(f.x, f.z) - 32;
    geo.translate(f.x, baseY, f.z);
    geo.computeVertexNormals();
    return geo;
  });

  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.sandstone.map,
    normalMap: textures.sandstone.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.sandstone.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = true;
  mesh.name = 'CadillacRangeFins';
  return mesh;
}

/**
 * InstancedMesh Desert Prop Scattering (Strictly 1 draw call per prop type!):
 * - Desert sagebrush clumps
 * - Red sandstone boulders
 * - Wooden utility poles along Route 66 (+ catenary power lines)
 * - Rustic wooden guardrail posts along scenic highway turns
 * - Sculpted desert saguaro cacti
 */
function buildInstancedDesertProps(textures, sandstoneMat) {
  const group = new THREE.Group();
  group.name = 'DesertPropsInstanced';
  const rng = mulberry32(200666);
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // ---- 1. Desert Sagebrush Clumps (composite multi-tuft geometry, 1 draw call) ----
  const tuftParts = [];
  for (let t = 0; t < 5; t++) {
    const g = new THREE.DodecahedronGeometry(0.55 + (t % 2) * 0.16, 1);
    g.scale(1.25, 0.72, 1.15);
    const a = (t / 5) * Math.PI * 2;
    const rad = t === 0 ? 0 : 0.42;
    g.translate(Math.cos(a) * rad, 0.36 + (t === 0 ? 0.14 : 0), Math.sin(a) * rad);
    tuftParts.push(g);
  }
  const sageGeo = mergeGeometries(tuftParts, false);
  tuftParts.forEach((g) => g.dispose());

  const sageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });

  const sageTransforms = [];
  for (let i = 0; i < 650 && sageTransforms.length < 380; i++) {
    const x = (rng() - 0.5) * 960;
    const z = (rng() - 0.5) * 960;
    const road = queryRoadDistance(x, z);
    if (road.dist < ROAD_HALF + 3.2) continue;
    const oval = queryDirtOval(x, z);
    if (oval.absDist < DIRT_OVAL.trackWidth * 0.5 + 3.5) continue;
    if (queryDirtSpur(x, z) < DIRT_SPUR.halfWidth + 2.5) continue;
    if (isInsideTownExclusion(x, z, 2.5)) continue;
    if (resolveWorldCollisions(x, z, 3).hit) continue;

    // Concentrate extra sagebrush near Route 66 corridors so driving feels richly detailed
    if (road.dist > 140 && rng() > 0.32) continue;

    const y = getTerrainHeight(x, z);
    sageTransforms.push({ x, y, z, s: 0.65 + rng() * 1.15, ry: rng() * Math.PI * 2 });
  }

  const sageInst = new THREE.InstancedMesh(sageGeo, sageMat, sageTransforms.length);
  sageInst.castShadow = false;
  sageInst.receiveShadow = true;
  const sagePalette = ['#6C784E', '#7E8758', '#8F8B5A', '#5F6C47', '#9B8A5B'];
  sageTransforms.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.06, p.z);
    dummy.rotation.set(0, p.ry, 0);
    dummy.scale.set(p.s, p.s * (0.85 + rng() * 0.3), p.s);
    dummy.updateMatrix();
    sageInst.setMatrixAt(idx, dummy.matrix);
    colorTmp.set(sagePalette[idx % sagePalette.length]);
    sageInst.setColorAt(idx, colorTmp);
  });
  sageInst.instanceMatrix.needsUpdate = true;
  if (sageInst.instanceColor) sageInst.instanceColor.needsUpdate = true;
  sageInst.computeBoundingSphere();
  group.add(sageInst);

  // ---- 2. Red Sandstone Boulders (sculpted stratified rocks, 1 draw call) ----
  const boulderGeo = new THREE.IcosahedronGeometry(1.4, 1);
  const bPos = boulderGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const squish = vy < 0 ? 0.55 : 0.85;
    const ridge = 1 + Math.sin(ang * 3 + vy * 2.1) * 0.18;
    bPos.setXYZ(i, vx * ridge * 1.25, vy * squish + 0.6, vz * ridge);
  }
  boulderGeo.computeVertexNormals();

  const boulderTransforms = [];
  for (let i = 0; i < 480 && boulderTransforms.length < 220; i++) {
    const x = (rng() - 0.5) * 1020;
    const z = (rng() - 0.5) * 1020;
    const road = queryRoadDistance(x, z);
    if (road.dist < ROAD_HALF + 5.5) continue;
    const oval = queryDirtOval(x, z);
    if (oval.absDist < DIRT_OVAL.trackWidth * 0.5 + 6.0) continue;
    if (queryDirtSpur(x, z) < DIRT_SPUR.halfWidth + 4.0) continue;
    if (isInsideTownExclusion(x, z, 3.0)) continue;
    if (resolveWorldCollisions(x, z, 2).hit) continue;

    const y = getTerrainHeight(x, z);
    boulderTransforms.push({ x, y, z, sx: 0.7 + rng() * 2.4, sy: 0.5 + rng() * 1.7, sz: 0.7 + rng() * 2.2, ry: rng() * Math.PI * 2 });
  }

  const boulderMat = sandstoneMat.clone();
  boulderMat.color.set(0xffffff);
  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderTransforms.length);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;
  const rockTints = ['#E2B59D', '#D3977C', '#C47E63', '#E8C4AD'];
  boulderTransforms.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.35, p.z);
    dummy.rotation.set((rng() - 0.5) * 0.25, p.ry, (rng() - 0.5) * 0.25);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(idx, dummy.matrix);
    colorTmp.set(rockTints[idx % rockTints.length]);
    boulderInst.setColorAt(idx, colorTmp);
  });
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);

  // ---- 3. Wooden Utility Poles along Route 66 (composite pole + crossarm + brace, 1 draw call) ----
  const poleParts = [];
  const mainPost = new THREE.CylinderGeometry(0.14, 0.21, 9.5, 8);
  mainPost.translate(0, 4.75, 0);
  poleParts.push(mainPost);

  const crossArm = new THREE.BoxGeometry(2.8, 0.18, 0.18);
  crossArm.translate(0, 8.6, 0);
  poleParts.push(crossArm);

  const braceL = new THREE.BoxGeometry(1.05, 0.08, 0.08);
  braceL.rotateZ(0.75);
  braceL.translate(-0.48, 8.15, 0);
  poleParts.push(braceL);

  const braceR = new THREE.BoxGeometry(1.05, 0.08, 0.08);
  braceR.rotateZ(-0.75);
  braceR.translate(0.48, 8.15, 0);
  poleParts.push(braceR);

  // Two ceramic insulator nubs
  for (const ix of [-1.1, 1.1]) {
    const ins = new THREE.CylinderGeometry(0.06, 0.09, 0.22, 6);
    ins.translate(ix, 8.8, 0);
    poleParts.push(ins);
  }
  const poleGeo = mergeGeometries(poleParts, false);
  poleParts.forEach((g) => g.dispose());

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.wood,
    roughness: 0.9,
    metalness: 0.0,
  });

  // Place utility poles cleanly along the east side of Route 66 Main Street and scenic highway
  const poleAnchors = [];
  const { pts } = ROAD_DATA;
  const poleStride = 11;
  for (let i = 0; i < pts.length; i += poleStride) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const tx = next.x - curr.x;
    const tz = next.z - curr.z;
    const len = Math.hypot(tx, tz) || 1;
    // Right-hand side of road (east side on Main Street)
    const rx = -tz / len;
    const rz = tx / len;
    const px = curr.x + rx * (ROAD_HALF + 4.4);
    const pz = curr.z + rz * (ROAD_HALF + 4.4);

    // Skip utility poles inside Radiator Springs town lots or driveway apron openings
    let blocksTownDriveway = isInsideTownExclusion(px, pz, 2.0);
    if (!blocksTownDriveway) {
      for (let zIdx = 0; zIdx < TOWN_EXCLUSION_ZONES.length; zIdx++) {
        const zone = TOWN_EXCLUSION_ZONES[zIdx];
        if (
          typeof zone.drivewayMinZ === 'number' &&
          typeof zone.drivewayMaxZ === 'number' &&
          px > 0 &&
          px < 26 &&
          pz >= zone.drivewayMinZ &&
          pz <= zone.drivewayMaxZ
        ) {
          blocksTownDriveway = true;
          break;
        }
      }
    }
    if (blocksTownDriveway) continue;

    const py = getTerrainHeight(px, pz);
    const yaw = Math.atan2(rx, rz);
    poleAnchors.push({ x: px, y: py, z: pz, yaw, rx, rz });
  }

  const poleInst = new THREE.InstancedMesh(poleGeo, woodMat, poleAnchors.length);
  poleInst.castShadow = true;
  poleInst.receiveShadow = true;
  poleAnchors.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.25, p.z);
    // Slight weathered desert lean
    dummy.rotation.set((rng() - 0.5) * 0.04, p.yaw, (rng() - 0.5) * 0.04);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(idx, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  group.add(poleInst);

  // Sagging power lines connecting consecutive Route 66 utility poles (1 draw call)
  const wireVerts = [];
  const wireSubSteps = 5;
  for (let i = 0; i < poleAnchors.length; i++) {
    const a = poleAnchors[i];
    const b = poleAnchors[(i + 1) % poleAnchors.length];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist > 44) continue;

    for (const side of [-1.1, 1.1]) {
      const ax = a.x + Math.cos(a.yaw) * side;
      const az = a.z - Math.sin(a.yaw) * side;
      const ay = a.y + 8.55;
      const bx = b.x + Math.cos(b.yaw) * side;
      const bz = b.z - Math.sin(b.yaw) * side;
      const by = b.y + 8.55;

      for (let s = 0; s < wireSubSteps; s++) {
        const t0 = s / wireSubSteps;
        const t1 = (s + 1) / wireSubSteps;
        const sag0 = Math.sin(t0 * Math.PI) * 1.15;
        const sag1 = Math.sin(t1 * Math.PI) * 1.15;
        wireVerts.push(
          ax + (bx - ax) * t0,
          ay + (by - ay) * t0 - sag0,
          az + (bz - az) * t0,
          ax + (bx - ax) * t1,
          ay + (by - ay) * t1 - sag1,
          az + (bz - az) * t1,
        );
      }
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
  const wireMat = new THREE.LineBasicMaterial({ color: '#2B2320', transparent: true, opacity: 0.65 });
  const wireLines = new THREE.LineSegments(wireGeo, wireMat);
  group.add(wireLines);

  // ---- 4. Rustic Wooden Guardrail Posts along highway curves & dirt oval berm (1 draw call) ----
  const guardParts = [];
  const gPost = new THREE.BoxGeometry(0.24, 1.15, 0.24);
  gPost.translate(0, 0.55, 0);
  guardParts.push(gPost);
  const gRail = new THREE.BoxGeometry(0.14, 0.22, 3.6);
  gRail.translate(0.12, 0.82, 0);
  guardParts.push(gRail);
  const guardGeo = mergeGeometries(guardParts, false);
  guardParts.forEach((g) => g.dispose());

  const guardTransforms = [];
  // Guardrails along curved scenic sections (skip Main Street straightaway so town feels open)
  for (let i = 0; i < pts.length; i += 3) {
    const curr = pts[i];
    if (Math.abs(curr.x) < 12 && curr.z > -165 && curr.z < 205) continue;
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const rx = -tz / len;
    const rz = tx / len;
    const gx = curr.x + rx * (ROAD_HALF + 1.35);
    const gz = curr.z + rz * (ROAD_HALF + 1.35);
    const gy = getTerrainHeight(gx, gz);
    const yaw = Math.atan2(tx, tz);
    guardTransforms.push({ x: gx, y: gy, z: gz, yaw });
  }

  // Also add rustic fence posts along the outer berm of Willy's Butte Dirt Oval
  for (let i = 0; i < 40; i++) {
    const theta = (i / 40) * Math.PI * 2;
    // Leave open entry gap facing Route 66 east
    if (Math.abs(theta) < 0.28 || Math.abs(theta - Math.PI * 2) < 0.28) continue;
    const lx = Math.cos(theta) * (DIRT_OVAL.rx + DIRT_OVAL.trackWidth * 0.5 + 1.8);
    const lz = Math.sin(theta) * (DIRT_OVAL.rz + DIRT_OVAL.trackWidth * 0.5 + 1.8);
    const wx = DIRT_OVAL.cx + lx * DIRT_OVAL.cosA + lz * DIRT_OVAL.sinA;
    const wz = DIRT_OVAL.cz - lx * DIRT_OVAL.sinA + lz * DIRT_OVAL.cosA;
    const wy = getTerrainHeight(wx, wz);
    const txL = -Math.sin(theta) * DIRT_OVAL.rx;
    const tzL = Math.cos(theta) * DIRT_OVAL.rz;
    const twx = txL * DIRT_OVAL.cosA + tzL * DIRT_OVAL.sinA;
    const twz = -txL * DIRT_OVAL.sinA + tzL * DIRT_OVAL.cosA;
    guardTransforms.push({ x: wx, y: wy, z: wz, yaw: Math.atan2(twx, twz) });
  }

  const guardInst = new THREE.InstancedMesh(guardGeo, woodMat, guardTransforms.length);
  guardInst.castShadow = true;
  guardInst.receiveShadow = true;
  guardTransforms.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.1, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    guardInst.setMatrixAt(idx, dummy.matrix);
  });
  guardInst.instanceMatrix.needsUpdate = true;
  guardInst.computeBoundingSphere();
  group.add(guardInst);

  // ---- 5. Sculpted Desert Saguaro Cacti (composite 3-arm silhouette, 1 draw call) ----
  const cactusParts = [];
  const trunk = new THREE.CapsuleGeometry(0.28, 3.6, 5, 8);
  trunk.translate(0, 2.0, 0);
  cactusParts.push(trunk);

  const armL1 = new THREE.CapsuleGeometry(0.2, 0.9, 4, 7);
  armL1.rotateZ(Math.PI * 0.5);
  armL1.translate(-0.55, 2.0, 0);
  cactusParts.push(armL1);

  const armL2 = new THREE.CapsuleGeometry(0.2, 1.35, 4, 7);
  armL2.translate(-0.98, 2.65, 0);
  cactusParts.push(armL2);

  const armR1 = new THREE.CapsuleGeometry(0.19, 0.85, 4, 7);
  armR1.rotateZ(Math.PI * 0.5);
  armR1.translate(0.52, 2.55, 0);
  cactusParts.push(armR1);

  const armR2 = new THREE.CapsuleGeometry(0.19, 1.15, 4, 7);
  armR2.translate(0.92, 3.12, 0);
  cactusParts.push(armR2);

  const cactusGeo = mergeGeometries(cactusParts, false);
  cactusParts.forEach((g) => g.dispose());
  const cactusMat = new THREE.MeshStandardMaterial({
    color: '#4F7043',
    roughness: 0.86,
    metalness: 0.0,
  });

  const cactusTransforms = [];
  for (let i = 0; i < 200 && cactusTransforms.length < 72; i++) {
    const x = (rng() - 0.5) * 900;
    const z = (rng() - 0.5) * 900;
    if (queryRoadDistance(x, z).dist < ROAD_HALF + 8) continue;
    if (queryDirtOval(x, z).absDist < DIRT_OVAL.trackWidth * 0.5 + 8) continue;
    if (queryDirtSpur(x, z) < DIRT_SPUR.halfWidth + 6) continue;
    if (isInsideTownExclusion(x, z, 3.0)) continue;
    if (resolveWorldCollisions(x, z, 4).hit) continue;
    const y = getTerrainHeight(x, z);
    if (y > 22) continue;
    cactusTransforms.push({ x, y, z, s: 0.78 + rng() * 0.52, ry: rng() * Math.PI * 2 });
  }

  const cactusInst = new THREE.InstancedMesh(cactusGeo, cactusMat, cactusTransforms.length);
  cactusInst.castShadow = true;
  cactusInst.receiveShadow = true;
  cactusTransforms.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.12, p.z);
    dummy.rotation.set(0, p.ry, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    cactusInst.setMatrixAt(idx, dummy.matrix);
    colorTmp.set(idx % 2 === 0 ? '#557547' : '#647F4C');
    cactusInst.setColorAt(idx, colorTmp);
  });
  cactusInst.instanceMatrix.needsUpdate = true;
  if (cactusInst.instanceColor) cactusInst.instanceColor.needsUpdate = true;
  cactusInst.computeBoundingSphere();
  group.add(cactusInst);

  return group;
}

/**
 * Create the entire Ornament Valley & Route 66 3D World.
 */
export function createTerrainAndRoads(scene, textures) {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'OrnamentValleyWorld';

  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandstone.map,
    normalMap: textures.sandstone.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.sandstone.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
  });

  const terrainMesh = buildTerrainMesh(textures);
  const roadMesh = buildRoute66RibbonMesh(textures);
  const dirtOvalMesh = buildDirtOvalMesh(textures);
  const mesasGroup = buildRadiatorCapPeakAndMesas(sandstoneMat);
  const cadillacMesh = buildCadillacRangeMesh(textures);
  const propsGroup = buildInstancedDesertProps(textures, sandstoneMat);

  worldGroup.add(terrainMesh);
  worldGroup.add(roadMesh);
  worldGroup.add(dirtOvalMesh);
  worldGroup.add(mesasGroup);
  worldGroup.add(cadillacMesh);
  worldGroup.add(propsGroup);

  scene.add(worldGroup);

  return {
    worldGroup,
    getTerrainHeight,
    getTerrainNormal,
    getSurfaceType,
    resolveWorldCollisions,
    dispose() {
      worldGroup.traverse((obj) => {
        if (obj.isMesh || obj.isLineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      scene.remove(worldGroup);
    },
  };
}
