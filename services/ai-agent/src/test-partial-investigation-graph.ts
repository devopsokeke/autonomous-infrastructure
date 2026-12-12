import 'dotenv/config';

import assert from 'node:assert/strict';
import { ChatOpenAI } from '@langchain/openai';

import { createInvestigationGraph } from './graphs/investigation-graph.js';

async function main(): Promise<void> {
  console.log('\n===== PARTIAL INVESTIGATION GRAPH TEST =====');

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is missing from .env');
  }

  const modelName = process.env.OPENAI_MODEL ?? 'gpt-6.2-sol';

  const model = new ChatOpenAI({
    model: modelName,
    apiKey,
    useResponsesApi: true,
    maxTokens: 1500,
  });

  const fakeTools = [
    {
      name: 'aip_list_pods',
      invoke: async () =>
        JSON.stringify({
          pods: [
            { name: 'inference-abc', status: 'Running', restarts: 2 },
            { name: 'inference-def', status: 'Running', restarts: 0 },
          ],
        }),
    },
    {
      name: 'aip_prometheus_query',
      invoke: async () => {
        throw new Error('Simulated Prometheus connection failure');
      },
    },
    {
      name: 'aip_prometheus_alerts',
      invoke: async () =>
        JSON.stringify({
          alerts: [
            { name: 'NodeClockNotSynchronising', state: 'pending' },
          ],
        }),
    },
    {
      name: 'aip_prometheus_targets',
      invoke: async () =>
        JSON.stringify({
          targets: [
            { job: 'kubelet', health: 'up' },
            { job: 'etcd', health: 'down' },
          ],
        }),
    },
  ] as never;

  const graph = createInvestigationGraph(fakeTools, model);

  const result = await graph.invoke({
    question: `
Test the investigation workflow using the supplied simulated evidence.

Identify confirmed findings, unavailable evidence, and recommended
read-only follow-up investigations. Do not claim infrastructure changes.
`,
  });

  console.log('\n===== VERIFYING GRAPH RESULTS =====');

  const evidence = result.evidence;

  assert.equal(evidence.pods?.status, 'success');
  console.log('PASS: Pod evidence collected');

  assert.equal(evidence.prometheusQuery?.status, 'error');
  assert.match(
    evidence.prometheusQuery.error ?? '',
    /Simulated Prometheus connection failure/,
  );
  console.log('PASS: Prometheus query failure captured');

  assert.equal(evidence.alerts?.status, 'success');
  console.log('PASS: Alert evidence collected');

  assert.equal(evidence.targets?.status, 'success');
  console.log('PASS: Target evidence collected');

  const successful = Object.values(evidence).filter(
    (item) => item.status === 'success',
  ).length;

  const failed = Object.values(evidence).filter(
    (item) => item.status === 'error',
  ).length;

  assert.equal(successful, 3);
  assert.equal(failed, 1);
  console.log('PASS: Three successful tools and one failed tool');

  assert.ok(result.analysis.trim().length > 0);
  console.log('PASS: AI analysis generated');

  assert.ok(result.report.trim().length > 0);
  console.log('PASS: Final report generated');

  console.log('\n===== GENERATED INVESTIGATION REPORT =====');
  console.log(result.report);

  console.log('\n===== PARTIAL INVESTIGATION GRAPH TEST PASSED =====');
}

main().catch((error) => {
  console.error('\nPartial investigation graph test failed:', error);
  process.exitCode = 1;
});
