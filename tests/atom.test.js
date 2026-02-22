import { test, describe, assertEqual, assertTrue, assertFalse, assertThrows } from './testRunner.js';
import { Atom, resetAtomIdCounter } from '../src/atom.js';
import { Bond } from '../src/bond.js';

describe('Atom', () => {
  test('oppretter atom med korrekte standardverdier for H', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 10, 20);
    assertEqual(a.type, 'H');
    assertEqual(a.pos.x, 10);
    assertEqual(a.pos.y, 20);
    assertEqual(a.vel.x, 0);
    assertEqual(a.vel.y, 0);
    assertEqual(a.mass, 1);
    assertEqual(a.radius, 12);
    assertEqual(a.valens, 1);
  });

  test('oppretter atom med korrekte verdier for O', () => {
    const a = new Atom('O', 0, 0);
    assertEqual(a.type, 'O');
    assertEqual(a.mass, 16);
    assertEqual(a.valens, 2);
  });

  test('oppretter atom med korrekte verdier for C', () => {
    const a = new Atom('C', 0, 0);
    assertEqual(a.type, 'C');
    assertEqual(a.mass, 12);
    assertEqual(a.valens, 4);
  });

  test('kaster feil for ukjent atomtype', () => {
    assertThrows(() => new Atom('X', 0, 0));
  });

  test('freeValens er valens minus antall bindinger', () => {
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 50, 0);
    assertEqual(h1.freeValens, 1);
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    assertEqual(h1.freeValens, 0);
  });

  test('kineticEnergy beregnes korrekt', () => {
    const a = new Atom('H', 0, 0);
    a.vel.x = 3;
    a.vel.y = 4; // fart = 5, KE = 0.5 * 1 * 25 = 12.5
    assertEqual(a.kineticEnergy, 12.5);
  });

  test('resetForce nuller kreftene', () => {
    const a = new Atom('H', 0, 0);
    a.force.x = 99;
    a.force.y = -42;
    a.resetForce();
    assertEqual(a.force.x, 0);
    assertEqual(a.force.y, 0);
  });

  test('tildeler unike ID-er', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 0, 0);
    assertTrue(a.id !== b.id);
  });
});
