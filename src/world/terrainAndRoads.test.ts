import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRT_OVAL,
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceType,
  resolveWorldCollisions,
} from './terrainAndRoads.js';

test('Route 66 Main Street corridor is flat at y=0 and classified as asphalt', () => {
  for (const z of [180, 120, 40, 0, -60, -140]) {
    const h = getTerrainHeight(0, z);
    assert.ok(Number.isFinite(h), `height at (0, ${z}) must be finite`);
    assert.ok(Math.abs(h) < 0.05, `Main Street height at z=${z} should be ~0, got ${h}`);
    assert.equal(getSurfaceType(0, z), 'asphalt');
  }
});

test('Banked red-dirt oval has distinct surface classification and outer banking rise', () => {
  // Sample a point on the southern crest of the dirt oval
  const cosA = DIRT_OVAL.cosA;
  const sinA = DIRT_OVAL.sinA;
  const toWorld = (lx: number, lz: number) => ({
    x: DIRT_OVAL.cx + lx * cosA + lz * sinA,
    z: DIRT_OVAL.cz - lx * sinA + lz * cosA,
  });

  const centerPt = toWorld(0, DIRT_OVAL.rz);
  const innerPt = toWorld(0, DIRT_OVAL.rz - 7);
  const outerPt = toWorld(0, DIRT_OVAL.rz + 7);

  assert.equal(getSurfaceType(centerPt.x, centerPt.z), 'dirt_oval');
  const hInner = getTerrainHeight(innerPt.x, innerPt.z);
  const hOuter = getTerrainHeight(outerPt.x, outerPt.z);
  assert.ok(hOuter > hInner + 0.5, `Outer dirt oval (${hOuter}) should bank higher than inner (${hInner})`);
});

test('Open desert soil returns finite heights, unit surface normals, and desert surface type', () => {
  const x = 140;
  const z = 80;
  const h = getTerrainHeight(x, z);
  const n = getTerrainNormal(x, z);
  assert.ok(Number.isFinite(h));
  assert.ok(Math.abs(n.length() - 1) < 0.01);
  assert.ok(n.y > 0.5);
  assert.equal(getSurfaceType(x, z), 'desert');
});

test('Landmark mesa colliders detect and push back penetrating positions', () => {
  // Inside Radiator Cap Peak (-10, -345)
  const hitMesa = resolveWorldCollisions(-10, -340, 1.8);
  assert.equal(hitMesa.hit, true);
  assert.ok(hitMesa.penetration > 0);

  // Clear on Route 66 spawn (0, 120)
  const clearSpawn = resolveWorldCollisions(0, 120, 1.8);
  assert.equal(clearSpawn.hit, false);
});

test("Flo's V8 Cafe town lot is flat with Route 66, paved on apron, and enforces building colliders", () => {
  // Lot apron & marquee base should sit flush at ~0 matching Main Street
  for (const [x, z] of [
    [24, 18],
    [16.2, 17.5],
    [11.5, 32.0],
    [29.0, 16.5],
  ]) {
    const h = getTerrainHeight(x, z);
    assert.ok(Math.abs(h) < 0.08, `Flo's lot at (${x}, ${z}) should be flat near 0, got ${h}`);
  }

  // Driving onto Flo's concrete apron reads smooth pavement grip
  assert.equal(getSurfaceType(10.6, 18), 'asphalt');
  assert.equal(getSurfaceType(19.0, 18), 'asphalt');

  // Both west and inner drive-in lanes flanking the fuel island are open and collision-free
  assert.equal(resolveWorldCollisions(10.6, 18, 1.6).hit, false);
  assert.equal(resolveWorldCollisions(19.0, 18, 1.6).hit, false);

  // Circular diner rotunda collider pushes car outward cleanly
  const hitDiner = resolveWorldCollisions(21.2, 16.5, 1.6);
  assert.equal(hitDiner.hit, true);
  assert.equal(hitDiner.colliderName, "Flo's V8 Cafe Diner");
  assert.ok(hitDiner.nx < -0.9, 'West side of rotunda should push car toward -X');

  // Rectangular fuel pump island AABB collider resolves cleanly
  const hitIsland = resolveWorldCollisions(13.0, 17.5, 1.6);
  assert.equal(hitIsland.hit, true);
  assert.equal(hitIsland.colliderName, "Flo's Fuel Pump Island");
  assert.ok(hitIsland.nx < -0.9, 'West side of pump island should push car toward -X');

  // Roadside marquee pole collider resolves cleanly
  const hitMarquee = resolveWorldCollisions(11.5, 30.0, 1.6);
  assert.equal(hitMarquee.hit, true);
  assert.equal(hitMarquee.colliderName, "Flo's V8 Marquee Sign");
});

