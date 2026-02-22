import { BOND_TYPES } from './constants.js';

let _nextBondId = 0;

export class Bond {
  /**
   * @param {import('./atom.js').Atom} atomA
   * @param {import('./atom.js').Atom} atomB
   */
  constructor(atomA, atomB) {
    this.id = _nextBondId++;
    this.atomA = atomA;
    this.atomB = atomB;

    const key = `${atomA.type}-${atomB.type}`;
    const def = BOND_TYPES[key];
    if (!def) throw new Error(`Ingen bindingsparametere for: ${key}`);

    this.r0 = def.r0;
    this.E_bind = def.E_bind;
    this.E_a = def.E_a;

    // Antall simulasjonssteg siden bindingen ble dannet.
    // Bindingen kan ikke brytes før den er gammel nok (stabiliseringsperiode).
    this.age = 0;
  }

  get length() {
    const dx = this.atomB.pos.x - this.atomA.pos.x;
    const dy = this.atomB.pos.y - this.atomA.pos.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** Returner den andre atomen i bindingen */
  other(atom) {
    return atom === this.atomA ? this.atomB : this.atomA;
  }
}

export function resetBondIdCounter() {
  _nextBondId = 0;
}
