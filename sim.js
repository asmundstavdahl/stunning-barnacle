// sim.js — Termodynamisk simulasjonsmotor (ES-modul, ingen DOM-avhengigheter)
'use strict';

export const kB = 8.617e-5; // eV/K

// Nøkler er alfabetisk sortert (som bondKey() genererer): C<H<O
// Ea er skalert ned med faktor ~10 fra ekte kjemi slik at bindinger
// dannes ved temperaturer som er håndterlige i simulasjonen (300–3000 K).
// Relative størrelsesforhold (O-H sterkere enn H-H osv.) er bevart.
export const BOND_PROPS = {
  // Enkeltbindinger
  'H-H': { r0: 28, Ebind: -4.5,  Ea: 0.30 },
  'H-O': { r0: 22, Ebind: -4.8,  Ea: 0.25 },
  'O-O': { r0: 26, Ebind: -1.4,  Ea: 0.18 },
  'C-H': { r0: 24, Ebind: -4.3,  Ea: 0.28 },
  'C-C': { r0: 28, Ebind: -3.6,  Ea: 0.35 },
  'C-O': { r0: 26, Ebind: -3.7,  Ea: 0.30 },
  // Dobbeltbindinger
  'O=O': { r0: 21, Ebind: -5.1,  Ea: 0.45 },  // O₂: sterkere enn enkelt O-O
  'C=O': { r0: 22, Ebind: -7.4,  Ea: 0.40 },
  'C=C': { r0: 23, Ebind: -6.3,  Ea: 0.40 },
};

export const ATOM_PROPS = {
  H: { mass: 1.0,  radius: 8,  valence: 1 },
  O: { mass: 16.0, radius: 12, valence: 2 },
  C: { mass: 12.0, radius: 11, valence: 4 },
};

export const PHYSICS = {
  dt: 0.18,
  maxVel: 6.0,
  kRepulsion: 280,
  kSpring: 0.12,
  kAngle: 0.06,
  thermalScale: 0.018,
  collisionRadius: 32,
  freePenalty: 1.2,
};

export const ANGLE_TARGETS = {
  C: { sp3: 109.5, sp2: 120.0 },
  O: 104.5,
};

// ─── Hjelpefunksjoner ────────────────────────────────────────────────────────

export function bondKey(typeA, typeB) {
  const a = typeA < typeB ? typeA : typeB;
  const b = typeA < typeB ? typeB : typeA;
  return `${a}-${b}`;
}

// Slå opp nøkkel for dobbeltbinding (bruker = i stedet for -)
export function doubleBondKey(typeA, typeB) {
  const a = typeA < typeB ? typeA : typeB;
  const b = typeA < typeB ? typeB : typeA;
  return `${a}=${b}`;
}

export function getBondProps(typeA, typeB, isDouble) {
  if (isDouble) {
    const dk = doubleBondKey(typeA, typeB);
    return BOND_PROPS[dk] || null;  // null hvis dobbeltbinding ikke støttes
  }
  return BOND_PROPS[bondKey(typeA, typeB)] || null;
}

// ─── Vec2 ────────────────────────────────────────────────────────────────────

export class Vec2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  add(v)    { return new Vec2(this.x + v.x, this.y + v.y); }
  sub(v)    { return new Vec2(this.x - v.x, this.y - v.y); }
  scale(s)  { return new Vec2(this.x * s, this.y * s); }
  len()     { return Math.sqrt(this.x * this.x + this.y * this.y); }
  norm()    { const l = this.len(); return l > 1e-9 ? this.scale(1 / l) : new Vec2(); }
  dot(v)    { return this.x * v.x + this.y * v.y; }
  clone()   { return new Vec2(this.x, this.y); }
  iadd(v)   { this.x += v.x; this.y += v.y; return this; }
}

// ─── Atom ────────────────────────────────────────────────────────────────────

let _atomId = 0;
export function resetAtomId() { _atomId = 0; }

