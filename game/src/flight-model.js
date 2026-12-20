// Pelican Post — arcade flight model with real discipline:
// throttle, stall, coordinated turns, fuel burn, hull damage, landings.
window.PP = window.PP || {};

PP.STALL_SPEED = 17.5;      // m/s; below this the wing gives up
PP.GEAR_HEIGHT = 2.25;      // metres from fuselage centre to tyre contact

PP.createFlightState = function createFlightState() {
  return {
    position: new THREE.Vector3(PP.RUNWAY.cx, PP.RUNWAY.elev + PP.GEAR_HEIGHT, 638),
    quaternion: new THREE.Quaternion(),
    speed: 0,
    throttle: 0,
    fuel: 100,
    hull: 100,
    onGround: true,
    crashed: false,
    crashReason: '',
    stalled: false,
    engineOut: false,
    verticalSpeed: 0,
    headingDeg: 0,
    pitchDeg: 0,
    bankDeg: 0,
    touchdownQuality: null,
    landedOnRunway: false,
    distanceFlown: 0
  };
};

PP.resetFlightOnRunway = function resetFlightOnRunway(state, fuel) {
  state.position.set(PP.RUNWAY.cx, PP.RUNWAY.elev + PP.GEAR_HEIGHT, 638);
  state.quaternion.identity();
  state.speed = 0;
  state.throttle = 0;
  state.fuel = fuel;
  state.hull = 100;
  state.onGround = true;
  state.crashed = false;
  state.crashReason = '';
  state.stalled = false;
  state.engineOut = false;
  state.verticalSpeed = 0;
  state.touchdownQuality = null;
  state.landedOnRunway = false;
  state.distanceFlown = 0;
};

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _quat = new THREE.Quaternion();

function rotateLocal(state, axisX, axisY, axisZ, angle) {
  _axis.set(axisX, axisY, axisZ);
  _quat.setFromAxisAngle(_axis, angle);
  state.quaternion.multiply(_quat).normalize();
}

function refreshAttitude(state) {
  _forward.set(0, 0, -1).applyQuaternion(state.quaternion);
  _right.set(1, 0, 0).applyQuaternion(state.quaternion);
  state.headingDeg = (THREE.MathUtils.radToDeg(Math.atan2(_forward.x, -_forward.z)) + 360) % 360;
  state.pitchDeg = THREE.MathUtils.radToDeg(Math.asin(PP.clamp(_forward.y, -1, 1)));
  state.bankDeg = THREE.MathUtils.radToDeg(Math.asin(PP.clamp(-_right.y, -1, 1)));
  return _forward;
}

// input: { pitch, roll, yaw } each -1..1 (pitch + = climb, roll + = bank right,
// yaw + = rudder right), throttleDelta per second, brake boolean.
// events: { onTouchdown(quality), onCrash(reason), onDamage(amount, why) }
PP.stepFlight = function stepFlight(state, input, dt, events) {
  if (state.crashed) return;
  const forward = refreshAttitude(state);
  const bankRad = THREE.MathUtils.degToRad(state.bankDeg);
  const pitchRad = THREE.MathUtils.degToRad(state.pitchDeg);

  state.throttle = PP.clamp(state.throttle + input.throttleDelta * dt, 0, 1);
  state.engineOut = state.fuel <= 0;
  const thrust01 = state.engineOut ? 0 : state.throttle;
  if (!state.onGround || state.throttle > 0.02) {
    state.fuel = Math.max(0, state.fuel - (0.14 + thrust01 * 0.36) * dt);
  }

  if (state.onGround) {
    stepGroundRoll(state, input, dt, thrust01, events);
    refreshAttitude(state);
    return;
  }

  // --- airborne ---
  const authority = PP.clamp(state.speed / 27, 0.22, 1);
  state.stalled = state.speed < PP.STALL_SPEED;

  let pitchRate = input.pitch * 0.6 * authority;
  if (state.stalled) pitchRate -= (PP.STALL_SPEED - state.speed) * 0.045;
  rotateLocal(state, 1, 0, 0, pitchRate * dt);

  // Roll with dihedral stability: the wing wants to level itself, and
  // fights hard past about 55 degrees so a spiral dive stays recoverable.
  const stabilise = Math.abs(input.roll) < 0.05 ? 0.55 : 0.3;
  let rollRate = input.roll * 1.35 * authority - bankRad * stabilise;
  if (Math.abs(bankRad) > 0.95) {
    rollRate -= Math.sign(bankRad) * (Math.abs(bankRad) - 0.95) * 5.0;
  }
  rotateLocal(state, 0, 0, 1, -rollRate * dt);
  rotateLocal(state, 0, 1, 0, -input.yaw * 0.34 * authority * dt);

  // Coordinated turn: banked lift swings the nose around.
  const turnRate = 9.8 * Math.tan(PP.clamp(bankRad, -1.05, 1.05)) / Math.max(state.speed, 13);
  _axis.set(0, 1, 0);
  _quat.setFromAxisAngle(_axis, -turnRate * dt);
  state.quaternion.premultiply(_quat).normalize();

  refreshAttitude(state);

  const thrust = thrust01 * 10.6 * Math.max(0, 1 - state.speed / 96);
  const drag = 0.0019 * state.speed * state.speed;
  const gravityAlongPath = -9.8 * Math.sin(pitchRad);
  state.speed = Math.max(0, state.speed + (thrust - drag + gravityAlongPath) * dt);

  const liftFactor = PP.clamp((state.speed - 11) / (PP.STALL_SPEED - 11), 0, 1);
  let sink = (1 - liftFactor) * 7.5;
  if (Math.abs(bankRad) > 1.05) sink += (Math.abs(bankRad) - 1.05) * 5;

  state.verticalSpeed = forward.y * state.speed - sink;
  state.position.addScaledVector(forward, state.speed * dt);
  state.position.y -= sink * dt;
  state.distanceFlown += state.speed * dt;

  // Keep the sortie over the island chart.
  const range = Math.hypot(state.position.x, state.position.z);
  if (range > 2600) {
    state.position.x *= 2600 / range;
    state.position.z *= 2600 / range;
  }
  if (state.position.y > 620) state.position.y = 620;

  const groundY = PP.islandHeight(state.position.x, state.position.z);
  if (state.position.y - PP.GEAR_HEIGHT <= groundY) {
    handleTouchdown(state, groundY, events);
  }
};

