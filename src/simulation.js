import { Atom } from './atom.js';
import { computeForces, integrate, getSpatialHash } from './physics.js';
import { computeEnthalpy, computeEntropy, computeFreeEnergy } from './energy.js';
import { runReactions } from './reactions.js';

/**
 * Hoved-simulasjonsklasse.
 * Holder tilstand og orkestrerer ett tidssteg om gangen.
 */
export class Simulation {
  /**
   * @param {number} width  - simulasjonsbredde (canvas-bredde)
   * @param {number} height - simulasjonshøyde
   */
  constructor(width, height) {
    this.width = width;
    this.height = height;

    /** @type {import('./atom.js').Atom[]} */
    this.atoms = [];

    /** @type {import('./bond.js').Bond[]} */
    this.bonds = [];

    this.T = 1.0; // global temperatur

    // Statistikk
    this.stats = {
      G: 0,
      H: 0,
      S: 0,
      N_molecules: 0,
      step: 0,
    };
  }

  /**
   * Legg til et atom på tilfeldig posisjon nær midten.
   * @param {string} type - 'H', 'O', eller 'C'
   * @param {number} [x]
   * @param {number} [y]
   */
  addAtom(type, x, y) {
    const margin = 60;
    const px = x !== undefined ? x : margin + Math.random() * (this.width - 2 * margin);
    const py = y !== undefined ? y : margin + Math.random() * (this.height - 2 * margin);
    const atom = new Atom(type, px, py);
    // Gi atomen litt tilfeldig starthastighet basert på temperatur
    const sqrtT = Math.sqrt(this.T);
    atom.vel.x = (Math.random() * 2 - 1) * sqrtT * 2;
    atom.vel.y = (Math.random() * 2 - 1) * sqrtT * 2;
    this.atoms.push(atom);
    return atom;
  }

  /**
   * Kjør ett tidssteg.
   */
  step() {
    computeForces(this.atoms, this.bonds, this.T);
    // Spatial hash er nå bygget inne i computeForces; reaksjoner bruker det
    runReactions(this.atoms, this.bonds, this.T);
    integrate(this.atoms, this.width, this.height);
    this._updateStats();
    this.stats.step++;
  }

  _updateStats() {
    const H = computeEnthalpy(this.atoms, this.bonds);
    const S = computeEntropy(this.atoms);
    const G = computeFreeEnergy(H, this.T, S);
    this.stats.H = H;
    this.stats.S = S;
    this.stats.G = G;
    this.stats.N_molecules = this.atoms.length > 0
      ? Math.round(S / 0.5)  // S = k * N_mol, k=0.5
      : 0;
  }

  /**
   * Fjern et atom og alle dets bindinger.
   * @param {import('./atom.js').Atom} atom
   */
  removeAtom(atom) {
    // Fjern alle bindinger der dette atomet er involvert
    const bondsToRemove = [...atom.bonds];
    for (const bond of bondsToRemove) {
      const other = bond.other(atom);
      other.bonds = other.bonds.filter((b) => b !== bond);
      const idx = this.bonds.indexOf(bond);
      if (idx !== -1) this.bonds.splice(idx, 1);
    }
    atom.bonds = [];
    this.atoms = this.atoms.filter((a) => a !== atom);
  }

  /**
   * Nullstill simulasjonen.
   */
  reset() {
    this.atoms = [];
    this.bonds = [];
    this.stats = { G: 0, H: 0, S: 0, N_molecules: 0, step: 0 };
  }

  /**
   * Finn atomer innenfor radius fra punkt.
   * @param {number} x
   * @param {number} y
   * @param {number} radius
   * @returns {import('./atom.js').Atom[]}
   */
  atomsAt(x, y, radius) {
    return this.atoms.filter((a) => {
      const dx = a.pos.x - x;
      const dy = a.pos.y - y;
      return Math.sqrt(dx * dx + dy * dy) <= radius;
    });
  }
}
