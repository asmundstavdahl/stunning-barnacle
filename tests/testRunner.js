/**
 * Minimalt testrammeverk uten tredjeparts avhengigheter.
 * Kjøres med: node tests/testRunner.js
 */

let passed = 0;
let failed = 0;
const failures = [];

export function test(name, fn) {
  try {
    fn();
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
    passed++;
  } catch (err) {
    console.log(`  \x1b[31m✗\x1b[0m ${name}`);
    console.log(`    ${err.message}`);
    failures.push({ name, err });
    failed++;
  }
}

export function assertEqual(actual, expected, msg = '') {
  if (actual !== expected) {
    throw new Error(
      `${msg ? msg + ': ' : ''}forventet ${JSON.stringify(expected)}, fikk ${JSON.stringify(actual)}`,
    );
  }
}

export function assertClose(actual, expected, tol = 1e-9, msg = '') {
  if (Math.abs(actual - expected) > tol) {
    throw new Error(
      `${msg ? msg + ': ' : ''}forventet ~${expected}, fikk ${actual} (toleranse ${tol})`,
    );
  }
}

export function assertTrue(val, msg = '') {
  if (!val) throw new Error(`${msg || 'forventet sann, fikk usann'}`);
}

export function assertFalse(val, msg = '') {
  if (val) throw new Error(`${msg || 'forventet usann, fikk sann'}`);
}

export function assertThrows(fn, msg = '') {
  try {
    fn();
    throw new Error(`${msg || 'forventet unntak, men ingen ble kastet'}`);
  } catch (e) {
    if (e.message.includes('forventet unntak')) throw e;
    // OK – unntak ble kastet
  }
}

export function describe(suiteName, fn) {
  console.log(`\n\x1b[1m${suiteName}\x1b[0m`);
  fn();
}

export function summary() {
  console.log(`\n${'─'.repeat(40)}`);
  console.log(`\x1b[32m${passed} bestått\x1b[0m  \x1b[31m${failed} feilet\x1b[0m`);
  if (failed > 0) process.exit(1);
}
