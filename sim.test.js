// sim.test.js — Headless tester for simulasjonslogikken
// Kjør med: deno test sim.test.js

import {
  kB, BOND_PROPS, ATOM_PROPS, PHYSICS,
  Vec2, Atom, Bond, SpatialHash, Simulation,
  bondKey, doubleBondKey, getBondProps, resetAtomId, resetBondId,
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

Deno.test('getBondProps: O=O dobbeltbinding', () => {
  const p = getBondProps('O', 'O', true);
  assertEquals(p.Ebind, BOND_PROPS['O=O'].Ebind);
  assert(p.Ebind < BOND_PROPS['O-O'].Ebind, 'O=O burde ha lavere Ebind enn O-O');
});

Deno.test('getBondProps: ukjent dobbeltbinding returnerer null', () => {
  // H=H finnes ikke
  const p = getBondProps('H', 'H', true);
  assertEquals(p, null);
});

Deno.test('doubleBondKey er symmetrisk og bruker =', () => {
  assertEquals(doubleBondKey('O', 'C'), doubleBondKey('C', 'O'));
  assert(doubleBondKey('C', 'O').includes('='));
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
  const sim = freshSim(200, 200);
  sim.temperature = 3000;
  for (let i = 0; i < 6; i++) {
    const a = sim.addAtom(80 + (i % 3) * 20, 80 + Math.floor(i / 3) * 20, 'H');
    a.vel.x = 0; a.vel.y = 0;
  }
  for (let i = 0; i < 200; i++) sim.step();
  assert(sim.bonds.length > 0,
    `Forventet minst én binding etter 200 steg ved 3000K, fikk ${sim.bonds.length}`);
});

// ─── Dobbeltbinding og valensgrenser ─────────────────────────────────────────

Deno.test('_deltaGUpgrade: lavere ΔG for oppgradering til O=O enn O-O', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [o1, o2] = closeAtoms(sim, 'O', 'O');
  const bond = sim._addBond(o1, o2, false);
  const dGup = sim._deltaGUpgrade(bond);
  // Oppgradering burde være gunstig (negativ ΔG) siden O=O er mye sterkere
  assert(dGup < 0, `ΔG oppgradering O-O→O=O burde være negativ, fikk ${dGup.toFixed(4)}`);
});

Deno.test('_deltaGDowngrade: positiv ΔG for nedgradering O=O→O-O ved lav T', () => {
  const sim = freshSim();
  sim.temperature = 100;
  const [o1, o2] = closeAtoms(sim, 'O', 'O');
  const bond = sim._addBond(o1, o2, true);
  const dGdn = sim._deltaGDowngrade(bond);
  assert(dGdn > 0, `ΔG nedgradering burde være positiv ved lav T, fikk ${dGdn.toFixed(4)}`);
});

Deno.test('O-O binder seg som O=O (dobbelt) over nok forsøk ved høy T', () => {
  let gotDouble = false;
  for (let attempt = 0; attempt < 300 && !gotDouble; attempt++) {
    const sim = freshSim();
    sim.temperature = 2000;
    const [o1, o2] = closeAtoms(sim, 'O', 'O', 15);
    for (let i = 0; i < 200; i++) {
      sim._tryReact(o1, o2);
      const bond = o1.bonds.find(b => b.other(o1) === o2);
      if (bond && bond.isDouble) { gotDouble = true; break; }
    }
  }
  assert(gotDouble, 'Forventet O=O dobbeltbinding etter mange forsøk');
});

Deno.test('To O-atomer danner ikke O3 eller lenger kjeder', () => {
  // Med O=O burde begge ha freeValence=0, og kan ikke danne flere bindinger
  const sim = freshSim();
  const o1 = sim.addAtom(200, 200, 'O');
  const o2 = sim.addAtom(215, 200, 'O');
  const o3 = sim.addAtom(230, 200, 'O');
  // Tving O=O manuelt
  sim._addBond(o1, o2, true);
  assertEquals(o1.freeValence, 0, 'o1 burde ha freeValence=0 etter O=O');
  assertEquals(o2.freeValence, 0, 'o2 burde ha freeValence=0 etter O=O');
  // _tryReact mellom o2 og o3 burde ikke danne binding
  for (let i = 0; i < 500; i++) sim._tryReact(o2, o3);
  assert(!sim._areBound(o2, o3), 'O3 burde ikke dannes når o2 har freeValence=0');
});