export class Atom {
  constructor(x, y, type) {
    this.id = _atomId++;
    this.type = type;
    const p = ATOM_PROPS[type];
    this.mass   = p.mass;
    this.radius = p.radius;
    this.pos    = new Vec2(x, y);
    this.vel    = new Vec2(0, 0);
    this.force  = new Vec2();
    this.bonds  = [];
  }
  get valence()     { return ATOM_PROPS[this.type].valence; }
  get usedValence() { let v = 0; for (const b of this.bonds) v += b.isDouble ? 2 : 1; return v; }
  get freeValence() { return this.valence - this.usedValence; }
  get isRadical()   { return this.freeValence > 0; }
}

// ─── Bond ────────────────────────────────────────────────────────────────────

let _bondId = 0;
export function resetBondId() { _bondId = 0; }

export class Bond {
  constructor(a, b, isDouble = false) {
    this.id       = _bondId++;
    this.a        = a;
    this.b        = b;
    this.isDouble = isDouble;
    this._updateProps();
  }
  _updateProps() {
    const props = getBondProps(this.a.type, this.b.type, this.isDouble);
    this.r0    = props ? props.r0    : 28;
    this.Ebind = props ? props.Ebind : -2.0;
    this.Ea    = props ? props.Ea    : 2.0;
  }
  other(atom) { return atom === this.a ? this.b : this.a; }
}

// ─── SpatialHash ─────────────────────────────────────────────────────────────

export class SpatialHash {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.cells    = new Map();
  }
  _key(cx, cy) { return (cx * 73856093) ^ (cy * 19349663); }
  clear()      { this.cells.clear(); }
  insert(atom) {
    const cx = Math.floor(atom.pos.x / this.cellSize);
    const cy = Math.floor(atom.pos.y / this.cellSize);
    const k  = this._key(cx, cy);
    if (!this.cells.has(k)) this.cells.set(k, []);
    this.cells.get(k).push(atom);
  }
  nearby(atom) {
    const cx = Math.floor(atom.pos.x / this.cellSize);
    const cy = Math.floor(atom.pos.y / this.cellSize);
    const result = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const cell = this.cells.get(this._key(cx + dx, cy + dy));
        if (cell) for (const a of cell) if (a !== atom) result.push(a);
      }
    return result;
  }
}

// ─── Simulation ──────────────────────────────────────────────────────────────

export class Simulation {
  constructor(width, height) {
    this.width       = width;
    this.height      = height;
    this.atoms       = [];
    this.bonds       = [];
    this.temperature = 300;
    this.spatialHash = new SpatialHash(PHYSICS.collisionRadius);
    this.frame       = 0;
    this.gHistory    = [];
    this.molHistory  = [];
    this.historyMax  = 400;
  }

  addAtom(x, y, type) {
    const a = new Atom(x, y, type);
    this.atoms.push(a);
    return a;
  }

  removeAtom(atom) {
    for (const bond of [...atom.bonds]) this._removeBond(bond);
    this.atoms = this.atoms.filter(a => a !== atom);
  }

  _addBond(a, b, isDouble = false) {
    const bond = new Bond(a, b, isDouble);
    this.bonds.push(bond);
    a.bonds.push(bond);
    b.bonds.push(bond);
    return bond;
  }

  _removeBond(bond) {
    this.bonds    = this.bonds.filter(b => b !== bond);
    bond.a.bonds  = bond.a.bonds.filter(b => b !== bond);
    bond.b.bonds  = bond.b.bonds.filter(b => b !== bond);
  }

  _areBound(a, b) {
    return a.bonds.some(bond => bond.other(a) === b);
  }

  computeEnergy() {
    let H = 0;
    for (const bond of this.bonds) H += bond.Ebind * (bond.isDouble ? 2 : 1);
    for (const atom of this.atoms) H += atom.freeValence * PHYSICS.freePenalty;
    const nMolecules = this.countMolecules();
    const S = kB * nMolecules;
    const G = H - this.temperature * S;
    return { H, S, G, nMolecules };
  }

  countMolecules() {
    const visited = new Set();
    let count = 0;
    for (const atom of this.atoms) {
      if (!visited.has(atom.id)) {
        count++;
        const stack = [atom];
        while (stack.length) {
          const cur = stack.pop();
          if (visited.has(cur.id)) continue;
          visited.add(cur.id);
          for (const bond of cur.bonds) {
            const nb = bond.other(cur);
            if (!visited.has(nb.id)) stack.push(nb);
          }
        }
      }
    }
    return count;
  }

