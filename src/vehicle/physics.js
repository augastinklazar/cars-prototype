import * as THREE from 'three';
import { getTerrainHeight, getSurfaceType, resolveWorldCollisions } from '../world/terrainAndRoads.js';

export const SPAWN_POSE = {
  x: 0,
  z: 120,
  heading: 0, // Facing -Z straight down Route 66 Main Street toward Radiator Cap Peak & Cadillac Range
};

export const SURFACE_PROFILES = {
  asphalt: {
    label: 'Route 66 Asphalt',
    maxSpeed: 44.0, // ~158 km/h
    boostMaxSpeed: 59.0, // ~212 km/h
    accel: 24.5,
    boostAccel: 39.0,
    brakeDecel: 34.0,
    lateralGrip: 11.2,
    driftLateralGrip: 3.1,
    rollingDrag: 0.36,
    dustRate: 0.0,
  },
  dirt_oval: {
    label: 'Red-Dirt Oval',
    maxSpeed: 39.0, // ~140 km/h
    boostMaxSpeed: 52.0,
    accel: 22.0,
    boostAccel: 35.0,
    brakeDecel: 26.0,
    lateralGrip: 4.8, // Joyful controllable power-sliding!
    driftLateralGrip: 2.3,
    rollingDrag: 0.52,
    dustRate: 1.0,
  },
  desert: {
    label: 'Desert Dirt',
    maxSpeed: 35.0, // ~126 km/h
    boostMaxSpeed: 47.0,
    accel: 20.0,
    boostAccel: 32.0,
    brakeDecel: 24.0,
    lateralGrip: 4.2,
    driftLateralGrip: 2.1,
    rollingDrag: 0.68,
    dustRate: 1.15,
  },
};

export function createVehicleState() {
  const y = getTerrainHeight(SPAWN_POSE.x, SPAWN_POSE.z);
  return {
    x: SPAWN_POSE.x,
    y,
    z: SPAWN_POSE.z,
    vx: 0,
    vz: 0,
    heading: SPAWN_POSE.heading,
    angularVel: 0,
    steerAngle: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    speed: 0,
    speedKmh: 0,
    longAccel: 0,
    latAccel: 0,
    surface: 'asphalt',
    surfaceLabel: SURFACE_PROFILES.asphalt.label,
    isDrifting: false,
    isBraking: false,
    isBoosting: false,
    nitroCharge: 1.0, // 0..1 rechargeable boost tank
    slipRatio: 0,
    bumpImpulse: 0,
    collisionImpact: 0,
    prevTerrainY: y,
  };
}

export function resetVehicleState(state) {
  const y = getTerrainHeight(SPAWN_POSE.x, SPAWN_POSE.z);
  state.x = SPAWN_POSE.x;
  state.y = y;
  state.z = SPAWN_POSE.z;
  state.vx = 0;
  state.vz = 0;
  state.heading = SPAWN_POSE.heading;
  state.angularVel = 0;
  state.steerAngle = 0;
  state.forwardSpeed = 0;
  state.lateralSpeed = 0;
  state.speed = 0;
  state.speedKmh = 0;
  state.longAccel = 0;
  state.latAccel = 0;
  state.surface = getSurfaceType(SPAWN_POSE.x, SPAWN_POSE.z);
  state.surfaceLabel = SURFACE_PROFILES[state.surface].label;
  state.isDrifting = false;
  state.isBraking = false;
  state.isBoosting = false;
  state.nitroCharge = 1.0;
  state.slipRatio = 0;
  state.bumpImpulse = 0;
  state.collisionImpact = 0;
  state.prevTerrainY = y;
  return state;
}

/**
 * Pure Arcade-Sim Vehicle Physics Step (deterministic, testable in node:test).
 * Input: { throttle: -1..1, steer: -1..1 (left=+1, right=-1), handbrake: bool, boost: bool }
 */
