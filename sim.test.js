// sim.test.js — Headless tester for simulasjonslogikken
// Kjør med: deno test sim.test.js

import {
  kB, BOND_PROPS, ATOM_PROPS, PHYSICS,
  Vec2, Atom, Bond, SpatialHash, Simulation,
  bondKey, getBondProps, resetAtomId, resetBondId,
} from './sim.js';

import { assertEquals, assertAlmostEquals, assert } from 'jsr:@std/assert';

// ─── Hjelpere ────────────────────────────────────────────────────────────────

function freshSim(w = 800, h = 600) {
  resetAtomId();
  resetBondId();
  return new Simulation(w, h);
}

/** Plasser to atomer nær hverandre (innenfor collisionRadius) */
function closeAtoms(sim, typeA, typeB, dist = 20) {
  const cx = sim.width / 2, cy = sim.height / 2;
  const a = sim.addAtom(cx - dist / 2, cy, typeA);
  const b = sim.addAtom(cx + dist / 2, cy, typeB);
  a.vel.x = 0; a.vel.y = 0;
  b.vel.x = 0; b.vel.y = 0;
  return [a, b];
}

// ─── Vec2 ────────────────────────────────────────────────────────────────────

Deno.test('Vec2: add', () => {
  const v = new Vec2(1, 2).add(new Vec2(3, 4));
  assertEquals(v.x, 4);
  assertEquals(v.y, 6);
});

Deno.test('Vec2: sub', () => {
  const v = new Vec2(5, 3).sub(new Vec2(2, 1));
  assertEquals(v.x, 3);
  assertEquals(v.y, 2);
});

Deno.test('Vec2: len', () => {
  assertAlmostEquals(new Vec2(3, 4).len(), 5, 1e-9);
});

Deno.test('Vec2: norm gir enhetsvektor', () => {
  const n = new Vec2(3, 4).norm();
  assertAlmostEquals(n.len(), 1, 1e-9);
});

Deno.test('Vec2: norm av nullvektor gir nullvektor', () => {
  const n = new Vec2(0, 0).norm();
  assertEquals(n.x, 0);
  assertEquals(n.y, 0);
});

// ─── bondKey / getBondProps ───────────────────────────────────────────────────

Deno.test('bondKey er symmetrisk', () => {
  assertEquals(bondKey('H', 'O'), bondKey('O', 'H'));
  assertEquals(bondKey('C', 'H'), bondKey('H', 'C'));
});

Deno.test('getBondProps: H-O returnerer korrekte verdier', () => {
  const p = getBondProps('H', 'O', false);
  assertEquals(p.r0,    BOND_PROPS['H-O'].r0);
  assertEquals(p.Ebind, BOND_PROPS['H-O'].Ebind);
});

Deno.test('getBondProps: C=O dobbeltbinding', () => {
  const p = getBondProps('C', 'O', true);
  assertEquals(p.Ebind, BOND_PROPS['C=O'].Ebind);
});

Deno.test('getBondProps: ukjent par returnerer undefined', () => {
  // H-H dobbeltbinding finnes ikke
  const p = getBondProps('H', 'H', true);
  // Skal falle tilbake på enkeltbinding H-H
  assertEquals(p.Ebind, BOND_PROPS['H-H'].Ebind);
});

// ─── Atom ────────────────────────────────────────────────────────────────────

Deno.test('Atom: valens er korrekt', () => {
  resetAtomId();
  const h = new Atom(0, 0, 'H');
  const o = new Atom(0, 0, 'O');
  const c = new Atom(0, 0, 'C');
  assertEquals(h.valence, 1);
  assertEquals(o.valence, 2);
  assertEquals(c.valence, 4);
});

Deno.test('Atom: freeValence uten bindinger = valens', () => {
  resetAtomId();
  const a = new Atom(0, 0, 'C');
  assertEquals(a.freeValence, 4);
  assert(a.isRadical);
});