  _deltaGForm(a, b, isDouble = false) {
    const props = getBondProps(a.type, b.type, isDouble);
    if (!props) return Infinity;
    const bondCount = isDouble ? 2 : 1;
    const dH = props.Ebind * bondCount
             - Math.min(bondCount, a.freeValence) * PHYSICS.freePenalty
             - Math.min(bondCount, b.freeValence) * PHYSICS.freePenalty;
    const inSameMol = this._inSameMolecule(a, b);
    const dS = inSameMol ? 0 : -kB;
    return dH - this.temperature * dS;
  }

  _deltaGBreak(bond) {
    const bondCount = bond.isDouble ? 2 : 1;
    // Etter brudd frigjøres bondCount valenser på hvert atom → øker radikal-straff
    const dH = -bond.Ebind * bondCount
             + Math.min(bondCount, bond.a.freeValence + bondCount) * PHYSICS.freePenalty
             + Math.min(bondCount, bond.b.freeValence + bondCount) * PHYSICS.freePenalty;
    const willSplit = !this._connectedWithoutBond(bond.a, bond.b, bond);
    const dS = willSplit ? kB : 0;
    return dH - this.temperature * dS;
  }

  _metropolis(dG, Ea) {
    const kT = kB * this.temperature;
    if (kT < 1e-10) return 0;
    const kinetic      = Math.exp(-Ea / kT);
    const thermodynamic = dG <= 0 ? 1.0 : Math.exp(-dG / kT);
    return kinetic * thermodynamic;
  }

