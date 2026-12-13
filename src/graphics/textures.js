import * as THREE from 'three';

/**
 * Deterministic PRNG so procedural textures look identical across loads.
 */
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

function hash2D(ix, iy, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoiseTileable(x, y, periodX, periodY, seed) {
  const gx = ((x % periodX) + periodX) % periodX;
  const gy = ((y % periodY) + periodY) % periodY;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;
  const fx = gx - x0;
  const fy = gy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmTileable(u, v, baseFreq, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoiseTileable(u * freq, v * freq, freq, freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Convert a heightfield array (Float32Array of size*size in 0..1) into a tangent-space normal map CanvasTexture.
 */
function buildNormalTextureFromHeight(heightData, size, strength = 2.5, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const out = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
      const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function configureTexture(tex, { isColor = false, repeatX = 1, repeatY = 1, anisotropy = 8 } = {}) {
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. Weathered Cracked Route 66 Asphalt PBR Set (Albedo + Normal + Roughness)
 * U goes across road width (0..1), V tiles along road length.
 */
export function createAsphaltTextures(maxAnisotropy = 8) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const height = new Float32Array(size * size);
  const colorImg = ctx.createImageData(size, size);
  const roughImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const aggregate = fbmTileable(u, v, 32, 3, 101);
      const patch = fbmTileable(u, v, 6, 3, 211);
      const fine = hash2D(x, y, 307) * 0.14;

      // Subtle warm desert dust blown onto the road edges
      const edgeDist = Math.min(u, 1 - u);
      const dustBlend = Math.max(0, 1 - edgeDist / 0.12);
      const dustNoise = fbmTileable(u, v, 10, 2, 419);
      const dustAmount = dustBlend * dustBlend * (0.55 + 0.45 * dustNoise);

      // Base sun-bleached warm charcoal asphalt
      let r = 64 + patch * 24 + aggregate * 22 + fine * 18;
      let g = 60 + patch * 21 + aggregate * 20 + fine * 16;
      let b = 57 + patch * 19 + aggregate * 18 + fine * 14;

      // Subtle darker tire-track wear lanes around u=0.30 and u=0.70
      const laneL = Math.exp(-Math.pow((u - 0.29) / 0.085, 2));
      const laneR = Math.exp(-Math.pow((u - 0.71) / 0.085, 2));
      const wear = Math.max(laneL, laneR);
      r -= wear * 10;
      g -= wear * 10;
      b -= wear * 9;

      // Blend terracotta shoulder dust on outer edges
      r = r * (1 - dustAmount) + 186 * dustAmount;
      g = g * (1 - dustAmount) + 106 * dustAmount;
      b = b * (1 - dustAmount) + 69 * dustAmount;

      const idx = (y * size + x) * 4;
      colorImg.data[idx] = Math.min(255, Math.max(0, r));
      colorImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colorImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colorImg.data[idx + 3] = 255;

      // Roughness: tire lanes slightly smoother (0.72), outer dusty edges rougher (0.94)
      const roughVal = Math.min(
        255,
        Math.max(150, Math.round((0.83 - wear * 0.11 + dustAmount * 0.12 + (aggregate - 0.5) * 0.14) * 255)),
      );
      roughImg.data[idx] = roughVal;
      roughImg.data[idx + 1] = roughVal;
      roughImg.data[idx + 2] = roughVal;
      roughImg.data[idx + 3] = 255;

      height[y * size + x] = aggregate * 0.55 + fine * 0.35 + patch * 0.1;
    }
  }

  ctx.putImageData(colorImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  // Paint weathered tar cracks across the asphalt
  const rng = mulberry32(66066);
  ctx.lineCap = 'round';
  for (let c = 0; c < 18; c++) {
    let cx = rng() * size;
    let cy = rng() * size;
    const steps = 10 + Math.floor(rng() * 14);
    const angleBase = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    rCtx.beginPath();
    rCtx.moveTo(cx, cy);
    for (let s = 0; s < steps; s++) {
      const ang = angleBase + (rng() - 0.5) * 1.1;
      const len = 8 + rng() * 16;
      cx += Math.cos(ang) * len;
      cy += Math.sin(ang) * len;
      ctx.lineTo(cx, cy);
      rCtx.lineTo(cx, cy);
      // Carve crack into heightmap for normal bump
      const hx = ((Math.round(cx) % size) + size) % size;
      const hy = ((Math.round(cy) % size) + size) % size;
      height[hy * size + hx] *= 0.25;
    }
    ctx.strokeStyle = 'rgba(22, 19, 18, 0.72)';
    ctx.lineWidth = 1.4 + rng() * 1.4;
    ctx.stroke();

    // Tar seal is slightly glossier than aggregate
    rCtx.strokeStyle = 'rgba(130, 130, 130, 0.7)';
    rCtx.lineWidth = 2.0;
    rCtx.stroke();
  }

  // Faded Route 66 double yellow center lines (sun-baked amber-yellow with chips)
  const drawWeatheredStripe = (centerX, width, color, alpha) => {
    ctx.save();
    for (let y = 0; y < size; y += 4) {
      const fade = 0.58 + 0.42 * fbmTileable(centerX / size, y / size, 8, 2, 777);
      if (fade < 0.65) continue;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * fade;
      const jitter = (rng() - 0.5) * 1.2;
      ctx.fillRect(centerX - width * 0.5 + jitter, y, width, 4.5);
    }
    ctx.restore();
  };

  drawWeatheredStripe(size * 0.483, 6.5, '#EAB63E', 0.86);
  drawWeatheredStripe(size * 0.517, 6.5, '#EAB63E', 0.86);

  // Subtle faded white shoulder edge lines
  drawWeatheredStripe(size * 0.085, 5.5, '#E8DFCF', 0.68);
  drawWeatheredStripe(size * 0.915, 5.5, '#E8DFCF', 0.68);

  const map = configureTexture(new THREE.CanvasTexture(colorCanvas), {
    isColor: true,
    anisotropy: maxAnisotropy,
  });
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), {
    isColor: false,
    anisotropy: maxAnisotropy,
  });
  const normalMap = configureTexture(buildNormalTextureFromHeight(height, size, 3.2), {
    isColor: false,
    anisotropy: maxAnisotropy,
  });

  return { map, normalMap, roughnessMap };
}

/**
 * 2. Red-Ochre Southwest Desert Soil PBR Set (Albedo + Normal + Roughness)
 */
export function createDesertSoilTextures(maxAnisotropy = 8) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const height = new Float32Array(size * size);
  const colorImg = ctx.createImageData(size, size);
  const roughImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmTileable(u, v, 5, 4, 512);
      const grain = fbmTileable(u, v, 24, 3, 619);
      const ripple = Math.sin((u * 14 + macro * 2.4) * Math.PI * 2) * 0.5 + 0.5;
      const pebble = hash2D(x, y, 709) > 0.985 ? 1 : 0;

      // Rich Pixar Radiator Springs terracotta / burnt-sienna / warm sand ochre
      let r = 182 + (macro - 0.5) * 48 + (grain - 0.5) * 24 + ripple * 12;
      let g = 97 + (macro - 0.5) * 34 + (grain - 0.5) * 18 + ripple * 8;
      let b = 58 + (macro - 0.5) * 20 + (grain - 0.5) * 12 + ripple * 4;

      if (pebble) {
        r -= 24;
        g -= 18;
        b -= 12;
      }

      const idx = (y * size + x) * 4;
      colorImg.data[idx] = Math.min(255, Math.max(0, r));
      colorImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colorImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colorImg.data[idx + 3] = 255;

      const rough = Math.min(255, Math.max(195, Math.round((0.88 + (grain - 0.5) * 0.14) * 255)));
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;

      height[y * size + x] = macro * 0.35 + ripple * 0.25 + grain * 0.3 + pebble * 0.22;
    }
  }

  ctx.putImageData(colorImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(colorCanvas), {
    isColor: true,
    repeatX: 46,
    repeatY: 46,
    anisotropy: maxAnisotropy,
  });
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), {
    isColor: false,
    repeatX: 46,
    repeatY: 46,
    anisotropy: maxAnisotropy,
  });
  const normalMap = configureTexture(buildNormalTextureFromHeight(height, size, 2.8, 46, 46), {
    isColor: false,
    repeatX: 46,
    repeatY: 46,
    anisotropy: maxAnisotropy,
  });

  return { map, normalMap, roughnessMap };
}