export function stepVehiclePhysics(state, input, rawDt) {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
  state.collisionImpact = 0;

  const surface = getSurfaceType(state.x, state.z);
  state.surface = surface;
  const prof = SURFACE_PROFILES[surface] || SURFACE_PROFILES.desert;
  state.surfaceLabel = prof.label;

  // Forward (-sin(h), -cos(h)) and Right (cos(h), -sin(h)) unit vectors in XZ
  const fwdX = -Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  // Decompose current velocity into local car frame
  let vFwd = state.vx * fwdX + state.vz * fwdZ;
  let vLat = state.vx * rightX + state.vz * rightZ;
  const prevFwd = vFwd;
  const prevLat = vLat;

  // Nitro boost resource management
  const wantsBoost = Boolean(input.boost) && input.throttle >= 0 && state.nitroCharge > 0.04;
  state.isBoosting = wantsBoost;
  if (wantsBoost) {
    state.nitroCharge = Math.max(0, state.nitroCharge - dt * 0.28);
  } else {
    // Recharge smoothly, slightly faster when stylishly drifting!
    const recharge = state.isDrifting ? 0.26 : 0.14;
    state.nitroCharge = Math.min(1, state.nitroCharge + dt * recharge);
  }

  // Throttle, Braking, Reverse
  const throttle = Math.max(-1, Math.min(1, input.throttle || 0));
  const handbrake = Boolean(input.handbrake);
  const targetMax = wantsBoost ? prof.boostMaxSpeed : prof.maxSpeed;
  const accelForce = wantsBoost ? prof.boostAccel : prof.accel;

  state.isBraking = false;
  if (throttle > 0.01) {
    if (vFwd < -1.0) {
      // Braking from reverse
      vFwd += prof.brakeDecel * dt;
      state.isBraking = true;
    } else {
      // Progressive acceleration taper near top speed
      const speedRatio = Math.max(0, vFwd / targetMax);
      const curve = Math.max(0.18, 1 - speedRatio * speedRatio * 0.78);
      vFwd += throttle * accelForce * curve * dt;
    }
  } else if (throttle < -0.01) {
    if (vFwd > 1.0) {
      // Active braking
      vFwd -= prof.brakeDecel * Math.abs(throttle) * dt;
      state.isBraking = true;
    } else {
      // Crisp reverse gear up to -14 m/s
      vFwd = Math.max(-14.0, vFwd + throttle * 16.5 * dt);
    }
  }

  if (handbrake && Math.abs(vFwd) > 0.5) {
    vFwd -= Math.sign(vFwd) * 10.5 * dt;
    state.isBraking = true;
  }

  // Natural rolling + aerodynamic drag
  const dragFactor = Math.exp(-(prof.rollingDrag + Math.abs(vFwd) * 0.0055) * dt);
  vFwd *= dragFactor;
  if (Math.abs(vFwd) < 0.06 && Math.abs(throttle) < 0.01) {
    vFwd = 0;
  }
  vFwd = Math.min(targetMax, vFwd);

  // Speed-sensitive steering (responsive at low speed, silky-stable at highway speed)
  const steerInput = Math.max(-1, Math.min(1, input.steer || 0));
  const absSpeed = Math.abs(vFwd);
  const speedSteerScale = 1.0 / (1.0 + absSpeed * 0.022);
  const maxSteerAngle = 0.54 * speedSteerScale;
  const targetSteer = steerInput * maxSteerAngle;
  state.steerAngle += (targetSteer - state.steerAngle) * (1 - Math.exp(-12.5 * dt));

  // Effortless Pixar Drift & Automatic Counter-Steer Assist
  const grip = handbrake ? prof.driftLateralGrip : prof.lateralGrip;
  const driftBias = handbrake ? 1.48 : surface !== 'asphalt' ? 1.18 : 1.0;

  // Yaw rate derived from forward velocity and steering angle
  const turnSign = vFwd >= -0.2 ? 1 : -1;
  const lowSpeedFade = Math.min(1, absSpeed / 2.2);
  let targetYaw = state.steerAngle * (2.65 + (handbrake ? 0.95 : 0)) * lowSpeedFade * turnSign * driftBias;

  // Automatic gentle counter-steer assist: stabilizes excessive sideways spinout while preserving juicy drift angle!
  const counterSteerAssist = -Math.max(-0.9, Math.min(0.9, vLat * 0.048));
  if (Math.abs(steerInput) < 0.15 && Math.abs(vLat) > 1.5) {
    targetYaw += counterSteerAssist;
  }

  state.angularVel += (targetYaw - state.angularVel) * (1 - Math.exp(-10.5 * dt));
  state.heading += state.angularVel * dt;

  // Recompute forward/right basis after heading update so lateral momentum carries into a real power-slide!
  const nFwdX = -Math.sin(state.heading);
  const nFwdZ = -Math.cos(state.heading);
  const nRightX = Math.cos(state.heading);
  const nRightZ = -Math.sin(state.heading);

  // Convert pre-turn velocity back to world, then project onto new car orientation
  const worldVx = fwdX * vFwd + rightX * vLat;
  const worldVz = fwdZ * vFwd + rightZ * vLat;
  vFwd = worldVx * nFwdX + worldVz * nFwdZ;
  vLat = worldVx * nRightX + worldVz * nRightZ;

  // Apply surface-dependent lateral tire grip decay (high on asphalt, slidey on dirt!)
  vLat *= Math.exp(-grip * dt);

  // Rebuild world velocity and integrate position
  state.vx = nFwdX * vFwd + nRightX * vLat;
  state.vz = nFwdZ * vFwd + nRightZ * vLat;
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Resolve collision bounce against Radiator Cap Peak, Cadillac Range fins, Willy's Butte & Valley Rim
  const col = resolveWorldCollisions(state.x, state.z, 1.85);
  if (col.hit) {
    state.x += col.nx * col.penetration;
    state.z += col.nz * col.penetration;
    const vn = state.vx * col.nx + state.vz * col.nz;
    if (vn < 0) {
      // Crisp arcade bounce impulse + slight scrub
      const restitution = 0.42;
      state.vx -= (1 + restitution) * vn * col.nx;
      state.vz -= (1 + restitution) * vn * col.nz;
      state.vx *= 0.82;
      state.vz *= 0.82;
      state.collisionImpact = Math.min(1, Math.abs(vn) / 22);
      state.bumpImpulse = Math.max(state.bumpImpulse, state.collisionImpact * 1.4);
    }
  }

  // Terrain elevation & bump compression feedback
  const newY = getTerrainHeight(state.x, state.z);
  const dy = newY - state.prevTerrainY;
  state.prevTerrainY = newY;
  state.y = newY;
  const verticalVel = dy / dt;
  state.bumpImpulse = Math.max(0, state.bumpImpulse * Math.exp(-7.5 * dt));
  if (Math.abs(verticalVel) > 2.2) {
    state.bumpImpulse = Math.min(1.2, state.bumpImpulse + Math.abs(verticalVel) * 0.045);
  }

  // Telemetry & suspension acceleration signals
  state.forwardSpeed = state.vx * nFwdX + state.vz * nFwdZ;
  state.lateralSpeed = state.vx * nRightX + state.vz * nRightZ;
  state.speed = Math.hypot(state.vx, state.vz);
  state.speedKmh = Math.round(state.speed * 3.6);
  state.longAccel = (state.forwardSpeed - prevFwd) / dt;
  state.latAccel = (state.lateralSpeed - prevLat) / dt + state.angularVel * state.forwardSpeed;

  state.slipRatio = state.speed > 3 ? Math.min(1, Math.abs(state.lateralSpeed) / Math.max(6, state.speed * 0.65)) : 0;
  state.isDrifting = state.speed > 8.5 && (Math.abs(state.lateralSpeed) > 3.2 || (handbrake && Math.abs(state.angularVel) > 0.45));

  return state;
}