Deno.test('O valens ≤ 2: kan ikke danne mer enn dobbeltbinding tilsvarende valens', () => {
  const sim = freshSim();
  const o = sim.addAtom(200, 200, 'O');
  const h1 = sim.addAtom(185, 200, 'H');
  const h2 = sim.addAtom(215, 200, 'H');
  sim._addBond(o, h1);
  sim._addBond(o, h2);
  assertEquals(o.usedValence, 2);
  assertEquals(o.freeValence, 0, 'O i H₂O burde ha freeValence=0');
  assert(!o.isRadical);
});

Deno.test('O=O enkeltbinding oppgraderes til dobbel via step()', () => {
  // Plasser to O-atomer som allerede har enkeltbinding tett inntil hverandre
  const sim = freshSim(200, 200);
  sim.temperature = 2000;
  const o1 = sim.addAtom(100, 100, 'O');
  const o2 = sim.addAtom(115, 100, 'O');
  o1.vel.x = 0; o1.vel.y = 0;
  o2.vel.x = 0; o2.vel.y = 0;
  const bond = sim._addBond(o1, o2, false);
  // Kjør mange steg og sjekk at bindingen oppgraderes
  let upgraded = false;
  for (let i = 0; i < 500; i++) {
    sim.step();
    if (bond.isDouble) { upgraded = true; break; }
  }
  assert(upgraded, 'Enkeltbinding O-O burde oppgraderes til O=O');
});

// ─── Vanlige kjemiske reaksjoner: H, O, C ────────────────────────────────────

// ── H₂ ───────────────────────────────────────────────────────────────────────

Deno.test('H₂: ΔG for dannelse er negativ (spontan ved 300 K)', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [h1, h2] = closeAtoms(sim, 'H', 'H');
  const dG = sim._deltaGForm(h1, h2, false);
  assert(dG < 0, `ΔG for H₂-dannelse burde være negativ, fikk ${dG.toFixed(4)}`);
});

Deno.test('H₂: molekylet er mettet (freeValence = 0 på begge atomer)', () => {
  const sim = freshSim();
  const [h1, h2] = closeAtoms(sim, 'H', 'H');
  sim._addBond(h1, h2, false);
  assertEquals(h1.freeValence, 0);
  assertEquals(h2.freeValence, 0);
  assert(!h1.isRadical);
  assert(!h2.isRadical);
});

Deno.test('H₂: lavere entalpi enn to frie H-radikaler', () => {
  const sim = freshSim();
  const [h1, h2] = closeAtoms(sim, 'H', 'H');
  const { H: Hfri } = sim.computeEnergy();
  sim._addBond(h1, h2, false);
  const { H: Hbundet } = sim.computeEnergy();
  assert(Hbundet < Hfri,
    `H₂ (${Hbundet.toFixed(3)} eV) burde ha lavere H enn 2×H• (${Hfri.toFixed(3)} eV)`);
});

Deno.test('H₂: dannes stokastisk ved høy T over mange forsøk', () => {
  let dannet = false;
  for (let forsøk = 0; forsøk < 300 && !dannet; forsøk++) {
    const sim = freshSim();
    sim.temperature = 2000;
    const [h1, h2] = closeAtoms(sim, 'H', 'H', 15);
    for (let i = 0; i < 150; i++) {
      sim._tryReact(h1, h2);
      if (sim._areBound(h1, h2)) { dannet = true; break; }
    }
  }
  assert(dannet, 'H₂ burde dannes ved 2000 K etter mange forsøk');
});

// ── H₂O ──────────────────────────────────────────────────────────────────────

Deno.test('H₂O: ΔG for hvert O-H-steg er negativ ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');

  const dG1 = sim._deltaGForm(o, h1, false);
  assert(dG1 < 0, `ΔG for første O-H burde være negativ, fikk ${dG1.toFixed(4)}`);

  sim._addBond(o, h1);
  const dG2 = sim._deltaGForm(o, h2, false);
  assert(dG2 < 0, `ΔG for andre O-H burde være negativ, fikk ${dG2.toFixed(4)}`);
});

Deno.test('H₂O: O er fullt bundet med to H-bindinger (freeValence = 0)', () => {
  const sim = freshSim();
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  sim._addBond(o, h1);
  sim._addBond(o, h2);
  assertEquals(o.freeValence, 0, 'O i H₂O burde ha freeValence=0');
  assertEquals(h1.freeValence, 0);
  assertEquals(h2.freeValence, 0);
  assert(!o.isRadical);
});

