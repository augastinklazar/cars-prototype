import * as THREE from 'three';

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Parametric longitudinal automotive profile functions (u = 0 at nose z=-2.26, u = 1 at tail z=+2.18).
 * Produces a chunky, curved, muscular Pixar stock race car silhouette (never boxy).
 */
function sampleCarProfile(u) {
  const z = THREE.MathUtils.lerp(-2.26, 2.18, u);

  // Width curve: broad smiling Pixar nose -> flared front fenders -> Coke-bottle waist -> wide rear haunches -> chunky rounded rear bumper
  const noseRound = u < 0.03 ? 0.58 + (u / 0.03) * 0.22 : 0.80 + 0.20 * Math.pow(smoothstep(0.03, 0.16, u), 0.55);
  const tailRound = u > 0.96 ? 0.78 + ((1.0 - u) / 0.04) * 0.14 : 0.92 + 0.08 * Math.pow(smoothstep(0.96, 0.84, u), 0.55);
  const frontFlare = Math.exp(-Math.pow((u - 0.21) / 0.11, 2)) * 0.11;
  const rearFlare = Math.exp(-Math.pow((u - 0.79) / 0.13, 2)) * 0.16;
  const waistPinch = -Math.exp(-Math.pow((u - 0.49) / 0.13, 2)) * 0.05;
  const halfWidth = (0.95 + frontFlare + rearFlare + waistPinch) * noseRound * tailRound;

  // Beltline (shoulder height along fenders & doors)
  let beltY = 0.72 + Math.sin(u * Math.PI) * 0.05;
  beltY += Math.exp(-Math.pow((u - 0.21) / 0.13, 2)) * 0.09;
  beltY += Math.exp(-Math.pow((u - 0.80) / 0.16, 2)) * 0.15;
  beltY *= 0.72 + 0.28 * smoothstep(0.0, 0.08, u);

  // Cabin roofline (sweeping hood -> raked Pixar windshield -> rounded roof -> fastback rear deck)
  let roofY = beltY + 0.05;
  let cabinFactor = 0;
  if (u > 0.28 && u < 0.90) {
    const upWindshield = smoothstep(0.29, 0.47, u);
    const downFastback = 1 - smoothstep(0.60, 0.89, u);
    cabinFactor = upWindshield * downFastback;
    const crown = Math.sin(smoothstep(0.42, 0.68, u) * Math.PI) * 0.055;
    roofY = beltY + 0.04 + cabinFactor * 0.54 + crown * cabinFactor;
  } else if (u <= 0.28) {
    const hoodDome = smoothstep(0.03, 0.26, u);
    roofY = beltY + 0.02 + hoodDome * 0.085;
  } else {
    roofY = beltY + 0.055;
  }

  // Rocker bottom clearance
  let rockerY = 0.24;
  if (u < 0.08) rockerY = THREE.MathUtils.lerp(0.34, 0.24, u / 0.08);
  if (u > 0.93) rockerY = THREE.MathUtils.lerp(0.24, 0.32, (u - 0.93) / 0.07);

  const roofHalfW = halfWidth * (0.72 - cabinFactor * 0.08);

  return { z, halfWidth, beltY, roofY, rockerY, roofHalfW, cabinFactor };
}

/**
 * Build the sculpted, smooth-curved stock car main fuselage via multi-station cross-section lofting,
 * with solid rounded front/rear bumper caps and non-mirrored 3-zone UVs for left flank, right flank, and roof.
 */
