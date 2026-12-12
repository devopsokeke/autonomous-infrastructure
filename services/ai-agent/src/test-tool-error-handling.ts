
import assert from 'node:assert/strict';

import {
  invokeReadOnlyTool,
} from './graphs/investigation-graph.js';

async function runTests() {
  console.log('\n===== MCP TOOL ERROR-HANDLING TESTS =====');

  // Test 1: Successful response.
  const success = await invokeReadOnlyTool(
    [
      {
        name: 'aipInfrastructure_list_pods',
        invoke: async () => '{"pods": 18}',
      } as never,
    ],
    'list_pods',
    {},
  );

  assert.equal(success.status, 'success');
  assert.equal(success.result, '{"pods": 18}');
  assert.equal(success.error, undefined);
  console.log('PASS: Successful tool response');

  // Test 2: MCP error response.
  const mcpError = await invokeReadOnlyTool(
    [
      {
        name: 'aipInfrastructure_prometheus_query',
        invoke: async () => ({
          isError: true,
          content: [
            { type: 'text', text: 'Prometheus unavailable' },
          ],
        }),
      } as never,
    ],
    'prometheus_query',
    { query: 'up' },
  );

  assert.equal(mcpError.status, 'error');
  assert.match(mcpError.error ?? '', /MCP tool reported an error/);
  console.log('PASS: MCP error response');

  // Test 3: Missing tool.
  const missing = await invokeReadOnlyTool(
    [],
    'list_pods',
    {},
  );

  assert.equal(missing.status, 'error');
  assert.match(missing.error ?? '', /MCP tool not found/);
  console.log('PASS: Missing tool');

  // Test 4: Thrown exception.
  const thrown = await invokeReadOnlyTool(
    [
      {
        name: 'aipInfrastructure_prometheus_alerts',
        invoke: async () => {
          throw new Error('Connection refused');
        },
      } as never,
    ],
    'prometheus_alerts',
    {},
  );

  assert.equal(thrown.status, 'error');
  assert.equal(thrown.error, 'Connection refused');
  console.log('PASS: Thrown exception');

  // Test 5: Empty response.
  const empty = await invokeReadOnlyTool(
    [
      {
        name: 'aipInfrastructure_prometheus_targets',
        invoke: async () => '',
      } as never,
    ],
    'prometheus_targets',
    {},
  );

  assert.equal(empty.status, 'error');
  assert.match(empty.error ?? '', /empty response/);
  console.log('PASS: Empty response');

  console.log('\nAll five tests passed.');
}

runTests().catch((error) => {
  console.error('TEST FAILURE:', error);
  process.exitCode = 1;
});
