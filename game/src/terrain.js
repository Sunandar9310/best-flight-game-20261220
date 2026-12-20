// Pelican Post — the Isle of Tern: sky, sea, island, town, airfield, rings.
// Everything is procedural geometry and canvas textures; no external assets.
window.PP = window.PP || {};

PP.canvasTexture = function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
};

function buildSkyDome() {
  const uniforms = {
    zenith: { value: new THREE.Color(0x3d8fd1) },
    horizon: { value: new THREE.Color(0xffe3c0) },
    sunDirection: { value: new THREE.Vector3(1, 0.35, 0.2).normalize() },
    sunColor: { value: new THREE.Color(0xffe0b0) }
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 zenith; uniform vec3 horizon;',
      'uniform vec3 sunDirection; uniform vec3 sunColor;',
      'varying vec3 vDir;',
      'void main() {',
      '  float h = clamp(vDir.y, -0.08, 1.0);',
      '  vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.52));',
      '  float sunAmount = max(dot(normalize(vDir), normalize(sunDirection)), 0.0);',
      '  col += sunColor * (pow(sunAmount, 850.0) * 0.85 + pow(sunAmount, 18.0) * 0.1);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6200, 24, 14), material);
  dome.renderOrder = -10;
  return { dome: dome, uniforms: uniforms };
}

function terrainVertexColor(h, slopeY, jitter, out) {
  // Sand at the waterline, meadow, deep green woods, bare rock on the tops.
  if (h < 1.6) out.setHex(0xe8d29a);
  else if (h < 4) out.setHex(0xdcc98e).lerp(new THREE.Color(0x8fbf5e), (h - 1.6) / 2.4);
  else if (h < 46) out.setHex(0x74b84e).lerp(new THREE.Color(0x4c9440), (h - 4) / 42);
  else if (h < 105) out.setHex(0x4c9440).lerp(new THREE.Color(0x3a7a3e), (h - 46) / 59);
  else out.setHex(0x5d7a4a).lerp(new THREE.Color(0x8a8378), Math.min(1, (h - 105) / 70));
  if (slopeY < 0.78 && h > 3) out.lerp(new THREE.Color(0x8d8577), PP.clamp((0.78 - slopeY) * 2.4, 0, 0.85));
  const shade = 0.94 + jitter * 0.12;
  out.r *= shade; out.g *= shade; out.b *= shade;
  return out;
}

function buildIslandMesh() {
  const size = 2700, segments = 176;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, PP.islandHeight(pos.getX(i), pos.getZ(i)));
  }
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rng = PP.makeRng(4242);
  const color = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    terrainVertexColor(pos.getY(i), normals.getY(i), rng(), color);
    colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

function buildSea() {
  const sparkle = PP.canvasTexture(256, 256, function (ctx) {
    ctx.fillStyle = '#cfdde6';
    ctx.fillRect(0, 0, 256, 256);
    const rng = PP.makeRng(99);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = 'rgba(165,205,232,' + (0.09 + rng() * 0.26) + ')';
      ctx.fillRect(rng() * 256, rng() * 256, 4 + rng() * 14, 1.6);
    }
  });
  sparkle.wrapS = sparkle.wrapT = THREE.RepeatWrapping;
  sparkle.repeat.set(30, 30);
  const material = new THREE.MeshPhongMaterial({
    color: 0x14648f, map: sparkle, shininess: 85,
    specular: 0x3d6a88, transparent: true, opacity: 0.97
  });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(5600, 48), material);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  return { sea: sea, sparkle: sparkle };
}

function runwayTexture() {
  return PP.canvasTexture(256, 1024, function (ctx, w, h) {
    ctx.fillStyle = '#33383e';
    ctx.fillRect(0, 0, w, h);
    const rng = PP.makeRng(7);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + rng() * 0.05 + ')';
      ctx.fillRect(rng() * w, rng() * h, 2, 2);
    }
    ctx.fillStyle = '#f4f6f2';
    ctx.fillRect(8, 0, 5, h);
    ctx.fillRect(w - 13, 0, 5, h);
    // Threshold piano keys at both ends.
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(26 + i * 36, 18, 20, 74);
      ctx.fillRect(26 + i * 36, h - 92, 20, 74);
    }
    // Centreline dashes.
    for (let y = 130; y < h - 130; y += 92) ctx.fillRect(w / 2 - 4, y, 8, 52);
    // Runway numbers: 36 at the south threshold, 18 at the north.
    ctx.font = '900 74px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('36', w / 2, 196);
    ctx.save();
    ctx.translate(w / 2, h - 128);
    ctx.rotate(Math.PI);
    ctx.fillText('18', 0, 0);
    ctx.restore();
  });
}

