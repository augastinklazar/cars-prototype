import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPAWN_POSE,
  SURFACE_PROFILES,
  createVehicleState,
  resetVehicleState,
  stepVehiclePhysics,
} from './physics.js';

test('Vehicle spawns cleanly on Route 66 Main Street facing -Z', () => {
  const s = createVehicleState();
  assert.equal(s.x, SPAWN_POSE.x);
  assert.equal(s.z, SPAWN_POSE.z);
  assert.equal(s.heading, 0);
  assert.equal(s.surface, 'asphalt');
  assert.equal(s.speedKmh, 0);
});

test('Throttle accelerates forward down Route 66 and Shift nitro boost exceeds normal max speed', () => {
  const s = createVehicleState();
  for (let i = 0; i < 180; i++) {
    stepVehiclePhysics(s, { throttle: 1, steer: 0, handbrake: false, boost: false }, 1 / 60);
  }
  const normalSpeed = s.speed;
  assert.ok(normalSpeed > 25, `Expected normal highway speed > 25 m/s, got ${normalSpeed}`);
  assert.ok(s.z < SPAWN_POSE.z - 40, 'Car should advance north (-Z) down Route 66');

  // Now engage Shift Nitro Boost
  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(s, { throttle: 1, steer: 0, handbrake: false, boost: true }, 1 / 60);
  }
  assert.ok(s.speed > normalSpeed + 3, `Boost speed (${s.speed}) should exceed normal (${normalSpeed})`);
});

test('Asphalt provides significantly higher lateral grip than red desert dirt', () => {
  assert.ok(SURFACE_PROFILES.asphalt.lateralGrip > SURFACE_PROFILES.desert.lateralGrip * 2);
  assert.ok(SURFACE_PROFILES.asphalt.lateralGrip > SURFACE_PROFILES.dirt_oval.lateralGrip * 2);
});

test('Handbrake turn induces controllable drift and reset returns car cleanly to Route 66', () => {
  const s = createVehicleState();
  // Get up to speed first
  for (let i = 0; i < 90; i++) {
    stepVehiclePhysics(s, { throttle: 1, steer: 0, handbrake: false, boost: false }, 1 / 60);
  }
  // Initiate handbrake drift turn
  let sawDrift = false;
  for (let i = 0; i < 45; i++) {
    stepVehiclePhysics(s, { throttle: 1, steer: 1, handbrake: true, boost: false }, 1 / 60);
    if (s.isDrifting) sawDrift = true;
  }
  assert.equal(sawDrift, true, 'Handbrake turn at speed should enter drift state');

  resetVehicleState(s);
  assert.equal(s.x, SPAWN_POSE.x);
  assert.equal(s.z, SPAWN_POSE.z);
  assert.equal(s.speed, 0);
});
