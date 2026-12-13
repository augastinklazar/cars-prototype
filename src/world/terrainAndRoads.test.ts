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

