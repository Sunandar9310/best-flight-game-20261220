// Pelican Post — boot, input, camera, game states and the main loop.
window.PP = window.PP || {};

(function bootPelicanPost() {
  const container = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 12000);
  const world = PP.buildWorld(scene);
  const aircraft = PP.buildAircraft();
  scene.add(aircraft.group);
  const flight = PP.createFlightState();
  const hud = PP.createHud();
  const audio = PP.createAudio();

  let sortie = PP.createSortie(0, world.ringGroup);
  let state = 'title';            // title | flying | complete | crashed
  let view = 'chase';             // chase | cockpit
  let paused = false;
  let elapsed = 0;
  let crashScreenAt = -1;
  let pendingComplete = false;
  let refuelMessageShown = false;
  let lastStallHorn = -10;
  let shotMode = false;
  let shotCameraOffset = null;
  let shotLookAhead = 26;
  const cameraPos = new THREE.Vector3(-900, 340, 1100);

  const titleScreen = document.getElementById('title-screen');
  const completeScreen = document.getElementById('complete-screen');
  const crashScreen = document.getElementById('crash-screen');
  const cockpitOverlay = document.getElementById('cockpit');
  const hudRoot = document.getElementById('hud');

  // ---------- input ----------
  const keys = {};
  const mouse = { x: 0, y: 0, active: false };
  window.addEventListener('keydown', function (event) {
    keys[event.code] = true;
    audio.unlock();
    if (event.code === 'KeyC' && state === 'flying') setView(view === 'chase' ? 'cockpit' : 'chase');
    if (event.code === 'KeyP' && state === 'flying') paused = !paused;
    if (event.code === 'KeyR' && state !== 'title') startMission(sortie.missionIndex);
    if (event.code === 'Enter') {
      if (state === 'title') startMission(0);
      else if (state === 'complete') startMission((sortie.missionIndex + 1) % PP.MISSIONS.length);
      else if (state === 'crashed') startMission(sortie.missionIndex);
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', function (event) { keys[event.code] = false; });
  window.addEventListener('mousemove', function (event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
    mouse.active = true;
  });
  window.addEventListener('mousedown', function () { audio.unlock(); });
  document.querySelectorAll('.mission-btn').forEach(function (button) {
    button.addEventListener('click', function () {
      audio.unlock();
      startMission(Number(button.dataset.mission));
    });
  });
  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function readInput() {
    const input = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, brake: false };
    if (keys.KeyW || keys.ShiftLeft || keys.ShiftRight) input.throttleDelta += 0.55;
    if (keys.KeyS || keys.ControlLeft || keys.ControlRight) input.throttleDelta -= 0.55;
    if (keys.ArrowUp) input.pitch += 1;
    if (keys.ArrowDown) input.pitch -= 1;
    if (keys.ArrowLeft || keys.KeyA) input.roll -= 1;
    if (keys.ArrowRight || keys.KeyD) input.roll += 1;
    if (keys.KeyQ) input.yaw -= 1;
    if (keys.KeyE) input.yaw += 1;
    input.brake = !!keys.KeyB;
    if (mouse.active && !flight.onGround) {
      const dead = 0.09;
      if (Math.abs(mouse.y) > dead) input.pitch += PP.clamp(-mouse.y * 1.35, -1, 1);
      if (Math.abs(mouse.x) > dead) input.roll += PP.clamp(mouse.x * 1.35, -1, 1);
    }
    input.pitch = PP.clamp(input.pitch, -1, 1);
    input.roll = PP.clamp(input.roll, -1, 1);
    return input;
  }

  // ---------- mission flow ----------
  function setView(next) {
    view = next;
    cockpitOverlay.style.display = view === 'cockpit' ? 'block' : 'none';
    aircraft.canopy.visible = view !== 'cockpit';
    // In the cockpit the blur disc reads as the prop; solid blades would
    // freeze as a plank across the windscreen.
    aircraft.propeller.visible = view !== 'cockpit';
  }

  function startMission(index) {
    sortie = PP.createSortie(index, world.ringGroup);
    world.setTimeOfDay(sortie.mission.timeOfDay);
    PP.resetFlightOnRunway(flight, sortie.mission.startFuel);
    state = 'flying';
    paused = false;
    pendingComplete = false;
    refuelMessageShown = false;
    crashScreenAt = -1;
    titleScreen.classList.add('hidden');
    completeScreen.classList.add('hidden');
    crashScreen.classList.add('hidden');
    hudRoot.style.display = 'block';
    setView('chase');
    snapChaseCamera();
    PP.hudShowMessage(hud, sortie.mission.name + ' — throttle up!', elapsed);
    hud.hint.textContent = 'W throttle · mouse or arrows steer · C cockpit · B brake · R restart';
  }

  const flightEvents = {
    onTakeoff: function () {
      if (!sortie.started) {
        sortie.started = true;
        PP.hudShowMessage(hud, 'Airborne — ' + PP.sortieObjectiveText(sortie), elapsed);
      }
      pendingComplete = false;
    },
    onRingCleared: function (count, total, allClear) {
      audio.ringChime(allClear);
      PP.hudShowMessage(hud, allClear
        ? 'ALL RINGS CLEAR — LAND ON RUNWAY 36'
        : 'RING ' + count + '/' + total + '  +500', elapsed);
    },
    onTouchdown: function (quality) {
      audio.touchdownThud(quality === 'FIRM' || quality === 'ROUGH FIELD');
      if (sortie.phase === 'land' && flight.landedOnRunway) {
        pendingComplete = true;
        PP.hudShowMessage(hud, quality + ' TOUCHDOWN — roll to a stop', elapsed);
      } else if (flight.landedOnRunway) {
        PP.hudShowMessage(hud, quality + ' — stop to refuel & repair', elapsed);
      } else if (sortie.phase === 'land') {
        PP.hudShowMessage(hud, quality + ' LANDING — take off and put it on runway 36', elapsed);
      } else {
        PP.hudShowMessage(hud, quality + ' LANDING — hull ' + Math.round(flight.hull) + '%', elapsed);
      }
    },
    onDamage: function (amount, why) {
      PP.hudShowMessage(hud, 'HULL -' + amount + '% — ' + why, elapsed);
    },
    onCrash: function () {
      audio.crashNoise();
      state = 'crashed';
      crashScreenAt = elapsed + 1.0;
    }
  };

  function completeSortie() {
    state = 'complete';
    const timeBonus = Math.max(0, Math.round((sortie.mission.parSeconds - sortie.elapsed) * 10));
    const landing = PP.landingBonus(flight.touchdownQuality);
    const fuelBonus = Math.round(flight.fuel) * 5;
    const hullBonus = Math.round(flight.hull) * 5;
    const ringScore = sortie.rings.length * 500;
    sortie.score = ringScore + timeBonus + landing + fuelBonus + hullBonus;
    document.getElementById('complete-breakdown').innerHTML =
      sortie.mission.name + ' · ' + PP.formatClock(sortie.elapsed) +
      ' (par ' + PP.formatClock(sortie.mission.parSeconds) + ')<br>' +
      'Rings ' + sortie.rings.length + '/' + sortie.rings.length + ' — <b>' + ringScore + '</b><br>' +
      'Time bonus — <b>' + timeBonus + '</b><br>' +
      flight.touchdownQuality + ' landing — <b>' + landing + '</b><br>' +
      'Fuel left ' + Math.round(flight.fuel) + '% — <b>' + fuelBonus + '</b><br>' +
      'Hull ' + Math.round(flight.hull) + '% — <b>' + hullBonus + '</b><br>' +
      'TOTAL — <b>' + sortie.score + '</b>';
    completeScreen.classList.remove('hidden');
    audio.fanfare();
  }

  function showCrashScreen() {
    document.getElementById('crash-reason').innerHTML =
      flight.crashReason + '<br>Rings ' +
      sortie.rings.filter(function (r) { return r.cleared; }).length + '/' +
      sortie.rings.length + ' · score <b>' + sortie.score + '</b>';
    crashScreen.classList.remove('hidden');
  }

  // ---------- camera ----------
  const _offset = new THREE.Vector3();
  const _look = new THREE.Vector3();
  const _camQuat = new THREE.Quaternion();

  function snapChaseCamera() {
    _offset.set(0, 3.6, 15).applyQuaternion(flight.quaternion);
    cameraPos.copy(flight.position).add(_offset);
  }

  function updateCamera(dt) {
    if (state === 'title') {
      const a = elapsed * 0.045;
      camera.position.set(Math.sin(a) * 1080, 350 + Math.sin(elapsed * 0.11) * 40, Math.cos(a) * 1080);
      camera.lookAt(0, 55, 190);
      return;
    }
    if (view === 'cockpit') {
      _offset.set(0, 1.12, -2.05).applyQuaternion(flight.quaternion);
      camera.position.copy(flight.position).add(_offset);
      camera.quaternion.copy(flight.quaternion);
      return;
    }
    if (shotMode && shotCameraOffset) {
      _offset.copy(shotCameraOffset).applyQuaternion(flight.quaternion);
      camera.position.copy(flight.position).add(_offset);
      _look.set(0, 0, -1).applyQuaternion(flight.quaternion);
      camera.lookAt(
        flight.position.x + _look.x * shotLookAhead,
        flight.position.y + 1.4 + _look.y * shotLookAhead,
        flight.position.z + _look.z * shotLookAhead);
      return;
    }
    // Chase cam: follow heading and most of the pitch, a whisper of bank.
    _camQuat.copy(PP.quaternionFromHeadingPitchBank(
      flight.headingDeg, flight.pitchDeg * 0.55, flight.bankDeg * 0.3));
    _offset.set(0, 3.6, 15).applyQuaternion(_camQuat);
    _look.copy(flight.position).add(_offset);
    const blend = 1 - Math.exp(-dt * 4.2);
    cameraPos.lerp(_look, blend);
    camera.position.copy(cameraPos);
    _look.set(0, 0, -1).applyQuaternion(flight.quaternion);
    camera.lookAt(
      flight.position.x + _look.x * 19,
      flight.position.y + 1.5 + _look.y * 19,
      flight.position.z + _look.z * 19);
    const targetFov = 62 + PP.clamp((flight.speed - 42) / 26, 0, 1) * 7;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
      camera.updateProjectionMatrix();
    }
  }

  // ---------- screenshot staging ----------
  const params = new URLSearchParams(window.location.search);
  if (params.has('shot')) {
    shotMode = true;
    const api = {
      startMission: startMission,
      setView: setView,
      setShotCamera: function (offset, lookAhead) {
        shotCameraOffset = offset;
        shotLookAhead = lookAhead;
      },
      flight: flight,
      get sortie() { return sortie; }
    };
    PP.applyShot(Number(params.get('shot')), api);
    hud.hint.style.display = 'none';
    hud.message.style.opacity = '0';
    hud.messageUntil = 0;
  } else {
    hudRoot.style.display = 'none';
    PP.resetFlightOnRunway(flight, 100);
    world.setTimeOfDay('morning');
  }

  // ---------- main loop ----------
  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    if (state === 'flying' && !paused && !shotMode) {
      const input = readInput();
      const subSteps = dt > 1 / 45 ? 2 : 1;
      for (let i = 0; i < subSteps; i++) {
        PP.stepFlight(flight, input, dt / subSteps, flightEvents);
        PP.updateSortie(sortie, flight, dt / subSteps, flightEvents);
      }
      aircraft.setControls(input.pitch, input.roll, input.yaw);
      if (flight.stalled && !flight.onGround && elapsed - lastStallHorn > 0.85) {
        lastStallHorn = elapsed;
        audio.stallHorn();
      }
      // Refuel and repair when stopped on the strip mid-sortie.
      if (flight.onGround && flight.speed < 0.5 && flight.landedOnRunway &&
          sortie.phase === 'rings' && (flight.fuel < 99.5 || flight.hull < 99.5)) {
        flight.fuel = Math.min(100, flight.fuel + dt * 26);
        flight.hull = Math.min(100, flight.hull + dt * 26);
        if (!refuelMessageShown) {
          refuelMessageShown = true;
          PP.hudShowMessage(hud, 'REFUELLING + REPAIRING…', elapsed);
        }
      }
      if (pendingComplete && flight.onGround && flight.speed < 2) {
        pendingComplete = false;
        completeSortie();
      }
    }

    if (state === 'crashed' && crashScreenAt > 0 && elapsed >= crashScreenAt) {
      crashScreenAt = -1;
      showCrashScreen();
    }

    aircraft.group.position.copy(flight.position);
    aircraft.group.quaternion.copy(flight.quaternion);
    const rpm01 = state === 'title' ? 0.12 : (flight.engineOut ? 0 : 0.18 + flight.throttle * 0.82);
    aircraft.update(dt, rpm01, elapsed);
    aircraft.landingLight.intensity = world.lampGlow > 0.5 ? 2.4 : 0.35;

    world.update(dt, elapsed);
    PP.refreshRingVisuals(sortie, elapsed);
    updateCamera(dt);

    if (state !== 'title') {
      PP.updateHud(hud, flight, sortie, elapsed);
      if (view === 'cockpit') PP.drawCockpitGauges(hud, flight);
    }
    audio.update(flight, state === 'flying');
    renderer.render(scene, camera);
  }
  frame();
})();
