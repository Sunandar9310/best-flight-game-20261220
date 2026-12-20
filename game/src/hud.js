// Pelican Post — HUD: compass strip, ALT/SPD/HDG readouts, bars, minimap,
// next-ring pointer, and the lit cockpit instrument panel.
window.PP = window.PP || {};

function el(id) { return document.getElementById(id); }

PP.formatClock = function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
};

PP.createHud = function createHud() {
  const hud = {
    missionName: el('mission-name'),
    objective: el('objective'),
    score: el('score'),
    clock: el('clock'),
    alt: el('alt'),
    spd: el('spd'),
    vsi: el('vsi'),
    hdg: el('hdg-readout'),
    thrPct: el('thr-pct'),
    thrFill: el('thr-fill'), thrVal: el('thr-val'),
    fuelFill: el('fuel-fill'), fuelVal: el('fuel-val'),
    hullFill: el('hull-fill'), hullVal: el('hull-val'),
    compass: el('compass').getContext('2d'),
    minimap: el('minimap').getContext('2d'),
    gauges: el('gauges').getContext('2d'),
    ringArrow: el('ring-arrow'),
    ringDist: el('ring-dist'),
    message: el('message'),
    warning: el('warning'),
    hint: el('hint'),
    messageUntil: 0,
    cache: {}
  };
  hud.minimapBase = renderMinimapBase();
  return hud;
};

function setText(hud, key, node, text) {
  if (hud.cache[key] !== text) {
    hud.cache[key] = text;
    node.textContent = text;
  }
}