/**
 * 3. Banked Red-Dirt Oval Track Texture (Compacted racing groove + wheel ruts + dusty berm)
 */
export function createDirtTrackTextures(maxAnisotropy = 8) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const height = new Float32Array(size * size);
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = fbmTileable(u, v, 18, 3, 911);
      const streak = fbmTileable(u * 4, v * 0.5, 8, 2, 991);
      const ruts = Math.sin(u * Math.PI * 16 + streak * 1.4) * 0.5 + 0.5;
      // Center racing groove is darker compacted red clay; edges are brighter loose dust
      const groove = Math.exp(-Math.pow((u - 0.5) / 0.3, 2));

      const r = 178 - groove * 24 + (grain - 0.5) * 26 + ruts * 10;
      const g = 88 - groove * 16 + (grain - 0.5) * 18 + ruts * 6;
      const b = 49 - groove * 10 + (grain - 0.5) * 12 + ruts * 4;

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.max(0, r));
      img.data[idx + 1] = Math.min(255, Math.max(0, g));
      img.data[idx + 2] = Math.min(255, Math.max(0, b));
      img.data[idx + 3] = 255;

      height[y * size + x] = grain * 0.45 + ruts * 0.35 + streak * 0.2;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(colorCanvas), {
    isColor: true,
    anisotropy: maxAnisotropy,
  });
  const normalMap = configureTexture(buildNormalTextureFromHeight(height, size, 3.0), {
    isColor: false,
    anisotropy: maxAnisotropy,
  });

  return { map, normalMap };
}

