import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DIRT_OVAL, getTerrainHeight } from '../world/terrainAndRoads.js';

export const COURSE_ORDER = ['free_roam', 'willys_butte', 'route66_circuit'];

const STORAGE_KEY = 'ornament_valley_best_times_v1';
const DRIFT_COMBO_GRACE_SEC = 2.2;

const SURFACE_DRIFT_BONUS = {
  dirt_oval: 1.5,
  desert: 1.25,
  asphalt: 1.0,
};

/* ============================================================================
 * COURSE DEFINITIONS (100% DERIVED FROM WORLD GEOMETRY & HEIGHTMAP)
 * ============================================================================ */

function dirtOvalToWorld(theta) {
  const lx = Math.cos(theta) * DIRT_OVAL.rx;
  const lz = Math.sin(theta) * DIRT_OVAL.rz;
  const x = DIRT_OVAL.cx + lx * DIRT_OVAL.cosA + lz * DIRT_OVAL.sinA;
  const z = DIRT_OVAL.cz - lx * DIRT_OVAL.sinA + lz * DIRT_OVAL.cosA;
  return { x, y: getTerrainHeight(x, z), z };
}

function headingToward(fromX, fromZ, toX, toZ) {
  // Matches vehicle physics forward vector: (-sin(h), -cos(h))
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

function buildWillysButteCourse() {
  // Counter-clockwise (turn-left) 8-gate dirt oval starting on the east straight near the dirt spur
  const gateCount = 8;
  const gates = [];
  for (let i = 0; i < gateCount; i++) {
    const theta = -((i + 1) / gateCount) * Math.PI * 2;
    const prev = dirtOvalToWorld(theta + 0.08);
    const curr = dirtOvalToWorld(theta);
    const next = dirtOvalToWorld(theta - 0.08);
    const yaw = headingToward(prev.x, prev.z, next.x, next.z);
    gates.push({
      x: curr.x,
      y: curr.y,
      z: curr.z,
      yaw,
      radius: 14.0,
    });
  }

  const startPt = dirtOvalToWorld(0.12);
  const lookPt = dirtOvalToWorld(-0.08);

  return {
    id: 'willys_butte',
    label: "Willy's Butte 3-Lap",
    shortLabel: "Willy's Butte",
    totalLaps: 3,
    startPose: {
      x: startPt.x,
      z: startPt.z,
      heading: headingToward(startPt.x, startPt.z, lookPt.x, lookPt.z),
    },
    gates,
  };
}

function buildRoute66CircuitCourse() {
  // 10 checkpoint gates running north down Radiator Springs Main Street, around Radiator Cap Peak,
  // Eastern Scenic Overlook, Southern Canyon, and finishing back on Main Street.
  const rawWaypoints = [
    { x: 0, z: 40 }, // 1. Cozy Cone & Flo's Gateway
    { x: 0, z: -68 }, // 2. Luigi's & Town Hall North Main Street
    { x: 52, z: -238 }, // 3. Radiator Cap Peak North-East Bend
    { x: 165, z: -258 }, // 4. North Rim High-Speed Straight
    { x: 282, z: -185 }, // 5. East Canyon Crest
    { x: 345, z: -45 }, // 6. Eastern Scenic Overlook Ridge
    { x: 325, z: 115 }, // 7. Sunset Mesa Descent
    { x: 230, z: 255 }, // 8. Southern Canyon Sweep
    { x: 40, z: 326 }, // 9. South Valley Return
    { x: 0, z: 145 }, // 10. Main Street Finish Line
  ];

  const gates = rawWaypoints.map((pt, idx) => {
    const prev = rawWaypoints[(idx - 1 + rawWaypoints.length) % rawWaypoints.length];
    const next = rawWaypoints[(idx + 1) % rawWaypoints.length];
    const y = getTerrainHeight(pt.x, pt.z);
    return {
      x: pt.x,
      y,
      z: pt.z,
      yaw: headingToward(prev.x, prev.z, next.x, next.z),
      radius: 13.5,
    };
  });

  return {
    id: 'route66_circuit',
    label: 'Route 66 Circuit',
    shortLabel: 'Route 66',
    totalLaps: 1,
    startPose: {
      x: 0,
      z: 120,
      heading: 0,
    },
    gates,
  };
}

export const COURSES = {
  free_roam: {
    id: 'free_roam',
    label: 'Free Roam',
    shortLabel: 'Free Roam',
    totalLaps: 0,
    startPose: null,
    gates: [],
  },
  willys_butte: buildWillysButteCourse(),
  route66_circuit: buildRoute66CircuitCourse(),
};

/* ============================================================================
 * SAFE LOCALSTORAGE PERSISTENCE FOR BEST COURSE TIMES
 * ============================================================================ */

function loadBestTimes() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBestTimes(bestTimes) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bestTimes));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/* ============================================================================
 * PURE GAMEPLAY STATE & STEPPER (100% TESTABLE IN NODE WITHOUT WEBGL)
 * ============================================================================ */

