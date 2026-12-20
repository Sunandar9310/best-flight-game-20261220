// Pelican Post — the little mail plane, built from primitives.
// Nose points down -Z, wings span X, up is +Y (three.js convention).
window.PP = window.PP || {};

function liveryDecal() {
  return PP.canvasTexture(512, 96, function (ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ctx.font = '900 58px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#14608f';
    ctx.fillText('PELICAN POST', w / 2, 62);
    ctx.fillStyle = '#ff7a2e';
    ctx.fillRect(60, 74, w - 120, 8);
  });
}

PP.buildAircraft = function buildAircraft() {
  const plane = new THREE.Group();
  const cream = new THREE.MeshPhongMaterial({ color: 0xfdf6e3, shininess: 60 });
  const teal = new THREE.MeshPhongMaterial({ color: 0x1b7f96, shininess: 70 });
  const orange = new THREE.MeshPhongMaterial({ color: 0xff7a2e, shininess: 60 });
  const darkMetal = new THREE.MeshPhongMaterial({ color: 0x2b343c, shininess: 90 });
  const glass = new THREE.MeshPhongMaterial({
    color: 0x9fd8f2, shininess: 160, transparent: true, opacity: 0.55
  });

  // Fuselage as a lathed teardrop, tail at +Z, nose at -Z.
  const profile = [
    [0.02, -4.6], [0.34, -4.35], [0.62, -3.8], [0.88, -2.9], [0.98, -1.6],
    [1.0, -0.4], [0.94, 0.9], [0.78, 2.2], [0.52, 3.4], [0.26, 4.3], [0.05, 4.7]
  ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
  const fuselage = new THREE.Mesh(new THREE.LatheGeometry(profile, 20), cream);
  fuselage.rotation.x = -Math.PI / 2;
  fuselage.castShadow = true;
  plane.add(fuselage);

  // Teal engine cowling and orange cheatline bands.
  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.9, 1.5, 18), teal);
  cowling.rotation.x = Math.PI / 2;
  cowling.position.z = -3.85;
  cowling.castShadow = true;
  plane.add(cowling);
  for (const z of [-2.55, 1.55]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.99, 0.99, 0.34, 20, 1, true), orange);
    band.rotation.x = Math.PI / 2;
    band.position.z = z;
    band.scale.set(1, 1, 1);
    plane.add(band);
  }

  // Canopy bubble over the cabin.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 12), glass);
  canopy.scale.set(0.86, 0.72, 1.55);
  canopy.position.set(0, 0.72, -0.75);
  plane.add(canopy);
  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.07, 8, 20), teal);
  canopyFrame.position.set(0, 0.72, -1.55);
  canopyFrame.scale.set(0.92, 0.8, 1);
  plane.add(canopyFrame);

  // Airline-style name decals on both cheeks (right side needs a flipped
  // texture so the lettering reads nose-to-tail from outside).
  const decalTexture = liveryDecal();
  const decalTextureRight = decalTexture.clone();
  decalTextureRight.wrapS = THREE.RepeatWrapping;
  decalTextureRight.repeat.x = -1;
  decalTextureRight.needsUpdate = true;
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.64),
      new THREE.MeshBasicMaterial({
        map: side > 0 ? decalTextureRight : decalTexture, transparent: true
      })
    );
    decal.position.set(side * 0.99, 0.18, 0.55);
    decal.rotation.y = side * Math.PI / 2;
    plane.add(decal);
  }

  // High wing with orange tips, struts and working ailerons.
  const wing = new THREE.Group();
  const wingMain = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.2, 1.95), cream);
  wingMain.castShadow = true;
  wing.add(wingMain);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 1.7), orange);
    tip.position.set(side * 6.15, 0.06, 0.05);
    tip.rotation.z = side * 0.05;
    tip.castShadow = true;
    wing.add(tip);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6), teal);
    strut.position.set(side * 2.1, -0.95, 0.1);
    strut.rotation.z = side * 1.12;
    wing.add(strut);
  }
  const aileronGeo = new THREE.BoxGeometry(3.1, 0.12, 0.55);
  const aileronL = new THREE.Mesh(aileronGeo, cream);
  aileronL.position.set(-4.35, 0, 1.22);
  const aileronR = new THREE.Mesh(aileronGeo, cream);
  aileronR.position.set(4.35, 0, 1.22);
  wing.add(aileronL, aileronR);
  wing.position.set(0, 1.18, -0.85);
  plane.add(wing);

  // Tail feathers: orange fin, rudder, stabilizer and elevator.
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(1.9, 0.25); finShape.lineTo(1.55, 2.1);
  finShape.lineTo(0.45, 2.35); finShape.lineTo(-0.25, 0.7); finShape.closePath();
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape, { depth: 0.16, bevelEnabled: false }), orange);
  fin.rotation.y = Math.PI / 2;
  fin.position.set(0.08, 0.35, 2.75);
  fin.castShadow = true;
  plane.add(fin);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.9, 0.85), teal);
  rudder.position.set(0, 1.25, 4.55);
  plane.add(rudder);
  const stabilizer = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.15, 1.25), cream);
  stabilizer.position.set(0, 0.42, 4.15);
  stabilizer.castShadow = true;
  plane.add(stabilizer);
  const elevator = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.11, 0.55), teal);
  elevator.position.set(0, 0.42, 5.0);
  plane.add(elevator);

  // Propeller: spinner, two blades and a translucent blur disc.
  const propeller = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 14), orange);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.3;
  propeller.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.34, 2.5, 0.09);
  for (const flip of [0, Math.PI]) {
    const blade = new THREE.Mesh(bladeGeo, darkMetal);
    blade.position.y = 1.32;
    const holder = new THREE.Group();
    holder.rotation.z = flip + 0.5;
    blade.rotation.y = 0.42;
    holder.add(blade);
    const tipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xffd23e }));
    tipStripe.position.y = 2.42;
    holder.add(tipStripe);
    propeller.add(holder);
  }
  propeller.position.set(0, 0, -4.72);
  plane.add(propeller);
  const propDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.62, 36),
    new THREE.MeshBasicMaterial({
      color: 0x222222, transparent: true, opacity: 0.16,
      side: THREE.DoubleSide, depthWrite: false
    })
  );
  propDisc.position.set(0, 0, -4.78);
  plane.add(propDisc);

  // Fixed tricycle gear with teal wheel pants.
  function wheel(x, y, z, radius) {
    const group = new THREE.Group();
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.15, 6), darkMetal);
    strut.position.y = 0.55;
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.34, 16), darkMetal);
    tyre.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, 0.38, 12), cream);
    hub.rotation.z = Math.PI / 2;
    const pant = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.28, 12, 8), teal);
    pant.scale.set(0.42, 0.85, 1.5);
    pant.position.y = radius * 0.42;
    group.add(strut, tyre, hub, pant);
    group.position.set(x, y, z);
    return group;
  }
  plane.add(wheel(-1.35, -1.72, -0.55, 0.52));
  plane.add(wheel(1.35, -1.72, -0.55, 0.52));
  plane.add(wheel(0, -1.78, -3.35, 0.42));

  // Navigation lights and a landing lamp.
  const navGeo = new THREE.SphereGeometry(0.17, 8, 6);
  const navL = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xff3b30, fog: false }));
  navL.position.set(-6.85, 1.28, -0.8);
  const navR = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x2eff6a, fog: false }));
  navR.position.set(6.85, 1.28, -0.8);
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const strobe = new THREE.Mesh(navGeo, strobeMat);
  strobe.position.set(0, 2.72, 4.15);
  plane.add(navL, navR, strobe);

  const landingLight = new THREE.SpotLight(0xfff2c4, 0, 260, 0.42, 0.55, 1.2);
  landingLight.position.set(0, 0.4, -4.4);
  landingLight.target.position.set(0, -6, -90);
  plane.add(landingLight, landingLight.target);

  return {
    group: plane,
    propeller: propeller,
    propDisc: propDisc,
    canopy: canopy,
    strobeMaterial: strobeMat,
    landingLight: landingLight,
    gearHeight: 2.25,
    setControls: function setControls(pitch, roll, yaw) {
      aileronL.rotation.x = roll * 0.5;
      aileronR.rotation.x = -roll * 0.5;
      elevator.rotation.x = -pitch * 0.55;
      rudder.rotation.y = yaw * 0.5;
    },
    update: function updateAircraft(dt, rpm01, elapsed) {
      propeller.rotation.z -= dt * (4 + rpm01 * 95);
      propDisc.material.opacity = 0.05 + rpm01 * 0.15;
      propDisc.visible = rpm01 > 0.04;
      const blink = (elapsed % 1.4) < 0.09;
      strobeMat.color.setHex(blink ? 0xffffff : 0x555f66);
    }
  };
};