/**
 * 4. Stratified Red Sandstone Cliff PBR Set (for Radiator Cap Peak, Cadillac Range & Boulders)
 */
export function createSandstoneTextures(maxAnisotropy = 8) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const height = new Float32Array(size * size);
  const colorImg = ctx.createImageData(size, size);
  const roughImg = rCtx.createImageData(size, size);

  // Monument Valley / Ornament Valley warm coral-red, terracotta, ochre, pale cream sedimentary palette
  const strataPalette = [
    [194, 82, 52],
    [164, 61, 41],
    [214, 118, 72],
    [138, 49, 36],
    [224, 152, 98],
    [182, 74, 46],
    [152, 55, 38],
    [206, 98, 60],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbmTileable(u, v, 4, 3, 1201) * 0.08;
      const detail = fbmTileable(u, v, 16, 3, 1303);
      const vertFissure = fbmTileable(u * 3.0, v * 0.35, 10, 3, 1409);

      const sv = (((v + warp) * strataPalette.length) % strataPalette.length + strataPalette.length) % strataPalette.length;
      const i0 = Math.floor(sv);
      const i1 = (i0 + 1) % strataPalette.length;
      const t = sv - i0;
      const st = t * t * (3 - 2 * t);

      const c0 = strataPalette[i0];
      const c1 = strataPalette[i1];

      // Darken horizontal bedding seams and vertical canyon striations
      const seam = Math.pow(Math.abs(Math.sin((v + warp) * Math.PI * 16)), 0.32);
      const crack = vertFissure < 0.28 ? 0.72 + (vertFissure / 0.28) * 0.28 : 1.0;

      const r = (c0[0] * (1 - st) + c1[0] * st) * (0.78 + 0.22 * seam) * crack + (detail - 0.5) * 26;
      const g = (c0[1] * (1 - st) + c1[1] * st) * (0.76 + 0.24 * seam) * crack + (detail - 0.5) * 18;
      const b = (c0[2] * (1 - st) + c1[2] * st) * (0.75 + 0.25 * seam) * crack + (detail - 0.5) * 14;

      const idx = (y * size + x) * 4;
      colorImg.data[idx] = Math.min(255, Math.max(0, r));
      colorImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colorImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colorImg.data[idx + 3] = 255;

      const rough = Math.min(255, Math.max(185, Math.round((0.86 - seam * 0.08 + (detail - 0.5) * 0.14) * 255)));
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;

      height[y * size + x] = seam * 0.45 + detail * 0.35 + (crack * 0.2);
    }
  }

  ctx.putImageData(colorImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(colorCanvas), {
    isColor: true,
    repeatX: 3,
    repeatY: 2,
    anisotropy: maxAnisotropy,
  });
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), {
    isColor: false,
    repeatX: 3,
    repeatY: 2,
    anisotropy: maxAnisotropy,
  });
  const normalMap = configureTexture(buildNormalTextureFromHeight(height, size, 4.2, 3, 2), {
    isColor: false,
    repeatX: 3,
    repeatY: 2,
    anisotropy: maxAnisotropy,
  });

  return { map, normalMap, roughnessMap };
}

