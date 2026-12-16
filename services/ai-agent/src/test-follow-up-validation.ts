import assert from 'node:assert/strict';

import { parseFollowUpRequest } from './graphs/investigation-graph.js';

const validRequests = [
  {
    tool: 'list_pods',
    args: { namespace: 'monitoring' },
    reason: 'Inspect monitoring pods.',
  },
  {
    tool: 'prometheus_query',
    args: { query: 'up' },
    reason: 'Check target availability.',
  },
  {
    tool: 'prometheus_alerts',
    args: { state: 'firing', severity: 'critical' },
    reason: 'Inspect critical firing alerts.',
  },
  {
    tool: 'prometheus_targets',
    args: { health: 'down' },
    reason: 'Inspect unavailable targets.',
  },
];

for (const request of validRequests) {
  assert.doesNotThrow(() => parseFollowUpRequest(request));
}

console.log('PASS: All four supported tools accept valid requests.');

const invalidRequests = [
  {
    tool: 'delete_pods',
    args: {},
    reason: 'Unsupported tool.',
  },
  {
    tool: 'list_pods',
    args: { namespace: 'monitoring', command: 'delete' },
    reason: 'Unsupported argument.',
  },
  {
    tool: 'prometheus_query',
    args: { query: '' },
    reason: 'Empty query.',
  },
  {
    tool: 'prometheus_alerts',
    args: { state: 'unknown' },
    reason: 'Invalid alert state.',
  },
  {
    tool: 'prometheus_targets',
    args: { health: 'unhealthy' },
    reason: 'Invalid target health.',
  },
  {
    tool: 'list_pods',
    args: {},
    reason: '   ',
  },
  {
    tool: 'list_pods',
    args: null,
    reason: 'Invalid arguments.',
  },
  {
    tool: 'list_pods',
    args: {},
    reason: 'Valid reason.',
    extra: 'Unsupported top-level field.',
  },
];

for (const request of invalidRequests) {
  assert.throws(() => parseFollowUpRequest(request));
}

console.log('PASS: All eight invalid requests are rejected.');

assert.throws(() =>
  parseFollowUpRequest({
    tool: 'prometheus_query',
    args: { query: 'a'.repeat(2001) },
    reason: 'Query exceeds maximum length.',
  }),
);

console.log('PASS: Oversized Prometheus queries are rejected.');

console.log('\nAll follow-up validation tests passed.');