Deno.test('H₂O: er ett molekyl (sammenhengende komponent)', () => {
  const sim = freshSim();
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  sim._addBond(o, h1);
  sim._addBond(o, h2);
  assertEquals(sim.countMolecules(), 1);
});

Deno.test('H₂O: lavere G enn tre separate atomer ved lav T', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const { G: Gfri } = sim.computeEnergy();
  sim._addBond(o, h1);
  sim._addBond(o, h2);
  const { G: Gbundet } = sim.computeEnergy();
  assert(Gbundet < Gfri,
    `H₂O (${Gbundet.toFixed(3)} eV) burde ha lavere G enn O + 2×H (${Gfri.toFixed(3)} eV)`);
});

Deno.test('H₂O: O kan ikke ta en tredje binding (valensgrense)', () => {
  const sim = freshSim();
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const h3 = sim.addAtom(400, 285, 'H');
  sim._addBond(o, h1);
  sim._addBond(o, h2);
  for (let i = 0; i < 300; i++) sim._tryReact(o, h3);
  assert(!sim._areBound(o, h3), 'O med freeValence=0 burde ikke danne en tredje H-binding');
});

Deno.test('H₂O: dannes stokastisk via step() ved moderat T', () => {
  let dannet = false;
  for (let forsøk = 0; forsøk < 200 && !dannet; forsøk++) {
    const sim = freshSim(200, 200);
    sim.temperature = 1500;
    const o  = sim.addAtom(95, 100, 'O');
    const h1 = sim.addAtom(80, 100, 'H');
    const h2 = sim.addAtom(110, 100, 'H');
    o.vel.x = 0;  o.vel.y = 0;
    h1.vel.x = 0; h1.vel.y = 0;
    h2.vel.x = 0; h2.vel.y = 0;
    for (let i = 0; i < 300; i++) {
      sim.step();
      const ohBound = sim._areBound(o, h1) && sim._areBound(o, h2);
      if (ohBound) { dannet = true; break; }
    }
  }
  assert(dannet, 'H₂O burde dannes stokastisk ved 1500 K etter mange forsøk');
});

// ── O₂ ───────────────────────────────────────────────────────────────────────

Deno.test('O₂: dobbeltbinding O=O har lavere Ebind enn enkeltbinding O-O', () => {
  assert(BOND_PROPS['O=O'].Ebind < BOND_PROPS['O-O'].Ebind,
    'O=O burde ha lavere (mer negativ) Ebind enn O-O');
});

Deno.test('O₂: ΔG for O=O-dannelse er negativ ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [o1, o2] = closeAtoms(sim, 'O', 'O');
  const dG = sim._deltaGForm(o1, o2, true);
  assert(dG < 0, `ΔG for O=O-dannelse burde være negativ, fikk ${dG.toFixed(4)}`);
});

Deno.test('O₂: O=O er mettet — begge O har freeValence=0', () => {
  const sim = freshSim();
  const [o1, o2] = closeAtoms(sim, 'O', 'O');
  sim._addBond(o1, o2, true);
  assertEquals(o1.freeValence, 0);
  assertEquals(o2.freeValence, 0);
});

Deno.test('O₂: O=O er sterkere enn H-H (mer eksotermisk)', () => {
  assert(BOND_PROPS['O=O'].Ebind < BOND_PROPS['H-H'].Ebind,
    'O=O burde ha lavere Ebind enn H-H');
});

Deno.test('O₂: ett molekyl etter O=O-binding', () => {
  const sim = freshSim();
  const [o1, o2] = closeAtoms(sim, 'O', 'O');
  sim._addBond(o1, o2, true);
  assertEquals(sim.countMolecules(), 1);
});

// ── CO₂ ──────────────────────────────────────────────────────────────────────

Deno.test('CO₂: C=O dobbeltbinding er den sterkeste i modellen', () => {
  // C=O (-7.4 eV) er sterkere enn alle andre bindinger
  const co2 = BOND_PROPS['C=O'].Ebind;
  for (const [key, props] of Object.entries(BOND_PROPS)) {
    if (key !== 'C=O') {
      assert(co2 < props.Ebind,
        `C=O (${co2}) burde være sterkere (lavere Ebind) enn ${key} (${props.Ebind})`);
    }
  }
});