function renderMinimapBase() {
  const size = 176;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(10,52,84,0.92)';
  ctx.fillRect(0, 0, size, size);
  const extent = 1080;
  const cell = 4;
  for (let py = 0; py < size; py += cell) {
    for (let px = 0; px < size; px += cell) {
      const x = (px / size - 0.5) * 2 * extent;
      const z = (py / size - 0.5) * 2 * extent;
      const h = PP.islandHeight(x, z);
      if (h < 0.5) continue;
      ctx.fillStyle = h < 3 ? '#e8d29a' : h < 45 ? '#5da34c' : h < 105 ? '#3f7f3e' : '#8a8378';
      ctx.fillRect(px, py, cell, cell);
    }
  }
  // Runway strip and town dot.
  const toMap = function (x, z) {
    return [(x / (2 * extent) + 0.5) * size, (z / (2 * extent) + 0.5) * size];
  };
  const r = PP.RUNWAY;
  const a = toMap(r.cx, r.northZ), b = toMap(r.cx, r.southZ);
  ctx.strokeStyle = '#f4f6f2';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  const town = toMap(PP.TOWN.cx, PP.TOWN.cz);
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath(); ctx.arc(town[0], town[1], 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('N', size / 2, 15);
  return canvas;
}

function drawCompass(ctx, headingDeg) {
  const w = 540, h = 46, pxPerDeg = 3.1;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(6,26,43,0.55)';
  ctx.beginPath();
  ctx.roundRect(0, 2, w, 34, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,255,0.45)';
  ctx.stroke();
  ctx.textAlign = 'center';
  for (let d = -90; d <= 90; d += 5) {
    const heading = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (d - (headingDeg - Math.round(headingDeg / 5) * 5)) * pxPerDeg;
    if (x < 8 || x > w - 8) continue;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? '#ffffff' : 'rgba(190,230,255,0.6)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, major ? 18 : 24);
    ctx.stroke();
    if (major) {
      const label = heading === 0 ? 'N' : heading === 90 ? 'E' :
        heading === 180 ? 'S' : heading === 270 ? 'W' : String(heading / 10).padStart(2, '0');
      ctx.fillStyle = heading % 90 === 0 ? '#ffd23e' : '#eaf6ff';
      ctx.font = '800 15px Arial';
      ctx.fillText(label, x, 16);
    }
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 36);
  ctx.lineTo(w / 2 + 8, 36);
  ctx.lineTo(w / 2, 45);
  ctx.closePath();
  ctx.fill();
}

function drawMinimap(hud, flight, sortie, elapsed) {
  const ctx = hud.minimap;
  const size = 176, extent = 1080;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(hud.minimapBase, 0, 0);
  const toMap = function (x, z) {
    return [(x / (2 * extent) + 0.5) * size, (z / (2 * extent) + 0.5) * size];
  };
  sortie.rings.forEach(function (ring, i) {
    if (ring.cleared) return;
    const p = toMap(ring.center.x, ring.center.z);
    const isNext = i === sortie.nextIndex && sortie.phase === 'rings';
    ctx.strokeStyle = isNext ? '#ffd23e' : 'rgba(255,210,62,0.55)';
    ctx.lineWidth = isNext ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.arc(p[0], p[1], isNext ? 6 + Math.sin(elapsed * 5) * 1.6 : 4.5, 0, Math.PI * 2);
    ctx.stroke();
  });
  if (sortie.phase === 'land') {
    const p = toMap(PP.RUNWAY.cx, PP.RUNWAY.southZ);
    ctx.strokeStyle = '#39ff7a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(p[0], p[1], 7 + Math.sin(elapsed * 5) * 1.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  const plane = toMap(flight.position.x, flight.position.z);
  ctx.save();
  ctx.translate(plane[0], plane[1]);
  ctx.rotate(THREE.MathUtils.degToRad(flight.headingDeg));
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#14608f';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

PP.hudShowMessage = function hudShowMessage(hud, text, nowSeconds) {
  hud.message.textContent = text;
  hud.message.style.opacity = '1';
  hud.messageUntil = nowSeconds + 2.4;
};

PP.updateHud = function updateHud(hud, flight, sortie, elapsed) {
  const altFt = Math.round(flight.position.y * 3.281);
  const spdKt = Math.round(flight.speed * 1.944);
  setText(hud, 'alt', hud.alt, String(altFt));
  setText(hud, 'spd', hud.spd, String(spdKt));
  const vsiFpm = Math.round(flight.verticalSpeed * 196.85 / 10) * 10;
  setText(hud, 'vsi', hud.vsi,
    (vsiFpm >= 0 ? '▲ ' : '▼ ') + Math.abs(vsiFpm) + ' FT/MIN');
  const hdgText = String(Math.round(flight.headingDeg) % 360).padStart(3, '0') + '°';
  if (hud.cache.hdg !== hdgText) {
    hud.cache.hdg = hdgText;
    hud.hdg.innerHTML = hdgText + ' <span class="unit">HDG</span>';
  }
  setText(hud, 'score', hud.score, String(sortie.score));
  setText(hud, 'clock', hud.clock, PP.formatClock(sortie.elapsed));
  setText(hud, 'objective', hud.objective, PP.sortieObjectiveText(sortie));
  setText(hud, 'mission', hud.missionName,
    'MISSION ' + (sortie.missionIndex + 1) + ' · ' + sortie.mission.name);

  const thr = Math.round(flight.throttle * 100);
  hud.thrFill.style.width = thr + '%';
  setText(hud, 'thr', hud.thrVal, thr + '%');
  setText(hud, 'thrpct', hud.thrPct, thr + '%');
  const fuel = Math.round(flight.fuel);
  hud.fuelFill.style.width = fuel + '%';
  hud.fuelFill.style.background = fuel < 20
    ? 'linear-gradient(90deg,#ff4438,#ff8a5e)' : '';
  setText(hud, 'fuel', hud.fuelVal, fuel + '%');
  const hull = Math.round(flight.hull);
  hud.hullFill.style.width = hull + '%';
  hud.hullFill.style.background = hull < 35
    ? 'linear-gradient(90deg,#ff4438,#ffb35e)' : '';
  setText(hud, 'hull', hud.hullVal, hull + '%');

  drawCompass(hud.compass, flight.headingDeg);
  drawMinimap(hud, flight, sortie, elapsed);

  // Pointer to the next objective, relative to the nose.
  let target = null, targetLabel = '';
  if (sortie.phase === 'rings') {
    target = sortie.rings[sortie.nextIndex].center;
    targetLabel = 'RING';
  } else if (sortie.phase === 'land') {
    target = new THREE.Vector3(PP.RUNWAY.cx, PP.RUNWAY.elev, PP.RUNWAY.southZ);
    targetLabel = 'RWY 36';
  }
  if (target && !flight.crashed) {
    const dx = target.x - flight.position.x;
    const dz = target.z - flight.position.z;
    const dist = Math.hypot(dx, dz, target.y - flight.position.y);
    const bearing = (THREE.MathUtils.radToDeg(Math.atan2(dx, -dz)) + 360) % 360;
    let rel = bearing - flight.headingDeg;
    while (rel > 180) rel -= 360;
    while (rel < -180) rel += 360;
    hud.ringArrow.style.display = 'block';
    hud.ringArrow.style.transform =
      'translate(-50%,-50%) rotate(' + rel.toFixed(1) + 'deg) translateY(-96px)';
    hud.ringDist.style.display = 'block';
    setText(hud, 'ringdist', hud.ringDist,
      targetLabel + ' ' + (dist >= 1000
        ? (dist / 1000).toFixed(1) + ' KM' : Math.round(dist) + ' M'));
  } else {
    hud.ringArrow.style.display = 'none';
    hud.ringDist.style.display = 'none';
  }

  if (elapsed > hud.messageUntil) hud.message.style.opacity = '0';

  let warning = '';
  if (flight.stalled && !flight.onGround) warning = '⚠ STALL';
  else if (flight.engineOut && !flight.onGround) warning = '⚠ ENGINE OUT — GLIDE HOME';
  else if (flight.fuel < 15 && !flight.onGround) warning = '⚠ LOW FUEL';
  hud.warning.style.display = warning ? 'block' : 'none';
  if (warning) {
    setText(hud, 'warning', hud.warning, warning);
    hud.warning.style.opacity = (elapsed % 0.9) < 0.62 ? '1' : '0.25';
  }
};

// ---------- cockpit instrument panel ----------
function dialFace(ctx, cx, cy, r, label) {
  const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.22);
  glow.addColorStop(0, 'rgba(255,190,90,0.20)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10161c';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a5866';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,205,120,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  ctx.font = '800 13px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.62);
}

function needle(ctx, cx, cy, r, angleRad, color) {
  ctx.strokeStyle = color || '#ff8a3d';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.sin(angleRad) * r * 0.18, cy + Math.cos(angleRad) * r * 0.18);
  ctx.lineTo(cx + Math.sin(angleRad) * r * 0.8, cy - Math.cos(angleRad) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#e8eef2';
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
}

function dialTicks(ctx, cx, cy, r, count, startDeg, sweepDeg, labels) {
  ctx.textAlign = 'center';
  for (let i = 0; i <= count; i++) {
    const a = THREE.MathUtils.degToRad(startDeg + (sweepDeg * i) / count);
    const major = labels && labels[i] !== undefined;
    ctx.strokeStyle = '#eaf6ff';
    ctx.lineWidth = major ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * r * (major ? 0.74 : 0.82), cy - Math.cos(a) * r * (major ? 0.74 : 0.82));
    ctx.lineTo(cx + Math.sin(a) * r * 0.92, cy - Math.cos(a) * r * 0.92);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 16px Arial';
      ctx.fillText(labels[i], cx + Math.sin(a) * r * 0.58, cy - Math.cos(a) * r * 0.58 + 6);
    }
  }
}