  _inSameMolecule(a, b) {
    const visited = new Set();
    const queue   = [a];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === b) return true;
      if (visited.has(cur.id)) continue;
      visited.add(cur.id);
      for (const bond of cur.bonds) queue.push(bond.other(cur));
    }
    return false;
  }

  _connectedWithoutBond(a, b, excludeBond) {
    const visited = new Set();
    const queue   = [a];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === b) return true;
      if (visited.has(cur.id)) continue;
      visited.add(cur.id);
      for (const bond of cur.bonds) {
        if (bond === excludeBond) continue;
        queue.push(bond.other(cur));
      }
    }
    return false;
  }

  _tryReact(a, b) {
    const dist = a.pos.sub(b.pos).len();
    if (dist > PHYSICS.collisionRadius) return;

    const existingBond = a.bonds.find(bd => bd.other(a) === b);

    if (!existingBond) {
      // ── Ingen binding ennå ──────────────────────────────────────────────
      if (a.freeValence <= 0 || b.freeValence <= 0) return;

      // Velg bindingsorden: foretrekk dobbelt hvis begge har freeValence≥2
      // og dobbeltbinding finnes for dette par
      const canDouble = a.freeValence >= 2 && b.freeValence >= 2
                     && getBondProps(a.type, b.type, true) !== null;

      if (canDouble) {
        // Sammenlign ΔG for enkelt vs dobbelt — velg beste
        const dGsingle = this._deltaGForm(a, b, false);
        const dGdouble = this._deltaGForm(a, b, true);
        const useDouble = dGdouble < dGsingle;
        const dG   = useDouble ? dGdouble : dGsingle;
        const props = getBondProps(a.type, b.type, useDouble);
        const p    = this._metropolis(dG, props.Ea);
        if (Math.random() < p * 0.15) {
          this._addBond(a, b, useDouble);
        }
      } else {
        const props = getBondProps(a.type, b.type, false);
        if (!props) return;
        const dG = this._deltaGForm(a, b, false);
        const p  = this._metropolis(dG, props.Ea);
        if (Math.random() < p * 0.15) {
          this._addBond(a, b, false);
        }
      }

    } else if (!existingBond.isDouble) {
      // ── Enkeltbinding finnes — to muligheter ────────────────────────────

      // A) Oppgrader til dobbeltbinding hvis begge har freeValence≥1
      if (a.freeValence >= 1 && b.freeValence >= 1) {
        const doubleProps = getBondProps(a.type, b.type, true);
        if (doubleProps) {
          const dG = this._deltaGUpgrade(existingBond);
          const p  = this._metropolis(dG, doubleProps.Ea);
          if (Math.random() < p * 0.10) {
            existingBond.isDouble = true;
            existingBond._updateProps();
            return;
          }
        }
      }

      // B) Bryt bindingen
      if (Math.random() > 0.3) return;
      const dG = this._deltaGBreak(existingBond);
      const p  = this._metropolis(dG, existingBond.Ea);
      if (Math.random() < p * 0.08) {
        this._removeBond(existingBond);
      }

    } else {
      // ── Dobbeltbinding finnes — kan brytes (til enkelt eller ingen) ─────
      if (Math.random() > 0.2) return;

      // A) Nedgrader til enkeltbinding
      const singleProps = getBondProps(a.type, b.type, false);
      if (singleProps) {
        const dG = this._deltaGDowngrade(existingBond);
        const p  = this._metropolis(dG, singleProps.Ea);
        if (Math.random() < p * 0.06) {
          existingBond.isDouble = false;
          existingBond._updateProps();
          return;
        }
      }

      // B) Bryt hele dobbeltbindingen
      const dG = this._deltaGBreak(existingBond);
      const p  = this._metropolis(dG, existingBond.Ea);
      if (Math.random() < p * 0.04) {
        this._removeBond(existingBond);
      }
    }
  }

  // ΔG for å oppgradere enkeltbinding til dobbelt (netto fra enkel→dobbel)
  _deltaGUpgrade(bond) {
    const doubleProps = getBondProps(bond.a.type, bond.b.type, true);
    const singleProps = getBondProps(bond.a.type, bond.b.type, false);
    if (!doubleProps) return Infinity;
    // Ekstra bindingsenergi: dobbelt Ebind − 2×enkelt Ebind (den ekstra bindingen)
    // + frigjøring av én radikal-straff på hvert atom
    const dH = doubleProps.Ebind - singleProps.Ebind
             - Math.min(1, bond.a.freeValence) * PHYSICS.freePenalty
             - Math.min(1, bond.b.freeValence) * PHYSICS.freePenalty;
    return dH; // ingen entropi-endring (molekyl-antall uendret)
  }

  // ΔG for å nedgradere dobbeltbinding til enkelt
  _deltaGDowngrade(bond) {
    const singleProps = getBondProps(bond.a.type, bond.b.type, false);
    const doubleProps = getBondProps(bond.a.type, bond.b.type, true);
    if (!singleProps) return Infinity;
    const dH = singleProps.Ebind - doubleProps.Ebind
             + PHYSICS.freePenalty  // a.freeValence vil øke med 1
             + PHYSICS.freePenalty; // b.freeValence vil øke med 1
    return dH;
  }

  _computeForces() {
    const { kRepulsion, kSpring, kAngle, thermalScale } = PHYSICS;
    const T = this.temperature;

    for (const a of this.atoms) { a.force.x = 0; a.force.y = 0; }

    this.spatialHash.clear();
    for (const a of this.atoms) this.spatialHash.insert(a);

    const processed = new Set();
    for (const a of this.atoms) {
      for (const b of this.spatialHash.nearby(a)) {
        const pairKey = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
        if (processed.has(pairKey)) continue;
        processed.add(pairKey);

        const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) continue;

        const nx = dx / dist, ny = dy / dist;
        const minDist = a.radius + b.radius;
        if (dist < minDist * 2.5) {
          const repF = kRepulsion / (dist * dist);
          a.force.x -= repF * nx; a.force.y -= repF * ny;
          b.force.x += repF * nx; b.force.y += repF * ny;
        }
      }
    }

    for (const bond of this.bonds) {
      const a = bond.a, b = bond.b;
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1) continue;
      const nx = dx / dist, ny = dy / dist;
      const springF = kSpring * (dist - bond.r0);
      a.force.x += springF * nx; a.force.y += springF * ny;
      b.force.x -= springF * nx; b.force.y -= springF * ny;
    }

    for (const atom of this.atoms) {
      const bonds = atom.bonds;
      if (bonds.length < 2) continue;
      let targetAngleDeg;
      if (atom.type === 'C') {
        targetAngleDeg = bonds.length <= 3 ? ANGLE_TARGETS.C.sp2 : ANGLE_TARGETS.C.sp3;
      } else if (atom.type === 'O') {
        targetAngleDeg = ANGLE_TARGETS.O;
      } else continue;
      const targetAngle = targetAngleDeg * Math.PI / 180;

      for (let i = 0; i < bonds.length; i++) {
        for (let j = i + 1; j < bonds.length; j++) {
          const B = atom;
          const A = bonds[i].other(B);
          const C = bonds[j].other(B);
          const ba = new Vec2(A.pos.x - B.pos.x, A.pos.y - B.pos.y);
          const bc = new Vec2(C.pos.x - B.pos.x, C.pos.y - B.pos.y);
          const lenBA = ba.len(), lenBC = bc.len();
          if (lenBA < 1 || lenBC < 1) continue;
          const cosTheta   = Math.max(-1, Math.min(1, (ba.x * bc.x + ba.y * bc.y) / (lenBA * lenBC)));
          const theta      = Math.acos(cosTheta);
          const dTheta     = theta - targetAngle;
          if (Math.abs(dTheta) < 1e-4) continue;
          const sinTheta = Math.sin(theta);
          if (Math.abs(sinTheta) < 1e-6) continue;
          const fMag = kAngle * dTheta;
          const dA_x = (bc.x / (lenBA * lenBC) - cosTheta * ba.x / (lenBA * lenBA)) / sinTheta;
          const dA_y = (bc.y / (lenBA * lenBC) - cosTheta * ba.y / (lenBA * lenBA)) / sinTheta;
          const dC_x = (ba.x / (lenBA * lenBC) - cosTheta * bc.x / (lenBC * lenBC)) / sinTheta;
          const dC_y = (ba.y / (lenBA * lenBC) - cosTheta * bc.y / (lenBC * lenBC)) / sinTheta;
          A.force.x -= fMag * dA_x; A.force.y -= fMag * dA_y;
          C.force.x -= fMag * dC_x; C.force.y -= fMag * dC_y;
          B.force.x += fMag * (dA_x + dC_x);
          B.force.y += fMag * (dA_y + dC_y);
        }
      }
    }

    const thermalF = thermalScale * Math.sqrt(T);
    for (const a of this.atoms) {
      a.force.x += (Math.random() - 0.5) * 2 * thermalF;
      a.force.y += (Math.random() - 0.5) * 2 * thermalF;
    }
  }

  _integrate() {
    const { dt, maxVel } = PHYSICS;
    const W = this.width, H = this.height;
    for (const a of this.atoms) {
      a.vel.x += (a.force.x / a.mass) * dt;
      a.vel.y += (a.force.y / a.mass) * dt;
      const speed = Math.sqrt(a.vel.x * a.vel.x + a.vel.y * a.vel.y);
      if (speed > maxVel) { a.vel.x = (a.vel.x / speed) * maxVel; a.vel.y = (a.vel.y / speed) * maxVel; }
      a.pos.x += a.vel.x * dt;
      a.pos.y += a.vel.y * dt;
      const r = a.radius;
      if (a.pos.x < r)     { a.pos.x = r;     a.vel.x =  Math.abs(a.vel.x) * 0.7; }
      if (a.pos.x > W - r) { a.pos.x = W - r; a.vel.x = -Math.abs(a.vel.x) * 0.7; }
      if (a.pos.y < r)     { a.pos.y = r;     a.vel.y =  Math.abs(a.vel.y) * 0.7; }
      if (a.pos.y > H - r) { a.pos.y = H - r; a.vel.y = -Math.abs(a.vel.y) * 0.7; }
    }
  }

  step() {
    this.frame++;
    this._computeForces();
    this._integrate();

    if (this.frame % 2 === 0) {
      this.spatialHash.clear();
      for (const a of this.atoms) this.spatialHash.insert(a);
      const shuffled = [...this.atoms].sort(() => Math.random() - 0.5);
      for (const a of shuffled) {
        for (const b of this.spatialHash.nearby(a)) {
          if (a.id >= b.id) continue;
          this._tryReact(a, b);
        }
      }
    }

    if (this.frame % 10 === 0) {
      const { G, nMolecules } = this.computeEnergy();
      this.gHistory.push(G);
      this.molHistory.push(nMolecules);
      if (this.gHistory.length > this.historyMax) {
        this.gHistory.shift();
        this.molHistory.shift();
      }
    }
  }
}