/**
 * @param {Record<string, number> | null} [initialBestTimes]
 */
export function createGameplayState(initialBestTimes = null) {
  return {
    courseId: 'free_roam',
    courseLabel: COURSES.free_roam.label,
    lap: 0,
    totalLaps: 0,
    checkpointIndex: 0,
    totalCheckpoints: 0,
    raceTimeMs: 0,
    bestTimes: initialBestTimes ? { ...initialBestTimes } : loadBestTimes(),
    bestTimeMs: null,
    raceFinished: false,
    isNewBest: false,
    // Drift scoring & combo system (active in BOTH Free Roam & Time Trials)
    liveDriftPoints: 0,
    driftMultiplier: 1,
    comboDriftTime: 0,
    comboGraceTimer: 0,
    wasDrifting: false,
    totalDriftScore: 0,
    lastBankedPoints: 0,
    bankBannerTimer: 0,
    driftLost: false,
    driftLostTimer: 0,
    // Active gate navigation readouts
    nextGateAngleDeg: 0,
    nextGateDistM: 0,
  };
}

/**
 * @param {ReturnType<typeof createGameplayState>} gameplayState
 * @param {string} courseId
 * @param {any} [vehicleState]
 */
export function applyCourseStart(gameplayState, courseId, vehicleState = null) {
  const course = COURSES[courseId] || COURSES.free_roam;
  gameplayState.courseId = course.id;
  gameplayState.courseLabel = course.label;
  gameplayState.raceFinished = false;
  gameplayState.isNewBest = false;
  gameplayState.raceTimeMs = 0;
  gameplayState.checkpointIndex = 0;
  gameplayState.totalCheckpoints = course.gates.length;
  gameplayState.totalLaps = course.totalLaps;
  gameplayState.lap = course.id === 'free_roam' ? 0 : 1;
  gameplayState.bestTimeMs = gameplayState.bestTimes[course.id] ?? null;
  gameplayState.nextGateAngleDeg = 0;
  gameplayState.nextGateDistM = 0;

  // Clear unbanked drift points cleanly on race start/restart while preserving totalDriftScore
  gameplayState.liveDriftPoints = 0;
  gameplayState.driftMultiplier = 1;
  gameplayState.comboDriftTime = 0;
  gameplayState.comboGraceTimer = 0;
  gameplayState.wasDrifting = false;
  gameplayState.driftLost = false;
  gameplayState.driftLostTimer = 0;

  if (vehicleState && course.startPose) {
    const y = getTerrainHeight(course.startPose.x, course.startPose.z);
    vehicleState.x = course.startPose.x;
    vehicleState.y = y;
    vehicleState.z = course.startPose.z;
    vehicleState.heading = course.startPose.heading;
    vehicleState.vx = 0;
    vehicleState.vz = 0;
    vehicleState.angularVel = 0;
    vehicleState.steerAngle = 0;
    vehicleState.forwardSpeed = 0;
    vehicleState.lateralSpeed = 0;
    vehicleState.speed = 0;
    vehicleState.speedKmh = 0;
    vehicleState.longAccel = 0;
    vehicleState.latAccel = 0;
    vehicleState.isDrifting = false;
    vehicleState.isBraking = false;
    vehicleState.isBoosting = false;
    vehicleState.nitroCharge = 1.0;
    vehicleState.slipRatio = 0;
    vehicleState.collisionImpact = 0;
    vehicleState.prevTerrainY = y;
  }

  return course;
}