PP.drawCockpitGauges = function drawCockpitGauges(hud, flight) {
  const ctx = hud.gauges;
  ctx.clearRect(0, 0, 720, 210);
  const cy = 96, r = 74;
  const centres = [82, 198, 314, 430, 546, 652];
  const spdKt = flight.speed * 1.944;
  const altFt = flight.position.y * 3.281;

  // Airspeed 0..140 kt.
  dialFace(ctx, centres[0], cy, r, 'KNOTS');
  dialTicks(ctx, centres[0], cy, r, 14, -135, 270,
    { 0: '0', 2: '20', 4: '40', 6: '60', 8: '80', 10: '100', 12: '120', 14: '140' });
  ctx.strokeStyle = '#39ff7a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(centres[0], cy, r * 0.87,
    THREE.MathUtils.degToRad(-135 + 270 * (34 / 140) - 90),
    THREE.MathUtils.degToRad(-135 + 270 * (105 / 140) - 90));
  ctx.stroke();
  needle(ctx, centres[0], cy, r, THREE.MathUtils.degToRad(-135 + 270 * PP.clamp(spdKt, 0, 140) / 140));

  // Altimeter: long needle per 1000 ft, short per 10000, digital window.
  dialFace(ctx, centres[1], cy, r, 'ALT FT');
  dialTicks(ctx, centres[1], cy, r, 10, 0, 360,
    { 0: '0', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9' });
  needle(ctx, centres[1], cy, r * 0.62, THREE.MathUtils.degToRad((altFt % 10000) / 10000 * 360), '#ffd23e');
  needle(ctx, centres[1], cy, r, THREE.MathUtils.degToRad((altFt % 1000) / 1000 * 360));
  ctx.fillStyle = '#0a2e1a';
  ctx.fillRect(centres[1] - 30, cy + 18, 60, 22);
  ctx.fillStyle = '#7dffb0';
  ctx.font = '800 17px monospace';
  ctx.fillText(String(Math.round(altFt)), centres[1], cy + 35);

  // Attitude indicator.
  const ax = centres[2];
  dialFace(ctx, ax, cy, r, 'ATTITUDE');
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, cy, r - 6, 0, Math.PI * 2); ctx.clip();
  ctx.translate(ax, cy);
  ctx.rotate(THREE.MathUtils.degToRad(flight.bankDeg));
  const pitchPx = PP.clamp(flight.pitchDeg, -35, 35) * 1.7;
  ctx.fillStyle = '#3d8fd1';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r - pitchPx + 0);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r, pitchPx - 1.5, r * 2, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const ladder of [-20, -10, 10, 20]) {
    const y = pitchPx - ladder * 1.7;
    ctx.fillRect(-22, y - 1, 44, 2);
  }
  ctx.restore();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax - 40, cy); ctx.lineTo(ax - 13, cy); ctx.lineTo(ax - 13, cy + 9);
  ctx.moveTo(ax + 40, cy); ctx.lineTo(ax + 13, cy); ctx.lineTo(ax + 13, cy + 9);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(ax, cy, 4.5, 0, Math.PI * 2); ctx.fill();

  // Heading card.
  dialFace(ctx, centres[3], cy, r, 'HEADING');
  ctx.save();
  ctx.translate(centres[3], cy);
  ctx.rotate(-THREE.MathUtils.degToRad(flight.headingDeg));
  const cards = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  cards.forEach(function (label, i) {
    const a = THREE.MathUtils.degToRad(i * 30);
    ctx.fillStyle = i % 3 === 0 ? '#ffd23e' : '#ffffff';
    ctx.font = '800 17px Arial';
    ctx.fillText(label, Math.sin(a) * r * 0.66, -Math.cos(a) * r * 0.66 + 6);
    ctx.strokeStyle = '#eaf6ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * r * 0.82, -Math.cos(a) * r * 0.82);
    ctx.lineTo(Math.sin(a) * r * 0.92, -Math.cos(a) * r * 0.92);
    ctx.stroke();
  });
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(centres[3] - 8, cy - r + 2);
  ctx.lineTo(centres[3] + 8, cy - r + 2);
  ctx.lineTo(centres[3], cy - r + 15);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px monospace';
  ctx.fillText(String(Math.round(flight.headingDeg) % 360).padStart(3, '0') + '°', centres[3], cy + 8);

  // Throttle / RPM.
  dialFace(ctx, centres[4], cy, r, 'THROTTLE');
  dialTicks(ctx, centres[4], cy, r, 10, -135, 270,
    { 0: '0', 5: '50', 10: '100' });
  needle(ctx, centres[4], cy, r, THREE.MathUtils.degToRad(-135 + 270 * flight.throttle));

  // Fuel.
  dialFace(ctx, centres[5], cy, r, 'FUEL');
  dialTicks(ctx, centres[5], cy, r, 8, -120, 240,
    { 0: 'E', 4: '½', 8: 'F' });
  ctx.strokeStyle = '#ff4438';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(centres[5], cy, r * 0.87,
    THREE.MathUtils.degToRad(-120 - 90), THREE.MathUtils.degToRad(-120 + 240 * 0.15 - 90));
  ctx.stroke();
  needle(ctx, centres[5], cy, r, THREE.MathUtils.degToRad(-120 + 240 * flight.fuel / 100));
};
