// Pelican Post — deterministic noise and the Isle of Tern height field.
// One height function feeds both the terrain mesh and the flight model's
// ground collision, so what you see is exactly what you can hit.
window.PP = window.PP || {};

PP.makeRng = function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

PP.clamp = function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
};

PP.lerp = function lerp(a, b, t) {
  return a + (b - a) * t;
};

PP.smoothstep = function smoothstep(edge0, edge1, x) {
  const t = PP.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Integer-lattice value noise: hash the corners, smooth-interpolate between.
function latticeHash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

PP.valueNoise = function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz), b = latticeHash(ix + 1, iz);
  const c = latticeHash(ix, iz + 1), d = latticeHash(ix + 1, iz + 1);
  return PP.lerp(PP.lerp(a, b, sx), PP.lerp(c, d, sx), sz);
};

PP.fbm = function fbm(x, z, octaves) {
  let sum = 0, amp = 0.5, norm = 0, fx = x, fz = z;
  for (let i = 0; i < octaves; i++) {
    sum += amp * PP.valueNoise(fx, fz);
    norm += amp;
    fx = fx * 2.03 + 11.7;
    fz = fz * 2.03 - 7.3;
    amp *= 0.5;
  }
  return sum / norm;
};

// The airfield: runway 36/18 on the south coast, threshold over the water.
PP.RUNWAY = {
  cx: 170, cz: 500, length: 360, width: 22, elev: 6,
  southZ: 680, northZ: 320
};
PP.TOWN = { cx: 0, cz: 610, radius: 165, elev: 8 };

function flattenToward(h, target, dist, feather) {
  const t = PP.smoothstep(feather, 0, dist);
  return PP.lerp(h, target, t);
}

PP.islandHeight = function islandHeight(x, z) {
  const d = Math.sqrt(x * x + z * z);
  // Radial falloff makes one island; fbm shapes its hills and bays.
  const falloff = PP.smoothstep(960, 400, d);
  const shaped = Math.pow(PP.fbm(x * 0.0016 + 3.1, z * 0.0016 - 1.4, 5), 1.45);
  const detail = PP.fbm(x * 0.012 - 8.0, z * 0.012 + 5.0, 3) - 0.5;
  let h = shaped * 208 * falloff - 19 + detail * 7 * falloff;

  // Carve the town terrace first, then the airfield bench on top of it,
  // so the runway strip is never buried under the town's higher terrace.
  const t = PP.TOWN;
  const td = Math.sqrt((x - t.cx) * (x - t.cx) + (z - t.cz) * (z - t.cz));
  h = flattenToward(h, t.elev, Math.max(td - t.radius, 0), 120);

  const r = PP.RUNWAY;
  const rdx = Math.max(Math.abs(x - r.cx) - 17, 0);
  const rdz = Math.max(Math.abs(z - r.cz) - (r.length / 2 + 14), 0);
  h = flattenToward(h, r.elev, Math.sqrt(rdx * rdx + rdz * rdz), 110);
  return h;
};

// True when (x, z) is over the paved strip itself, for landing judgement.
PP.onRunway = function onRunway(x, z) {
  const r = PP.RUNWAY;
  return Math.abs(x - r.cx) <= r.width / 2 + 2 &&
         z >= r.northZ - 6 && z <= r.southZ + 6;
};