export function getNextCourseId(currentCourseId) {
  const idx = COURSE_ORDER.indexOf(currentCourseId);
  return COURSE_ORDER[(idx + 1) % COURSE_ORDER.length];
}

function computeDriftMultiplier(comboDriftTime) {
  if (comboDriftTime >= 6.4) return 5;
  if (comboDriftTime >= 4.4) return 4;
  if (comboDriftTime >= 2.6) return 3;
  if (comboDriftTime >= 1.2) return 2;
  return 1;
}

/**
 * Pure simulation tick for checkpoints, lap timer, and drift scoring.
 * Returns one-shot event flags so the engine can fire audio stingers cleanly.
 */
export function stepGameplayLoop(state, vehicleState, rawDt) {
  const dt = Math.min(Math.max(rawDt || 0, 0), 0.1);
  const events = {
    checkpointHit: false,
    lapCompleted: false,
    raceFinished: false,
    newBest: false,
    driftBanked: 0,
    driftLost: false,
  };

  // Decay transient HUD banner timers
  if (state.bankBannerTimer > 0) {
    state.bankBannerTimer = Math.max(0, state.bankBannerTimer - dt);
    if (state.bankBannerTimer === 0) state.lastBankedPoints = 0;
  }
  if (state.driftLostTimer > 0) {
    state.driftLostTimer = Math.max(0, state.driftLostTimer - dt);
    if (state.driftLostTimer === 0) state.driftLost = false;
  }

  // ---- 1. Drift Scoring & Combo System (active in BOTH Free Roam & Time Trials) ----
  const hardCrash = (vehicleState.collisionImpact || 0) > 0.45;
  if (hardCrash && state.liveDriftPoints > 0) {
    state.liveDriftPoints = 0;
    state.driftMultiplier = 1;
    state.comboDriftTime = 0;
    state.comboGraceTimer = 0;
    state.wasDrifting = false;
    state.driftLost = true;
    state.driftLostTimer = 1.6;
    events.driftLost = true;
  } else if (vehicleState.isDrifting && (vehicleState.speed || 0) > 3.5) {
    // Chaining a fresh drift inside the 2.2s grace window boosts combo momentum!
    if (!state.wasDrifting && state.liveDriftPoints > 0 && state.comboGraceTimer > 0) {
      state.comboDriftTime += 0.9;
    }
    const surfaceBonus = SURFACE_DRIFT_BONUS[vehicleState.surface] || 1.0;
    const slip = Math.min(1.3, Math.max(0.15, vehicleState.slipRatio || 0.25));
    const speedFactor = Math.min(60, vehicleState.speed || 0);
    const ptsPerSec = speedFactor * (0.45 + slip) * surfaceBonus * 8.0;

    state.liveDriftPoints += ptsPerSec * dt;
    state.comboDriftTime += dt;
    state.driftMultiplier = computeDriftMultiplier(state.comboDriftTime);
    state.comboGraceTimer = DRIFT_COMBO_GRACE_SEC;
    state.wasDrifting = true;
  } else {
    state.wasDrifting = false;
    if (state.liveDriftPoints > 0) {
      state.comboGraceTimer -= dt;
      if (state.comboGraceTimer <= 0) {
        const banked = Math.round(state.liveDriftPoints * state.driftMultiplier);
        if (banked > 0) {
          state.totalDriftScore += banked;
          state.lastBankedPoints = banked;
          state.bankBannerTimer = 2.2;
          if (typeof vehicleState.nitroCharge === 'number') {
            vehicleState.nitroCharge = Math.min(1, vehicleState.nitroCharge + 0.12);
          }
          events.driftBanked = banked;
        }
        state.liveDriftPoints = 0;
        state.driftMultiplier = 1;
        state.comboDriftTime = 0;
        state.comboGraceTimer = 0;
      }
    }
  }

  // ---- 2. Time-Trial Checkpoints, Lap Timer & Directional Guidance ----
  const course = COURSES[state.courseId];
  if (!course || course.id === 'free_roam' || course.gates.length === 0) {
    state.nextGateAngleDeg = 0;
    state.nextGateDistM = 0;
    return events;
  }

  if (!state.raceFinished) {
    state.raceTimeMs += dt * 1000;

    const gate = course.gates[state.checkpointIndex];
    const dx = gate.x - vehicleState.x;
    const dz = gate.z - vehicleState.z;
    const dist = Math.hypot(dx, dz);

    // Check gate crossing
    if (dist <= gate.radius) {
      events.checkpointHit = true;
      if (state.checkpointIndex + 1 < course.gates.length) {
        state.checkpointIndex += 1;
      } else {
        // Completed the final gate of the current lap
        if (state.lap < course.totalLaps) {
          state.lap += 1;
          state.checkpointIndex = 0;
          events.lapCompleted = true;
        } else {
          // Finished the Time Trial!
          state.raceFinished = true;
          events.lapCompleted = true;
          events.raceFinished = true;
          const finishMs = Math.round(state.raceTimeMs);
          state.raceTimeMs = finishMs;
          const prevBest = state.bestTimes[course.id];
          if (typeof prevBest !== 'number' || finishMs < prevBest) {
            state.bestTimes[course.id] = finishMs;
            state.bestTimeMs = finishMs;
            state.isNewBest = true;
            events.newBest = true;
            saveBestTimes(state.bestTimes);
          }
        }
      }
    }
  }

  // Update compass bearing & distance to the active next gate
  if (!state.raceFinished) {
    const activeGate = course.gates[state.checkpointIndex];
    const toX = activeGate.x - vehicleState.x;
    const toZ = activeGate.z - vehicleState.z;
    const dist = Math.hypot(toX, toZ);
    const fwdX = -Math.sin(vehicleState.heading || 0);
    const fwdZ = -Math.cos(vehicleState.heading || 0);
    const rightX = Math.cos(vehicleState.heading || 0);
    const rightZ = -Math.sin(vehicleState.heading || 0);
    const fwdDot = toX * fwdX + toZ * fwdZ;
    const rightDot = toX * rightX + toZ * rightZ;
    state.nextGateAngleDeg = Math.round((Math.atan2(rightDot, fwdDot) * 180) / Math.PI);
    state.nextGateDistM = Math.round(dist);
  } else {
    state.nextGateAngleDeg = 0;
    state.nextGateDistM = 0;
  }

  return events;
}

