import { test, describe, assertEqual, assertTrue } from './testRunner.js';
import { Simulation } from '../src/simulation.js';
import { Atom, resetAtomIdCounter } from '../src/atom.js';
import { Bond } from '../src/bond.js';

describe('Simulation', () => {
  test('starter tom', () => {
    const sim = new Simulation(800, 600);
    assertEqual(sim.atoms.length, 0);
    assertEqual(sim.bonds.length, 0);
  });

  test('addAtom legger til atom', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.addAtom('H', 100, 100);
    assertEqual(sim.atoms.length, 1);
    assertEqual(sim.atoms[0].type, 'H');
  });

  test('addAtom med tilfeldige koordinater holder seg innenfor grensene', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    for (let i = 0; i < 20; i++) {
      sim.addAtom('H');
    }
    for (const atom of sim.atoms) {
      assertTrue(atom.pos.x > 0 && atom.pos.x < 800, `x=${atom.pos.x} utenfor grenser`);
      assertTrue(atom.pos.y > 0 && atom.pos.y < 600, `y=${atom.pos.y} utenfor grenser`);
    }
  });

  test('removeAtom fjerner atom uten binding', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    const h1 = sim.addAtom('H', 0, 0);
    const h2 = sim.addAtom('H', 36, 0);
    sim.removeAtom(h1);
    assertEqual(sim.atoms.length, 1);
    assertEqual(sim.atoms[0], h2);
  });

  test('removeAtom fjerner tilhørende bindinger', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    const h1 = sim.addAtom('H', 0, 0);
    const h2 = sim.addAtom('H', 36, 0);

    // Manuelt danne binding (uten å gå gjennom Metropolis)
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    sim.bonds.push(bond);

    assertEqual(sim.bonds.length, 1);
    sim.removeAtom(h1);
    assertEqual(sim.atoms.length, 1);
    assertEqual(sim.bonds.length, 0);
    assertEqual(h2.bonds.length, 0);
  });

  test('reset nullstiller alt', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.addAtom('H', 100, 100);
    sim.addAtom('O', 200, 200);
    sim.reset();
    assertEqual(sim.atoms.length, 0);
    assertEqual(sim.bonds.length, 0);
    assertEqual(sim.stats.step, 0);
  });

  test('step oppdaterer steg-teller', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.addAtom('H', 100, 100);
    sim.step();
    assertEqual(sim.stats.step, 1);
  });

  test('atomsAt finner atomer innenfor radius', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.addAtom('H', 100, 100);
    sim.addAtom('H', 500, 500);
    const hits = sim.atomsAt(100, 100, 30);
    assertEqual(hits.length, 1);
    assertEqual(hits[0].pos.x, 100);
  });

  test('atomsAt finner ingen utenfor radius', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.addAtom('H', 100, 100);
    const hits = sim.atomsAt(500, 500, 30);
    assertEqual(hits.length, 0);
  });

  test('N_molecules oppdateres etter step', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.addAtom('H', 100, 100);
    sim.addAtom('H', 400, 400);
    sim.step();
    assertTrue(sim.stats.N_molecules >= 1, 'skal ha minst 1 molekyl');
  });

  test('temperatur påvirker hastigheten til nytillagte atomer', () => {
    resetAtomIdCounter();
    const sim = new Simulation(800, 600);
    sim.T = 0;
    const cold = sim.addAtom('H', 100, 100);
    sim.T = 100;
    const hot = sim.addAtom('H', 200, 200);
    const speedCold = Math.sqrt(cold.vel.x ** 2 + cold.vel.y ** 2);
    const speedHot = Math.sqrt(hot.vel.x ** 2 + hot.vel.y ** 2);
    assertTrue(speedHot >= speedCold, 'varmt atom skal ha >= hastighet enn kaldt');
  });
});
