import { Bond } from './bond.js';
import { SIM } from './constants.js';
import {
  deltaGFormBond,
  deltaGBreakBond,
  localTemperature,
} from './energy.js';
import { getSpatialHash } from './physics.js';

/**
 * Metropolis-reaksjonsloop.
 * Kjøres én gang per tidssteg etter kraftberegning.
 *
 * @param {import('./atom.js').Atom[]} atoms
 * @param {import('./bond.js').Bond[]} bonds   - muterbar array
 * @param {number} T_global
 */
// Minimum antall steg en binding må overleve før den kan brytes
const BOND_MIN_AGE = 60;

export function runReactions(atoms, bonds, T_global) {
  const hash = getSpatialHash();

  // Aldr alle eksisterende bindinger
  for (const bond of bonds) bond.age++;

  // Sett med allerede prosesserte par for dette steget
  const checked = new Set();

  for (const a of atoms) {
    const candidates = hash.neighbors(a.pos.x, a.pos.y, a);
    for (const b of candidates) {
      const pairKey = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
      if (checked.has(pairKey)) continue;
      checked.add(pairKey);

      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > SIM.r_collision) continue;

      const T_local = localTemperature(a, b);
      // Lokal temperatur brukes som tillegg, ikke erstatning, for å unngå
      // at to raske atomer alltid bryter bindinger de akkurat har dannet
      const T_eff = T_global + T_local * 0.3;

      const existingBonds = findBonds(a, b);

      // Forsøk å bryte den eldste eksisterende bindingen (hvis gammel nok)
      if (existingBonds.length > 0) {
        const oldest = existingBonds.reduce((best, bd) => bd.age > best.age ? bd : best);
        if (oldest.age >= BOND_MIN_AGE) {
          tryBreakBond(oldest, bonds, T_eff);
        }
      }

      // Forsøk å danne én ny binding til hvis begge fortsatt har ledige valenser
      // (muliggjør doble og triple bindinger)
      tryFormBond(a, b, bonds, T_eff);
    }
  }
}

/**
 * Returner alle bindinger mellom a og b.
 * @param {import('./atom.js').Atom} a
 * @param {import('./atom.js').Atom} b
 * @returns {import('./bond.js').Bond[]}
 */
function findBonds(a, b) {
  return a.bonds.filter((bond) => bond.other(a) === b);
}

/**
 * Forsøk å danne ny binding mellom a og b (Metropolis-kriteriet).
 */
function tryFormBond(a, b, bonds, T_eff) {
  // Sjekk ledige valenser
  if (a.freeValens <= 0 || b.freeValens <= 0) return;

  // Forsøk å konstruere hypotetisk binding
  let hypothetical;
  try {
    hypothetical = new Bond(a, b);
  } catch {
    return; // Ingen bindingsparametere for dette paret
  }

  const dG = deltaGFormBond(a, b, hypothetical, T_eff, [], bonds);
  const E_a = hypothetical.E_a;

  const P = metropolisP(dG, E_a, T_eff);

  if (Math.random() < P) {
    formBond(a, b, bonds, hypothetical);
  }
}

/**
 * Forsøk å bryte en eksisterende binding.
 */
function tryBreakBond(bond, bonds, T_eff) {
  const dG = deltaGBreakBond(bond, T_eff);
  const E_a = bond.E_a;

  const P = metropolisP(dG, E_a, T_eff);

  if (Math.random() < P) {
    breakBond(bond, bonds);
  }
}

/**
 * Metropolis-sannsynlighet med aktiveringsbarriere:
 * P = exp(-E_a / kT) * min(1, exp(-dG / kT))
 */
export function metropolisP(dG, E_a, T) {
  if (T <= 0) return 0;
  const kineticFactor = Math.exp(-E_a / T);
  const thermodynamicFactor = dG <= 0 ? 1 : Math.exp(-dG / T);
  return kineticFactor * thermodynamicFactor;
}

/**
 * Danner binding og oppdaterer bindingslister.
 */
function formBond(a, b, bonds, bond) {
  a.bonds.push(bond);
  b.bonds.push(bond);
  bonds.push(bond);

  // Dempe hastigheten til begge atomene kraftig ved binding,
  // slik at de ikke spretter fra hverandre med en gang.
  a.vel.x *= 0.2;
  a.vel.y *= 0.2;
  b.vel.x *= 0.2;
  b.vel.y *= 0.2;
}

/**
 * Bryter binding og fjerner fra bondslister.
 */
export function breakBond(bond, bonds) {
  const { atomA, atomB } = bond;
  atomA.bonds = atomA.bonds.filter((b) => b !== bond);
  atomB.bonds = atomB.bonds.filter((b) => b !== bond);
  const idx = bonds.indexOf(bond);
  if (idx !== -1) bonds.splice(idx, 1);
  // Ingen ekstra impuls — atomene har allerede kinetisk energi som driver dem fra hverandre
}
