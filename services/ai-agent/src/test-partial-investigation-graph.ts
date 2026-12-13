import assert from 'node:assert/strict';
import { createInvestigationGraph } from './graphs/investigation-graph.js';

async function main(): Promise<void> {
  console.log('\n===== PARTIAL INVESTIGATION GRAPH TEST =====');

  let modelCalls = 0;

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
        return {
          content: JSON.stringify({
            sufficient: false,
            rationale:
              'The Prometheus query failed, leaving the requested up metric unavailable.',
            missingEvidence: ['Prometheus up metric query result.'],
            recommendedFollowUps: ['Retry the read-only Prometheus up query.'],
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
        throw new Error('Simulated Prometheus connection failure');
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

  assert.equal(result.evidenceAssessment.sufficient, false);

  assert.match(result.evidenceAssessment.rationale, /Prometheus query failed/);

  assert.ok(result.evidenceAssessment.missingEvidence.length > 0);

  assert.ok(result.evidenceAssessment.recommendedFollowUps.length > 0);

  console.log(
    'PASS: Evidence sufficiency assessment identifies missing evidence',
  );

  assert.equal(result.analysis, '');
  console.log('PASS: Insufficient evidence bypasses final analysis');

  assert.ok(result.report.trim().length > 0);
  console.log('PASS: Final report generated');

  console.log('\n===== GENERATED INVESTIGATION REPORT =====');
  console.log(result.report);

  assert.equal(modelCalls, 2);
  console.log('PASS: Mock model invoked twice (assessment and report)');

  console.log('\n===== PARTIAL INVESTIGATION GRAPH TEST PASSED =====');
}

main().catch((error) => {
  console.error('\nPartial investigation graph test failed:', error);
  process.exitCode = 1;
});