/**
 * 5. Metallic Flake Normal & Roughness Maps for Automotive Clearcoat Paint
 */
export function createMetallicFlakeTextures(maxAnisotropy = 8) {
  const size = 256;
  const rng = mulberry32(9595);

  // Subtle metallic micro-flake normal map
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const isFlake = rng() > 0.62;
    const nx = isFlake ? (rng() - 0.5) * 0.36 : 0;
    const ny = isFlake ? (rng() - 0.5) * 0.36 : 0;
    const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));

    nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
    nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    nImg.data[idx + 3] = 255;

    // Slight sparkle variation in roughness (0.85..1.0 multiplier of material.roughness)
    const rv = isFlake ? 205 + Math.floor(rng() * 38) : 244;
    rImg.data[idx] = rv;
    rImg.data[idx + 1] = rv;
    rImg.data[idx + 2] = rv;
    rImg.data[idx + 3] = 255;
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = configureTexture(new THREE.CanvasTexture(nCanvas), {
    isColor: false,
    repeatX: 12,
    repeatY: 12,
    anisotropy: maxAnisotropy,
  });
  const roughnessMap = configureTexture(new THREE.CanvasTexture(rCanvas), {
    isColor: false,
    repeatX: 12,
    repeatY: 12,
    anisotropy: maxAnisotropy,
  });

  return { normalMap, roughnessMap };
}

/**
 * 6. Racing Livery Side/Body Decal Texture (Lightning Bolt + Racing Number "95")
 * Mapped cleanly across the lofted stock car flanks.
 */
