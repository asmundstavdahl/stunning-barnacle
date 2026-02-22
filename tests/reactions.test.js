import { test, describe, assertEqual, assertTrue, assertClose } from './testRunner.js';
import { metropolisP } from '../src/reactions.js';

describe('metropolisP', () => {
  test('returnerer 0 ved T=0', () => {
    assertClose(metropolisP(-1, 1, 0), 0);
  });

  test('spontan reaksjon (dG < 0): P = exp(-E_a / T)', () => {
    const dG = -5;
    const E_a = 2;
    const T = 3;
    const expected = Math.exp(-E_a / T) * 1;
    assertClose(metropolisP(dG, E_a, T), expected, 1e-10);
  });

  test('endoterm reaksjon (dG > 0): P < spontan', () => {
    const P_spontan = metropolisP(-1, 1, 2);
    const P_endoterm = metropolisP(10, 1, 2);
    assertTrue(P_endoterm < P_spontan, 'endoterm reaksjon er mindre sannsynlig');
  });

  test('P er alltid mellom 0 og 1', () => {
    for (const dG of [-100, -1, 0, 1, 100]) {
      for (const T of [0.1, 1, 10]) {
        const P = metropolisP(dG, 1, T);
        assertTrue(P >= 0 && P <= 1, `P=${P} er utenfor [0,1] for dG=${dG}, T=${T}`);
      }
    }
  });

  test('høyere T gir høyere P for endoterm reaksjon', () => {
    const P_low = metropolisP(5, 1, 1);
    const P_high = metropolisP(5, 1, 10);
    assertTrue(P_high > P_low, 'høyere T favoriserer endoterme reaksjoner');
  });

  test('høyere E_a gir lavere P', () => {
    const P_low_barrier = metropolisP(-1, 1, 2);
    const P_high_barrier = metropolisP(-1, 10, 2);
    assertTrue(P_high_barrier < P_low_barrier, 'høyere E_a gir lavere P');
  });

  test('dG=0: P = exp(-E_a / T)', () => {
    const E_a = 3;
    const T = 2;
    const expected = Math.exp(-E_a / T);
    assertClose(metropolisP(0, E_a, T), expected, 1e-10);
  });
});