Deno.test('Atom: freeValence reduseres korrekt med enkel binding', () => {
  resetAtomId(); resetBondId();
  const sim = freshSim();
  const [h1, h2] = closeAtoms(sim, 'H', 'H');
  sim._addBond(h1, h2, false);
  assertEquals(h1.freeValence, 0);
  assertEquals(h2.freeValence, 0);
  assert(!h1.isRadical);
});

Deno.test('Atom: freeValence reduseres med 2 for dobbeltbinding', () => {
  resetAtomId(); resetBondId();
  const sim = freshSim();
  const [c1, c2] = closeAtoms(sim, 'C', 'C');
  sim._addBond(c1, c2, true);
  assertEquals(c1.freeValence, 2);
  assertEquals(c2.freeValence, 2);
});

// ─── Bond ────────────────────────────────────────────────────────────────────

Deno.test('Bond: other() returnerer riktig atom', () => {
  resetAtomId(); resetBondId();
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'O');
  const bond = sim._addBond(a, b);
  assertEquals(bond.other(a), b);
  assertEquals(bond.other(b), a);
});

Deno.test('Bond: Ebind for O-H er negativ (eksotermisk)', () => {
  resetAtomId(); resetBondId();
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'O', 'H');
  const bond = sim._addBond(a, b);
  assert(bond.Ebind < 0, `Ebind burde være negativ, fikk ${bond.Ebind}`);
});

// ─── SpatialHash ─────────────────────────────────────────────────────────────

Deno.test('SpatialHash: atom finner nabo innenfor cellestørrelse', () => {
  resetAtomId();
  const hash = new SpatialHash(32);
  const a = new Atom(100, 100, 'H');
  const b = new Atom(110, 100, 'H'); // samme celle
  hash.insert(a);
  hash.insert(b);
  const neighbors = hash.nearby(a);
  assert(neighbors.includes(b), 'b burde være nabo til a');
});

Deno.test('SpatialHash: atom finner ikke seg selv som nabo', () => {
  resetAtomId();
  const hash = new SpatialHash(32);
  const a = new Atom(100, 100, 'H');
  hash.insert(a);
  const neighbors = hash.nearby(a);
  assert(!neighbors.includes(a), 'a burde ikke være sin egen nabo');
});

Deno.test('SpatialHash: atom langt unna er ikke nabo', () => {
  resetAtomId();
  const hash = new SpatialHash(32);
  const a = new Atom(100, 100, 'H');
  const b = new Atom(500, 500, 'H');
  hash.insert(a);
  hash.insert(b);
  const neighbors = hash.nearby(a);
  assert(!neighbors.includes(b), 'b langt unna burde ikke være nabo');
});

Deno.test('SpatialHash: finner nabo i tilstøtende celle', () => {
  resetAtomId();
  const hash = new SpatialHash(32);
  const a = new Atom(31, 31, 'H');  // celle (0,0)
  const b = new Atom(33, 33, 'H');  // celle (1,1)
  hash.insert(a);
  hash.insert(b);
  const neighbors = hash.nearby(a);
  assert(neighbors.includes(b), 'b i nabo-celle burde finnes');
});

// ─── Energi ───────────────────────────────────────────────────────────────────

Deno.test('computeEnergy: frie atomer har høy H (radikal-straff)', () => {
  const sim = freshSim();
  const h = sim.addAtom(100, 100, 'H');
  const { H } = sim.computeEnergy();
  // H-atom med freeValence=1: H = 1 * freePenalty = 1.2
  assertAlmostEquals(H, PHYSICS.freePenalty * 1, 1e-9);
});

Deno.test('computeEnergy: H₂ har lavere H enn to frie H-atomer', () => {
  const sim = freshSim();
  const [h1, h2] = closeAtoms(sim, 'H', 'H');

  const { H: Hfree } = sim.computeEnergy();  // to frie atomer
  sim._addBond(h1, h2);
  const { H: Hbound } = sim.computeEnergy(); // H₂-molekyl

  assert(Hbound < Hfree,
    `H₂ (${Hbound.toFixed(3)}) burde ha lavere H enn to frie H (${Hfree.toFixed(3)})`);
});