function buildAirfield(world) {
  const r = PP.RUNWAY;
  const group = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(r.width, r.length),
    new THREE.MeshLambertMaterial({ map: runwayTexture() })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(r.cx, r.elev + 0.16, r.cz);
  strip.receiveShadow = true;
  group.add(strip);

  // Apron, hangar and fuel drums beside the north end.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 54),
    new THREE.MeshLambertMaterial({ color: 0x9aa0a4 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(r.cx + 46, r.elev + 0.1, r.northZ + 44);
  apron.receiveShadow = true;
  group.add(apron);

  const hangar = new THREE.Group();
  const hangarWalls = new THREE.Mesh(
    new THREE.BoxGeometry(34, 11, 26),
    new THREE.MeshLambertMaterial({ color: 0x2e7d8c })
  );
  hangarWalls.position.y = 5.5;
  hangarWalls.castShadow = true;
  const hangarRoof = new THREE.Mesh(
    new THREE.ConeGeometry(24, 7, 4),
    new THREE.MeshLambertMaterial({ color: 0xd95f43 })
  );
  hangarRoof.position.y = 14.5;
  hangarRoof.rotation.y = Math.PI / 4;
  hangarRoof.scale.set(1.05, 1, 0.8);
  hangarRoof.castShadow = true;
  const hangarDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 9),
    new THREE.MeshLambertMaterial({ color: 0x22303a })
  );
  hangarDoor.position.set(0, 4.5, -13.1);
  hangarDoor.rotation.y = Math.PI;
  hangar.add(hangarWalls, hangarRoof, hangarDoor);
  hangar.position.set(r.cx + 58, r.elev, r.northZ + 96);
  group.add(hangar);

  const drumColors = [0xd95f43, 0x2e7d8c, 0xf2b544];
  for (let i = 0; i < 6; i++) {
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 2.6, 10),
      new THREE.MeshLambertMaterial({ color: drumColors[i % 3] })
    );
    drum.position.set(r.cx + 26 + (i % 3) * 3.2, r.elev + 1.3, r.northZ + 30 + Math.floor(i / 3) * 3.4);
    drum.castShadow = true;
    group.add(drum);
  }

  // Edge lights down both sides, green threshold, red far end, PAPI boxes.
  const lightGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfff2c4 });
  const edgeCount = 17;
  const edgeLights = new THREE.InstancedMesh(lightGeo, edgeMat, edgeCount * 2);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let i = 0; i < edgeCount; i++) {
    const z = r.northZ + (r.length * i) / (edgeCount - 1);
    dummy.position.set(r.cx - r.width / 2 - 1.6, r.elev + 0.7, z);
    dummy.updateMatrix();
    edgeLights.setMatrixAt(idx++, dummy.matrix);
    dummy.position.set(r.cx + r.width / 2 + 1.6, r.elev + 0.7, z);
    dummy.updateMatrix();
    edgeLights.setMatrixAt(idx++, dummy.matrix);
  }
  group.add(edgeLights);
  world.edgeLightMaterial = edgeMat;

  function lightRow(z, color) {
    const mat = new THREE.MeshBasicMaterial({ color: color });
    for (let i = 0; i < 7; i++) {
      const lamp = new THREE.Mesh(lightGeo, mat);
      lamp.position.set(r.cx - r.width / 2 + (r.width * i) / 6, r.elev + 0.7, z);
      group.add(lamp);
    }
    return mat;
  }
  world.thresholdLightMaterial = lightRow(r.southZ + 2, 0x39ff7a);
  world.endLightMaterial = lightRow(r.northZ - 2, 0xff4438);

  for (let i = 0; i < 4; i++) {
    const papi = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.1, 1.1),
      new THREE.MeshBasicMaterial({ color: i < 2 ? 0xffffff : 0xff4438 })
    );
    papi.position.set(r.cx - r.width / 2 - 7 - i * 3.4, r.elev + 0.8, r.southZ - 46);
    group.add(papi);
  }

  // Windsock on a pole by the apron.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 11, 6),
    new THREE.MeshLambertMaterial({ color: 0xd8dde2 })
  );
  pole.position.set(r.cx - 30, r.elev + 5.5, r.northZ + 60);
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.5, 7, 10, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xff7a2e, side: THREE.DoubleSide })
  );
  sock.rotation.z = Math.PI / 2.25;
  sock.position.set(r.cx - 26.4, r.elev + 10.4, r.northZ + 60);
  group.add(sock);
  world.windsock = sock;
  return group;
}

