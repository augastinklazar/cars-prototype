import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadowColor;
  uniform float uCloudDensity;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = clamp(dir.y, -0.25, 1.0);
    float up = clamp(y, 0.0, 1.0);

    // Rich Pixar golden-hour sky gradient: warm peach-gold horizon -> soft lavender-rose -> cool desert twilight blue zenith
    float lowBand = pow(1.0 - up, 3.6);
    float midBand = smoothstep(0.02, 0.28, up);
    float topBand = smoothstep(0.18, 0.62, up);

    vec3 sky = mix(uHorizonColor, uMidSkyColor, midBand);
    sky = mix(sky, uZenithColor, topBand);

    // Warm sun-side atmospheric scattering & Mie golden halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float horizonBoost = pow(1.0 - up, 2.4);
    vec3 mieHalo = uSunGlowColor * (pow(sunDot, 5.0) * 0.36 + pow(sunDot, 28.0) * 0.55) * (0.45 + 0.55 * horizonBoost);
    sky += mieHalo;

    // Crisp luminous golden sun disc
    float sunDisc = smoothstep(0.9982, 0.9994, sunDot);
    sky += uSunGlowColor * sunDisc * 2.4;

    // Stylized Pixar desert wispy lenticular & cirrus clouds above the horizon
    if (dir.y > 0.04) {
      vec2 cloudUv = dir.xz / (dir.y + 0.26);
      // Elongated Southwest desert wind streaks
      vec2 stretched = vec2(cloudUv.x * 0.38 + uTime * 0.003, cloudUv.y * 0.85);
      float n1 = fbm(stretched * 1.35);
      float n2 = fbm(stretched * 2.8 + vec2(4.2, -2.7));
      float cloudMask = smoothstep(0.56 - uCloudDensity * 0.25, 0.78, n1 * 0.70 + n2 * 0.30);

      // Fade clouds gently near horizon and overhead zenith for clean postcard framing
      float horizonFade = smoothstep(0.04, 0.15, dir.y) * smoothstep(0.88, 0.34, dir.y);
      cloudMask *= horizonFade * 0.82;

      // Sunlit golden underside vs warm dusty lavender shadow side
      float sunLit = smoothstep(0.15, 0.9, sunDot * 0.55 + (1.0 - n2) * 0.55);
      vec3 cColor = mix(uCloudShadowColor, uCloudColor, sunLit);
      cColor += uSunGlowColor * pow(sunDot, 5.0) * 0.42;
      sky = mix(sky, cColor, cloudMask);
    }

    // Subtle warm terracotta desert ground bounce below horizon (crucial for PMREM car paint reflections!)
    if (dir.y < 0.0) {
      vec3 groundBounce = vec3(0.56, 0.26, 0.15);
      float gMix = smoothstep(0.0, -0.22, dir.y);
      sky = mix(uHorizonColor * 0.92, groundBounce, gMix);
    } else {
      // Soft hazy peach belt right along the horizon so terrain fog merges invisibly
      sky = mix(sky, uHorizonColor * 1.02, lowBand * 0.35);
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export function computeSunDirection(elevationDeg, azimuthDeg, outVec = new THREE.Vector3()) {
  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const theta = THREE.MathUtils.degToRad(azimuthDeg);
  // Azimuth 0 = -Z (north toward Radiator Cap Peak), 90 = +X (east), 180 = +Z (south), 270 = -X (west)
  const sinPhi = Math.sin(phi);
  outVec.set(
    sinPhi * Math.sin(theta),
    Math.cos(phi),
    -sinPhi * Math.cos(theta),
  ).normalize();
  return outVec;
}

/**
 * Sets up the golden-hour sky dome, procedural PMREM environment reflections,
 * warm directional sun with moving texel-snapped shadow frustum, hemisphere fill, and dust fog.
 */
export function createLightingAndSky(scene, renderer, config, { isSoftwareGl = false } = {}) {
  // Configure tone mapping & output space
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = config.lighting.exposure;

  const sunDir = computeSunDirection(config.lighting.sunElevation, config.lighting.sunAzimuth);

  // 1. Sky Dome Shader
  const skyUniforms = {
    uSunDir: { value: sunDir.clone() },
    uZenithColor: { value: new THREE.Color(config.sky.zenithColor) },
    uMidSkyColor: { value: new THREE.Color(config.sky.midSkyColor) },
    uHorizonColor: { value: new THREE.Color(config.sky.horizonColor) },
    uSunGlowColor: { value: new THREE.Color(config.sky.sunGlowColor) },
    uCloudColor: { value: new THREE.Color(config.sky.cloudColor) },
    uCloudShadowColor: { value: new THREE.Color(config.sky.cloudShadowColor) },
    uCloudDensity: { value: config.sky.cloudDensity },
    uTime: { value: 0 },
  };

  const skyGeo = new THREE.SphereGeometry(1250, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // 2. Exponential Golden Dust Fog matched to horizon hue
  const fog = new THREE.FogExp2(config.fog.color, config.fog.density);
  scene.fog = fog;
  scene.background = new THREE.Color(config.fog.color);

  // 3. Hemisphere Sky/Ground Fill Light (cool lavender sky vs warm terracotta ground bounce)
  const hemiLight = new THREE.HemisphereLight(
    config.lighting.hemiSkyColor,
    config.lighting.hemiGroundColor,
    config.lighting.hemiIntensity,
  );
  hemiLight.position.set(0, 120, 0);
  scene.add(hemiLight);

  // 4. Primary Directional Sun Light with tight moving shadow frustum
  const sunLight = new THREE.DirectionalLight(config.lighting.sunColor, config.lighting.sunIntensity);
  sunLight.position.copy(sunDir).multiplyScalar(160);
  sunLight.castShadow = !isSoftwareGl;
  const shadowSize = isSoftwareGl ? 512 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  const d = config.lighting.shadowFrustumHalfSize;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 340;
  sunLight.shadow.bias = config.lighting.shadowBias;
  sunLight.shadow.normalBias = config.lighting.shadowNormalBias;
  sunLight.shadow.radius = 2.5;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 5. Procedural PMREM Environment Map rendered directly from our Golden-Hour Sky Dome
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileCubemapShader();

  const envScene = new THREE.Scene();
  const envDomeGeo = new THREE.SphereGeometry(50, 24, 16);
  const envDomeMat = skyMat.clone();
  envDomeMat.uniforms = {
    uSunDir: { value: sunDir.clone() },
    uZenithColor: { value: new THREE.Color(config.sky.zenithColor) },
    uMidSkyColor: { value: new THREE.Color(config.sky.midSkyColor) },
    uHorizonColor: { value: new THREE.Color(config.sky.horizonColor) },
    uSunGlowColor: { value: new THREE.Color(config.sky.sunGlowColor) },
    uCloudColor: { value: new THREE.Color(config.sky.cloudColor) },
    uCloudShadowColor: { value: new THREE.Color(config.sky.cloudShadowColor) },
    uCloudDensity: { value: config.sky.cloudDensity },
    uTime: { value: 0 },
  };
  const envDomeMesh = new THREE.Mesh(envDomeGeo, envDomeMat);
  envScene.add(envDomeMesh);

  let currentEnvRT = null;
  function rebuildEnvironmentMap() {
    envDomeMat.uniforms.uSunDir.value.copy(sunDir);
    const nextRT = pmremGenerator.fromScene(envScene, 0.02);
    scene.environment = nextRT.texture;
    if (currentEnvRT) {
      currentEnvRT.dispose();
    }
    currentEnvRT = nextRT;
  }
  rebuildEnvironmentMap();

  // Scratch vectors to avoid per-frame GC allocations
  const _targetPos = new THREE.Vector3();
  const _lightPos = new THREE.Vector3();
  let envRebuildTimer = null;

  function applyConfig(nextConfig, { immediateEnv = false } = {}) {
    computeSunDirection(nextConfig.lighting.sunElevation, nextConfig.lighting.sunAzimuth, sunDir);
    skyUniforms.uSunDir.value.copy(sunDir);

    // Subtle elevation-based golden-hour warmth shift
    const elevT = THREE.MathUtils.clamp((nextConfig.lighting.sunElevation - 4) / 35, 0, 1);
    const lowSunColor = new THREE.Color('#FF9347');
    const highSunColor = new THREE.Color('#FFF0D4');
    sunLight.color.copy(lowSunColor).lerp(highSunColor, elevT);
    sunLight.intensity = THREE.MathUtils.lerp(2.7, 3.6, Math.min(1, elevT * 1.6));

    const lowHorizon = new THREE.Color('#F79B59');
    const highHorizon = new THREE.Color('#F3C492');
    skyUniforms.uHorizonColor.value.copy(lowHorizon).lerp(highHorizon, elevT);
    envDomeMat.uniforms.uHorizonColor.value.copy(skyUniforms.uHorizonColor.value);

    const fogColor = new THREE.Color('#E38E5A').lerp(new THREE.Color('#E8BD96'), elevT);
    fog.color.copy(fogColor);
    scene.background.copy(fogColor);
    fog.density = nextConfig.fog.density;

    renderer.toneMappingExposure = nextConfig.lighting.exposure;

    if (immediateEnv) {
      rebuildEnvironmentMap();
    } else {
      if (envRebuildTimer) window.clearTimeout(envRebuildTimer);
      envRebuildTimer = window.setTimeout(() => {
        rebuildEnvironmentMap();
        envRebuildTimer = null;
      }, 120);
    }
  }

  /**
   * Snap directional shadow frustum cleanly around the player car each frame
   * and drift sky dome with camera so horizon never approaches.
   */
  function update(elapsedTime, focusX, focusY, focusZ, cameraPos) {
    skyUniforms.uTime.value = elapsedTime;
    skyMesh.position.set(cameraPos.x, 0, cameraPos.z);

    // Texel-quantized snap on XZ to prevent shadow edge swimming while driving
    const texelWorld = (config.lighting.shadowFrustumHalfSize * 2) / shadowSize;
    const snapX = Math.round(focusX / texelWorld) * texelWorld;
    const snapZ = Math.round(focusZ / texelWorld) * texelWorld;

    _targetPos.set(snapX, focusY, snapZ);
    sunLight.target.position.copy(_targetPos);
    _lightPos.copy(sunDir).multiplyScalar(160).add(_targetPos);
    sunLight.position.copy(_lightPos);
  }

  function dispose() {
    if (envRebuildTimer) window.clearTimeout(envRebuildTimer);
    if (currentEnvRT) currentEnvRT.dispose();
    pmremGenerator.dispose();
    skyGeo.dispose();
    skyMat.dispose();
    envDomeGeo.dispose();
    envDomeMat.dispose();
  }

  return {
    sunLight,
    hemiLight,
    fog,
    skyMesh,
    sunDir,
    applyConfig,
    update,
    dispose,
  };
}
