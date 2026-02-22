import { test, describe, assertEqual, assertTrue, assertClose, assertThrows } from './testRunner.js';
import { Atom, resetAtomIdCounter } from '../src/atom.js';
import { Bond, resetBondIdCounter } from '../src/bond.js';

describe('Bond', () => {
  test('oppretter H-H binding med korrekte parametere', () => {
    resetAtomIdCounter();
    resetBondIdCounter();
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 36, 0);
    const bond = new Bond(a, b);
    assertEqual(bond.atomA, a);
    assertEqual(bond.atomB, b);
    assertEqual(bond.r0, 36);
    assertTrue(bond.E_bind < 0, 'E_bind skal være negativ (eksoterm)');
    assertTrue(bond.E_a > 0, 'E_a skal være positiv');
  });

  test('oppretter O-H binding', () => {
    const o = new Atom('O', 0, 0);
    const h = new Atom('H', 34, 0);
    const bond = new Bond(o, h);
    assertEqual(bond.r0, 34);
  });

  test('kaster feil for ukjent bindingstype', () => {
    // Ingen H-H binding der vi ikke har parametere – men vi kan prøve noe som ikke finnes
    // Siden alle standard-kombinasjoner er definert, tester vi en manglende kombinasjon
    // ved å lage en atom med en falsk type (workaround):
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 0, 0);
    // Midlertidig endre type for å tvinge frem feil
    a.type = 'Z';
    assertThrows(() => new Bond(a, b));
  });

  test('beregner korrekt lengde', () => {
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 30, 40); // avstand = 50
    const bond = new Bond(a, b);
    assertClose(bond.length, 50, 1e-9, 'bindingslengde');
  });

  test('other() returnerer riktig atom', () => {
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 36, 0);
    const bond = new Bond(a, b);
    assertEqual(bond.other(a), b);
    assertEqual(bond.other(b), a);
  });

  test('tildeler unike ID-er', () => {
    resetBondIdCounter();
    const a1 = new Atom('H', 0, 0);
    const a2 = new Atom('H', 36, 0);
    const a3 = new Atom('H', 72, 0);
    const b1 = new Bond(a1, a2);
    const b2 = new Bond(a2, a3);
    assertTrue(b1.id !== b2.id);
  });
});
