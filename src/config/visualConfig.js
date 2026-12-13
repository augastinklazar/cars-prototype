/**
 * Central JSON-exportable Art Direction & Rendering Configuration
 * Pixar "Cars 1" (2006) Golden-Hour Southwest Route 66 Look-Dev Defaults
 */

export const DEFAULT_VISUAL_CONFIG = {
  lighting: {
    // Low golden-hour sun positioned slightly west-northwest so it rakes across
    // Radiator Cap Peak & Cadillac Range fins, painting them warm coral-orange
    sunElevation: 12.5, // degrees (2..65)
    sunAzimuth: 222, // degrees (0 = -Z north, 90 = +X east, 180 = +Z south, 270 = -X west)
    sunColor: '#FFB66B',
    sunIntensity: 3.3,
    hemiSkyColor: '#7E8EC9',
    hemiGroundColor: '#C4623C',
    hemiIntensity: 1.05,
    exposure: 1.12,
    shadowFrustumHalfSize: 52,
    shadowBias: -0.0004,
    shadowNormalBias: 0.035,
  },
  sky: {
    zenithColor: '#2E4C88',
    midSkyColor: '#7B74A6',
    horizonColor: '#F9AD6B',
    sunGlowColor: '#FFE8A8',
    cloudColor: '#FFE0B2',
    cloudShadowColor: '#A86E8C',
    cloudDensity: 0.62,
  },
  fog: {
    color: '#E69B6A',
    density: 0.00095,
  },
  carPaint: {
    color: '#D91E18',
    metalness: 0.55,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  },
  camera: {
    baseFov: 52,
    boostFovAdd: 11,
    chaseDistance: 7.4,
    chaseHeight: 2.55,
    chaseLookAhead: 5.5,
    speedPullbackMax: 1.85,
    driftSwingFactor: 0.52,
    positionStiffness: 7.5,
    lookStiffness: 10.5,
  },
};

export function cloneVisualConfig(source = DEFAULT_VISUAL_CONFIG) {
  return JSON.parse(JSON.stringify(source));
}

export function exportVisualConfigJSON(config) {
  return JSON.stringify(config, null, 2);
}