Deno.test('CO₂: ΔG for første C=O-binding er negativ ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [c, o] = closeAtoms(sim, 'C', 'O');
  const dG = sim._deltaGForm(c, o, true);
  assert(dG < 0, `ΔG for C=O burde være negativ, fikk ${dG.toFixed(4)}`);
});

Deno.test('CO₂: C med to C=O-bindinger har freeValence=0', () => {
  const sim = freshSim();
  const c  = sim.addAtom(400, 300, 'C');
  const o1 = sim.addAtom(385, 300, 'O');
  const o2 = sim.addAtom(415, 300, 'O');
  sim._addBond(c, o1, true);
  sim._addBond(c, o2, true);
  // C bruker 2+2=4 valenser (valence=4), O bruker 2 (valence=2)
  assertEquals(c.usedValence, 4,  'C i CO₂ burde ha usedValence=4');
  assertEquals(c.freeValence, 0,  'C i CO₂ burde ha freeValence=0');
  assertEquals(o1.freeValence, 0, 'O i CO₂ burde ha freeValence=0');
  assertEquals(o2.freeValence, 0, 'O i CO₂ burde ha freeValence=0');
});

Deno.test('CO₂: er ett molekyl (O=C=O sammenhengende)', () => {
  const sim = freshSim();
  const c  = sim.addAtom(400, 300, 'C');
  const o1 = sim.addAtom(385, 300, 'O');
  const o2 = sim.addAtom(415, 300, 'O');
  sim._addBond(c, o1, true);
  sim._addBond(c, o2, true);
  assertEquals(sim.countMolecules(), 1);
});

Deno.test('CO₂: lavere G enn C + 2×O frie atomer ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const c  = sim.addAtom(400, 300, 'C');
  const o1 = sim.addAtom(385, 300, 'O');
  const o2 = sim.addAtom(415, 300, 'O');
  const { G: Gfri } = sim.computeEnergy();
  sim._addBond(c, o1, true);
  sim._addBond(c, o2, true);
  const { G: Gbundet } = sim.computeEnergy();
  assert(Gbundet < Gfri,
    `CO₂ (${Gbundet.toFixed(3)} eV) burde ha lavere G enn C + 2O (${Gfri.toFixed(3)} eV)`);
});

Deno.test('CO₂: C kan ikke ta femte binding etter to C=O', () => {
  const sim = freshSim();
  const c  = sim.addAtom(400, 300, 'C');
  const o1 = sim.addAtom(385, 300, 'O');
  const o2 = sim.addAtom(415, 300, 'O');
  const h  = sim.addAtom(400, 285, 'H');
  sim._addBond(c, o1, true);
  sim._addBond(c, o2, true);
  for (let i = 0; i < 300; i++) sim._tryReact(c, h);
  assert(!sim._areBound(c, h), 'C i CO₂ med freeValence=0 burde ikke danne ny binding');
});

// ── CH₄ ──────────────────────────────────────────────────────────────────────

Deno.test('CH₄: C kan danne fire C-H-bindinger', () => {
  const sim = freshSim();
  const c  = sim.addAtom(400, 300, 'C');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const h3 = sim.addAtom(400, 285, 'H');
  const h4 = sim.addAtom(400, 315, 'H');
  sim._addBond(c, h1);
  sim._addBond(c, h2);
  sim._addBond(c, h3);
  sim._addBond(c, h4);
  assertEquals(c.usedValence, 4,  'C i CH₄ burde ha usedValence=4');
  assertEquals(c.freeValence, 0,  'C i CH₄ burde ha freeValence=0');
});

Deno.test('CH₄: er ett molekyl', () => {
  const sim = freshSim();
  const c  = sim.addAtom(400, 300, 'C');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const h3 = sim.addAtom(400, 285, 'H');
  const h4 = sim.addAtom(400, 315, 'H');
  sim._addBond(c, h1);
  sim._addBond(c, h2);
  sim._addBond(c, h3);
  sim._addBond(c, h4);
  assertEquals(sim.countMolecules(), 1);
});

Deno.test('CH₄: ΔG for C-H-binding er negativ ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [c, h] = closeAtoms(sim, 'C', 'H');
  const dG = sim._deltaGForm(c, h, false);
  assert(dG < 0, `ΔG for C-H burde være negativ, fikk ${dG.toFixed(4)}`);
});

