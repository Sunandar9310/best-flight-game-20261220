// Pelican Post — screenshot staging (?shot=1..4).
// Each shot poses the real game mid-sortie: real terrain, real HUD, real rings.
window.PP = window.PP || {};

PP.quaternionFromHeadingPitchBank = function quaternionFromHeadingPitchBank(headingDeg, pitchDeg, bankDeg) {
  const yaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0), -THREE.MathUtils.degToRad(headingDeg));
  const pitch = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(pitchDeg));
  const roll = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1), -THREE.MathUtils.degToRad(bankDeg));
  return yaw.multiply(pitch).multiply(roll);
};

function poseFlight(flight, spec) {
  flight.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
  flight.quaternion.copy(PP.quaternionFromHeadingPitchBank(spec.heading, spec.pitch, spec.bank));
  flight.speed = spec.speed;
  flight.throttle = spec.throttle;
  flight.fuel = spec.fuel;
  flight.hull = spec.hull;
  flight.onGround = false;
  flight.crashed = false;
  flight.stalled = false;
  flight.engineOut = false;
  flight.headingDeg = spec.heading;
  flight.pitchDeg = spec.pitch;
  flight.bankDeg = spec.bank;
  flight.verticalSpeed = Math.sin(THREE.MathUtils.degToRad(spec.pitch)) * spec.speed;
}

function markRingsCleared(sortie, count) {
  sortie.rings.forEach(function (ring, i) {
    ring.cleared = i < count;
    ring.clearedAt = -10;
    ring.group.visible = i >= count;
  });
  sortie.nextIndex = count;
  sortie.score = count * 500;
  sortie.phase = count >= sortie.rings.length ? 'land' : 'rings';
  sortie.started = true;
}

PP.SHOT_SPECS = {
  // Cover: morning chase view over the west coast, ring ahead, town beyond.
  1: {
    mission: 0, view: 'chase', ringsCleared: 3, elapsed: 74,
    flight: { pos: [-648, 152, 428], heading: 117, pitch: -3, bank: -13,
      speed: 45, throttle: 0.68, fuel: 84, hull: 100 },
    cameraOffset: [6.2, 3.1, 15], lookAhead: 24
  },
  // Cockpit at dusk: lit gauges, ring ahead over the hills.
  2: {
    mission: 2, view: 'cockpit', ringsCleared: 1, elapsed: 41,
    flight: { pos: [205, 172, -38], heading: 51, pitch: -6, bank: 8,
      speed: 43, throttle: 0.62, fuel: 71, hull: 100 },
    cameraOffset: [0, 0, 0], lookAhead: 0
  },
  // Midday mission: banked hard, threading the low coastal ring.
  3: {
    mission: 1, view: 'chase', ringsCleared: 2, elapsed: 63,
    flight: { pos: [-670, 97, 246], heading: 163, pitch: -3, bank: 40,
      speed: 47, throttle: 0.74, fuel: 76, hull: 94 },
    cameraOffset: [-11, 4.4, 16.5], lookAhead: 21
  },
  // Dusk final approach to runway 36, lights on, town to the left.
  4: {
    mission: 2, view: 'chase', ringsCleared: 7, elapsed: 204,
    flight: { pos: [174, 43, 908], heading: 1, pitch: -4, bank: -3,
      speed: 30, throttle: 0.34, fuel: 39, hull: 100 },
    cameraOffset: [8, 8.6, 19], lookAhead: 62
  }
};

PP.applyShot = function applyShot(shotNumber, api) {
  const spec = PP.SHOT_SPECS[shotNumber];
  if (!spec) return false;
  api.startMission(spec.mission);
  markRingsCleared(api.sortie, spec.ringsCleared);
  api.sortie.elapsed = spec.elapsed;
  poseFlight(api.flight, spec.flight);
  api.setView(spec.view);
  api.setShotCamera(
    new THREE.Vector3(spec.cameraOffset[0], spec.cameraOffset[1], spec.cameraOffset[2]),
    spec.lookAhead);
  return true;
};
