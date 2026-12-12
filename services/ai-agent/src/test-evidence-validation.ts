import assert from 'node:assert/strict';

import {
  validateEvidence,
} from './graphs/investigation-graph.js';

async function runTests() {
  console.log('\n===== EVIDENCE VALIDATION TESTS =====');

  // Test 1: All four evidence items are valid.
  const valid = validateEvidence({
    pods: { status: 'success', result: '{"pods": 18}' },
    prometheusQuery: { status: 'success', result: '{"targets": 14}' },
    alerts: { status: 'success', result: '{"alerts": []}' },
    targets: { status: 'success', result: '{"targets": []}' },
  });

  assert.deepEqual(valid, []);
  console.log('PASS: Valid evidence');

  // Test 2: Missing evidence.
  const missing = validateEvidence({
    pods: { status: 'success', result: '{"pods": 18}' },
  });

  assert.equal(missing.length, 3);
  assert(missing.some((error) => error.includes('prometheusQuery')));
  console.log('PASS: Missing evidence detected');

  // Test 3: Empty successful result.
  const empty = validateEvidence({
    pods: { status: 'success', result: '' },
    prometheusQuery: { status: 'success', result: 'up' },
    alerts: { status: 'success', result: '[]' },
    targets: { status: 'success', result: '[]' },
  });

  assert(empty.some((error) => error.includes('no data')));
  console.log('PASS: Empty successful result detected');

  // Test 4: Failed evidence without error details.
  const missingError = validateEvidence({
    pods: { status: 'error' },
    prometheusQuery: { status: 'success', result: 'up' },
    alerts: { status: 'success', result: '[]' },
    targets: { status: 'success', result: '[]' },
  });

  assert(missingError.some((error) => error.includes('error details')));
  console.log('PASS: Missing error details detected');

  // Test 5: Failed evidence with error details.
  const failed = validateEvidence({
    pods: { status: 'error', error: 'Kubernetes unavailable' },
    prometheusQuery: { status: 'success', result: 'up' },
    alerts: { status: 'success', result: '[]' },
    targets: { status: 'success', result: '[]' },
  });

  assert.deepEqual(failed, []);
  console.log('PASS: Valid failed evidence accepted');

  console.log('\nAll five evidence validation tests passed.');
}

runTests().catch((error) => {
  console.error('TEST FAILURE:', error);
  process.exitCode = 1;
});
