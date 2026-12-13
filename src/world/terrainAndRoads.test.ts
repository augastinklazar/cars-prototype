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