function stepGroundRoll(state, input, dt, thrust01, events) {
  const forward = refreshAttitude(state);
  const thrust = thrust01 * 10.6 * Math.max(0, 1 - state.speed / 96);
  const drag = 0.0019 * state.speed * state.speed;
  const rolling = state.speed > 0.1 ? 1.1 : 0;
  const braking = input.brake ? 7.5 : 0;
  state.speed = Math.max(0, state.speed + (thrust - drag - rolling - braking) * dt);
  if (state.throttle < 0.03 && state.speed < 0.4) state.speed = 0;

  // Nosewheel steering at taxi speed, rudder as speed builds.
  const steer = (input.yaw + input.roll * 0.6) * PP.clamp(state.speed / 14, 0, 1) * 0.5;
  _axis.set(0, 1, 0);
  _quat.setFromAxisAngle(_axis, -steer * dt);
  state.quaternion.premultiply(_quat).normalize();

  // Settle wings level and nose level on the gear.
  refreshAttitude(state);
  rotateLocal(state, 1, 0, 0, -THREE.MathUtils.degToRad(state.pitchDeg) * Math.min(1, dt * 3));
  rotateLocal(state, 0, 0, 1, THREE.MathUtils.degToRad(state.bankDeg) * Math.min(1, dt * 3));

  state.position.addScaledVector(forward, state.speed * dt);
  const groundY = PP.islandHeight(state.position.x, state.position.z);
  state.position.y = groundY + PP.GEAR_HEIGHT;
  state.verticalSpeed = 0;
  state.stalled = false;
  state.distanceFlown += state.speed * dt;

  // Rotate and lift off; rolling off the strip into the sea is a crash.
  if (state.speed > 21 && input.pitch > 0.25) {
    state.onGround = false;
    state.position.y += 0.4;
    rotateLocal(state, 1, 0, 0, 0.1);
    if (events.onTakeoff) events.onTakeoff();
  } else if (groundY < 0.3 && state.speed > 4) {
    crash(state, 'You rolled off the strip into the sea.', events);
  }
}

function handleTouchdown(state, groundY, events) {
  const sinkRate = -state.verticalSpeed;
  const bankAbs = Math.abs(state.bankDeg);
  const heading = state.headingDeg;
  const aligned = heading < 28 || heading > 332 || (heading > 152 && heading < 208);
  const onStrip = PP.onRunway(state.position.x, state.position.z);

  if (groundY < 0.4) {
    crash(state, sinkRate > 6
      ? 'You slammed into the sea off the Isle of Tern.'
      : 'You ditched in the sea. The mail is soggy.', events);
    return;
  }
  if (onStrip && aligned && sinkRate < 4.2 && bankAbs < 22 && state.speed < 46) {
    state.onGround = true;
    state.landedOnRunway = true;
    state.position.y = groundY + PP.GEAR_HEIGHT;
    state.touchdownQuality = sinkRate < 1.15 ? 'GREASED' : sinkRate < 2.4 ? 'SMOOTH' : 'FIRM';
    if (state.touchdownQuality === 'FIRM') damage(state, 5, 'a firm arrival', events);
    if (events.onTouchdown) events.onTouchdown(state.touchdownQuality);
    return;
  }
  if (sinkRate < 2.1 && bankAbs < 18 && state.speed < 31) {
    state.onGround = true;
    state.landedOnRunway = false;
    state.position.y = groundY + PP.GEAR_HEIGHT;
    state.touchdownQuality = 'ROUGH FIELD';
    damage(state, 14, 'a rough field landing', events);
    if (events.onTouchdown) events.onTouchdown(state.touchdownQuality);
    return;
  }
  let reason = 'You flew into the hillside.';
  if (onStrip && !aligned) reason = 'You touched down sideways across the strip.';
  else if (onStrip && sinkRate >= 4.2) reason = 'You dropped it in from too high and the gear folded.';
  else if (bankAbs >= 22) reason = 'A wingtip dug in and cartwheeled the plane.';
  else if (state.speed >= 46) reason = 'Far too fast — you ran out of island.';
  crash(state, reason, events);
}

function damage(state, amount, why, events) {
  state.hull = Math.max(0, state.hull - amount);
  if (events.onDamage) events.onDamage(amount, why);
  if (state.hull <= 0 && !state.crashed) {
    crash(state, 'The airframe gave up after ' + why + '.', events);
  }
}

function crash(state, reason, events) {
  state.crashed = true;
  state.crashReason = reason;
  state.speed = 0;
  state.throttle = 0;
  if (events.onCrash) events.onCrash(reason);
}