Deno.test('computeEnergy: G = H - T*S', () => {
  const sim = freshSim();
  sim.temperature = 500;
  closeAtoms(sim, 'H', 'O');
  const { H, S, G, nMolecules } = sim.computeEnergy();
  assertAlmostEquals(S, kB * nMolecules, 1e-12);
  assertAlmostEquals(G, H - 500 * S, 1e-9);
});

Deno.test('countMolecules: to uavhengige atomer = 2 molekyler', () => {
  const sim = freshSim();
  sim.addAtom(100, 100, 'H');
  sim.addAtom(300, 300, 'O');
  assertEquals(sim.countMolecules(), 2);
});

Deno.test('countMolecules: to bundne atomer = 1 molekyl', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'O');
  sim._addBond(a, b);
  assertEquals(sim.countMolecules(), 1);
});

Deno.test('countMolecules: H₂O er ett molekyl', () => {
  const sim = freshSim();
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(380, 300, 'H');
  const h2 = sim.addAtom(420, 300, 'H');
  sim._addBond(o, h1);
  sim._addBond(o, h2);
  assertEquals(sim.countMolecules(), 1);
});

// ─── ΔG-beregning ─────────────────────────────────────────────────────────────

Deno.test('_deltaGForm: negativ ΔG for O-H binding (spontan)', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [o, h] = closeAtoms(sim, 'O', 'H');
  const dG = sim._deltaGForm(o, h, false);
  assert(dG < 0, `ΔG burde være negativ for O-H, fikk ${dG.toFixed(4)}`);
});

Deno.test('_deltaGForm: ΔG inkluderer entropi-bidrag for to separate molekyler', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const a = sim.addAtom(100, 100, 'H');
  const b = sim.addAtom(120, 100, 'O');
  // Separate atomer: ikke i samme molekyl → dS = -kB (ett færre molekyl)
  const dG = sim._deltaGForm(a, b, false);
  const props = getBondProps('H', 'O', false);
  const dH = props.Ebind - PHYSICS.freePenalty * 1 - PHYSICS.freePenalty * 1;
  const forventet = dH - 300 * (-kB);
  assertAlmostEquals(dG, forventet, 1e-9);
});

Deno.test('_deltaGBreak: positiv ΔG for å bryte O-H binding ved lav T', () => {
  const sim = freshSim();
  sim.temperature = 100; // lav T → entalpi dominerer
  const [o, h] = closeAtoms(sim, 'O', 'H');
  const bond = sim._addBond(o, h);
  const dG = sim._deltaGBreak(bond);
  assert(dG > 0, `ΔG burde være positiv for å bryte O-H ved 100K, fikk ${dG.toFixed(4)}`);
});

// ─── Metropolis ───────────────────────────────────────────────────────────────

Deno.test('_metropolis: P > 0 for spontan reaksjon (dG < 0)', () => {
  const sim = freshSim();
  sim.temperature = 1000;
  const p = sim._metropolis(-1.0, 0.5);
  assert(p > 0 && p <= 1, `P burde være i (0,1], fikk ${p}`);
});

Deno.test('_metropolis: P = 0 ved T = 0', () => {
  const sim = freshSim();
  sim.temperature = 0;
  const p = sim._metropolis(-1.0, 0.5);
  assertEquals(p, 0);
});

Deno.test('_metropolis: høyere T gir høyere P over aktiveringsbarriere', () => {
  const sim = freshSim();
  const dG = -0.5, Ea = 2.0;
  sim.temperature = 500;
  const p500 = sim._metropolis(dG, Ea);
  sim.temperature = 2000;
  const p2000 = sim._metropolis(dG, Ea);
  assert(p2000 > p500,
    `P ved 2000K (${p2000.toFixed(6)}) burde > P ved 500K (${p500.toFixed(6)})`);
});