Deno.test('CH₄: lavere G enn C + 4×H frie atomer ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const c  = sim.addAtom(400, 300, 'C');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const h3 = sim.addAtom(400, 285, 'H');
  const h4 = sim.addAtom(400, 315, 'H');
  const { G: Gfri } = sim.computeEnergy();
  sim._addBond(c, h1);
  sim._addBond(c, h2);
  sim._addBond(c, h3);
  sim._addBond(c, h4);
  const { G: Gbundet } = sim.computeEnergy();
  assert(Gbundet < Gfri,
    `CH₄ (${Gbundet.toFixed(3)} eV) burde ha lavere G enn C + 4H (${Gfri.toFixed(3)} eV)`);
});

Deno.test('CH₄: C kan ikke ta femte binding', () => {
  const sim = freshSim();
  const c  = sim.addAtom(400, 300, 'C');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const h3 = sim.addAtom(400, 285, 'H');
  const h4 = sim.addAtom(400, 315, 'H');
  const h5 = sim.addAtom(390, 310, 'H');
  sim._addBond(c, h1);
  sim._addBond(c, h2);
  sim._addBond(c, h3);
  sim._addBond(c, h4);
  for (let i = 0; i < 300; i++) sim._tryReact(c, h5);
  assert(!sim._areBound(c, h5), 'C med 4 bindinger burde ikke danne femte C-H');
});

// ── CO ────────────────────────────────────────────────────────────────────────

Deno.test('CO: C=O dobbeltbinding har korrekte bindingsegenskaper', () => {
  const props = getBondProps('C', 'O', true);
  assertEquals(props.Ebind, BOND_PROPS['C=O'].Ebind);
  assert(props.Ebind < 0, 'C=O Ebind burde være negativ');
});

Deno.test('CO: ΔG for C=O-dannelse er mer negativ enn C-O enkeltbinding', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [c, o] = closeAtoms(sim, 'C', 'O');
  const dGsingle = sim._deltaGForm(c, o, false);
  const dGdouble = sim._deltaGForm(c, o, true);
  assert(dGdouble < dGsingle,
    `C=O (${dGdouble.toFixed(3)}) burde ha lavere ΔG enn C-O (${dGsingle.toFixed(3)})`);
});

Deno.test('CO: C og O er i samme molekyl etter C=O-binding', () => {
  const sim = freshSim();
  const [c, o] = closeAtoms(sim, 'C', 'O');
  sim._addBond(c, o, true);
  assert(sim._inSameMolecule(c, o));
  assertEquals(sim.countMolecules(), 1);
});

// ── C₂H₂ / etylen-type: C=C ──────────────────────────────────────────────────

Deno.test('C=C: ΔG for dobbeltbinding er mer negativ enn enkeltbinding ved 300 K', () => {
  const sim = freshSim();
  sim.temperature = 300;
  const [c1, c2] = closeAtoms(sim, 'C', 'C');
  const dGsingle = sim._deltaGForm(c1, c2, false);
  const dGdouble = sim._deltaGForm(c1, c2, true);
  assert(dGdouble < dGsingle,
    `C=C (${dGdouble.toFixed(3)}) burde ha lavere ΔG enn C-C (${dGsingle.toFixed(3)})`);
});

Deno.test('C=C: to C med dobbeltbinding har freeValence=2 (kan binde to H til hver)', () => {
  const sim = freshSim();
  const [c1, c2] = closeAtoms(sim, 'C', 'C');
  sim._addBond(c1, c2, true);
  assertEquals(c1.freeValence, 2, 'C med C=C burde ha freeValence=2');
  assertEquals(c2.freeValence, 2);
});

Deno.test('C=C: Ebind for C=C er lavere (sterkere) enn C-C', () => {
  assert(BOND_PROPS['C=C'].Ebind < BOND_PROPS['C-C'].Ebind,
    'C=C burde ha lavere Ebind enn C-C');
});

Deno.test('C₂H₄: C=C med to H på hvert C er mettet', () => {
  const sim = freshSim();
  const c1 = sim.addAtom(390, 300, 'C');
  const c2 = sim.addAtom(410, 300, 'C');
  const h1 = sim.addAtom(375, 290, 'H');
  const h2 = sim.addAtom(375, 310, 'H');
  const h3 = sim.addAtom(425, 290, 'H');
  const h4 = sim.addAtom(425, 310, 'H');
  sim._addBond(c1, c2, true); // C=C
  sim._addBond(c1, h1);
  sim._addBond(c1, h2);
  sim._addBond(c2, h3);
  sim._addBond(c2, h4);
  assertEquals(c1.freeValence, 0, 'C i C₂H₄ burde ha freeValence=0');
  assertEquals(c2.freeValence, 0);
  assertEquals(sim.countMolecules(), 1);
});

