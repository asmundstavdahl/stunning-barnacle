import { test, describe, assertEqual, assertTrue } from './testRunner.js';
import { SpatialHash } from '../src/spatialHash.js';
import { Atom, resetAtomIdCounter } from '../src/atom.js';

function makeAtom(x, y) {
  const a = new Atom('H', x, y);
  return a;
}

describe('SpatialHash', () => {
  test('returnerer tom liste når grid er tomt', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const result = sh.neighbors(100, 100);
    assertEqual(result.length, 0);
  });

  test('finner atom i samme celle', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const a = makeAtom(10, 10);
    const b = makeAtom(20, 20);
    sh.build([a, b]);
    const result = sh.neighbors(10, 10, a);
    assertTrue(result.includes(b));
    assertTrue(!result.includes(a));
  });

  test('finner atom i nabocelle', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const a = makeAtom(79, 79); // siste piksel i celle (0,0)
    const b = makeAtom(81, 81); // første piksel i celle (1,1)
    sh.build([a, b]);
    const result = sh.neighbors(79, 79, a);
    assertTrue(result.includes(b));
  });

  test('ekskluderer self', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const a = makeAtom(10, 10);
    sh.build([a]);
    const result = sh.neighbors(10, 10, a);
    assertTrue(!result.includes(a));
  });

  test('finner ikke atom langt unna (> 3x cellSize)', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const a = makeAtom(0, 0);
    const b = makeAtom(500, 500); // langt unna
    sh.build([a, b]);
    const result = sh.neighbors(0, 0, a);
    assertTrue(!result.includes(b));
  });

  test('clear() tømmer gridet', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const a = makeAtom(10, 10);
    sh.build([a]);
    sh.clear();
    assertEqual(sh.neighbors(10, 10).length, 0);
  });

  test('håndterer mange atomer korrekt', () => {
    resetAtomIdCounter();
    const sh = new SpatialHash(80);
    const atoms = [];
    for (let i = 0; i < 50; i++) {
      atoms.push(makeAtom(i * 10, 0));
    }
    sh.build(atoms);
    // Atom ved x=0 bør ha naboer i cellene 0 og 1 (x=0..159)
    const result = sh.neighbors(0, 0, atoms[0]);
    assertTrue(result.length > 0);
  });
});