Deno.test('_metropolis: P for dG=0 er lik kinetisk faktor alene', () => {
  const sim = freshSim();
  sim.temperature = 1000;
  const Ea = 1.0;
  const p = sim._metropolis(0, Ea);
  const forventet = Math.exp(-Ea / (kB * 1000));
  assertAlmostEquals(p, forventet, 1e-12);
});

// ─── Bindingsmekanikk ─────────────────────────────────────────────────────────

Deno.test('_areBound: false for ubundne atomer', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'H');
  assert(!sim._areBound(a, b));
});

Deno.test('_areBound: true etter _addBond', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'H');
  sim._addBond(a, b);
  assert(sim._areBound(a, b));
  assert(sim._areBound(b, a));
});

Deno.test('_removeBond: fjerner binding fra begge atomer og bonds-liste', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'H');
  const bond = sim._addBond(a, b);
  sim._removeBond(bond);
  assert(!sim._areBound(a, b));
  assertEquals(a.bonds.length, 0);
  assertEquals(b.bonds.length, 0);
  assertEquals(sim.bonds.length, 0);
});

Deno.test('_inSameMolecule: false for separate atomer', () => {
  const sim = freshSim();
  const a = sim.addAtom(100, 100, 'H');
  const b = sim.addAtom(300, 300, 'H');
  assert(!sim._inSameMolecule(a, b));
});

Deno.test('_inSameMolecule: true etter binding', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'O');
  sim._addBond(a, b);
  assert(sim._inSameMolecule(a, b));
});

Deno.test('_connectedWithoutBond: false når den eneste forbindelsen er ekskludert', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'O');
  const bond = sim._addBond(a, b);
  assert(!sim._connectedWithoutBond(a, b, bond));
});

Deno.test('_connectedWithoutBond: true ved alternativ vei (syklus)', () => {
  const sim = freshSim();
  // Tre atomer i en syklus: a-b, b-c, c-a
  const a = sim.addAtom(100, 100, 'C');
  const b = sim.addAtom(120, 100, 'C');
  const c = sim.addAtom(110, 120, 'C');
  const bondAB = sim._addBond(a, b);
  sim._addBond(b, c);
  sim._addBond(c, a);
  // a og b er forbundet via c selv uten bondAB
  assert(sim._connectedWithoutBond(a, b, bondAB));
});

// ─── Reaksjonsintegrasjon: stokastisk over mange forsøk ──────────────────────

Deno.test('Reaksjon: to H-atomer binder seg ved høy T over 500 forsøk', () => {
  // Deterministisk test: kjør _tryReact mange ganger og forvent minst én binding
  let formed = false;
  for (let attempt = 0; attempt < 500 && !formed; attempt++) {
    const sim = freshSim();
    sim.temperature = 3000; // Høy T for å overvinne aktiveringsbarrieren
    const [a, b] = closeAtoms(sim, 'H', 'H', 15);
    for (let i = 0; i < 100; i++) {
      sim._tryReact(a, b);
      if (sim._areBound(a, b)) { formed = true; break; }
    }
  }
  assert(formed, 'Forventet at minst én H-H binding dannes ved høy T etter mange forsøk');
});

Deno.test('Reaksjon: O-H binding dannes lettere enn H-H (lavere Ea, lavere ΔG)', () => {
  // Teller sannsynlighet direkte fra Metropolis
  const sim = freshSim();
  sim.temperature = 1000;

  const [h1, h2] = closeAtoms(sim, 'H', 'H');
  const dGhh = sim._deltaGForm(h1, h2, false);
  const pHH  = sim._metropolis(dGhh, BOND_PROPS['H-H'].Ea);

  const [o, h3] = closeAtoms(sim, 'O', 'H');
  const dGoh = sim._deltaGForm(o, h3, false);
  const pOH  = sim._metropolis(dGoh, BOND_PROPS['H-O'].Ea);

  assert(pOH > pHH,
    `P(O-H)=${pOH.toExponential(3)} burde > P(H-H)=${pHH.toExponential(3)}`);
});

