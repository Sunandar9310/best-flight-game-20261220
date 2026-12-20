// Pelican Post — the three mail sorties over the Isle of Tern.
// Each sortie: thread the rings in order, then land on runway 36.
window.PP = window.PP || {};

PP.MISSIONS = [
  {
    name: 'MORNING POST',
    timeOfDay: 'morning',
    parSeconds: 165,
    startFuel: 100,
    ringRadius: 27,
    brief: 'Dawn patrol: five wide rings around the island, then home for breakfast.',
    rings: [
      { pos: [-120, 112, -60], heading: 315 },
      { pos: [-520, 142, -260], heading: 270 },
      { pos: [-660, 135, 60], heading: 195 },
      { pos: [-430, 105, 560], heading: 118 },
      { pos: [170, 94, 935], heading: 122 }
    ]
  },
  {
    name: 'HARBOR RUN',
    timeOfDay: 'midday',
    parSeconds: 185,
    startFuel: 100,
    ringRadius: 23,
    brief: 'Six tighter rings, low over the harbor and the rooftops of Tern Town.',
    rings: [
      { pos: [60, 98, 210], heading: 332 },
      { pos: [-335, 132, -60], heading: 268 },
      { pos: [-645, 82, 330], heading: 164 },
      { pos: [-185, 64, 705], heading: 96 },
      { pos: [475, 88, 645], heading: 58 },
      { pos: [170, 82, 908], heading: 225 }
    ]
  },
  {
    name: 'DUSK DELIVERY',
    timeOfDay: 'dusk',
    parSeconds: 232,
    startFuel: 78,
    ringRadius: 21,
    brief: 'Seven rings in the last light on a short tank. Throttle discipline pays.',
    rings: [
      { pos: [170, 98, -190], heading: 0 },
      { pos: [525, 172, -300], heading: 56 },
      { pos: [765, 122, 185], heading: 162 },
      { pos: [435, 78, 705], heading: 236 },
      { pos: [-65, 60, 765], heading: 270 },
      { pos: [-565, 112, 425], heading: 322 },
      { pos: [170, 88, 925], heading: 124 }
    ]
  }
];

PP.createSortie = function createSortie(missionIndex, ringGroup) {
  const mission = PP.MISSIONS[missionIndex];
  while (ringGroup.children.length) ringGroup.remove(ringGroup.children[0]);
  const rings = mission.rings.map(function (spec) {
    const ring = PP.makeRing(
      new THREE.Vector3(spec.pos[0], spec.pos[1], spec.pos[2]),
      spec.heading, mission.ringRadius);
    ring.cleared = false;
    ring.prevSide = null;
    ringGroup.add(ring.group);
    return ring;
  });
  return {
    missionIndex: missionIndex,
    mission: mission,
    rings: rings,
    nextIndex: 0,
    phase: 'rings',           // 'rings' -> 'land' -> 'done'
    score: 0,
    elapsed: 0,
    started: false
  };
};

PP.sortieObjectiveText = function sortieObjectiveText(sortie) {
  if (sortie.phase === 'rings') {
    return 'Fly through Ring ' + (sortie.nextIndex + 1) + ' of ' + sortie.rings.length;
  }
  if (sortie.phase === 'land') return 'All rings clear — land on runway 36';
  return 'Sortie complete';
};

// Ring visuals: next ring glows and pulses with a light pillar, the rest wait
// dimmer, cleared rings flash green and fade away.
PP.refreshRingVisuals = function refreshRingVisuals(sortie, elapsed) {
  sortie.rings.forEach(function (ring, i) {
    if (ring.cleared) {
      ring.torus.material.color.setHex(0x39ff7a);
      ring.inner.material.color.setHex(0xd6ffe2);
      ring.halo.material.opacity = 0.25;
      ring.pillar.visible = false;
      const fade = Math.max(0.001, 1 - (elapsed - ring.clearedAt) * 0.8);
      ring.group.scale.setScalar(1 + (1 - fade) * 0.35);
      ring.group.visible = fade > 0.02;
    } else if (i === sortie.nextIndex && sortie.phase === 'rings') {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
      ring.torus.material.color.setHex(0xffc93e);
      ring.inner.material.color.setHex(0xfff3c4);
      ring.halo.material.opacity = 0.55 + pulse * 0.3;
      ring.pillar.visible = true;
      ring.pillar.material.opacity = 0.045 + pulse * 0.045;
      ring.group.scale.setScalar(1 + pulse * 0.035);
      ring.group.visible = true;
    } else {
      ring.torus.material.color.setHex(0xd9a83e);
      ring.inner.material.color.setHex(0xe8d9a8);
      ring.halo.material.opacity = 0.28;
      ring.pillar.visible = false;
      ring.group.scale.setScalar(1);
      ring.group.visible = true;
    }
  });
};

const _toPlane = new THREE.Vector3();

// Returns true on the frame a ring is cleared.
PP.updateSortie = function updateSortie(sortie, flight, dt, events) {
  if (sortie.started && sortie.phase !== 'done') sortie.elapsed += dt;
  if (sortie.phase !== 'rings' || flight.onGround) return false;
  const ring = sortie.rings[sortie.nextIndex];
  _toPlane.copy(flight.position).sub(ring.center);
  const side = _toPlane.dot(ring.normal);
  let cleared = false;
  if (ring.prevSide !== null && ring.prevSide < 0 && side >= 0) {
    const t = -ring.prevSide / Math.max(0.0001, side - ring.prevSide);
    const crossDist = _toPlane.length() * 0 + Math.sqrt(Math.max(0,
      _toPlane.lengthSq() - side * side));
    if (crossDist < ring.radius * 0.98 && t >= 0 && t <= 1.6) cleared = true;
  }
  ring.prevSide = side;
  if (cleared) {
    ring.cleared = true;
    ring.clearedAt = sortie.elapsed;
    sortie.score += 500;
    sortie.nextIndex++;
    if (sortie.nextIndex >= sortie.rings.length) sortie.phase = 'land';
    if (events.onRingCleared) {
      events.onRingCleared(sortie.nextIndex, sortie.rings.length, sortie.phase === 'land');
    }
  }
  return cleared;
};

PP.landingBonus = function landingBonus(quality) {
  if (quality === 'GREASED') return 1000;
  if (quality === 'SMOOTH') return 650;
  if (quality === 'FIRM') return 350;
  return 0;
};
