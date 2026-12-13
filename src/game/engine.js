import * as THREE from 'three';
import {
  createAsphaltTextures,
  createDesertSoilTextures,
  createDirtTrackTextures,
  createSandstoneTextures,
  createMetallicFlakeTextures,
  createRacingDecalTexture,
  createContactShadowTexture,
  createWeatheredWoodTexture,
  createTireSidewallTexture,
} from '../graphics/textures.js';
import { createLightingAndSky } from '../graphics/lightingAndSky.js';
import { createTerrainAndRoads, getTerrainNormal } from '../world/terrainAndRoads.js';
import { createRadiatorSprings } from '../world/radiatorSprings.js';
import { createHeroCar } from '../vehicle/heroCar.js';
import {
  createVehicleState,
  resetVehicleState,
  stepVehiclePhysics,
  createDustParticleSystem,
} from '../vehicle/physics.js';
import { createChaseCamera } from '../camera/chaseCamera.js';
import { createEngineAudio } from '../audio/engineAudio.js';
import {
  createGameplayState,
  applyCourseStart,
  getNextCourseId,
  stepGameplayLoop,
  getGameplayTelemetry,
  createCheckpointVisuals,
} from './gameplayLoop.js';

function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/**
 * Main Three.js Open-World Driving Engine
 * Mounts inside an isolated React ref container so UI updates never tear down WebGL.
 */
