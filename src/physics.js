import { SIM, ANGLE_PARAMS } from './constants.js';
import { SpatialHash } from './spatialHash.js';

const hash = new SpatialHash(SIM.r_collision * 2);

/**
 * Beregn og akkumuler alle krefter på atomene.
 * @param {import('./atom.js').Atom[]} atoms
 * @param {import('./bond.js').Bond[]} bonds
 * @param {number} T - global temperatur
 */
export function computeForces(atoms, bonds, T) {
  // Nullstill krefter
  for (const a of atoms) a.resetForce();

  // --- F_repulsion: global frastøting mellom alle par (via spatial hash) ---
  hash.build(atoms);
  for (const a of atoms) {
    const nearby = hash.neighbors(a.pos.x, a.pos.y, a);
    for (const b of nearby) {
      if (b.id <= a.id) continue; // unngå dobbeltelling
      applyRepulsion(a, b);
    }
  }

  // --- F_spring: bindingskrefter (Hookes lov) ---
  for (const bond of bonds) {
    applySpring(bond.atomA, bond.atomB, bond.r0);
  }

  // --- F_angle: vinkelkrefter ---
  for (const central of atoms) {
    if (central.bonds.length < 2) continue;
    const params = ANGLE_PARAMS[central.type];
    if (!params) continue;
    applyAngleForces(central, params.theta0, params.k);
  }

  // --- F_thermal: Brownsk bevegelse ---
  const sqrtT = Math.sqrt(T);
  for (const a of atoms) {
    a.force.x += (Math.random() * 2 - 1) * sqrtT;
    a.force.y += (Math.random() * 2 - 1) * sqrtT;
  }
}

function applyRepulsion(a, b) {
  // Ikke frastøt atomer som er bundet til hverandre — fjærkraften håndterer det
  for (const bond of a.bonds) {
    if (bond.other(a) === b) return;
  }

  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const dist2 = dx * dx + dy * dy;
  if (dist2 < 1) return;
  const dist = Math.sqrt(dist2);

  // Myk kjerne: virker kun innenfor 2x sum-radius (redusert fra 3x)
  const minDist = (a.radius + b.radius) * 2;
  if (dist >= minDist) return;

  const mag = SIM.k_repulsion / dist2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.force.x -= mag * nx;
  a.force.y -= mag * ny;
  b.force.x += mag * nx;
  b.force.y += mag * ny;
}

function applySpring(a, b, r0) {
  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const stretch = dist - r0;
  const mag = SIM.k_spring * stretch;
  const nx = dx / dist;
  const ny = dy / dist;
  a.force.x += mag * nx;
  a.force.y += mag * ny;
  b.force.x -= mag * nx;
  b.force.y -= mag * ny;
}

/**
 * Vinkelkrefter for et sentralatom med >= 2 bindingspartnere.
 * For hvert par (i, j) av naboer beregnes avviket fra ønsket vinkel.
 */
function applyAngleForces(central, theta0, k_theta) {
  const neighbors = central.bonds.map((b) => b.other(central));
  for (let i = 0; i < neighbors.length - 1; i++) {
    for (let j = i + 1; j < neighbors.length; j++) {
      const ni = neighbors[i];
      const nj = neighbors[j];

      const ux = ni.pos.x - central.pos.x;
      const uy = ni.pos.y - central.pos.y;
      const vx = nj.pos.x - central.pos.x;
      const vy = nj.pos.y - central.pos.y;

      const rU = Math.sqrt(ux * ux + uy * uy) || 1;
      const rV = Math.sqrt(vx * vx + vy * vy) || 1;

      const cosTheta = (ux * vx + uy * vy) / (rU * rV);
      const clampedCos = Math.max(-1, Math.min(1, cosTheta));
      const theta = Math.acos(clampedCos);
      const dTheta = theta - theta0;

      // Kraft-størrelse
      const mag = k_theta * dTheta;

      // Gradient av theta med hensyn til posisjoner (numerisk stabil versjon)
      const sinTheta = Math.sqrt(1 - clampedCos * clampedCos) || 1e-6;

      // Force på ni
      const fi_x = (-mag / (rU * sinTheta)) * (vx / rV - clampedCos * ux / rU);
      const fi_y = (-mag / (rU * sinTheta)) * (vy / rV - clampedCos * uy / rU);

      // Force på nj
      const fj_x = (-mag / (rV * sinTheta)) * (ux / rU - clampedCos * vx / rV);
      const fj_y = (-mag / (rV * sinTheta)) * (uy / rU - clampedCos * vy / rV);

      ni.force.x += fi_x;
      ni.force.y += fi_y;
      nj.force.x += fj_x;
      nj.force.y += fj_y;

      // Newton 3: reaksjonskraft på sentralatom
      central.force.x -= fi_x + fj_x;
      central.force.y -= fi_y + fj_y;
    }
  }
}

/**
 * Verlet-integrasjon med hastighetscap og demping.
 * @param {import('./atom.js').Atom[]} atoms
 * @param {number} width  - canvas-bredde (grensebetingelse)
 * @param {number} height - canvas-høyde
 */
export function integrate(atoms, width, height) {
  for (const a of atoms) {
    // Integrer hastighet
    a.vel.x = (a.vel.x + (a.force.x / a.mass) * SIM.dt) * SIM.damping;
    a.vel.y = (a.vel.y + (a.force.y / a.mass) * SIM.dt) * SIM.damping;

    // Cap hastighet
    const speed = Math.sqrt(a.vel.x ** 2 + a.vel.y ** 2);
    if (speed > SIM.v_max) {
      a.vel.x = (a.vel.x / speed) * SIM.v_max;
      a.vel.y = (a.vel.y / speed) * SIM.v_max;
    }

    // Oppdater posisjon
    a.pos.x += a.vel.x * SIM.dt;
    a.pos.y += a.vel.y * SIM.dt;

    // Grensebetingelser: elastisk refleksjon
    if (a.pos.x < a.radius) {
      a.pos.x = a.radius;
      a.vel.x = Math.abs(a.vel.x);
    } else if (a.pos.x > width - a.radius) {
      a.pos.x = width - a.radius;
      a.vel.x = -Math.abs(a.vel.x);
    }
    if (a.pos.y < a.radius) {
      a.pos.y = a.radius;
      a.vel.y = Math.abs(a.vel.y);
    } else if (a.pos.y > height - a.radius) {
      a.pos.y = height - a.radius;
      a.vel.y = -Math.abs(a.vel.y);
    }
  }
}

/**
 * Returner spatial hash for eksternt bruk (reaksjonsmotor).
 */
export function getSpatialHash() {
  return hash;
}