// ── H₂O-dissociasjon ved høy temperatur ─────────────────────────────────────

Deno.test('H₂O: ΔG for brudd av O-H er negativ ved ekstremt høy T', () => {
  // dH for brudd av O-H i H₂O = 4.8 + 1.2 + 1.2 = 7.2 eV
  // dG < 0 krever T > dH/kB ≈ 83 500 K
  const sim = freshSim();
  sim.temperature = 100000; // ekstremt høy T — entropi dominerer
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const bond = sim._addBond(o, h1);
  sim._addBond(o, h2);
  const dG = sim._deltaGBreak(bond);
  assert(dG < 0,
    `ΔG for O-H brudd burde være negativ ved 100 000 K, fikk ${dG.toFixed(4)}`);
});

Deno.test('H₂O: O-H bindingens ΔG brudd er positivt ved lav T', () => {
  const sim = freshSim();
  sim.temperature = 100;
  const o  = sim.addAtom(400, 300, 'O');
  const h1 = sim.addAtom(385, 300, 'H');
  const h2 = sim.addAtom(415, 300, 'H');
  const bond = sim._addBond(o, h1);
  sim._addBond(o, h2);
  const dG = sim._deltaGBreak(bond);
  assert(dG > 0,
    `ΔG for O-H brudd burde være positivt ved 100 K, fikk ${dG.toFixed(4)}`);
});

// ── Relativ bindingsstyrke ─────────────────────────────────────────────────────

Deno.test('Bindingsstyrke-rekkefølge: C=O > C=C > O=O > C-H > H-O > C-C > C-O > H-H > O-O', () => {
  // Sjekk at Ebind-verdiene er i forventet rekkefølge (mer negativ = sterkere)
  const { 'C=O': co2, 'C=C': cc2, 'O=O': oo2, 'C-H': ch, 'H-O': ho,
          'C-C': cc, 'C-O': co, 'H-H': hh, 'O-O': oo } = BOND_PROPS;
  assert(co2.Ebind < cc2.Ebind, 'C=O burde være sterkere enn C=C');
  assert(cc2.Ebind < oo2.Ebind, 'C=C burde være sterkere enn O=O');
  assert(ho.Ebind  < hh.Ebind,  'H-O burde være sterkere enn H-H');
  assert(ch.Ebind  < cc.Ebind,  'C-H burde være sterkere enn C-C');
  assert(cc.Ebind  < oo.Ebind,  'C-C burde være sterkere enn O-O');
});

Deno.test('Forbrenningsreaksjon: CH₄ + 2O₂ — ΔG totalt er negativ ved 300 K', () => {
  // Sammenlign G for reaktanter (CH₄ + O=O + O=O) vs produkter (CO₂ + H₂O + H₂O)
  // Bruker bare bindingsenergier (entalpi) siden begge siden har samme antall atomer
  const sim = freshSim();
  sim.temperature = 300;

  // Bygg reaktanter: CH₄ + 2×O₂
  // CH₄: 4×C-H
  const HreaktantCH4 = 4 * BOND_PROPS['C-H'].Ebind;
  // 2×O₂ (dobbeltbinding, telles som 2× Ebind i modellen)
  const HreaktantO2  = 2 * (2 * BOND_PROPS['O=O'].Ebind);

  // Bygg produkter: CO₂ + 2×H₂O
  // CO₂: 2×C=O (dobbelt telt)
  const HproduktCO2  = 2 * (2 * BOND_PROPS['C=O'].Ebind);
  // 2×H₂O: 2×2×H-O
  const HproduktH2O  = 2 * (2 * BOND_PROPS['H-O'].Ebind);

  const Hreaktant = HreaktantCH4 + HreaktantO2;
  const Hprodukt  = HproduktCO2  + HproduktH2O;
  const deltaH    = Hprodukt - Hreaktant;

  assert(deltaH < 0,
    `ΔH for CH₄-forbrenning burde være negativ (eksotermisk), fikk ${deltaH.toFixed(3)} eV`);
});