Deno.test('Reaksjon: ingen binding ved T=0 (aktiveringsbarriere blokkerer)', () => {
  const sim = freshSim();
  sim.temperature = 0;
  const [a, b] = closeAtoms(sim, 'H', 'H', 10);
  for (let i = 0; i < 1000; i++) sim._tryReact(a, b);
  assert(!sim._areBound(a, b), 'Ingen binding burde dannes ved T=0');
});

Deno.test('Valens-begrensting: H binder bare én gang', () => {
  const sim = freshSim();
  const h  = sim.addAtom(400, 300, 'H');
  const o1 = sim.addAtom(385, 300, 'O');
  const o2 = sim.addAtom(415, 300, 'O');
  sim._addBond(h, o1); // fyller eneste valens
  // Prøv å legge til en til - skal ikke gå siden freeValence = 0
  assert(h.freeValence === 0, 'H burde ha freeValence=0 etter én binding');
  // _tryReact skal ikke danne en ny binding
  for (let i = 0; i < 200; i++) sim._tryReact(h, o2);
  assert(!sim._areBound(h, o2), 'H burde ikke danne en andre binding');
});

// ─── Full simulasjonssteg ─────────────────────────────────────────────────────

Deno.test('step(): atomer beveger seg', () => {
  const sim = freshSim();
  sim.temperature = 500;
  const a = sim.addAtom(400, 300, 'H');
  const initX = a.pos.x, initY = a.pos.y;
  for (let i = 0; i < 20; i++) sim.step();
  // Brownsk bevegelse burde ha flyttet atomet
  const moved = Math.abs(a.pos.x - initX) + Math.abs(a.pos.y - initY);
  assert(moved > 0, 'Atom burde ha beveget seg etter 20 steg');
});

Deno.test('step(): atomer forblir innenfor verden', () => {
  const sim = freshSim(400, 300);
  sim.temperature = 2000;
  for (let i = 0; i < 10; i++) sim.addAtom(Math.random() * 400, Math.random() * 300, 'H');
  for (let i = 0; i < 100; i++) sim.step();
  for (const a of sim.atoms) {
    assert(a.pos.x >= a.radius && a.pos.x <= sim.width  - a.radius, `x=${a.pos.x} utenfor grense`);
    assert(a.pos.y >= a.radius && a.pos.y <= sim.height - a.radius, `y=${a.pos.y} utenfor grense`);
  }
});

Deno.test('step(): gHistory oppdateres hvert 10. steg', () => {
  const sim = freshSim();
  sim.temperature = 300;
  sim.addAtom(200, 200, 'H');
  for (let i = 0; i < 10; i++) sim.step();
  assertEquals(sim.gHistory.length, 1);
  for (let i = 0; i < 10; i++) sim.step();
  assertEquals(sim.gHistory.length, 2);
});

Deno.test('removeAtom: fjerner også bindingene', () => {
  const sim = freshSim();
  const [a, b] = closeAtoms(sim, 'H', 'O');
  sim._addBond(a, b);
  assertEquals(sim.bonds.length, 1);
  sim.removeAtom(a);
  assertEquals(sim.bonds.length, 0);
  assertEquals(b.bonds.length, 0);
  assert(!sim.atoms.includes(a));
});

Deno.test('step(): bindinger dannes statistisk ved høy T', () => {
  // Kjør en full simulasjon med mange atomer og sjekk at minst én binding dannes
  const sim = freshSim(200, 200);
  sim.temperature = 3000;
  // Plasser 6 H-atomer tett
  for (let i = 0; i < 6; i++) {
    const a = sim.addAtom(80 + (i % 3) * 20, 80 + Math.floor(i / 3) * 20, 'H');
    a.vel.x = 0; a.vel.y = 0;
  }
  for (let i = 0; i < 200; i++) sim.step();
  assert(sim.bonds.length > 0,
    `Forventet minst én binding etter 200 steg ved 3000K, fikk ${sim.bonds.length}`);
});