export function createRacingDecalTexture(maxAnisotropy = 8) {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Vibrant cherry-red base coat (#D91E18)
  ctx.fillStyle = '#D91E18';
  ctx.fillRect(0, 0, width, height);

  // Subtle automotive studio depth gradient
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, height);
  bodyGrad.addColorStop(0, 'rgba(255, 110, 70, 0.10)');
  bodyGrad.addColorStop(0.5, 'rgba(217, 30, 24, 0)');
  bodyGrad.addColorStop(1, 'rgba(90, 8, 6, 0.16)');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, width, height);

  // Helper to paint a side flank band (UV v in [vMin, vMax] -> canvas y in [(1-vMax)*H .. (1-vMin)*H])
  // Note: CanvasTexture flipY=true means UV v=1 is canvas y=0, UV v=0 is canvas y=height.
  const paintFlank = (bandTopY, bandHeight, noseOnRight) => {
    ctx.save();
    ctx.translate(0, bandTopY);

    // Draw lightning bolt sweeping from front wheel toward rear quarter
    ctx.save();
    if (noseOnRight) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const boltGrad = ctx.createLinearGradient(width * 0.16, 0, width * 0.90, 0);
    boltGrad.addColorStop(0, '#FFF176');
    boltGrad.addColorStop(0.35, '#FFCA28');
    boltGrad.addColorStop(0.75, '#FF7A1A');
    boltGrad.addColorStop(1, '#E63917');

    ctx.beginPath();
    ctx.moveTo(width * 0.16, bandHeight * 0.66);
    ctx.lineTo(width * 0.54, bandHeight * 0.30);
    ctx.lineTo(width * 0.48, bandHeight * 0.52);
    ctx.lineTo(width * 0.90, bandHeight * 0.24);
    ctx.lineTo(width * 0.56, bandHeight * 0.78);
    ctx.lineTo(width * 0.62, bandHeight * 0.56);
    ctx.closePath();
    ctx.fillStyle = boltGrad;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#FFF7D1';
    ctx.stroke();

    // Dynamic speed accents
    ctx.fillStyle = '#FFE066';
    for (let i = 0; i < 3; i++) {
      const sx = width * (0.24 + i * 0.042);
      const sy = bandHeight * (0.76 + i * 0.02);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 26, sy - 6);
      ctx.lineTo(sx + 18, sy + 10);
      ctx.lineTo(sx - 8, sy + 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Paint upright, forward-reading "95" racing number centered on the door!
    ctx.save();
    const numX = noseOnRight ? width * 0.51 : width * 0.49;
    ctx.translate(numX, bandHeight * 0.56);
    ctx.transform(1, -0.05, -0.22, 1, 0, 0);
    ctx.font = '900 104px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#6B0D0A';
    ctx.strokeText('95', 0, 0);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#FFF5D6';
    ctx.strokeText('95', 0, 0);
    const numGrad = ctx.createLinearGradient(0, -48, 0, 48);
    numGrad.addColorStop(0, '#FFF176');
    numGrad.addColorStop(0.55, '#FFB300');
    numGrad.addColorStop(1, '#F4511E');
    ctx.fillStyle = numGrad;
    ctx.fillText('95', 0, 0);
    ctx.restore();

    ctx.restore();
  };

  // Band 1 (UV v: 0.68..1.00 -> canvas y: 0..328): Roof & Hood top deck
  ctx.save();
  // Golden hood racing V-stripe
  ctx.fillStyle = '#FFD54F';
  ctx.beginPath();
  ctx.moveTo(width * 0.08, 164);
  ctx.lineTo(width * 0.27, 88);
  ctx.lineTo(width * 0.25, 164);
  ctx.lineTo(width * 0.27, 240);
  ctx.closePath();
  ctx.fill();

  // Roof "95" emblem rotated cleanly to read from the side/chase camera
  ctx.save();
  ctx.translate(width * 0.55, 164);
  ctx.rotate(Math.PI * 0.5);
  ctx.font = '900 92px "Impact", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#6B0D0A';
  ctx.strokeText('95', 0, 0);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#FFF5D6';
  ctx.strokeText('95', 0, 0);
  ctx.fillStyle = '#FFD54F';
  ctx.fillText('95', 0, 0);
  ctx.restore();
  ctx.restore();

  // Band 2 (UV v: 0.34..0.66 -> canvas y: 348..676): Left Flank (nose is at u=0 -> left)
  paintFlank(348, 328, false);

  // Band 3 (UV v: 0.02..0.33 -> canvas y: 686..1004): Right Flank (UV u is flipped so nose is on right)
  paintFlank(686, 318, true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 7. Soft Radial Contact Shadow Texture (grounds the car cleanly on GPU & software WebGL)
 */
export function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(28, 12, 8, 0.85)');
  grad.addColorStop(0.55, 'rgba(34, 15, 10, 0.52)');
  grad.addColorStop(0.85, 'rgba(42, 18, 12, 0.16)');
  grad.addColorStop(1, 'rgba(42, 18, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 8. Weathered Desert Wood Texture (for Route 66 Utility Poles & Rustic Guardrail Posts)
 */
export function createWeatheredWoodTexture(maxAnisotropy = 4) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = fbmTileable(u * 2.5, v * 0.4, 8, 3, 1801);
      const streak = Math.sin(u * Math.PI * 24 + grain * 4.5) * 0.5 + 0.5;
      const r = 108 + grain * 34 + streak * 16;
      const g = 79 + grain * 26 + streak * 12;
      const b = 56 + grain * 18 + streak * 8;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, r);
      img.data[idx + 1] = Math.min(255, g);
      img.data[idx + 2] = Math.min(255, b);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(canvas), {
    isColor: true,
    anisotropy: maxAnisotropy,
  });
}

/**
 * 9. Racing Tire Sidewall Texture ("LIGHTYEAR" stylized yellow stencil)
 */
export function createTireSidewallTexture(maxAnisotropy = 8) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1E1D1F';
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric molded rubber rings
  ctx.strokeStyle = '#2B2A2E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctx.stroke();

  // Yellow curved sidewall racing lettering
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#F5C531';
  ctx.font = '900 18px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawArcText = (text, startAngle, step) => {
    for (let i = 0; i < text.length; i++) {
      const ang = startAngle + i * step;
      ctx.save();
      ctx.rotate(ang);
      ctx.fillText(text[i], 0, -size * 0.375);
      ctx.restore();
    }
  };

  drawArcText('LIGHTYEAR', -0.78, 0.195);
  drawArcText('RADIAL 66', Math.PI - 0.78, 0.195);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
