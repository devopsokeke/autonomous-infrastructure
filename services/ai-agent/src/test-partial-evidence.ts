import assert from 'node:assert/strict';

import {
  invokeReadOnlyTool,
  validateEvidence,
} from './graphs/investigation-graph.js';

async function runTest() {
  console.log('\n===== PARTIAL EVIDENCE FAILURE TEST =====');

  // Simulate four MCP tools, with Prometheus query failing.
  const tools = [
    {
      name: 'aipInfrastructure_list_pods',
      invoke: async () => '{"pods": 18}',
    },
    {
      name: 'aipInfrastructure_prometheus_query',
      invoke: async () => {
        throw new Error('Simulated Prometheus connection failure');
      },
    },
    {
      name: 'aipInfrastructure_prometheus_alerts',
      invoke: async () => '{"firing": 2, "pending": 1}',
    },
    {
      name: 'aipInfrastructure_prometheus_targets',
      invoke: async () => '{"up": 14, "down": 4}',
    },
  ] as never;

  const results = await Promise.all([
    invokeReadOnlyTool(tools, 'list_pods', {}),
    invokeReadOnlyTool(tools, 'prometheus_query', { query: 'up' }),
    invokeReadOnlyTool(tools, 'prometheus_alerts', {}),
    invokeReadOnlyTool(tools, 'prometheus_targets', {}),
  ]);

  const evidence = {
    pods: results[0],
    prometheusQuery: results[1],
    alerts: results[2],
    targets: results[3],
  };

  // Verify three successful results and one failure.
  assert.equal(
    results.filter((item) => item.status === 'success').length,
    3,
  );

  assert.equal(
    results.filter((item) => item.status === 'error').length,
    1,
  );

  assert.equal(
    evidence.prometheusQuery.error,
    'Simulated Prometheus connection failure',
  );

  console.log('PASS: Three tools succeeded');
  console.log('PASS: One tool failed');
  console.log('PASS: Failure details preserved');

  // Validate the partial evidence.
  const validationErrors = validateEvidence(evidence);

  assert.deepEqual(validationErrors, []);

  console.log('PASS: Valid partial evidence accepted');

  console.log('\nPartial evidence test passed.');
}

runTest().catch((error) => {
  console.error('TEST FAILURE:', error);
  process.exitCode = 1;
});