function buildingTexture() {
  return PP.canvasTexture(128, 128, function (ctx, w, h) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const rng = PP.makeRng(31);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const lit = rng() > 0.72;
        ctx.fillStyle = lit ? '#ffd97a' : '#2c4a63';
        ctx.fillRect(12 + col * 30, 14 + row * 30, 17, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(12 + col * 30, 14 + row * 30, 17, 5);
      }
    }
  });
}

function buildTown() {
  const group = new THREE.Group();
  const rng = PP.makeRng(2026);
  const wallTexture = buildingTexture();
  const wallColors = [0xf6ead2, 0xf9d9b8, 0xd9ecf2, 0xf6c9c0, 0xe6f2d9, 0xffffff];
  const roofColors = [0xc4553b, 0x2e7d8c, 0x8a5a44, 0xd98a3d, 0x5b7a99];

  // Two crossing streets on the town terrace.
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x4a4f55 });
  const roadA = new THREE.Mesh(new THREE.PlaneGeometry(330, 13), roadMat);
  roadA.rotation.x = -Math.PI / 2;
  roadA.position.set(PP.TOWN.cx, PP.TOWN.elev + 0.12, PP.TOWN.cz);
  const roadB = new THREE.Mesh(new THREE.PlaneGeometry(13, 260), roadMat);
  roadB.rotation.x = -Math.PI / 2;
  roadB.position.set(PP.TOWN.cx - 30, PP.TOWN.elev + 0.12, PP.TOWN.cz);
  roadA.receiveShadow = roadB.receiveShadow = true;
  group.add(roadA, roadB);

  for (let i = 0; i < 84; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 26 + Math.pow(rng(), 0.7) * 128;
    const x = PP.TOWN.cx + Math.cos(angle) * radius;
    const z = PP.TOWN.cz + Math.sin(angle) * radius * 0.82;
    if (Math.abs(z - PP.TOWN.cz) < 13 || Math.abs(x - (PP.TOWN.cx - 30)) < 13) continue;
    if (Math.abs(x - PP.RUNWAY.cx) < 52 && z > PP.RUNWAY.northZ - 40 && z < PP.RUNWAY.southZ + 40) continue;
    const w = 9 + rng() * 13, d = 9 + rng() * 13;
    const hgt = 7 + rng() * (radius < 60 ? 26 : 13);
    const baseY = PP.islandHeight(x, z);
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(w, hgt, d),
      new THREE.MeshLambertMaterial({
        map: wallTexture,
        color: wallColors[Math.floor(rng() * wallColors.length)]
      })
    );
    walls.position.set(x, baseY + hgt / 2 - 0.5, z);
    walls.rotation.y = (rng() - 0.5) * 0.5;
    walls.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.74, 3.4 + rng() * 3, 4),
      new THREE.MeshLambertMaterial({ color: roofColors[Math.floor(rng() * roofColors.length)] })
    );
    roof.position.set(x, baseY + hgt + roof.geometry.parameters.height / 2 - 0.6, z);
    roof.rotation.y = walls.rotation.y + Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.castShadow = true;
    group.add(walls, roof);
  }

  // Church with a spire, the town landmark.
  const church = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(16, 12, 30),
    new THREE.MeshLambertMaterial({ color: 0xfdf6e3 }));
  nave.position.y = 6;
  nave.castShadow = true;
  const naveRoof = new THREE.Mesh(new THREE.ConeGeometry(15, 8, 4),
    new THREE.MeshLambertMaterial({ color: 0x2e7d8c }));
  naveRoof.position.y = 16;
  naveRoof.rotation.y = Math.PI / 4;
  naveRoof.scale.set(0.72, 1, 1.35);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 30, 8),
    new THREE.MeshLambertMaterial({ color: 0xfdf6e3 }));
  tower.position.set(0, 15, -17);
  tower.castShadow = true;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(6.4, 15, 4),
    new THREE.MeshLambertMaterial({ color: 0x274b63 }));
  spire.position.set(0, 37.5, -17);
  spire.rotation.y = Math.PI / 4;
  church.add(nave, naveRoof, tower, spire);
  church.position.set(PP.TOWN.cx + 58, PP.TOWN.elev, PP.TOWN.cz - 52);
  group.add(church);

  // Harbor pier and sailboats south of town.
  const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 2.2, 120),
    new THREE.MeshLambertMaterial({ color: 0x8a6a4a }));
  pier.position.set(PP.TOWN.cx - 62, 2.2, PP.TOWN.cz + 150);
  group.add(pier);
  for (let i = 0; i < 7; i++) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2, 13),
      new THREE.MeshLambertMaterial({ color: [0xffffff, 0xd95f43, 0x2e7d8c][i % 3] }));
    hull.position.y = 1;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 13, 5),
      new THREE.MeshLambertMaterial({ color: 0x6b4a2f }));
    mast.position.y = 8;
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0); sailShape.lineTo(0, 11); sailShape.lineTo(5.4, 0.6); sailShape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
      new THREE.MeshLambertMaterial({ color: 0xfffaf0, side: THREE.DoubleSide }));
    sail.position.set(0.2, 2.4, -0.4);
    boat.add(hull, mast, sail);
    boat.position.set(PP.TOWN.cx - 96 + (i % 3) * 34, 0.4, PP.TOWN.cz + 128 + Math.floor(i / 3) * 44);
    boat.rotation.y = rng() * Math.PI * 2;
    group.add(boat);
  }
  return group;
}