test("Cozy Cone Motel courtyard is flat, paved via TOWN_PAVED_APRONS, drivable, enforces colliders, and stays clear of Willy's Butte dirt spur", () => {
  // Courtyard apron, cone cabins, and marquee sign sit dead-level with Route 66
  for (const [x, z] of [
    [-27, 36],
    [-14.5, 35.0],
    [-18.5, 53.5],
    [-39.5, 34.5],
    [-11.5, 48.0],
  ]) {
    const h = getTerrainHeight(x, z);
    assert.ok(Math.abs(h) < 0.08, `Cozy Cone lot at (${x}, ${z}) should be flat near 0, got ${h}`);
  }

  // Data-driven TOWN_PAVED_APRONS classifies courtyard loop as asphalt
  assert.equal(getSurfaceType(-14.5, 35.0), 'asphalt');
  assert.equal(getSurfaceType(-23.5, 26.5), 'asphalt');
  assert.equal(getSurfaceType(-31.5, 35.0), 'asphalt');

  // Wide-open horseshoe drive-in lanes around the central planter are collision-free
  for (const [x, z] of [
    [-14.5, 35.0], // east entry lane off Route 66
    [-23.5, 26.5], // north courtyard loop lane
    [-31.5, 35.0], // west back courtyard loop lane
    [-23.5, 44.5], // south courtyard loop lane
  ]) {
    assert.equal(
      resolveWorldCollisions(x, z, 1.6).hit,
      false,
      `Courtyard loop at (${x}, ${z}) should be open and collision-free`,
    );
  }

  // Office cone, guest cone, courtyard planter, and marquee sign colliders resolve crisply
  const hitOffice = resolveWorldCollisions(-18.5, 48.0, 1.6);
  assert.equal(hitOffice.hit, true);
  assert.equal(hitOffice.colliderName, 'Cozy Cone Office');

  const hitCabin4 = resolveWorldCollisions(-35.0, 34.5, 1.6);
  assert.equal(hitCabin4.hit, true);
  assert.equal(hitCabin4.colliderName, 'Cozy Cone Cabin 4');

  const hitPlanter = resolveWorldCollisions(-19.2, 35.0, 1.6);
  assert.equal(hitPlanter.hit, true);
  assert.equal(hitPlanter.colliderName, 'Cozy Cone Courtyard Planter');

  const hitSign = resolveWorldCollisions(-11.5, 46.2, 1.6);
  assert.equal(hitSign.hit, true);
  assert.equal(hitSign.colliderName, 'Cozy Cone Marquee Sign');

  // Willy's Butte dirt spur at z = -20 remains completely unaffected (dirt_oval surface & collision-free)
  for (const x of [-15, -35, -60]) {
    assert.equal(getSurfaceType(x, -20), 'dirt_oval');
    assert.equal(resolveWorldCollisions(x, -20, 1.6).hit, false);
  }
});

