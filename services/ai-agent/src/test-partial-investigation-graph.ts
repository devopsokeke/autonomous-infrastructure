import assert from 'node:assert/strict';
import { createInvestigationGraph } from './graphs/investigation-graph.js';

async function main(): Promise<void> {
  console.log('\n===== PARTIAL INVESTIGATION GRAPH TEST =====');

  let modelCalls = 0;
  let prometheusCalls = 0;

  const model = {
    invoke: async (
      messages: Array<{
        role: 'system' | 'user';
        content: string;
      }>,
    ): Promise<{ content: string }> => {
      modelCalls++;

      const systemPrompt = messages[0]?.content ?? '';

if (
  systemPrompt.includes(
    'AIP Infrastructure Evidence Sufficiency Assessor',
  )
) {
  const userPrompt = messages[1]?.content ?? '';

  if (userPrompt.includes('"round": 1')) {
    return {
      content: JSON.stringify({
        sufficient: true,
        rationale:
          'The follow-up Prometheus query succeeded and supplied the missing metric evidence.',
        missingEvidence: [],
        recommendedFollowUps: [],
      }),
    };
  }

  return {
    content: JSON.stringify({
      sufficient: false,
      rationale:
        'The Prometheus query failed, leaving the requested up metric unavailable.',
      missingEvidence: ['Prometheus up metric query result.'],
      recommendedFollowUps: [
        {
          tool: 'prometheus_query',
          args: { query: 'up' },
          reason: 'Retry the read-only Prometheus up query.',
        },
      ],
    }),
  };
}

      if (systemPrompt.includes('AIP Infrastructure Investigation Analyst')) {
        return {
          content: `
Confirmed findings:
- Two simulated pods are running.
- Prometheus query evidence is unavailable due to a simulated connection failure.
- NodeClockNotSynchronising is pending.
- The etcd target is down.

Recommended next investigation:
Perform read-only checks of etcd target health and Prometheus connectivity.
          `,
        };
      }

      if (systemPrompt.includes('AIP Infrastructure Investigation Reporter')) {
        return {
          content: `
## Investigation Summary
The simulated investigation completed with partial evidence.

## Confirmed Findings
Two pods are running. The etcd target is down.

## Prometheus Alerts and Target Health
NodeClockNotSynchronising is pending. The etcd target is down.

## Potential Causes
The simulated evidence does not establish root cause.

## Recommended Next Investigations
Perform read-only checks of etcd and Prometheus connectivity.

## Overall Assessment
Investigation completed with one unavailable evidence source.
          `,
        };
      }

      throw new Error('Unexpected model invocation');
    },
  };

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
    prometheusCalls++;

    console.log(`Mock Prometheus invocation: ${prometheusCalls}`);

    if (prometheusCalls === 1) {
      throw new Error('Simulated Prometheus connection failure');
    }

    return JSON.stringify({
      status: 'success',
      query: 'up',
      result: [{ metric: 'up', value: 1 }],
    });
  },
},
    {
      name: 'aip_prometheus_alerts',
      invoke: async () =>
        JSON.stringify({
          alerts: [{ name: 'NodeClockNotSynchronising', state: 'pending' }],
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

assert.equal(evidence.prometheusQuery?.status, 'success');
console.log('PASS: Prometheus follow-up query succeeded');

assert.equal(prometheusCalls, 2);
console.log('PASS: Prometheus queried twice (initial collection and follow-up)');

assert.equal(evidence.alerts?.status, 'success');
console.log('PASS: Alert evidence collected');

assert.equal(evidence.targets?.status, 'success');
console.log('PASS: Target evidence collected');

assert.equal(result.followUpRound, 1);
console.log('PASS: Exactly one follow-up round executed');

assert.equal(result.followUpHistory.length, 1);
console.log('PASS: One follow-up history entry recorded');

const followUp = result.followUpHistory[0];

assert.equal(followUp.round, 1);
assert.equal(followUp.request.tool, 'prometheus_query');
assert.equal(followUp.evidenceKey, 'prometheusQuery');
assert.equal(followUp.outcome.status, 'success');
console.log('PASS: Follow-up request and successful outcome preserved');

assert.equal(result.evidenceAssessment.sufficient, true);
console.log('PASS: Evidence reassessed as sufficient');

assert.ok(result.analysis.trim().length > 0);
console.log('PASS: Final analysis generated');

assert.ok(result.report.trim().length > 0);
console.log('PASS: Final report generated');

assert.equal(modelCalls, 4);
console.log('PASS: Mock model invoked four times (two assessments, analysis, report)');

  console.log('\n===== PARTIAL INVESTIGATION GRAPH TEST PASSED =====');
}

main().catch((error) => {
  console.error('\nPartial investigation graph test failed:', error);
  process.exitCode = 1;
});