/**
 * Zero-GC InstancedMesh Warm Desert Dust Puff Particle Pool (1 draw call!)
 * Emits stylized Pixar terracotta dust puffs behind the rear tires when sliding or driving on red dirt.
 */
export function createDustParticleSystem(scene, poolSize = 140) {
  const geo = new THREE.IcosahedronGeometry(0.45, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: '#D98254',
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, poolSize);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = 'DesertDustParticles';

  const particles = Array.from({ length: poolSize }, () => ({
    active: false,
    age: 0,
    life: 0.9,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    scale0: 0.5,
    scale1: 2.2,
    rx: 0,
    ry: 0,
  }));

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let cursor = 0;
  let emitAccum = 0;

  // Hide all slots initially
  dummy.scale.set(0, 0, 0);
  dummy.updateMatrix();
  for (let i = 0; i < poolSize; i++) {
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, colorTmp.set('#DDA073'));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  function spawnPuff(x, y, z, vx, vy, vz, isAsphaltSmoke) {
    const p = particles[cursor];
    cursor = (cursor + 1) % poolSize;
    p.active = true;
    p.age = 0;
    p.life = 0.65 + Math.random() * 0.55;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.scale0 = isAsphaltSmoke ? 0.35 : 0.55;
    p.scale1 = isAsphaltSmoke ? 1.85 : 2.8;
    p.rx = Math.random() * Math.PI * 2;
    p.ry = Math.random() * Math.PI * 2;

    if (isAsphaltSmoke) {
      colorTmp.set('#E2DCD4');
    } else {
      colorTmp.set(Math.random() > 0.5 ? '#DC8552' : '#E9A36B');
    }
    mesh.setColorAt(cursor === 0 ? poolSize - 1 : cursor - 1, colorTmp);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function update(dt, state) {
    const prof = SURFACE_PROFILES[state.surface] || SURFACE_PROFILES.desert;
    const offRoadSpeed = state.surface !== 'asphalt' && state.speed > 4.5 ? (state.speed / 28) * prof.dustRate : 0;
    const driftBoost = state.isDrifting ? 1.65 : 0;
    const emitRate = (offRoadSpeed * 26 + driftBoost * 28);

    if (emitRate > 0.5) {
      emitAccum += emitRate * dt;
      const fwdX = -Math.sin(state.heading);
      const fwdZ = -Math.cos(state.heading);
      const rightX = Math.cos(state.heading);
      const rightZ = -Math.sin(state.heading);
      const isAsphaltSmoke = state.surface === 'asphalt';

      while (emitAccum >= 1) {
        emitAccum -= 1;
        const side = Math.random() > 0.5 ? 0.92 : -0.92;
        const px = state.x - fwdX * 1.45 + rightX * side + (Math.random() - 0.5) * 0.35;
        const pz = state.z - fwdZ * 1.45 + rightZ * side + (Math.random() - 0.5) * 0.35;
        const py = state.y + 0.28;
        spawnPuff(
          px,
          py,
          pz,
          -fwdX * (2 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.2,
          1.4 + Math.random() * 1.9,
          -fwdZ * (2 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.2,
          isAsphaltSmoke,
        );
      }
    } else {
      emitAccum = 0;
    }

    let anyDirty = false;
    for (let i = 0; i < poolSize; i++) {
      const p = particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const t = p.age / p.life;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.exp(-2.2 * dt);
      p.vz *= Math.exp(-2.2 * dt);
      p.vy *= Math.exp(-1.1 * dt);
      p.rx += dt * 1.2;
      p.ry += dt * 1.6;

      // Pixar puff silhouette: swells quickly then shrinks/fades smoothly at tail
      const lifeEnvelope = t < 0.2 ? t / 0.2 : 1 - Math.pow((t - 0.2) / 0.8, 1.5);
      const s = THREE.MathUtils.lerp(p.scale0, p.scale1, Math.sqrt(t)) * Math.max(0.01, lifeEnvelope);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    if (anyDirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
    scene.remove(mesh);
  }

  return { mesh, update, dispose };
}