test("Luigi's Casa Della Tires lot is flat, paved, drivable in front, and enforces shop & Leaning Tower colliders", () => {
  // Service apron, tire shop, Leaning Tower, and roadside sign sit dead-level with Route 66
  for (const [x, z] of [
    [24, -56],
    [15.5, -43.5],
    [14.0, -57.0],
    [11.5, -38.5],
    [29.5, -57.0],
  ]) {
    const h = getTerrainHeight(x, z);
    assert.ok(Math.abs(h) < 0.08, `Luigi's lot at (${x}, ${z}) should be flat near 0, got ${h}`);
  }

  // Data-driven TOWN_PAVED_APRONS classifies Luigi's service apron as asphalt
  assert.equal(getSurfaceType(14.0, -57.0), 'asphalt');
  assert.equal(getSurfaceType(18.0, -65.0), 'asphalt');

  // Front service apron & drive-through lane are wide open and collision-free
  for (const [x, z] of [
    [14.0, -57.0],
    [18.0, -64.0],
    [10.0, -48.0],
  ]) {
    assert.equal(
      resolveWorldCollisions(x, z, 1.6).hit,
      false,
      `Luigi's front service apron at (${x}, ${z}) should be open`,
    );
  }

  // Main tire shop AABB collider & Leaning Tower of Tires circular collider resolve crisply
  const hitShop = resolveWorldCollisions(22.2, -57.0, 1.6);
  assert.equal(hitShop.hit, true);
  assert.equal(hitShop.colliderName, "Luigi's Casa Della Tires Shop");
  assert.ok(hitShop.nx < -0.9, 'West facade of Luigi shop should push car toward -X');

  const hitTower = resolveWorldCollisions(13.0, -43.5, 1.6);
  assert.equal(hitTower.hit, true);
  assert.equal(hitTower.colliderName, 'Leaning Tower of Tires');

  const hitSign = resolveWorldCollisions(11.5, -36.8, 1.6);
  assert.equal(hitSign.hit, true);
  assert.equal(hitSign.colliderName, "Luigi's Roadside Sign");
});

test("Town Hall & Stanley Statue plaza is flat, paved, drivable around Stanley, enforces colliders, and keeps Route 66 & dirt spur clear", () => {
  // Civic plaza, courthouse, and Stanley fountain sit dead-level with Route 66
  for (const [x, z] of [
    [-28, -88],
    [-15.5, -88],
    [-23.2, -88],
    [-35.5, -88],
  ]) {
    const h = getTerrainHeight(x, z);
    assert.ok(Math.abs(h) < 0.08, `Town Hall lot at (${x}, ${z}) should be flat near 0, got ${h}`);
  }

  // Data-driven TOWN_PAVED_APRONS classifies civic plaza loop as asphalt
  assert.equal(getSurfaceType(-23.2, -88.0), 'asphalt');
  assert.equal(getSurfaceType(-15.5, -75.0), 'asphalt');
  assert.equal(getSurfaceType(-15.5, -100.0), 'asphalt');

  // Wide drivable civic plaza loop around the Stanley fountain is collision-free
  for (const [x, z] of [
    [-23.2, -88.0], // inner lane between Stanley fountain & Courthouse stairs
    [-15.5, -75.0], // south plaza entry loop
    [-15.5, -100.0], // north plaza loop
    [0, -88.0], // Route 66 straightaway directly opposite Town Hall
    [0, -56.0], // Route 66 straightaway directly opposite Luigi's
  ]) {
    assert.equal(
      resolveWorldCollisions(x, z, 1.6).hit,
      false,
      `Plaza/highway corridor at (${x}, ${z}) should be collision-free`,
    );
  }

  // Courthouse AABB collider & Stanley Statue fountain circular collider resolve crisply
  const hitHall = resolveWorldCollisions(-26.0, -88.0, 1.6);
  assert.equal(hitHall.hit, true);
  assert.equal(hitHall.colliderName, 'Radiator Springs Town Hall');
  assert.ok(hitHall.nx > 0.9, 'East facade of Town Hall should push car toward +X');

  const hitFountain = resolveWorldCollisions(-10.5, -88.0, 1.6);
  assert.equal(hitFountain.hit, true);
  assert.equal(hitFountain.colliderName, 'Stanley Statue Fountain');
  assert.ok(hitFountain.nx > 0.9, 'East rim of Stanley fountain should push car toward +X');

  // Confirm Willy's Butte dirt spur at z = -20 stays completely clear of Town Hall
  for (const x of [-15, -35, -60]) {
    assert.equal(getSurfaceType(x, -20), 'dirt_oval');
    assert.equal(resolveWorldCollisions(x, -20, 1.6).hit, false);
  }
});