export function getGameplayTelemetry(state) {
  return {
    courseId: state.courseId,
    courseLabel: state.courseLabel,
    lap: state.lap,
    totalLaps: state.totalLaps,
    checkpointIndex: state.checkpointIndex,
    totalCheckpoints: state.totalCheckpoints,
    raceTimeMs: state.raceTimeMs,
    bestTimeMs: state.bestTimeMs,
    raceFinished: state.raceFinished,
    isNewBest: state.isNewBest,
    liveDriftPoints: Math.round(state.liveDriftPoints),
    driftMultiplier: state.driftMultiplier,
    comboGraceRatio: Math.max(0, Math.min(1, state.comboGraceTimer / DRIFT_COMBO_GRACE_SEC)),
    totalDriftScore: state.totalDriftScore,
    lastBankedPoints: state.lastBankedPoints,
    driftLost: state.driftLost,
    nextGateAngleDeg: state.nextGateAngleDeg,
    nextGateDistM: state.nextGateDistM,
  };
}

/* ============================================================================
 * 3D CHECKPOINT GATE VISUALS (STRICTLY 3 DRAW CALLS TOTAL, 0 IN FREE ROAM!)
 * ============================================================================ */

function normalizeGeo(rawGeo, colorHex = null) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (colorHex !== null) {
    const c = new THREE.Color(colorHex);
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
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

export function createCheckpointVisuals(scene) {
  const root = new THREE.Group();
  root.name = 'TimeTrialCheckpoints';
  root.visible = false;

  const activeGroup = new THREE.Group();
  root.add(activeGroup);

  // ---- Draw Call 1: Stylized Route 66 Racing Arch (Googie Coral/Cream/Teal Pylons + Overhead Span) ----
  const archParts = [];
  const halfSpan = 8.4;
  const archH = 7.4;

  for (const side of [-1, 1]) {
    // Grounded concrete pylon base boot
    const base = new THREE.CylinderGeometry(0.65, 0.9, 0.7, 10);
    base.translate(side * halfSpan, 0.35, 0);
    archParts.push(normalizeGeo(base, '#D8C3A4'));

    // Tapered retro coral-red racing pylon shaft
    const pylon = new THREE.CylinderGeometry(0.32, 0.54, archH, 10);
    pylon.rotateZ(side * 0.08);
    pylon.translate(side * (halfSpan - 0.25), archH * 0.5 + 0.3, 0);
    archParts.push(normalizeGeo(pylon, '#E64632'));

    // Crisp cream racing collar rings on each pylon
    for (const cy of [2.4, 5.2]) {
      const collar = new THREE.CylinderGeometry(0.46, 0.48, 0.48, 10);
      collar.translate(side * (halfSpan - cy * 0.05), cy, 0);
      archParts.push(normalizeGeo(collar, '#FFF4DF'));
    }

    // Stylized Googie wing fin near top of pylon
    const fin = new THREE.BoxGeometry(1.3, 0.45, 0.38);
    fin.rotateZ(side * -0.28);
    fin.translate(side * (halfSpan + 0.45), archH - 0.3, 0);
    archParts.push(normalizeGeo(fin, '#1FA8A0'));
  }

  // Overhead cantilevered Route 66 arch beam + checkered center keystone
  const topBeam = new THREE.BoxGeometry(halfSpan * 2 + 1.2, 0.78, 0.65);
  topBeam.translate(0, archH + 0.35, 0);
  archParts.push(normalizeGeo(topBeam, '#184A52'));

  const centerShield = new THREE.BoxGeometry(3.4, 1.35, 0.78);
  centerShield.translate(0, archH + 0.55, 0);
  archParts.push(normalizeGeo(centerShield, '#FFB830'));

  const archGeo = mergeGeometries(archParts, false);
  archParts.forEach((g) => g.dispose());
  const archMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.38,
    metalness: 0.16,
  });
  const activeArchMesh = new THREE.Mesh(archGeo, archMat);
  activeArchMesh.name = 'ActiveCheckpointArch';
  activeGroup.add(activeArchMesh);

  // ---- Draw Call 2: Pulsing Golden-Amber / Teal Beacon Tubes + Floating Ground Chevron Ring ----
  const glowParts = [];
  for (const side of [-1, 1]) {
    const strip = new THREE.CylinderGeometry(0.14, 0.14, archH - 0.8, 8);
    strip.rotateZ(side * 0.08);
    strip.translate(side * (halfSpan - 0.78), archH * 0.5 + 0.35, 0);
    glowParts.push(normalizeGeo(strip));

    const beaconOrb = new THREE.SphereGeometry(0.42, 10, 8);
    beaconOrb.translate(side * (halfSpan - 0.55), archH + 1.05, 0);
    glowParts.push(normalizeGeo(beaconOrb));
  }

  // Overhead neon arch bar
  const topGlow = new THREE.BoxGeometry(halfSpan * 2 - 1.2, 0.22, 0.78);
  topGlow.translate(0, archH - 0.08, 0);
  glowParts.push(normalizeGeo(topGlow));

  // Floating ground beacon ring + directional chevron pointing through the gate (-Z in local space)
  const groundRing = new THREE.TorusGeometry(6.4, 0.22, 8, 32);
  groundRing.rotateX(Math.PI * 0.5);
  groundRing.translate(0, 0.35, 0);
  glowParts.push(normalizeGeo(groundRing));

  for (const side of [-1, 1]) {
    const chev = new THREE.BoxGeometry(3.2, 0.18, 0.48);
    chev.rotateY(side * -0.58);
    chev.translate(side * 1.32, 0.42, -0.35);
    glowParts.push(normalizeGeo(chev));
  }

  const glowGeo = mergeGeometries(glowParts, false);
  glowParts.forEach((g) => g.dispose());
  const glowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#FFD24D'),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const activeGlowMesh = new THREE.Mesh(glowGeo, glowMat);
  activeGlowMesh.name = 'ActiveCheckpointBeacon';
  activeGroup.add(activeGlowMesh);

  // ---- Draw Call 3: Translucent Preview Ring at the Following Checkpoint ----
  const previewParts = [];
  const prevHalo = new THREE.TorusGeometry(6.8, 0.24, 8, 28);
  prevHalo.translate(0, 4.4, 0);
  previewParts.push(normalizeGeo(prevHalo));

  const prevGround = new THREE.TorusGeometry(5.6, 0.16, 6, 24);
  prevGround.rotateX(Math.PI * 0.5);
  prevGround.translate(0, 0.3, 0);
  previewParts.push(normalizeGeo(prevGround));

  const previewGeo = mergeGeometries(previewParts, false);
  previewParts.forEach((g) => g.dispose());
  const previewMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#42F2E6'),
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const previewRingMesh = new THREE.Mesh(previewGeo, previewMat);
  previewRingMesh.name = 'NextCheckpointPreview';
  root.add(previewRingMesh);

  scene.add(root);

  const colorAmber = new THREE.Color('#FFC83D');
  const colorTeal = new THREE.Color('#3CF5E8');

  function update(gameplayState, elapsed) {
    const course = COURSES[gameplayState.courseId];
    if (!course || course.id === 'free_roam' || gameplayState.raceFinished || course.gates.length === 0) {
      root.visible = false;
      return;
    }

    root.visible = true;
    const activeGate = course.gates[gameplayState.checkpointIndex];
    activeGroup.position.set(activeGate.x, activeGate.y, activeGate.z);
    activeGroup.rotation.set(0, activeGate.yaw, 0);

    // Subtle warm golden-amber to turquoise-gold pulse on the active beacon
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
    glowMat.color.copy(colorAmber).lerp(colorTeal, pulse * 0.38);
    glowMat.opacity = 0.78 + pulse * 0.2;

    // Position translucent preview ring at the following checkpoint (hide if active gate is the final finish gate)
    const isFinalGate =
      gameplayState.checkpointIndex === course.gates.length - 1 &&
      gameplayState.lap >= course.totalLaps;

    if (isFinalGate) {
      previewRingMesh.visible = false;
    } else {
      const nextIdx = (gameplayState.checkpointIndex + 1) % course.gates.length;
      const nextGate = course.gates[nextIdx];
      previewRingMesh.visible = true;
      previewRingMesh.position.set(nextGate.x, nextGate.y, nextGate.z);
      previewRingMesh.rotation.set(0, nextGate.yaw, 0);
      previewMat.opacity = 0.28 + 0.12 * Math.sin(elapsed * 3.0 + 1.1);
    }
  }

  function dispose() {
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        obj.material?.dispose();
      }
    });
    scene.remove(root);
  }

  return {
    root,
    update,
    dispose,
  };
}
