import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSES,
  createGameplayState,
  applyCourseStart,
  getNextCourseId,
  stepGameplayLoop,
} from './gameplayLoop.js';
import { createVehicleState } from '../vehicle/physics.js';

test('Course cycle follows Free Roam -> Willys Butte 3-Lap -> Route 66 Circuit -> Free Roam', () => {
  assert.equal(getNextCourseId('free_roam'), 'willys_butte');
  assert.equal(getNextCourseId('willys_butte'), 'route66_circuit');
  assert.equal(getNextCourseId('route66_circuit'), 'free_roam');
  assert.equal(COURSES.willys_butte.gates.length, 8);
  assert.equal(COURSES.willys_butte.totalLaps, 3);
  assert.equal(COURSES.route66_circuit.gates.length, 10);
  assert.equal(COURSES.route66_circuit.totalLaps, 1);
});

test("Willy's Butte 3-Lap checkpoint progression, lap rollover, race completion, and best-time tracking", () => {
  const gp = createGameplayState({});
  const car = createVehicleState();

  applyCourseStart(gp, 'willys_butte', car);
  assert.equal(gp.courseId, 'willys_butte');
  assert.equal(gp.lap, 1);
  assert.equal(gp.checkpointIndex, 0);
  assert.equal(gp.raceFinished, false);

  const gates = COURSES.willys_butte.gates;
  let lapEvents = 0;

  // Drive cleanly through all 8 gates across 3 laps
  for (let lap = 1; lap <= 3; lap++) {
    for (let i = 0; i < gates.length; i++) {
      car.x = gates[i].x;
      car.z = gates[i].z;
      const ev = stepGameplayLoop(gp, car, 0.05);
      assert.equal(ev.checkpointHit, true, `Gate ${i} on lap ${lap} should trigger`);
      if (i === gates.length - 1) {
        assert.equal(ev.lapCompleted, true);
        lapEvents += 1;
        if (lap < 3) {
          assert.equal(gp.lap, lap + 1);
          assert.equal(gp.checkpointIndex, 0);
          assert.equal(gp.raceFinished, false);
        } else {
          assert.equal(gp.raceFinished, true);
          assert.equal(ev.raceFinished, true);
          assert.equal(ev.newBest, true);
        }
      }
    }
  }

  assert.equal(lapEvents, 3);
  const firstRunMs = gp.bestTimeMs;
  assert.ok(typeof firstRunMs === 'number' && firstRunMs > 0);

  // A slower second run does NOT overwrite best time; a faster run DOES
  applyCourseStart(gp, 'willys_butte', car);
  for (let lap = 1; lap <= 3; lap++) {
    for (let i = 0; i < gates.length; i++) {
      car.x = gates[i].x;
      car.z = gates[i].z;
      stepGameplayLoop(gp, car, 0.08);
    }
  }
  assert.equal(gp.isNewBest, false);
  assert.equal(gp.bestTimeMs, firstRunMs);

  applyCourseStart(gp, 'willys_butte', car);
  for (let lap = 1; lap <= 3; lap++) {
    for (let i = 0; i < gates.length; i++) {
      car.x = gates[i].x;
      car.z = gates[i].z;
      stepGameplayLoop(gp, car, 0.02);
    }
  }
  assert.equal(gp.isNewBest, true);
  assert.ok((gp.bestTimeMs ?? Infinity) < firstRunMs);
});

test('Route 66 Circuit completes 10 checkpoints in 1 lap and records finish time', () => {
  const gp = createGameplayState({});
  const car = createVehicleState();
  applyCourseStart(gp, 'route66_circuit', car);

  assert.equal(car.x, 0);
  assert.equal(car.z, 120);
  assert.equal(gp.lap, 1);

  const gates = COURSES.route66_circuit.gates;
  let finished = false;
  for (let i = 0; i < gates.length; i++) {
    car.x = gates[i].x;
    car.z = gates[i].z;
    const ev = stepGameplayLoop(gp, car, 0.05);
    assert.equal(ev.checkpointHit, true);
    if (i === gates.length - 1) finished = ev.raceFinished;
  }

  assert.equal(finished, true);
  assert.equal(gp.raceFinished, true);
  assert.ok(typeof gp.bestTimeMs === 'number' && gp.bestTimeMs > 0);
});

test('Drift scoring awards 1.5x dirt-oval bonus, ramps multiplier, banks cleanly with nitro boost, and wipes on hard crash', () => {
  // Compare asphalt vs dirt_oval point rate over 1.0s at identical speed & slip
  const gpAsphalt = createGameplayState({});
  const carAsphalt = createVehicleState();
  carAsphalt.isDrifting = true;
  carAsphalt.speed = 30;
  carAsphalt.slipRatio = 0.6;
  carAsphalt.surface = 'asphalt';
  carAsphalt.nitroCharge = 0.5;

  const gpDirt = createGameplayState({});
  const carDirt = createVehicleState();
  carDirt.isDrifting = true;
  carDirt.speed = 30;
  carDirt.slipRatio = 0.6;
  carDirt.surface = 'dirt_oval';
  carDirt.nitroCharge = 0.5;

  for (let i = 0; i < 20; i++) {
    stepGameplayLoop(gpAsphalt, carAsphalt, 0.05);
    stepGameplayLoop(gpDirt, carDirt, 0.05);
  }
  const ratio = gpDirt.liveDriftPoints / gpAsphalt.liveDriftPoints;
  assert.ok(Math.abs(ratio - 1.5) < 0.02, `Expected 1.5x dirt_oval bonus, got ${ratio}`);

  // Sustain drift long enough to ramp multiplier (>= 3x)
  for (let i = 0; i < 40; i++) {
    stepGameplayLoop(gpDirt, carDirt, 0.05);
  }
  assert.ok(gpDirt.driftMultiplier >= 3, `Expected multiplier >= 3, got ${gpDirt.driftMultiplier}`);

  // Exit drift cleanly and wait past the 2.2s grace window to bank score + nitro bonus
  const expectedBank = Math.round(gpDirt.liveDriftPoints * gpDirt.driftMultiplier);
  carDirt.isDrifting = false;
  let bankedEvent = 0;
  for (let i = 0; i < 50; i++) {
    const ev = stepGameplayLoop(gpDirt, carDirt, 0.05);
    if (ev.driftBanked > 0) bankedEvent = ev.driftBanked;
  }
  assert.equal(bankedEvent, expectedBank);
  assert.equal(gpDirt.totalDriftScore, expectedBank);
  assert.equal(gpDirt.liveDriftPoints, 0);
  assert.ok(carDirt.nitroCharge > 0.61, 'Cleanly banking a drift should grant +0.12 nitro bonus');

  // Start another drift and trigger a hard collision (> 0.45) -> wipes unbanked points
  carDirt.isDrifting = true;
  for (let i = 0; i < 15; i++) {
    stepGameplayLoop(gpDirt, carDirt, 0.05);
  }
  assert.ok(gpDirt.liveDriftPoints > 0);
  carDirt.collisionImpact = 0.72;
  const crashEv = stepGameplayLoop(gpDirt, carDirt, 0.05);
  assert.equal(crashEv.driftLost, true);
  assert.equal(gpDirt.liveDriftPoints, 0);
  assert.equal(gpDirt.driftMultiplier, 1);
  assert.equal(gpDirt.driftLost, true);
});