function buildFields() {
  const group = new THREE.Group();
  const rng = PP.makeRng(555);
  const fieldColors = [0xd9b84a, 0x9cc24e, 0x7ab648, 0xc9a24a, 0x86b85a];
  const spots = [
    [-300, 470], [-380, 560], [-240, 380], [330, 300], [420, 430],
    [-470, 350], [300, 640], [-160, 720], [520, 240], [-560, 520]
  ];
  for (const spot of spots) {
    const w = 90 + rng() * 90, d = 70 + rng() * 80, rot = rng() * Math.PI;
    const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const positions = [];
    let ok = true;
    for (const c of corners) {
      const x = spot[0] + c[0] * Math.cos(rot) - c[1] * Math.sin(rot);
      const z = spot[1] + c[0] * Math.sin(rot) + c[1] * Math.cos(rot);
      const y = PP.islandHeight(x, z);
      if (y < 2.5 || y > 70) ok = false;
      positions.push(x, y + 0.3, z);
    }
    if (!ok) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    const field = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
      color: fieldColors[Math.floor(rng() * fieldColors.length)]
    }));
    field.receiveShadow = true;
    group.add(field);
  }
  return group;
}

function buildForest() {
  const rng = PP.makeRng(8080);
  const spots = [];
  let guard = 0;
  while (spots.length < 850 && guard++ < 9000) {
    const x = (rng() - 0.5) * 1900;
    const z = (rng() - 0.5) * 1900;
    const h = PP.islandHeight(x, z);
    if (h < 3.5 || h > 105) continue;
    const slope = Math.abs(PP.islandHeight(x + 9, z) - h) + Math.abs(PP.islandHeight(x, z + 9) - h);
    if (slope > 7) continue;
    const townD = Math.hypot(x - PP.TOWN.cx, z - PP.TOWN.cz);
    if (townD < 175) continue;
    if (Math.abs(x - PP.RUNWAY.cx) < 60 && z > PP.RUNWAY.northZ - 70 && z < PP.RUNWAY.southZ + 40) continue;
    spots.push({ x: x, z: z, h: h, s: 0.75 + rng() * 0.9, tone: rng() });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 4.5, 5);
  const canopyGeo = new THREE.ConeGeometry(4.4, 13, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo,
    new THREE.MeshLambertMaterial({ color: 0x6b4a2f }), spots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo,
    new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  spots.forEach(function (spot, i) {
    dummy.position.set(spot.x, spot.h + 2 * spot.s, spot.z);
    dummy.scale.setScalar(spot.s);
    dummy.rotation.y = spot.tone * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = spot.h + (4.5 + 6) * spot.s;
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    color.setHex(0x2f7a38).lerp(new THREE.Color(0x63b04a), spot.tone);
    canopies.setColorAt(i, color);
  });
  canopies.castShadow = true;
  const group = new THREE.Group();
  group.add(trunks, canopies);
  return group;
}

function buildLighthouse(world) {
  const group = new THREE.Group();
  const stripes = PP.canvasTexture(64, 256, function (ctx, w, h) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e8' : '#c73e33';
      ctx.fillRect(0, (h / 6) * i, w, h / 6);
    }
  });
  const x = 565, z = 295;   // east-coast point, clear of the airfield
  const baseY = Math.max(PP.islandHeight(x, z), 2);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 6, 42, 14),
    new THREE.MeshLambertMaterial({ map: stripes })
  );
  tower.position.set(x, baseY + 21, z);
  tower.castShadow = true;
  const lampRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.4, 5, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 })
  );
  lampRoom.position.set(x, baseY + 44.5, z);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(4.6, 5, 10),
    new THREE.MeshLambertMaterial({ color: 0x274b63 })
  );
  cap.position.set(x, baseY + 49.5, z);
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(26, 340, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe9a8, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    })
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.set(x + 170, baseY + 44.5, z);
  const beamPivot = new THREE.Group();
  beamPivot.position.set(x, baseY + 44.5, z);
  beam.position.set(170, 0, 0);
  beamPivot.add(beam);
  group.add(tower, lampRoom, cap, beamPivot);
  world.lighthouseBeam = beam;
  world.lighthousePivot = beamPivot;
  return group;
}

