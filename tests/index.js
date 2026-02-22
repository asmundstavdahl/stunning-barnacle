/**
 * Innganspunkt for alle tester.
 * Kjøres med: node tests/index.js
 * Krever Node.js >= 14 (ES-modul støtte med --experimental-vm-modules eller via package.json type:module)
 */
import './atom.test.js';
import './bond.test.js';
import './spatialHash.test.js';
import './energy.test.js';
import './reactions.test.js';
import './physics.test.js';
import './simulation.test.js';

import { summary } from './testRunner.js';
summary();
