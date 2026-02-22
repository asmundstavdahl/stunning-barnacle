import { test, describe, assertTrue, assertClose, assertEqual } from './testRunner.js';
import { Atom, resetAtomIdCounter } from '../src/atom.js';
import { Bond } from '../src/bond.js';
import { computeForces, integrate } from '../src/physics.js';
import { SIM } from '../src/constants.js';

describe('Physics: integrate', () => {
  test('atom beveger seg i henhold til hastigheten', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 100, 100);
    a.vel.x = 2;
    a.vel.y = 0;
    a.force.x = 0;
    a.force.y = 0;
    integrate([a], 800, 600);
    assertTrue(a.pos.x > 100, 'atomen skal ha beveget seg til høyre');
  });

  test('hastighet capper ved v_max', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 100, 100);
    a.vel.x = 1000; // langt over v_max
    a.vel.y = 0;
    a.force.x = 0;
    a.force.y = 0;
    integrate([a], 800, 600);
    const speed = Math.sqrt(a.vel.x ** 2 + a.vel.y ** 2);
    assertTrue(speed <= SIM.v_max * 1.1, `hastighet ${speed} overstiger v_max=${SIM.v_max}`);
  });

  test('elastisk refleksjon mot venstre kant', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 5, 100); // nær venstre kant
    a.vel.x = -5;
    a.vel.y = 0;
    a.force.x = 0;
    a.force.y = 0;
    integrate([a], 800, 600);
    assertTrue(a.vel.x > 0, 'hastighet skal snu ved venstre kant');
    assertTrue(a.pos.x >= a.radius, 'atom skal ikke gå utenfor venstre kant');
  });

  test('elastisk refleksjon mot høyre kant', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 795, 100);
    a.vel.x = 5;
    a.vel.y = 0;
    a.force.x = 0;
    a.force.y = 0;
    integrate([a], 800, 600);
    assertTrue(a.vel.x < 0, 'hastighet skal snu ved høyre kant');
  });

  test('demping reduserer hastigheten', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 100, 100);
    a.vel.x = 4;
    a.vel.y = 0;
    a.force.x = 0;
    a.force.y = 0;
    integrate([a], 800, 600);
    assertTrue(a.vel.x < 4, 'demping skal redusere hastigheten');
  });
});

describe('Physics: computeForces', () => {
  test('nærliggende atomer får frastøtende kraft', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 100, 100);
    const b = new Atom('H', 110, 100); // veldig nær
    computeForces([a, b], [], 0);
    // a skal skyves til venstre (negativ x), b til høyre (positiv x)
    assertTrue(a.force.x < 0, `a.force.x=${a.force.x} skal være negativ`);
    assertTrue(b.force.x > 0, `b.force.x=${b.force.x} skal være positiv`);
  });

  test('bundne atomer får fjærkraft mot likevektslengde', () => {
    resetAtomIdCounter();
    const h1 = new Atom('H', 0, 0);
    const h2 = new Atom('H', 100, 0); // mye lengre enn r0=36
    const bond = new Bond(h1, h2);
    h1.bonds.push(bond);
    h2.bonds.push(bond);
    computeForces([h1, h2], [bond], 0);
    // h1 skal trekkes mot høyre, h2 mot venstre
    assertTrue(h1.force.x > 0, `h1.force.x=${h1.force.x} skal trekkes mot h2`);
    assertTrue(h2.force.x < 0, `h2.force.x=${h2.force.x} skal trekkes mot h1`);
  });

  test('termisk kraft legger til stokastisk komponent ved T>0', () => {
    resetAtomIdCounter();
    const a = new Atom('H', 400, 300);
    // Kjør mange steg og sjekk at kreftene varierer
    let allZero = true;
    for (let i = 0; i < 10; i++) {
      computeForces([a], [], 5.0);
      if (a.force.x !== 0 || a.force.y !== 0) {
        allZero = false;
        break;
      }
    }
    assertTrue(!allZero, 'termisk kraft skal gi ikke-null stokastisk bidrag');
  });
});