function buildClouds() {
  const rng = PP.makeRng(31415);
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff, transparent: true, opacity: 0.8, emissive: 0xd6e2ee, emissiveIntensity: 0.45
  });
  const puffs = [];
  for (let i = 0; i < 34; i++) {
    const cloud = new THREE.Group();
    const count = 4 + Math.floor(rng() * 4);
    for (let j = 0; j < count; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(16 + rng() * 26, 10, 8), material);
      puff.position.set((j - count / 2) * 24 + rng() * 12, rng() * 8, (rng() - 0.5) * 30);
      puff.scale.y = 0.42;
      cloud.add(puff);
    }
    const angle = rng() * Math.PI * 2;
    const radius = 250 + rng() * 1500;
    cloud.position.set(Math.cos(angle) * radius, 360 + rng() * 230, Math.sin(angle) * radius);
    cloud.userData.drift = 1.2 + rng() * 2.2;
    puffs.push(cloud);
    group.add(cloud);
  }
  return { group: group, clouds: puffs };
}

// A target ring: gold torus, soft halo, and a light pillar for the next one.
PP.makeRing = function makeRing(position, headingDeg, radius) {
  const group = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 1.15, 10, 42),
    new THREE.MeshBasicMaterial({ color: 0xffc93e, fog: false })
  );
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(radius - 2.6, 0.4, 8, 42),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false })
  );
  const haloTexture = PP.canvasTexture(128, 128, function (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 30, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,176,36,0)');
    grad.addColorStop(0.72, 'rgba(255,176,36,0.4)');
    grad.addColorStop(1, 'rgba(255,176,36,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture, transparent: true, depthWrite: false, fog: false
  }));
  halo.scale.set(radius * 2.65, radius * 2.65, 1);
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, position.y, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffb52e, transparent: true, opacity: 0.1,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    })
  );
  pillar.position.y = -position.y / 2;
  group.add(torus, inner, halo, pillar);
  group.position.copy(position);
  // Ring plane faces the pilot flying the given heading (degrees, 0 = north).
  group.rotation.y = -THREE.MathUtils.degToRad(headingDeg);
  return {
    group: group, torus: torus, inner: inner, halo: halo, pillar: pillar,
    center: position.clone(), radius: radius,
    normal: new THREE.Vector3(
      Math.sin(THREE.MathUtils.degToRad(headingDeg)), 0,
      -Math.cos(THREE.MathUtils.degToRad(headingDeg)))
  };
};

