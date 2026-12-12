
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const client = new Client({
  name: 'aip-mcp-test-client',
  version: '1.0.0',
});

const transport = new StdioClientTransport({
  command: 'npx',
  args: ['tsx', 'src/server.ts'],
  env: {
    ...process.env,
    PROMETHEUS_URL: 'http://127.0.0.1:9090',
  },
});

try {
  await client.connect(transport);

  console.log('\n===== MCP CONNECTION =====');
  console.log('Connected successfully.');

  const tools = await client.listTools();

  console.log('\n===== DISCOVERED MCP TOOLS =====');
  console.log(JSON.stringify(tools.tools, null, 2));

  // Test 1: Kubernetes pods
  const podResult = await client.callTool({
    name: 'list_pods',
    arguments: {},
  });

  console.log('\n===== KUBERNETES POD RESULTS =====');

  for (const item of podResult.content ?? []) {
    if (item.type === 'text') console.log(item.text);
  }

  if (podResult.isError) {
    throw new Error('list_pods failed');
  }

  // Test 2: Prometheus instant query
  const prometheusResult = await client.callTool({
    name: 'prometheus_query',
    arguments: { query: 'up' },
  });

  console.log('\n===== PROMETHEUS QUERY RESULTS =====');

  for (const item of prometheusResult.content ?? []) {
    if (item.type === 'text') console.log(item.text);
  }

  if (prometheusResult.isError) {
    throw new Error('prometheus_query failed');
  }

  // Test 3: All Prometheus alerts
  const allAlerts = await client.callTool({
    name: 'prometheus_alerts',
    arguments: {},
  });

  console.log('\n===== PROMETHEUS ALERTS: ALL =====');

  for (const item of allAlerts.content ?? []) {
    if (item.type === 'text') console.log(item.text);
  }

  if (allAlerts.isError) {
    throw new Error('prometheus_alerts failed');
  }

  // Test 4: Firing alerts
  const firingAlerts = await client.callTool({
    name: 'prometheus_alerts',
    arguments: { state: 'firing' },
  });

  console.log('\n===== PROMETHEUS ALERTS: FIRING =====');

  for (const item of firingAlerts.content ?? []) {
    if (item.type === 'text') console.log(item.text);
  }

  if (firingAlerts.isError) {
    throw new Error('prometheus_alerts firing filter failed');
  }

  // Test 5: Critical alerts
  const criticalAlerts = await client.callTool({
    name: 'prometheus_alerts',
    arguments: { severity: 'critical' },
  });

  console.log('\n===== PROMETHEUS ALERTS: CRITICAL =====');

  for (const item of criticalAlerts.content ?? []) {
    if (item.type === 'text') console.log(item.text);
  }

  if (criticalAlerts.isError) {
    throw new Error('prometheus_alerts severity filter failed');
  }

console.log('\n===== PROMETHEUS TARGETS: ALL =====');

const allTargets = await client.callTool({
  name: 'prometheus_targets',
  arguments: {},
});

for (const item of allTargets.content ?? []) {
  if (item.type === 'text') {
    console.log(item.text);
  }
}

console.log('\n===== PROMETHEUS TARGETS: DOWN =====');

const downTargets = await client.callTool({
  name: 'prometheus_targets',
  arguments: {
    health: 'down',
  },
});

for (const item of downTargets.content ?? []) {
  if (item.type === 'text') {
    console.log(item.text);
  }
}

  console.log('\n===== ALL MCP TESTS COMPLETED =====');

} catch (error) {
  console.error('\nMCP integration test failed:', error);
  process.exitCode = 1;
} finally {
  await client.close();
}