export function createDrivingEngine(containerEl, initialConfig, callbacks) {
  const isSoftwareGl = detectSoftwareWebGL();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(containerEl.clientWidth || window.innerWidth, containerEl.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('data-testid', 'game-canvas');
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const aspect = (containerEl.clientWidth || window.innerWidth) / Math.max(1, containerEl.clientHeight || window.innerHeight);
  const camera = new THREE.PerspectiveCamera(initialConfig.camera.baseFov, aspect, 0.25, 1900);

  // 1. Procedural PBR Textures (Zero external assets)
  const maxAniso = isSoftwareGl ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = {
    asphalt: createAsphaltTextures(maxAniso),
    desert: createDesertSoilTextures(maxAniso),
    dirtTrack: createDirtTrackTextures(maxAniso),
    sandstone: createSandstoneTextures(maxAniso),
    metallicFlake: createMetallicFlakeTextures(maxAniso),
    racingDecal: createRacingDecalTexture(maxAniso),
    contactShadow: createContactShadowTexture(),
    wood: createWeatheredWoodTexture(maxAniso),
    tireSidewall: createTireSidewallTexture(maxAniso),
  };

  // 2. Golden-Hour Sky Dome, Procedural PMREM Reflections & Sun Shadows
  const lightingSky = createLightingAndSky(scene, renderer, initialConfig, { isSoftwareGl });

  // 3. 1400m x 1400m Ornament Valley Terrain, Route 66, Banked Oval, Mesas & Instanced Props
  const world = createTerrainAndRoads(scene, textures);

  // 3B. Radiator Springs Town Landmarks (Flo's V8 Cafe + modular expansion slot)
  const radiatorSprings = createRadiatorSprings(scene, textures);

  // 4. Sculpted Pixar Hero Stock Race Car + Dust Particle Pool
  const heroCar = createHeroCar(scene, textures, initialConfig.carPaint, maxAniso);
  const dustParticles = createDustParticleSystem(scene, 140);

  // 5. Vehicle Physics State & Postcard Spawn
  const vehicleState = createVehicleState();
  const _terrainNormal = new THREE.Vector3(0, 1, 0);
  heroCar.updateVisuals(0.016, vehicleState, _terrainNormal, 0);

  // 6. Pixar Spring-Damped Chase Camera (immediately snapped to golden-hour Route 66 postcard view!)
  const chaseCamera = createChaseCamera(camera, renderer.domElement, initialConfig.camera);
  chaseCamera.snapToPostcardFraming(vehicleState);

  // 7. Procedural Web Audio V8 Engine Synth
  const engineAudio = createEngineAudio();

  // 8. Phase 6A Time-Trial Checkpoints, Lap Timer & Drift Combo System
  const gameplayState = createGameplayState();
  const checkpointVisuals = createCheckpointVisuals(scene);

  // Pre-warm shaders once on hardware GPU
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // ---- Input State & Focus Hygiene ----
  const heldKeys = new Set();
  let isPlaying = false;
  let isPaused = false;
  let hitstopTimer = 0;
  let disposed = false;

  function clearInputs() {
    heldKeys.clear();
  }

  function onKeyDown(e) {
    const code = e.code;
    // Ignore typing inside inputs if any
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      return;
    }

    // Unlock audio cleanly on any driving keypress
    engineAudio.unlock();

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    // Driving input while on Title screen seamlessly starts driving!
    if (!isPlaying && !isPaused && (code === 'KeyW' || code === 'ArrowUp')) {
      callbacks.onAutoDriveStart?.();
    }

    if (!e.repeat) {
      if (code === 'KeyC' && isPlaying && !isPaused) {
        const nextMode = chaseCamera.cycleMode();
        callbacks.onCameraChange?.(nextMode.label);
      } else if (code === 'KeyR' && isPlaying && !isPaused) {
        resetCar();
      } else if (code === 'KeyT' && isPlaying && !isPaused) {
        cycleCourse();
      } else if (code === 'KeyM') {
        toggleMute();
      }
    }

    heldKeys.add(code);
  }

  function onKeyUp(e) {
    heldKeys.delete(e.code);
  }

  function onWindowBlur() {
    clearInputs();
  }

  function onVisibilityChange() {
    if (document.hidden) clearInputs();
  }

  function onResize() {
    const w = containerEl.clientWidth || window.innerWidth;
    const h = containerEl.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onResize);

  // ---- Control API ----
  function setMode(mode) {
    isPlaying = mode === 'playing';
    isPaused = mode === 'paused';
    engineAudio.setPaused(!isPlaying || isPaused);
    if (isPlaying) {
      engineAudio.unlock();
    } else {
      clearInputs();
    }
  }

  function emitImmediateTelemetry() {
    callbacks.onTelemetry?.({
      fps: smoothFps,
      drawCalls: renderer.info.render.calls,
      speedKmh: vehicleState.speedKmh,
      surface: vehicleState.surface,
      surfaceLabel: vehicleState.surfaceLabel,
      isDrifting: vehicleState.isDrifting,
      isBoosting: vehicleState.isBoosting,
      nitroCharge: vehicleState.nitroCharge,
      ...getGameplayTelemetry(gameplayState),
    });
  }

  function startCourse(courseId) {
    engineAudio.unlock();
    const course = applyCourseStart(gameplayState, courseId, vehicleState);
    if (course.startPose) {
      getTerrainNormal(vehicleState.x, vehicleState.z, _terrainNormal);
      heroCar.updateVisuals(0.016, vehicleState, _terrainNormal, elapsed);
      chaseCamera.snapToPostcardFraming(vehicleState);
    }
    checkpointVisuals.update(gameplayState, elapsed);
    emitImmediateTelemetry();
    return course.id;
  }

  function cycleCourse() {
    return startCourse(getNextCourseId(gameplayState.courseId));
  }

  function resetCar() {
    if (gameplayState.courseId !== 'free_roam') {
      startCourse(gameplayState.courseId);
      return;
    }
    resetVehicleState(vehicleState);
    getTerrainNormal(vehicleState.x, vehicleState.z, _terrainNormal);
    heroCar.updateVisuals(0.016, vehicleState, _terrainNormal, 0);
    chaseCamera.snapToPostcardFraming(vehicleState);
  }

  function cycleCamera() {
    const m = chaseCamera.cycleMode();
    callbacks.onCameraChange?.(m.label);
    return m.label;
  }

  function toggleMute() {
    engineAudio.unlock();
    const nextMuted = !engineAudio.getMuted();
    engineAudio.setMuted(nextMuted);
    callbacks.onMuteChange?.(nextMuted);
    return nextMuted;
  }

  function applyVisualConfig(nextConfig) {
    lightingSky.applyConfig(nextConfig);
    heroCar.applyPaintConfig(nextConfig.carPaint);
  }

  // ---- Render Loop with Software-WebGL afterDraw() Pacing ----
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let smoothFps = 60;
  let lastHudEmit = 0;

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  const inputScratch = { throttle: 0, steer: 0, handbrake: false, boost: false };

  function tick() {
    if (disposed) return;

    const now = performance.now();
    const rawDt = (now - lastTime) * 0.001;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // FPS tracking
    fpsAccum += rawDt;
    fpsFrames += 1;
    if (fpsAccum >= 0.4) {
      smoothFps = Math.min(120, Math.round(fpsFrames / fpsAccum));
      fpsAccum = 0;
      fpsFrames = 0;
    }

    if (!isPaused) {
      elapsed += dt;

      if (isPlaying) {
        if (hitstopTimer > 0) {
          hitstopTimer = Math.max(0, hitstopTimer - dt);
        } else {
          const forward = heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0;
          const reverse = heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0;
          const left = heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0;
          const right = heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0;
          inputScratch.throttle = forward - reverse;
          inputScratch.steer = left - right;
          inputScratch.handbrake = heldKeys.has('Space');
          inputScratch.boost = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight');

          stepVehiclePhysics(vehicleState, inputScratch, dt);

          if (vehicleState.collisionImpact > 0.25) {
            chaseCamera.addShake(vehicleState.collisionImpact * 0.85);
            engineAudio.playCollisionThud(vehicleState.collisionImpact);
            if (vehicleState.collisionImpact > 0.55) {
              hitstopTimer = 0.045;
            }
          }

          const gpEvents = stepGameplayLoop(gameplayState, vehicleState, dt);
          if (gpEvents.lapCompleted || gpEvents.raceFinished) {
            engineAudio.playLapCompleteFanfare();
          } else if (gpEvents.checkpointHit) {
            engineAudio.playCheckpointChime();
          }
          if (gpEvents.driftBanked > 0) {
            engineAudio.playDriftBankChime();
          }
        }
      }

      getTerrainNormal(vehicleState.x, vehicleState.z, _terrainNormal);
      heroCar.updateVisuals(dt, vehicleState, _terrainNormal, elapsed);
      dustParticles.update(dt, vehicleState);
      checkpointVisuals.update(gameplayState, elapsed);
      chaseCamera.update(dt, vehicleState, elapsed);
      lightingSky.update(elapsed, vehicleState.x, vehicleState.y, vehicleState.z, camera.position);
      engineAudio.update(vehicleState, isPlaying && !isPaused);
    }

    renderer.render(scene, camera);

    // Throttled HUD telemetry push (<= 10 Hz so React never churns at 60Hz)
    if (now - lastHudEmit > 110) {
      lastHudEmit = now;
      emitImmediateTelemetry();
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  // Kick off the loop cleanly
  tick();

  function dispose() {
    disposed = true;
    window.cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onResize);

    chaseCamera.dispose();
    engineAudio.dispose();
    checkpointVisuals.dispose();
    dustParticles.dispose();
    heroCar.dispose();
    radiatorSprings.dispose();
    world.dispose();
    lightingSky.dispose();

    // Dispose procedural textures
    Object.values(textures).forEach((entry) => {
      if (entry && typeof entry.dispose === 'function') entry.dispose();
      else if (entry && typeof entry === 'object') {
        Object.values(entry).forEach((t) => t?.dispose?.());
      }
    });

    renderer.dispose();
    if (renderer.domElement.parentNode === containerEl) {
      containerEl.removeChild(renderer.domElement);
    }
  }

  return {
    setMode,
    resetCar,
    startCourse,
    cycleCourse,
    cycleCamera,
    toggleMute,
    applyVisualConfig,
    dispose,
  };
}