PP.TIMES_OF_DAY = {
  morning: {
    sunPos: [2600, 950, 700], sunColor: 0xffd9a8, sunIntensity: 1.18,
    hemiSky: 0xbfe3ff, hemiGround: 0x7a8f6a, hemiIntensity: 0.55,
    fog: 0xbfd9ec, fogNear: 1100, fogFar: 5400,
    zenith: 0x2a74bc, horizon: 0xffe0b8, water: 0x0f557e, lampGlow: 0.55  },
  midday: {
    sunPos: [1500, 3200, 1100], sunColor: 0xfff3e0, sunIntensity: 1.14,
    hemiSky: 0xcfeaff, hemiGround: 0x86a06e, hemiIntensity: 0.5,
    fog: 0x8fc0e0, fogNear: 1300, fogFar: 4700,
    zenith: 0x1a66b4, horizon: 0xbfe2f2, water: 0x0a4266, lampGlow: 0.3  },
  dusk: {
    sunPos: [-2800, 420, 900], sunColor: 0xff9a4d, sunIntensity: 1.08,
    hemiSky: 0x7a86c8, hemiGround: 0x4a4a5a, hemiIntensity: 0.44,
    fog: 0xf0b28a, fogNear: 900, fogFar: 5000,
    zenith: 0x2e4a86, horizon: 0xffab6e, water: 0x1d4a6e, lampGlow: 1.0  }
};

PP.buildWorld = function buildWorld(scene) {
  const world = {};
  const sky = buildSkyDome();
  world.skyUniforms = sky.uniforms;
  scene.add(sky.dome);
  scene.fog = new THREE.Fog(0xcfe4f2, 1100, 5400);

  world.sun = new THREE.DirectionalLight(0xffd9a8, 1.18);
  world.sun.castShadow = true;
  world.sun.shadow.mapSize.set(2048, 2048);
  world.sun.shadow.camera.left = -820;
  world.sun.shadow.camera.right = 820;
  world.sun.shadow.camera.top = 820;
  world.sun.shadow.camera.bottom = -820;
  world.sun.shadow.camera.near = 200;
  world.sun.shadow.camera.far = 7000;
  world.sun.shadow.bias = -0.0006;
  scene.add(world.sun);
  scene.add(world.sun.target);

  world.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x7a8f6a, 0.55);
  scene.add(world.hemi);

  scene.add(buildIslandMesh());
  const sea = buildSea();
  world.seaMaterial = sea.sea.material;
  world.seaSparkle = sea.sparkle;
  scene.add(sea.sea);
  scene.add(buildFields());
  scene.add(buildForest());
  scene.add(buildTown());
  scene.add(buildAirfield(world));
  scene.add(buildLighthouse(world));
  const clouds = buildClouds();
  world.clouds = clouds.clouds;
  scene.add(clouds.group);

  world.ringGroup = new THREE.Group();
  scene.add(world.ringGroup);

  world.setTimeOfDay = function setTimeOfDay(name) {
    const preset = PP.TIMES_OF_DAY[name] || PP.TIMES_OF_DAY.morning;
    world.sun.position.set(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]);
    world.sun.color.setHex(preset.sunColor);
    world.sun.intensity = preset.sunIntensity;
    world.hemi.color.setHex(preset.hemiSky);
    world.hemi.groundColor.setHex(preset.hemiGround);
    world.hemi.intensity = preset.hemiIntensity;
    scene.fog.color.setHex(preset.fog);
    scene.fog.near = preset.fogNear;
    scene.fog.far = preset.fogFar;
    world.skyUniforms.zenith.value.setHex(preset.zenith);
    world.skyUniforms.horizon.value.setHex(preset.horizon);
    world.skyUniforms.sunColor.value.setHex(preset.sunColor);
    world.skyUniforms.sunDirection.value
      .set(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]).normalize();
    world.seaMaterial.color.setHex(preset.water);
    world.lampGlow = preset.lampGlow;
    world.lighthouseBeam.material.opacity = name === 'dusk' ? 0.16 : 0;
  };

  world.update = function updateWorld(dt, elapsed) {
    world.seaSparkle.offset.x = (elapsed * 0.006) % 1;
    world.seaSparkle.offset.y = (elapsed * 0.0025) % 1;
    for (const cloud of world.clouds) {
      cloud.position.x += cloud.userData.drift * dt;
      if (cloud.position.x > 2100) cloud.position.x = -2100;
    }
    if (world.windsock) world.windsock.rotation.y = Math.sin(elapsed * 0.4) * 0.35;
    if (world.lighthousePivot) world.lighthousePivot.rotation.y = elapsed * 0.45;
  };

  world.setTimeOfDay('morning');
  return world;
};
