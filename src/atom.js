import { ATOM_TYPES } from './constants.js';

let _nextId = 0;

export class Atom {
  /**
   * @param {string} type - 'H', 'O', eller 'C'
   * @param {number} x
   * @param {number} y
   */
  constructor(type, x, y) {
    const def = ATOM_TYPES[type];
    if (!def) throw new Error(`Ukjent atomtype: ${type}`);

    this.id = _nextId++;
    this.type = type;
    this.pos = { x, y };
    this.vel = { x: 0, y: 0 };
    this.force = { x: 0, y: 0 };

    this.mass = def.mass;
    this.radius = def.radius;
    this.valens = def.valens;

    /** @type {Bond[]} */
    this.bonds = [];
  }

  /** Antall ledige valenser */
  get freeValens() {
    return this.valens - this.bonds.length;
  }

  /** Kinetisk energi */
  get kineticEnergy() {
    const v2 = this.vel.x ** 2 + this.vel.y ** 2;
    return 0.5 * this.mass * v2;
  }

  resetForce() {
    this.force.x = 0;
    this.force.y = 0;
  }
}

export function resetAtomIdCounter() {
  _nextId = 0;
}
