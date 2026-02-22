import { SIM, k_B } from './constants.js';

/**
 * Beregn entalpi H for systemet.
 * H = sum(E_bind for alle bindinger) + sum(freeValens * PENALTY for alle atomer)
 * @param {import('./atom.js').Atom[]} atoms
 * @param {import('./bond.js').Bond[]} bonds
 * @returns {number}
 */
export function computeEnthalpy(atoms, bonds) {
  let H = 0;
  for (const bond of bonds) {
    H += bond.E_bind;
  }
  for (const atom of atoms) {
    H += atom.freeValens * SIM.PENALTY;
  }
  return H;
}

/**
 * Beregn entropi S.
 * S = k * N_molekyler
 * Bruker BFS/union-find for å telle antall sammenhengende komponenter.
 * @param {import('./atom.js').Atom[]} atoms
 * @returns {number}
 */
export function computeEntropy(atoms) {
  const N_molecules = countMolecules(atoms);
  return SIM.entropy_k * N_molecules;
}

/**
 * Tel antall sammenhengende komponenter (molekyler) via BFS.
 * @param {import('./atom.js').Atom[]} atoms
 * @returns {number}
 */
export function countMolecules(atoms) {
  const visited = new Set();
  let count = 0;
  for (const atom of atoms) {
    if (visited.has(atom.id)) continue;
    count++;
    const queue = [atom];
    while (queue.length > 0) {
      const current = queue.shift();
      if (visited.has(current.id)) continue;
      visited.add(current.id);
      for (const bond of current.bonds) {
        const neighbor = bond.other(current);
        if (!visited.has(neighbor.id)) queue.push(neighbor);
      }
    }
  }
  return count;
}

/**
 * Beregn fri energi G = H - T*S
 * @param {number} H
 * @param {number} T
 * @param {number} S
 * @returns {number}
 */
export function computeFreeEnergy(H, T, S) {
  return H - T * S;
}

/**
 * Beregn delta-G for å danne en binding mellom atomA og atomB.
 * @param {import('./atom.js').Atom} atomA
 * @param {import('./atom.js').Atom} atomB
 * @param {import('./bond.js').Bond} hypotheticalBond
 * @param {number} T
 * @param {import('./atom.js').Atom[]} atoms
 * @param {import('./bond.js').Bond[]} bonds
 * @returns {number} deltaG
 */
export function deltaGFormBond(atomA, atomB, hypotheticalBond, T, atoms, bonds) {
  // Delta H: bindingsentalpi + reduksjon i valensstraff for begge atomer
  const deltaH =
    hypotheticalBond.E_bind -
    SIM.PENALTY - // atomA mister én ledig valens
    SIM.PENALTY;  // atomB mister én ledig valens

  // Delta S: forming en binding reduserer antall frie partikler potensielt med 1
  // (kun hvis begge atomene var isolerte molekyler, konservativt estimat: -k)
  const deltaS = -SIM.entropy_k;

  return deltaH - T * deltaS;
}

/**
 * Beregn delta-G for å bryte en eksisterende binding.
 * @param {import('./bond.js').Bond} bond
 * @param {number} T
 * @returns {number} deltaG
 */
export function deltaGBreakBond(bond, T) {
  // Delta H: mister bindingsentalpi, men vinner tilbake to valensstraff
  const deltaH =
    -bond.E_bind +   // mister binding (positiv, endoterm)
    SIM.PENALTY +    // atomA får ledig valens igjen
    SIM.PENALTY;     // atomB får ledig valens igjen

  // Delta S: øker antall molekyler med (potensielt) 1
  const deltaS = SIM.entropy_k;

  return deltaH - T * deltaS;
}

/**
 * Lokal temperatur for et kollisjonpar basert på kinetisk energi.
 * T_lokal = (m_A*v_A^2 + m_B*v_B^2) / (2*k_B)
 * @param {import('./atom.js').Atom} a
 * @param {import('./atom.js').Atom} b
 * @returns {number}
 */
export function localTemperature(a, b) {
  const va2 = a.vel.x ** 2 + a.vel.y ** 2;
  const vb2 = b.vel.x ** 2 + b.vel.y ** 2;
  return (a.mass * va2 + b.mass * vb2) / (2 * k_B);
}
