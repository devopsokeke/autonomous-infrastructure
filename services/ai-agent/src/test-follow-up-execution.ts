
import assert from 'node:assert/strict';
import { createInvestigationGraph } from './graphs/investigation-graph.js';

type Scenario = {
  name: string;
  recommendations: Array<{
    tool: 'list_pods' | 'prometheus_query' | 'prometheus_alerts' | 'prometheus_targets';
    args: Record<string, unknown>;
    reason: string;
  }>;
};

async function runScenario(scenario: Scenario): Promise<void> {
  console.log(`\n===== ${scenario.name} =====`);

  let assessmentCalls = 0;
  let followUpCalls = 0;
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
        assessmentCalls++;

        // Keep recommending follow-ups until the graph enforces its limit.
        return {
          content: JSON.stringify({
            sufficient: false,
            rationale: 'The simulated evidence remains insufficient.',
            missingEvidence: ['Additional simulated evidence.'],
            recommendedFollowUps: scenario.recommendations,
          }),
        };
      }

      if (
        systemPrompt.includes(
          'AIP Infrastructure Investigation Analyst',
        )
      ) {
        return {
          content: 'Simulated investigation analysis.',
        };
      }

      if (
        systemPrompt.includes(
          'AIP Infrastructure Investigation Reporter',
        )
      ) {
        return {
          content: 'Simulated investigation report.',
        };
      }

      throw new Error('Unexpected model invocation');
    },
  };

  const toolInvocationCounts: Record<string, number> = {
    list_pods: 0,
    prometheus_query: 0,
    prometheus_alerts: 0,
    prometheus_targets: 0,
  };

  const recordInvocation = (tool: keyof typeof toolInvocationCounts) => {
    toolInvocationCounts[tool]++;

    // The first invocation of each tool is initial evidence collection.
    if (toolInvocationCounts[tool] > 1) {
      followUpCalls++;
    }
  };

  const fakeTools = [
    {
      name: 'aip_list_pods',
      invoke: async () => {
        recordInvocation('list_pods');
        return JSON.stringify({ pods: [{ name: 'test-pod' }] });
      },
    },
    {
      name: 'aip_prometheus_query',
      invoke: async () => {
        recordInvocation('prometheus_query');
        throw new Error('Simulated follow-up failure');
      },
    },
    {
      name: 'aip_prometheus_alerts',
      invoke: async () => {
        recordInvocation('prometheus_alerts');
        return JSON.stringify({ alerts: [] });
      },
    },
    {
      name: 'aip_prometheus_targets',
      invoke: async () => {
        recordInvocation('prometheus_targets');
        return JSON.stringify({ targets: [] });
      },
    },
  ] as never;

  const graph = createInvestigationGraph(fakeTools, model);

  const result = await graph.invoke({
    question: 'Test bounded read-only follow-up execution.',
  });

  console.log('\n===== VERIFYING SCENARIO =====');

  assert.ok(result.followUpRound <= 2);
  console.log('PASS: Follow-up round limit was respected');

  assert.ok(result.followUpHistory.length <= 6);
  console.log('PASS: Maximum total follow-up history is bounded');

  assert.equal(
    followUpCalls,
    result.followUpHistory.length,
  );
  console.log('PASS: Every executed follow-up has a history entry');

  assert.ok(assessmentCalls >= 1);
  console.log('PASS: Evidence assessment executed');

  assert.ok(modelCalls >= assessmentCalls);
  console.log('PASS: Model calls completed without unexpected invocation');

  if (scenario.name === 'NO FOLLOW-UP RECOMMENDATIONS') {
    assert.equal(followUpCalls, 0);
    assert.equal(result.followUpRound, 0);
    assert.equal(result.followUpHistory.length, 0);
    console.log('PASS: No follow-ups executed without recommendations');
  }

  if (scenario.name === 'MAXIMUM REQUESTS PER ROUND') {
    assert.equal(result.followUpRound, 2);
    assert.equal(result.followUpHistory.length, 6);
    assert.equal(followUpCalls, 6);
    console.log('PASS: Three requests per round, across two rounds');
  }

  if (scenario.name === 'MAXIMUM FOLLOW-UP ROUNDS') {
    assert.equal(result.followUpRound, 2);
    assert.equal(assessmentCalls, 3);
    console.log('PASS: Exactly two follow-up rounds executed');
  }

  if (scenario.name === 'FAILED FOLLOW-UP HISTORY') {
    const failedEntries = result.followUpHistory.filter(
      (entry) => entry.outcome.status === 'error',
    );

    assert.ok(failedEntries.length > 0);
    assert.ok(
      failedEntries.some((entry) =>
        entry.outcome.error?.includes('Simulated follow-up failure'),
      ),
    );
    console.log('PASS: Failed follow-up outcomes and error details preserved');
  }
}

async function main(): Promise<void> {
  await runScenario({
    name: 'MAXIMUM FOLLOW-UP ROUNDS',
    recommendations: [
      {
        tool: 'list_pods',
        args: {},
        reason: 'Inspect simulated pods.',
      },
    ],
  });

  await runScenario({
    name: 'MAXIMUM REQUESTS PER ROUND',
    recommendations: [
      {
        tool: 'list_pods',
        args: {},
        reason: 'Inspect simulated pods.',
      },
      {
        tool: 'prometheus_alerts',
        args: {},
        reason: 'Inspect simulated alerts.',
      },
      {
        tool: 'prometheus_targets',
        args: {},
        reason: 'Inspect simulated targets.',
      },
      {
        tool: 'prometheus_query',
        args: { query: 'up' },
        reason: 'This fourth request must be excluded by the request limit.',
      },
    ],
  });

  await runScenario({
    name: 'NO FOLLOW-UP RECOMMENDATIONS',
    recommendations: [],
  });

  await runScenario({
    name: 'FAILED FOLLOW-UP HISTORY',
    recommendations: [
      {
        tool: 'prometheus_query',
        args: { query: 'up' },
        reason: 'Test preservation of failed follow-up evidence.',
      },
    ],
  });

  console.log('\n===== ALL FOLLOW-UP EXECUTION TESTS PASSED =====');
}

main().catch((error) => {
  console.error('\nFollow-up execution test failed:', error);
  process.exitCode = 1;
});

