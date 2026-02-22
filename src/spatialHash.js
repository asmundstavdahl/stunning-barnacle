/**
 * Uniform grid for spatial hashing.
 * Deler verden inn i celler med bredde = cellSize.
 * Gir O(N) amortisert nabolagssøk.
 */
export class SpatialHash {
  /** @param {number} cellSize */
  constructor(cellSize) {
    this.cellSize = cellSize;
    /** @type {Map<string, import('./atom.js').Atom[]>} */
    this.cells = new Map();
  }

  _key(cx, cy) {
    return `${cx},${cy}`;
  }

  _cell(x, y) {
    return {
      cx: Math.floor(x / this.cellSize),
      cy: Math.floor(y / this.cellSize),
    };
  }

  /** Nullstill griddet */
  clear() {
    this.cells.clear();
  }

  /** Sett inn atom */
  insert(atom) {
    const { cx, cy } = this._cell(atom.pos.x, atom.pos.y);
    const key = this._key(cx, cy);
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push(atom);
  }

  /**
   * Returner alle atomer i 3×3 nabolaget rundt (x, y),
   * ekskludert `self` hvis oppgitt.
   * @param {number} x
   * @param {number} y
   * @param {import('./atom.js').Atom|null} self
   * @returns {import('./atom.js').Atom[]}
   */
  neighbors(x, y, self = null) {
    const { cx, cy } = this._cell(x, y);
    const result = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const key = this._key(cx + dx, cy + dy);
        const cell = this.cells.get(key);
        if (cell) {
          for (const atom of cell) {
            if (atom !== self) result.push(atom);
          }
        }
      }
    }
    return result;
  }

  /**
   * Bygg grid fra liste med atomer.
   * @param {import('./atom.js').Atom[]} atoms
   */
  build(atoms) {
    this.clear();
    for (const atom of atoms) this.insert(atom);
  }
}
