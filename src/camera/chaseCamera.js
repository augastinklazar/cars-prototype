import * as THREE from 'three';
import { getTerrainHeight } from '../world/terrainAndRoads.js';

export const CAMERA_MODES = [
  { id: 'chase', label: 'Chase' },
  { id: 'bumper', label: 'Low Bumper' },
  { id: 'hood', label: 'Hood' },
  { id: 'orbit', label: 'Scenic Orbit' },
];

/**
 * Pixar-style Spring-Damped Chase Camera Controller
 * - Pulls back gently with speed
 * - Subtly widens FOV during Nitro Boost
 * - Swings smoothly behind drifts
 * - Supports mouse-drag orbit when stationary (or in Scenic Orbit mode)
 * - Cycles Chase / Low Bumper / Hood / Scenic Orbit via C key
 */
export function createChaseCamera(camera, domElement, cameraConfig) {
  let modeIndex = 0;
  let orbitYawOffset = 0;
  let orbitPitchOffset = 0.22;
  let orbitRadius = 8.4;
  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let userHasOrbited = false;
  let shakeTrauma = 0;

  const currentPos = new THREE.Vector3();
  const currentLook = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  let initialized = false;
  let currentFov = cameraConfig.baseFov;
  let smoothYaw = 0;
  let orbitAutoAngle = 0.48;

  function onPointerDown(e) {
    if (e.button !== 0) return;
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }

  function onPointerMove(e) {
    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    orbitYawOffset -= dx * 0.0065;
    orbitPitchOffset = THREE.MathUtils.clamp(orbitPitchOffset + dy * 0.0045, 0.06, 0.78);
    userHasOrbited = true;
  }

  function onPointerUp() {
    isDragging = false;
  }

  function onWheel(e) {
    if (CAMERA_MODES[modeIndex].id === 'orbit' || userHasOrbited) {
      orbitRadius = THREE.MathUtils.clamp(orbitRadius + e.deltaY * 0.005, 4.8, 16.0);
    }
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: true });

  function cycleMode() {
    modeIndex = (modeIndex + 1) % CAMERA_MODES.length;
    if (CAMERA_MODES[modeIndex].id === 'orbit') {
      orbitAutoAngle = 2.45;
      orbitYawOffset = 0;
      orbitPitchOffset = 0.22;
      orbitRadius = 6.8;
      userHasOrbited = false;
    } else {
      orbitYawOffset = 0;
      userHasOrbited = false;
    }
    return CAMERA_MODES[modeIndex];
  }

  function getMode() {
    return CAMERA_MODES[modeIndex];
  }

  function addShake(amount) {
    shakeTrauma = Math.min(1, shakeTrauma + amount);
  }

  /**
   * Snap camera immediately into the iconic golden-hour postcard framing behind the car
   * looking straight down Route 66 Main Street toward Radiator Cap Peak & Cadillac Range.
   */
  function snapToPostcardFraming(state) {
    smoothYaw = state.heading;
    const fwdX = -Math.sin(state.heading);
    const fwdZ = -Math.cos(state.heading);

    // Slightly offset low hero three-quarter-rear angle so car glossy flank + Route 66 + Radiator Cap Peak all sing!
    const dist = cameraConfig.chaseDistance;
    const height = cameraConfig.chaseHeight;
    currentPos.set(
      state.x - fwdX * dist + 0.55,
      state.y + height,
      state.z - fwdZ * dist,
    );
    currentLook.set(
      state.x + fwdX * 26.0,
      state.y + 2.35,
      state.z + fwdZ * 26.0,
    );

    camera.position.copy(currentPos);
    camera.fov = cameraConfig.baseFov;
    camera.updateProjectionMatrix();
    camera.lookAt(currentLook);
    currentFov = cameraConfig.baseFov;
    initialized = true;
  }

  function update(dt, state, elapsedTime) {
    if (!initialized) {
      snapToPostcardFraming(state);
      return;
    }

    const mode = CAMERA_MODES[modeIndex].id;
    const speedT = Math.min(1, state.speed / 44);
    const isStationary = state.speed < 0.85;

    // Release manual stationary orbit smoothly back behind car once the player hits throttle
    if (!isStationary && mode !== 'orbit' && !isDragging) {
      orbitYawOffset = THREE.MathUtils.damp(orbitYawOffset, 0, 5.2, dt);
      if (Math.abs(orbitYawOffset) < 0.01) {
        orbitYawOffset = 0;
        userHasOrbited = false;
      }
    }

    // Smooth camera follow heading — blends car heading with velocity direction during drifts
    let targetYaw = state.heading;
    if (state.speed > 5.0 && mode === 'chase') {
      const velYaw = Math.atan2(-state.vx, -state.vz);
      // Shortest signed angular diff
      let diff = velYaw - state.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      targetYaw = state.heading + diff * cameraConfig.driftSwingFactor;
    }

    let yawDiff = targetYaw - smoothYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    smoothYaw += yawDiff * (1 - Math.exp(-6.5 * dt));

    const fwdX = -Math.sin(state.heading);
    const fwdZ = -Math.cos(state.heading);
    const camFwdX = -Math.sin(smoothYaw);
    const camFwdZ = -Math.cos(smoothYaw);

    let targetFov = cameraConfig.baseFov + speedT * 5.0 + (state.isBoosting ? cameraConfig.boostFovAdd : 0);

    if (mode === 'chase') {
      if ((isStationary && (isDragging || userHasOrbited))) {
        const ang = state.heading + orbitYawOffset;
        const rH = Math.cos(orbitPitchOffset) * orbitRadius;
        const rY = Math.sin(orbitPitchOffset) * orbitRadius + 0.85;
        desiredPos.set(
          state.x + Math.sin(ang) * rH,
          state.y + rY,
          state.z + Math.cos(ang) * rH,
        );
        desiredLook.set(state.x, state.y + 0.9, state.z);
      } else {
        const dist = cameraConfig.chaseDistance + speedT * cameraConfig.speedPullbackMax + (state.isBoosting ? 0.65 : 0);
        const height = cameraConfig.chaseHeight + speedT * 0.25;
        // Slight tasteful golden-hour framing bias when stationary on Main Street
        const idleSide = isStationary ? 0.55 : 0;
        desiredPos.set(
          state.x - camFwdX * dist + idleSide,
          state.y + height,
          state.z - camFwdZ * dist,
        );
        const lookDist = isStationary ? 26.0 : cameraConfig.chaseLookAhead + speedT * 7.5;
        const lookH = isStationary ? 2.35 : 1.38;
        desiredLook.set(
          state.x + camFwdX * lookDist,
          state.y + lookH,
          state.z + camFwdZ * lookDist,
        );
      }
    } else if (mode === 'bumper') {
      // Dramatic Pixar low-bumper cinema angle skimming just above the cracked Route 66 asphalt!
      desiredPos.set(
        state.x + fwdX * 2.25,
        state.y + 0.66,
        state.z + fwdZ * 2.25,
      );
      desiredLook.set(
        state.x + fwdX * 24.0,
        state.y + 0.95,
        state.z + fwdZ * 24.0,
      );
      targetFov += 6;
    } else if (mode === 'hood') {
      // Looking out over the glossy cherry-red hood down Route 66
      desiredPos.set(
        state.x - fwdX * 0.15,
        state.y + 1.48,
        state.z - fwdZ * 0.15,
      );
      desiredLook.set(
        state.x + fwdX * 28.0,
        state.y + 1.18,
        state.z + fwdZ * 28.0,
      );
      targetFov += 3;
    } else {
      // Scenic Orbit Showcase (admire the Pixar eyes, clearcoat reflections & Ornament Valley panorama!)
      if (!isDragging) {
        orbitAutoAngle += dt * 0.26;
      }
      const totalYaw = state.heading + orbitAutoAngle + orbitYawOffset;
      const rH = Math.cos(orbitPitchOffset) * orbitRadius;
      const rY = Math.sin(orbitPitchOffset) * orbitRadius + 0.85;
      desiredPos.set(
        state.x + Math.sin(totalYaw) * rH,
        state.y + rY,
        state.z + Math.cos(totalYaw) * rH,
      );
      desiredLook.set(state.x, state.y + 0.92, state.z);
    }

    // Terrain clearance clamp so camera never dips underground on banked dirt oval or ridges
    const minGroundY = getTerrainHeight(desiredPos.x, desiredPos.z) + (mode === 'bumper' ? 0.45 : 0.95);
    if (desiredPos.y < minGroundY) {
      desiredPos.y = minGroundY;
    }

    // Crisp exponential damping (stiffer for bumper/hood so they stay locked to the car)
    const posLambda = mode === 'bumper' || mode === 'hood' ? 28.0 : cameraConfig.positionStiffness;
    const lookLambda = mode === 'bumper' || mode === 'hood' ? 30.0 : cameraConfig.lookStiffness;
    const posAlpha = 1 - Math.exp(-posLambda * dt);
    const lookAlpha = 1 - Math.exp(-lookLambda * dt);

    currentPos.lerp(desiredPos, posAlpha);
    currentLook.lerp(desiredLook, lookAlpha);

    // Subtle decaying impact trauma shake + high-speed nitro vibration
    shakeTrauma = Math.max(0, shakeTrauma - dt * 2.2);
    const shakeMag = shakeTrauma * shakeTrauma * 0.42 + (state.isBoosting ? 0.025 : 0);
    const sx = shakeMag > 0.001 ? Math.sin(elapsedTime * 53) * shakeMag : 0;
    const sy = shakeMag > 0.001 ? Math.cos(elapsedTime * 47) * shakeMag * 0.7 : 0;

    camera.position.set(currentPos.x + sx, currentPos.y + sy, currentPos.z);
    camera.lookAt(currentLook);

    // Smooth dynamic FOV update
    const nextFov = THREE.MathUtils.damp(currentFov, targetFov, 5.5, dt);
    if (Math.abs(nextFov - currentFov) > 0.02) {
      currentFov = nextFov;
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }
  }

  function dispose() {
    domElement.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('blur', onPointerUp);
    domElement.removeEventListener('wheel', onWheel);
  }

  return {
    cycleMode,
    getMode,
    addShake,
    snapToPostcardFraming,
    update,
    dispose,
  };
}
