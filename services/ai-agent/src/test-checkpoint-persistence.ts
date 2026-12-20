
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';

import { createInvestigationGraph } from './graphs/investigation-graph.js';

async function main(): Promise<void> {
  console.log('\n===== CHECKPOINT PERSISTENCE TEST =====');

  const tempDir = await mkdtemp(
    path.join(os.tmpdir(), 'aip-checkpoint-test-'),
  );

  const databasePath = path.join(tempDir, 'checkpoints.sqlite');
  const threadId = 'aip-checkpoint-persistence-test';

  let checkpointer: SqliteSaver | undefined;

  try {
    const model = {
      invoke: async (
        messages: Array<{
          role: 'system' | 'user';
          content: string;
        }>,
      ): Promise<{ content: string }> => {
        const systemPrompt = messages[0]?.content ?? '';

        if (
          systemPrompt.includes(
            'AIP Infrastructure Evidence Sufficiency Assessor',
          )
        ) {
          return {
            content: JSON.stringify({
              sufficient: true,
              rationale: 'All simulated evidence sources succeeded.',
              missingEvidence: [],
              recommendedFollowUps: [],
            }),
          };
        }

        if (
          systemPrompt.includes(
            'AIP Infrastructure Investigation Analyst',
          )
        ) {
          return {
            content: 'Confirmed finding: all simulated checks succeeded.',
          };
        }

        if (
          systemPrompt.includes('AIP Infrastructure Investigation Reporter')
        ) {
          return {
            content: `
## Investigation Summary
Checkpoint persistence test completed.

## Confirmed Findings
All simulated evidence sources succeeded.

## Overall Assessment
Investigation completed successfully.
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
            pods: [{ name: 'test-pod', status: 'Running' }],
          }),
      },
      {
        name: 'aip_prometheus_query',
        invoke: async () =>
          JSON.stringify({
            status: 'success',
            query: 'up',
            result: [{ metric: 'up', value: 1 }],
          }),
      },
      {
        name: 'aip_prometheus_alerts',
        invoke: async () => JSON.stringify({ alerts: [] }),
      },
      {
        name: 'aip_prometheus_targets',
        invoke: async () =>
          JSON.stringify({
            targets: [{ job: 'test-target', health: 'up' }],
          }),
      },
    ] as never;

    checkpointer = SqliteSaver.fromConnString(databasePath);

    const graph = createInvestigationGraph(
      fakeTools,
      model,
      checkpointer,
    );

    const question =
      'Verify checkpoint persistence using simulated evidence only.';

    const result = await graph.invoke(
      { question },
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );

    assert.ok(result.report.trim().length > 0);
    console.log('PASS: Mock investigation completed');

    checkpointer.db.close();
    checkpointer = undefined;

    console.log('PASS: Initial SQLite connection closed');

    const reopenedCheckpointer =
      SqliteSaver.fromConnString(databasePath);

    try {
      const saved = await reopenedCheckpointer.getTuple({
        configurable: {
          thread_id: threadId,
        },
      });

      assert.ok(saved, 'Expected a persisted checkpoint');

      assert.equal(
        saved.config.configurable?.thread_id,
        threadId,
      );
      console.log('PASS: Checkpoint retrieved using original thread ID');

      const values = saved.checkpoint.channel_values as Record<
        string,
        unknown
      >;

      assert.equal(values.question, question);
      console.log('PASS: Original investigation question persisted');

      assert.equal(values.report, result.report);
      console.log('PASS: Completed investigation report persisted');

      console.log('\n===== CHECKPOINT PERSISTENCE TEST PASSED =====');
    } finally {
      reopenedCheckpointer.db.close();
    }
  } finally {
    if (checkpointer) {
      checkpointer.db.close();
    }

    await rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('\nCheckpoint persistence test failed:', error);
  process.exitCode = 1;
});