function buildSculptedBodyGeometry() {
  const uSegs = 34;
  const sProfile = [
    { side: 1, t: 0.0 },
    { side: 1, t: 0.14 },
    { side: 1, t: 0.32 },
    { side: 1, t: 0.52 },
    { side: 1, t: 0.70 },
    { side: 1, t: 0.86 },
    { side: 1, t: 0.96 },
    { side: 0, t: 1.0 },
    { side: -1, t: 0.96 },
    { side: -1, t: 0.86 },
    { side: -1, t: 0.70 },
    { side: -1, t: 0.52 },
    { side: -1, t: 0.32 },
    { side: -1, t: 0.14 },
    { side: -1, t: 0.0 },
    { side: 0, t: -0.1 },
  ];
  const vCount = sProfile.length;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs;
    const p = sampleCarProfile(u);

    const dFront = Math.abs(p.z - -1.30);
    const dRear = Math.abs(p.z - 1.26);
    const archFront = dFront < 0.44 ? Math.sqrt(Math.max(0, 1 - (dFront / 0.44) ** 2)) : 0;
    const archRear = dRear < 0.47 ? Math.sqrt(Math.max(0, 1 - (dRear / 0.47) ** 2)) : 0;
    const archLift = Math.max(archFront, archRear);

    for (let iv = 0; iv < vCount; iv++) {
      const sp = sProfile[iv];
      let x = 0;
      let y = p.rockerY;
      // Gentle forward/rear bumper bow in Z so front & tail are plump curved bumpers
      let zOffset = 0;

      if (sp.side === 0 && sp.t < 0) {
        x = 0;
        y = p.rockerY - 0.02;
      } else if (sp.side === 0 && sp.t === 1.0) {
        x = 0;
        y = p.roofY;
      } else {
        const s = sp.side;
        const t = sp.t;
        if (t === 0.0) {
          x = s * p.halfWidth * 0.76;
          y = p.rockerY;
        } else if (t === 0.14) {
          x = s * p.halfWidth * 0.94;
          y = p.rockerY + 0.09 + archLift * 0.34;
        } else if (t === 0.32) {
          x = s * (p.halfWidth * 1.01 + archLift * 0.045);
          y = THREE.MathUtils.lerp(p.rockerY + 0.12, p.beltY, 0.44) + archLift * 0.19;
        } else if (t === 0.52) {
          x = s * (p.halfWidth * 0.99 + archLift * 0.04);
          y = THREE.MathUtils.lerp(p.rockerY + 0.12, p.beltY, 0.84) + archLift * 0.05;
        } else if (t === 0.70) {
          x = s * p.halfWidth * 0.90;
          y = p.beltY + 0.03;
        } else if (t === 0.86) {
          x = s * THREE.MathUtils.lerp(p.halfWidth * 0.76, p.roofHalfW * 0.96, 0.65);
          y = THREE.MathUtils.lerp(p.beltY + 0.04, p.roofY - 0.04, 0.72);
        } else {
          x = s * p.roofHalfW * 0.58;
          y = p.roofY - 0.02;
        }

        // Subtle aerodynamic curvature wrapping nose & tail corners
        const normX = Math.min(1, Math.abs(x) / Math.max(0.2, p.halfWidth));
        if (u < 0.12) zOffset = normX * normX * 0.16 * (1 - u / 0.12);
        if (u > 0.88) zOffset = -normX * normX * 0.14 * ((u - 0.88) / 0.12);
      }

      positions.push(x, y, p.z + zOffset);

      // 3-Zone Non-Mirrored Livery UVs matching createRacingDecalTexture:
      // - Top Roof/Hood (t >= 0.85): v in [0.68..1.00]
      // - Left Flank (side < 0, t in 0..0.75): u normal (0=nose left), v in [0.34..0.66]
      // - Right Flank (side > 0, t in 0..0.75): u flipped (1-u so nose is right), v in [0.02..0.33]
      let uvU = u;
      let uvV = 0.01;
      if (sp.t >= 0.85) {
        const roofT = sp.side === 0 ? 0.5 : 0.5 + sp.side * (1 - sp.t) * 2.5;
        uvV = THREE.MathUtils.lerp(0.68, 0.98, THREE.MathUtils.clamp(roofT, 0, 1));
      } else if (sp.side < 0) {
        uvU = u;
        uvV = THREE.MathUtils.lerp(0.35, 0.65, Math.max(0, sp.t) / 0.72);
      } else if (sp.side > 0) {
        uvU = 1.0 - u;
        uvV = THREE.MathUtils.lerp(0.03, 0.32, Math.max(0, sp.t) / 0.72);
      }
      uvs.push(uvU, uvV);
    }
  }

  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vCount; iv++) {
      const ivNext = (iv + 1) % vCount;
      const a = iu * vCount + iv;
      const b = (iu + 1) * vCount + iv;
      const c = (iu + 1) * vCount + ivNext;
      const d = iu * vCount + ivNext;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Close front nose cap (iu = 0, outward normal -Z) and chunky rear bumper fascia cap (iu = uSegs, outward normal +Z)
  const frontCenterIdx = positions.length / 3;
  positions.push(0, 0.52, -2.31);
  uvs.push(0.02, 0.84);
  for (let iv = 0; iv < vCount; iv++) {
    const ivNext = (iv + 1) % vCount;
    indices.push(frontCenterIdx, ivNext, iv);
  }

  const rearCenterIdx = positions.length / 3;
  const rearBase = uSegs * vCount;
  positions.push(0, 0.58, 2.22);
  uvs.push(0.98, 0.84);
  for (let iv = 0; iv < vCount; iv++) {
    const ivNext = (iv + 1) % vCount;
    indices.push(rearCenterIdx, rearBase + iv, rearBase + ivNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved Windshield Mesh sculpted directly from the lofted hull's A-pillar coordinates
 * so it wraps seamlessly across the front of the cabin with zero gaps!
 */
function buildWindshieldEyesGeometry() {
  const uStart = 0.305;
  const uEnd = 0.462;
  const rows = 8;
  const cols = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = bottom cowl, 1 = top roof header
    const u = THREE.MathUtils.lerp(uStart, uEnd, v);
    const p = sampleCarProfile(u);
    const halfW = THREE.MathUtils.lerp(p.halfWidth * 0.80, p.roofHalfW * 0.88, v);
    const baseY = THREE.MathUtils.lerp(p.beltY + 0.04, p.roofY - 0.035, v);

    for (let c = 0; c <= cols; c++) {
      const cu = c / cols; // 0 = left edge, 1 = right edge
      const nx = (cu - 0.5) * 2; // -1..1
      const x = nx * halfW;
      // Gentle Pixar wraparound windshield bow
      const bowZ = (nx * nx) * 0.14 - 0.045;
      const crownY = (1 - nx * nx) * 0.035;
      positions.push(x, baseY + crownY, p.z + bowZ);
      uvs.push(cu, v);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = (r + 1) * (cols + 1) + c;
      const d = r * (cols + 1) + (c + 1);
      const e = (r + 1) * (cols + 1) + (c + 1);
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Dynamic Pixar Windshield Eyes Canvas Animator
 * - Expressive white sclera, vibrant blue radial irises, dark pupils, specular catchlights
 * - Smooth eye gaze glancing toward steering direction
 * - Periodic natural eyelid blinks + fierce boost squint
 */
function createWindshieldEyesController(maxAnisotropy = 8) {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  let lastGaze = -999;
  let lastBlink = -999;
  let lastSquint = -999;
  let blinkTimer = 2.6;
  let blinkPhase = 0; // 0 = open, >0 animating blink

  function redraw(gazeX, blinkAmt, squintAmt) {
    // 1. Clean warm Pixar off-white sclera with soft top shadow
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#D4DCE6');
    bg.addColorStop(0.24, '#F6F7FA');
    bg.addColorStop(0.85, '#FFFFFF');
    bg.addColorStop(1, '#DFE4EC');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle dark rubber windshield gasket frame
    ctx.strokeStyle = '#1E1A1C';
    ctx.lineWidth = 18;
    ctx.strokeRect(4, 4, width - 8, height - 8);

    // Subtle central bridge shading between left & right eye
    const bridge = ctx.createLinearGradient(width * 0.44, 0, width * 0.56, 0);
    bridge.addColorStop(0, 'rgba(130, 145, 168, 0)');
    bridge.addColorStop(0.5, 'rgba(130, 145, 168, 0.24)');
    bridge.addColorStop(1, 'rgba(130, 145, 168, 0)');
    ctx.fillStyle = bridge;
    ctx.fillRect(width * 0.44, 0, width * 0.12, height);

    // 2. Left & right Pixar vibrant blue irises + pupils glancing toward steering
    const eyeCenters = [width * 0.34, width * 0.66];
    const eyeY = height * 0.58;
    const shiftX = THREE.MathUtils.clamp(gazeX, -1, 1) * 34;

    for (let i = 0; i < 2; i++) {
      const cx = eyeCenters[i] + shiftX;
      const cy = eyeY;

      // Outer dark blue limbal ring
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.fillStyle = '#0D447E';
      ctx.fill();

      // Vibrant Pixar cerulean-blue radial iris
      const irisGrad = ctx.createRadialGradient(cx, cy - 8, 12, cx, cy, 48);
      irisGrad.addColorStop(0, '#4CC9FF');
      irisGrad.addColorStop(0.55, '#1D84E8');
      irisGrad.addColorStop(1, '#0F4B8A');
      ctx.beginPath();
      ctx.arc(cx, cy, 47, 0, Math.PI * 2);
      ctx.fillStyle = irisGrad;
      ctx.fill();

      // Delicate iris radial striations
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(160, 232, 255, 0.32)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 16; r++) {
        const a = (r / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        ctx.lineTo(Math.cos(a) * 43, Math.sin(a) * 43);
        ctx.stroke();
      }
      ctx.restore();

      // Deep glossy black pupil
      ctx.beginPath();
      ctx.arc(cx, cy, 23, 0, Math.PI * 2);
      ctx.fillStyle = '#0C0D12';
      ctx.fill();

      // Primary warm golden-white Pixar catchlight (top-left) + secondary sparkle
      ctx.beginPath();
      ctx.ellipse(cx - 15, cy - 16, 13, 9, -0.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 252, 240, 0.95)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx + 15, cy + 12, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210, 238, 255, 0.75)';
      ctx.fill();
    }

    // 3. Expressive painted cherry-red eyelids (top brow + blink curtain + fierce boost angle)
    const lidBase = 0.27 + squintAmt * 0.14;
    const lidDrop = THREE.MathUtils.lerp(lidBase, 1.02, blinkAmt);
    const lidY = height * lidDrop;
    const browTilt = (0.04 + squintAmt * 0.08) * height; // confident slightly angled center brow

    // Soft cast shadow under upper eyelid onto sclera
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, lidY + 12);
    ctx.quadraticCurveTo(width * 0.5, lidY + browTilt + 18, 0, lidY + 12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(30, 15, 25, 0.22)';
    ctx.fill();

    // Main cherry-red painted metal eyelid matching hero car paint
    const lidGrad = ctx.createLinearGradient(0, 0, 0, Math.max(20, lidY));
    lidGrad.addColorStop(0, '#9E120E');
    lidGrad.addColorStop(0.55, '#D91E18');
    lidGrad.addColorStop(1, '#B31510');

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, lidY);
    ctx.quadraticCurveTo(width * 0.5, lidY + browTilt, 0, lidY);
    ctx.closePath();
    ctx.fillStyle = lidGrad;
    ctx.fill();

    // Crisp specular crease along the eyelid edge
    ctx.beginPath();
    ctx.moveTo(0, lidY);
    ctx.quadraticCurveTo(width * 0.5, lidY + browTilt, width, lidY);
    ctx.strokeStyle = '#380908';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Subtle lower squint eyelid when boosting
    if (squintAmt > 0.05) {
      const lowH = height * (0.08 * squintAmt);
      ctx.fillStyle = '#B81611';
      ctx.fillRect(0, height - lowH, width, lowH);
    }

    texture.needsUpdate = true;
  }

  redraw(0, 0, 0);

  function update(dt, steerNormalized, isBoosting) {
    // Periodic Pixar blink cycle
    if (blinkPhase > 0) {
      blinkPhase += dt * 7.2; // crisp ~0.27s blink
      if (blinkPhase >= Math.PI) {
        blinkPhase = 0;
        blinkTimer = 2.8 + Math.random() * 3.4;
      }
    } else {
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkPhase = 0.001;
      }
    }

    const blinkAmt = blinkPhase > 0 ? Math.sin(blinkPhase) : 0;
    // Smoothly glance toward the turn direction (car faces -Z so right turn is negative steerAngle or positive depending on convention)
    const targetGaze = THREE.MathUtils.clamp(-steerNormalized * 1.15, -1, 1);
    const gaze = THREE.MathUtils.damp(lastGaze === -999 ? 0 : lastGaze, targetGaze, 9.5, dt);
    const squint = THREE.MathUtils.damp(lastSquint === -999 ? 0 : lastSquint, isBoosting ? 1 : 0, 8.0, dt);

    if (
      Math.abs(gaze - lastGaze) > 0.008 ||
      Math.abs(blinkAmt - lastBlink) > 0.015 ||
      Math.abs(squint - lastSquint) > 0.015
    ) {
      redraw(gaze, blinkAmt, squint);
      lastGaze = gaze;
      lastBlink = blinkAmt;
      lastSquint = squint;
    }
  }

  return { texture, update, dispose: () => texture.dispose() };
}

/**
 * Build chunky Pixar stock-car wheel (LatheGeometry rounded tire + metallic cherry-red rim + lug hub).
 */
function buildWheelAssembly(tireMat, sidewallMat, rimMat, chromeMat) {
  const wheelGroup = new THREE.Group();

  // Rounded racing tire profile via LatheGeometry (axis Y -> rotated to X axle)
  const rInner = 0.21;
  const rOuter = 0.375;
  const halfW = 0.165;
  const pts = [
    new THREE.Vector2(rInner, -halfW * 0.85),
    new THREE.Vector2(rOuter * 0.86, -halfW),
    new THREE.Vector2(rOuter, -halfW * 0.72),
    new THREE.Vector2(rOuter, halfW * 0.72),
    new THREE.Vector2(rOuter * 0.86, halfW),
    new THREE.Vector2(rInner, halfW * 0.85),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 24);
  tireGeo.rotateZ(Math.PI * 0.5);
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheelGroup.add(tireMesh);

  // Outer sidewall decal disc ("LIGHTYEAR RADIAL 66")
  const sideGeo = new THREE.RingGeometry(0.20, 0.345, 24);
  const sideOuter = new THREE.Mesh(sideGeo, sidewallMat);
  sideOuter.rotation.y = Math.PI * 0.5;
  sideOuter.position.x = halfW * 0.94;
  wheelGroup.add(sideOuter);

  const sideInner = new THREE.Mesh(sideGeo, sidewallMat);
  sideInner.rotation.y = -Math.PI * 0.5;
  sideInner.position.x = -halfW * 0.94;
  wheelGroup.add(sideInner);

  // Deep-dish metallic red racing rim
  const rimGeo = new THREE.CylinderGeometry(0.225, 0.225, halfW * 1.72, 20);
  rimGeo.rotateZ(Math.PI * 0.5);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rimMesh);

  // Chrome center hub cap + 5 racing spokes/lugs
  const hubGeo = new THREE.CylinderGeometry(0.085, 0.095, halfW * 1.88, 12);
  hubGeo.rotateZ(Math.PI * 0.5);
  const hubMesh = new THREE.Mesh(hubGeo, chromeMat);
  wheelGroup.add(hubMesh);

  return wheelGroup;
}

/**
 * Create the complete Pixar-inspired Hero Stock Race Car.
 * - rootGroup: aligned to physics position, heading, and terrain slope
 * - chassisGroup: suspended body that visibly pitches, rolls, and squashes over bumps
 */
export function createHeroCar(scene, textures, paintConfig, maxAnisotropy = 8) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'HeroCarRoot';

  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'HeroCarSuspendedChassis';
  rootGroup.add(chassisGroup);

  // ---- Shared Materials ----
  // 1. Primary Clearcoat Automotive Paint with Livery Decal & Metallic Flake
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, // preserves vivid golden lightning decal while cherry-red base is baked
    map: textures.racingDecal,
    normalMap: textures.metallicFlake.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    roughnessMap: textures.metallicFlake.roughnessMap,
    metalness: paintConfig.metalness,
    roughness: paintConfig.roughness,
    clearcoat: paintConfig.clearcoat,
    clearcoatRoughness: paintConfig.clearcoatRoughness,
    envMapIntensity: paintConfig.envMapIntensity,
  });

  // Solid cherry-red clearcoat paint for spoiler & solid trim parts
  const solidRedPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintConfig.color),
    normalMap: textures.metallicFlake.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    metalness: paintConfig.metalness,
    roughness: paintConfig.roughness,
    clearcoat: paintConfig.clearcoat,
    clearcoatRoughness: paintConfig.clearcoatRoughness,
    envMapIntensity: paintConfig.envMapIntensity,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#EEF2F6',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#19171A',
    metalness: 0.15,
    roughness: 0.82,
  });

  const tintedGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#1B2433',
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.6,
  });

  const smileTeethMat = new THREE.MeshStandardMaterial({
    color: '#F7EFE2',
    roughness: 0.35,
    metalness: 0.05,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#FFF6D6',
    emissive: '#FFE599',
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#D61818',
    emissive: '#FF2214',
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.1,
  });

  // ---- 1. Sculpted Aerodynamic Fuselage ----
  const bodyGeo = buildSculptedBodyGeometry();
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassisGroup.add(bodyMesh);

  // Dark matte recessed underbody pan + wheel-well housings (eliminates see-through gaps)
  const panGeo = new THREE.BoxGeometry(1.48, 0.22, 3.65);
  const panMesh = new THREE.Mesh(panGeo, darkTrimMat);
  panMesh.position.set(0, 0.32, -0.02);
  chassisGroup.add(panMesh);

  // ---- 2. Living Pixar Windshield Eyes ----
  const eyesCtrl = createWindshieldEyesController(maxAnisotropy);
  const eyesGeo = buildWindshieldEyesGeometry();
  const eyesMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: eyesCtrl.texture,
    roughness: 0.12,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const eyesMesh = new THREE.Mesh(eyesGeo, eyesMat);
  chassisGroup.add(eyesMesh);

  // ---- 3. Tinted Fastback Side & Rear Windows ----
  const rearWinGeo = new THREE.PlaneGeometry(1.06, 0.56);
  const rearWin = new THREE.Mesh(rearWinGeo, tintedGlassMat);
  rearWin.position.set(0, 1.09, 0.96);
  rearWin.rotation.x = -1.04;
  chassisGroup.add(rearWin);

  const sideWinShape = new THREE.Shape();
  sideWinShape.moveTo(-0.62, 0);
  sideWinShape.quadraticCurveTo(-0.15, 0.34, 0.45, 0.28);
  sideWinShape.lineTo(0.76, 0.04);
  sideWinShape.closePath();
  const sideWinGeo = new THREE.ShapeGeometry(sideWinShape, 12);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(sideWinGeo, tintedGlassMat);
    sw.position.set(s * 0.76, 0.88, 0.16);
    sw.rotation.y = s * Math.PI * 0.5;
    sw.rotation.x = -0.34;
    if (s < 0) sw.scale.x = -1;
    chassisGroup.add(sw);
  }

  // ---- 4. Sculpted Pixar Front Grille Smile & Stylized Headlights ----
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 0.43, -2.14),
    new THREE.Vector3(-0.22, 0.35, -2.25),
    new THREE.Vector3(0.0, 0.33, -2.28),
    new THREE.Vector3(0.22, 0.35, -2.25),
    new THREE.Vector3(0.46, 0.43, -2.14),
  ]);
  const mouthCavityGeo = new THREE.TubeGeometry(mouthCurve, 18, 0.068, 10, false);
  const mouthCavity = new THREE.Mesh(mouthCavityGeo, darkTrimMat);
  chassisGroup.add(mouthCavity);

  // Confident Pixar grin upper bumper lip
  const teethCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.40, 0.435, -2.17),
    new THREE.Vector3(0.0, 0.365, -2.30),
    new THREE.Vector3(0.40, 0.435, -2.17),
  ]);
  const teethGeo = new THREE.TubeGeometry(teethCurve, 14, 0.036, 8, false);
  const teethMesh = new THREE.Mesh(teethGeo, smileTeethMat);
  chassisGroup.add(teethMesh);

  // Stylized swept racing headlight stickers on front nose fenders
  const hlGeo = new THREE.CapsuleGeometry(0.065, 0.22, 4, 8);
  hlGeo.rotateZ(Math.PI * 0.5);
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(s * 0.64, 0.58, -1.99);
    hl.rotation.y = -s * 0.42;
    hl.rotation.z = s * 0.18;
    chassisGroup.add(hl);
  }

  // ---- 5. Chunky Stock-Car Rear Wing Spoiler ----
  const wingCurve = new THREE.Shape();
  wingCurve.moveTo(-0.18, 0);
  wingCurve.quadraticCurveTo(0.0, 0.06, 0.20, 0.01);
  wingCurve.lineTo(0.18, -0.045);
  wingCurve.quadraticCurveTo(0.0, -0.015, -0.18, -0.03);
  wingCurve.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingCurve, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  wingGeo.rotateY(Math.PI * 0.5);
  wingGeo.translate(-0.86, 1.07, 1.98);
  const wingMesh = new THREE.Mesh(wingGeo, solidRedPaintMat);
  wingMesh.castShadow = true;
  chassisGroup.add(wingMesh);

  // Twin aerodynamic rear spoiler struts
  const strutGeo = new THREE.BoxGeometry(0.09, 0.28, 0.32);
  for (const s of [-0.62, 0.62]) {
    const strut = new THREE.Mesh(strutGeo, solidRedPaintMat);
    strut.position.set(s, 0.93, 1.93);
    strut.rotation.x = 0.22;
    strut.castShadow = true;
    chassisGroup.add(strut);
  }

  // ---- 6. Glowing Taillights & Twin Chrome Exhaust Pipes ----
  const tlGeo = new THREE.BoxGeometry(0.38, 0.13, 0.08);
  for (const s of [-0.56, 0.56]) {
    const tl = new THREE.Mesh(tlGeo, taillightMat);
    tl.position.set(s, 0.67, 2.13);
    tl.rotation.y = s * 0.16;
    chassisGroup.add(tl);
  }

  const pipeGeo = new THREE.CylinderGeometry(0.055, 0.062, 0.42, 12);
  pipeGeo.rotateX(Math.PI * 0.5);
  const flameGeo = new THREE.ConeGeometry(0.095, 0.78, 10);
  flameGeo.rotateX(Math.PI * 0.5);
  flameGeo.translate(0, 0, 0.42);
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#FFAA22',
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const nitroFlames = [];
  for (const s of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(s, 0.34, 2.08);
    chassisGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(s, 0.34, 2.26);
    flame.visible = false;
    chassisGroup.add(flame);
    nitroFlames.push(flame);
  }

  // ---- 7. Four Rotating / Steering Chunky Racing Wheels ----
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1E1D21',
    roughness: 0.86,
    metalness: 0.04,
  });
  const sidewallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tireSidewall,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: '#D91E18',
    metalness: 0.65,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const wheelMounts = [
    { name: 'FL', x: -0.92, y: 0.375, z: -1.30, isFront: true },
    { name: 'FR', x: 0.92, y: 0.375, z: -1.30, isFront: true },
    { name: 'RL', x: -0.95, y: 0.375, z: 1.26, isFront: false },
    { name: 'RR', x: 0.95, y: 0.375, z: 1.26, isFront: false },
  ];

  const wheels = wheelMounts.map((cfg) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(cfg.x, cfg.y, cfg.z);
    const spinGroup = buildWheelAssembly(tireMat, sidewallMat, rimMat, chromeMat);
    if (cfg.x < 0) {
      // Mirror left wheels so sidewall faces outward
      spinGroup.rotation.y = Math.PI;
    }
    steerPivot.add(spinGroup);
    rootGroup.add(steerPivot);
    return { ...cfg, steerPivot, spinGroup };
  });

  // ---- 8. Soft Radial Contact Shadow Plane (grounds car cleanly on GPU & Software WebGL) ----
  const shadowGeo = new THREE.PlaneGeometry(3.2, 5.4);
  shadowGeo.rotateX(-Math.PI * 0.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.04;
  rootGroup.add(contactShadow);

  scene.add(rootGroup);

  // Suspension spring state for juicy Pixar body pitch, roll, and squash-and-stretch
  let wheelSpinAngle = 0;
  let suspPitch = 0;
  let suspRoll = 0;
  let suspHeave = 0;
  let suspSquash = 1.0;

  // Pre-allocated alignment helpers (zero GC in render loop)
  const _up = new THREE.Vector3(0, 1, 0);
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _orthoFwd = new THREE.Vector3();
  const _rotMat = new THREE.Matrix4();
  const _targetQuat = new THREE.Quaternion();

  function applyPaintConfig(nextPaint) {
    bodyPaintMat.metalness = nextPaint.metalness;
    bodyPaintMat.roughness = nextPaint.roughness;
    bodyPaintMat.clearcoat = nextPaint.clearcoat;
    bodyPaintMat.clearcoatRoughness = nextPaint.clearcoatRoughness;
    bodyPaintMat.envMapIntensity = nextPaint.envMapIntensity;

    solidRedPaintMat.metalness = nextPaint.metalness;
    solidRedPaintMat.roughness = nextPaint.roughness;
    solidRedPaintMat.clearcoat = nextPaint.clearcoat;
    solidRedPaintMat.clearcoatRoughness = nextPaint.clearcoatRoughness;
    solidRedPaintMat.envMapIntensity = nextPaint.envMapIntensity;

    rimMat.metalness = Math.min(1, nextPaint.metalness + 0.1);
    rimMat.clearcoatRoughness = nextPaint.clearcoatRoughness;
  }

  /**
   * Sync hero car transform, terrain alignment, wheel spin/steer, Pixar body suspension,
   * brake lights, nitro exhaust flames, and living windshield eyes.
   */
  function updateVisuals(dt, state, terrainNormal, elapsedTime) {
    rootGroup.position.set(state.x, state.y, state.z);

    // Align car cleanly to terrain slope along its current heading
    // Heading 0 = facing -Z; positive heading = turning left (+CCW around Y)
    _fwd.set(-Math.sin(state.heading), 0, -Math.cos(state.heading));
    _right.crossVectors(_fwd, terrainNormal).normalize();
    _orthoFwd.crossVectors(terrainNormal, _right).normalize();
    // Local -Z is forward, so +Z basis vector is -_orthoFwd
    _rotMat.makeBasis(_right, terrainNormal, _orthoFwd.negate());
    _targetQuat.setFromRotationMatrix(_rotMat);
    rootGroup.quaternion.slerp(_targetQuat, 1 - Math.exp(-14 * dt));

    // Wheel rotation & front wheel steering
    const wheelRadius = 0.375;
    wheelSpinAngle -= (state.forwardSpeed / wheelRadius) * dt;
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (w.isFront) {
        w.steerPivot.rotation.y = state.steerAngle * 0.72;
      }
      w.spinGroup.rotation.x = w.x < 0 ? -wheelSpinAngle : wheelSpinAngle;
    }

    // Pixar cartoon-realism suspended chassis animation:
    // - Pitch nose UP under throttle/boost, dive DOWN under braking
    // - Lean/roll smoothly outward into turns & drifts
    // - Subtle squash-and-stretch on bumps / collisions
    const targetPitch = THREE.MathUtils.clamp(state.longAccel * 0.0042, -0.095, 0.11);
    const targetRoll = THREE.MathUtils.clamp(state.latAccel * 0.0068, -0.14, 0.14);
    const bumpWave = Math.sin(elapsedTime * 16) * Math.min(1, state.speed / 28) * (state.surface === 'asphalt' ? 0.006 : 0.022);
    const targetHeave = bumpWave - Math.abs(state.bumpImpulse) * 0.08;
    const targetSquash = 1 - Math.min(0.08, Math.abs(state.bumpImpulse) * 0.09);

    suspPitch = THREE.MathUtils.damp(suspPitch, targetPitch, 9.5, dt);
    suspRoll = THREE.MathUtils.damp(suspRoll, targetRoll, 8.5, dt);
    suspHeave = THREE.MathUtils.damp(suspHeave, targetHeave, 12.0, dt);
    suspSquash = THREE.MathUtils.damp(suspSquash, targetSquash, 10.0, dt);

    chassisGroup.position.y = suspHeave;
    chassisGroup.rotation.x = suspPitch;
    chassisGroup.rotation.z = suspRoll;
    chassisGroup.scale.set(1 + (1 - suspSquash) * 0.5, suspSquash, 1 + (1 - suspSquash) * 0.25);

    // Brake taillight flare
    taillightMat.emissiveIntensity = state.isBraking ? 2.8 : 0.65;

    // Nitro exhaust flames flicker
    const showFlames = state.isBoosting && state.speed > 4;
    for (let i = 0; i < nitroFlames.length; i++) {
      const f = nitroFlames[i];
      f.visible = showFlames;
      if (showFlames) {
        const flicker = 0.8 + Math.sin(elapsedTime * 55 + i * 2.1) * 0.28;
        f.scale.set(1, 1, flicker * 1.25);
      }
    }

    // Living Pixar Eyes (glances into steering direction + periodic blink + boost squint)
    eyesCtrl.update(dt, state.steerAngle / 0.55, state.isBoosting);
  }

  function dispose() {
    eyesCtrl.dispose();
    rootGroup.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
    scene.remove(rootGroup);
  }

  return {
    rootGroup,
    chassisGroup,
    bodyPaintMat,
    applyPaintConfig,
    updateVisuals,
    dispose,
  };
}
