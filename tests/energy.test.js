import { test, describe, assertEqual, assertTrue, assertClose } from './testRunner.js';
import { Atom, resetAtomIdCounter } from '../src/atom.js';
import { Bond } from '../src/bond.js';
import {
  computeEnthalpy,
  computeEntropy,
  computeFreeEnergy,
  countMolecules,
  deltaGFormBond,
  deltaGBreakBond,
  localTemperature,
} from '../src/energy.js';
import { SIM } from '../src/constants.js';

describe('Energy: computeEnthalpy', () => {
  test('ingen atomer gir H=0', () => {
    assertClose(computeEnthalpy([], []), 0);
  });

  test('enkelt H-atom uten bindinger gir valensstraff', () => {
    resetAtomIdCounter();
    const h = new Atom('H', 0, 0);
    // H har valens 1, 0 bindinger → 1 ledig valens × PENALTY
    assertClose(computeEnthalpy([h], []), SIM.PENALTY);
  });

  test('H2-molekyl har negativ entalpi', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 36, 0);
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    const H = computeEnthalpy([h1, h2], [bond]);
    // E_bind(H-H) = -4.5, ingen ledige valenser → H = -4.5
    assertClose(H, -4.5);
  });

  test('entalpi reduseres ved forming av binding', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 36, 0);
    const H_before = computeEnthalpy([h1, h2], []);
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    const H_after = computeEnthalpy([h1, h2], [bond]);
    assertTrue(H_after < H_before, 'entalpi skal synke ved binding');
  });
});

describe('Energy: countMolecules og computeEntropy', () => {
  test('ingen atomer gir 0 molekyler', () => {
    assertEqual(countMolecules([]), 0);
  });

  test('to uavhengige atomer teller som 2 molekyler', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 100, 0);
    assertEqual(countMolecules([h1, h2]), 2);
  });

  test('to bundne atomer teller som 1 molekyl', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 36, 0);
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    assertEqual(countMolecules([h1, h2]), 1);
  });

  test('blanding av bundne og frie atomer', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 36, 0);
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    const h3 = new Atom('H', 200, 0); // fri
    // 1 H2 + 1 H = 2 molekyler
    assertEqual(countMolecules([h1, h2, h3]), 2);
  });

  test('computeEntropy er proporsjonal med N_mol', () => {
    resetAtomIdCounter();
    const atoms = [new Atom('H', 0, 0), new Atom('H', 100, 0)];
    assertClose(computeEntropy(atoms), SIM.entropy_k * 2);
  });
});

describe('Energy: computeFreeEnergy', () => {
  test('G = H - T*S', () => {
    assertClose(computeFreeEnergy(10, 2, 3), 10 - 2 * 3);
  });

  test('høy T øker -TS bidraget', () => {
    const G_low = computeFreeEnergy(5, 1, 2);
    const G_high = computeFreeEnergy(5, 10, 2);
    assertTrue(G_high < G_low, 'høyere T gir lavere G (entropi dominerer)');
  });
});

describe('Energy: deltaG', () => {
  test('deltaGFormBond er negativ for spontan binding', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 36, 0);
    const hyp = new Bond(h1, h2);
    const dG = deltaGFormBond(h1, h2, hyp, 1.0, [h1, h2], []);
    assertTrue(dG < 0, 'binding av H-H bør være spontan ved lav T');
  });

  test('deltaGBreakBond er positiv ved lav T', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 36, 0);
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    const dG = deltaGBreakBond(bond, 0.1);
    assertTrue(dG > 0, 'brudd av sterk binding bør være ugunstig ved lav T');
  });
});

describe('Energy: localTemperature', () => {
  test('returnerer 0 for stille atomer', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 50, 0);
    assertClose(localTemperature(a, b), 0);
  });

  test('øker med hastighet', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 0, 0);
    const b = new Atom('H', 50, 0);
    a.vel.x = 5;
    b.vel.x = 5;
    const T = localTemperature(a, b);
    assertTrue(T > 0, 'T_lokal skal være positiv ved bevegelse');
  });
});
